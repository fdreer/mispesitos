import "server-only"

import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { withUser } from "@/db/client"
import { category } from "@/db/schema"
import { normalizeSearch } from "@/lib/category-tree"
import { logDbError } from "@/lib/log-db-error"
import {
  amountToCents,
  categoryFromHistory,
  centsToPlain,
  leafCategoryPaths,
  resolveCategory,
  type CatalogCategory,
} from "@/lib/mcp-resolve"
import { queryDescriptionSuggestions } from "@/server/card-queries"
import { insertCategory, knownDbError } from "@/server/category-writes"

/** Cuántas opciones muestra el selector: más que eso ya no es una sugerencia. */
export const MAX_OPTIONS = 6

export const chooseCategoryInput = z.object({
  kind: z.enum(["expense", "income"]).describe("expense = egreso; income = ingreso."),
  description: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .describe("La descripción que vas a usar para el movimiento, ya resumida."),
  amount: z
    .union([z.number(), z.string()])
    .optional()
    .describe("Importe total, para mostrarlo en el selector. Opcional."),
  currency: z.enum(["ARS", "USD"]).default("ARS"),
  candidates: z
    .array(z.string().min(1).max(120))
    .max(MAX_OPTIONS)
    .default([])
    .describe(
      "Las categorías de get_context que MEJOR encajan con el gasto, de la más probable a la menos (hasta 6). Elegilas por significado: \"farmacia\" → Salud, \"almuerzo\" → Comida > Restaurantes. Si nombrás un padre, se ofrecen sus subcategorías.",
    ),
})

export type ChooseCategoryInput = z.output<typeof chooseCategoryInput>

export type CategoryOption = { path: string; reason?: string }

export type ChooseCategoryResult = {
  kind: "expense" | "income"
  description: string
  amount?: string
  currency: "ARS" | "USD"
  options: CategoryOption[]
  /** Categorías de primer nivel: los padres posibles de una categoría nueva. */
  parents: string[]
}

/**
 * Arma las opciones del selector de categorías: primero la de la última vez
 * que se usó la misma descripción, después las que propone el agente (que
 * entiende el significado del gasto mejor que cualquier búsqueda por texto),
 * validadas contra las categorías reales. Un padre se expande a sus hijas.
 * Lo que no existe se descarta en silencio: el selector siempre ofrece además
 * "crear una nueva".
 */
export async function chooseCategory(
  userId: string,
  input: ChooseCategoryInput,
): Promise<ChooseCategoryResult> {
  const { categories, history } = await withUser(userId, async (tx) => ({
    categories: await loadCategories(tx, userId, input.kind),
    history: await queryDescriptionSuggestions(tx, userId, input.kind),
  }))

  const leaves = leafCategoryPaths(categories, input.kind)
  const options: CategoryOption[] = []
  const add = (path: string, reason?: string) => {
    if (options.length < MAX_OPTIONS && !options.some((o) => o.path === path)) {
      options.push(reason ? { path, reason } : { path })
    }
  }

  const previous = categoryFromHistory(history, leaves, input.description)
  if (previous) add(previous.path, "La usaste la última vez para esta descripción")

  for (const candidate of input.candidates) {
    const resolved = resolveCategory(categories, input.kind, candidate)
    if (resolved.ok) {
      add(resolved.value.path)
      continue
    }
    // Un padre: se ofrecen sus hijas.
    const q = normalizeSearch(candidate)
    const parent = categories.find(
      (c) => !c.archived && c.parentId === null && normalizeSearch(c.name) === q,
    )
    if (parent) {
      for (const leaf of leaves) if (leaf.path.startsWith(`${parent.name} > `)) add(leaf.path)
    }
  }

  const cents = input.amount === undefined ? null : amountToCents(input.amount)
  return {
    kind: input.kind,
    description: input.description,
    ...(cents !== null ? { amount: centsToPlain(cents) } : {}),
    currency: input.currency,
    options,
    parents: topLevelNames(categories),
  }
}

export const createCategoryInput = z.object({
  kind: z.enum(["expense", "income"]),
  name: z.string().trim().min(1).max(60).describe("Nombre de la categoría nueva, ej. \"Mascotas\"."),
  parent: z
    .string()
    .trim()
    .max(60)
    .optional()
    .describe(
      "Opcional: categoría de primer nivel de la que cuelga (ej. \"Comida\"). Sin padre queda de primer nivel.",
    ),
})

export type CreateCategoryResult =
  | { ok: true; path: string; note?: string }
  | { ok: false; error: string; parents?: string[] }

/**
 * Crea una categoría con las reglas de la pantalla de categorías (dos niveles
 * como mucho; si el padre era una hoja con movimientos, esos movimientos pasan
 * a "General"). El padre va por nombre.
 */
export async function createCategoryForMcp(
  userId: string,
  input: z.output<typeof createCategoryInput>,
): Promise<CreateCategoryResult> {
  try {
    return await withUser(userId, async (tx): Promise<CreateCategoryResult> => {
      const categories = await loadCategories(tx, userId, input.kind)

      let parentId: string | undefined
      let parentName: string | undefined
      if (input.parent) {
        const q = normalizeSearch(input.parent)
        const parent = categories.find(
          (c) => !c.archived && c.parentId === null && normalizeSearch(c.name) === q,
        )
        if (!parent) {
          const isChild = categories.some((c) => !c.archived && c.parentId !== null && normalizeSearch(c.name) === q)
          return {
            ok: false,
            error: isChild
              ? `"${input.parent}" ya es una subcategoría: una subcategoría no puede tener subcategorías.`
              : `No hay una categoría de primer nivel "${input.parent}".`,
            parents: topLevelNames(categories),
          }
        }
        parentId = parent.id
        parentName = parent.name
      }

      const hadChildren = parentId !== undefined && categories.some((c) => c.parentId === parentId)
      const created = await insertCategory(tx, userId, {
        name: input.name,
        kind: input.kind,
        parentId,
        movementsTo: "general",
      })
      if (!created.ok) return { ok: false, error: created.message }

      const path = parentName ? `${parentName} > ${input.name}` : input.name
      return parentId && !hadChildren
        ? {
            ok: true,
            path,
            note: `Si "${parentName}" tenía movimientos, pasaron a "${parentName} > General".`,
          }
        : { ok: true, path }
    })
  } catch (error) {
    const known = knownDbError(error)
    logDbError(known ? `mcp.createCategory: ${known.label}` : "mcp.createCategory", error)
    return { ok: false, error: known?.message ?? "No pudimos crear la categoría. Probá de nuevo." }
  }
}

function loadCategories(
  tx: Parameters<Parameters<typeof withUser>[1]>[0],
  userId: string,
  kind: string,
): Promise<CatalogCategory[]> {
  return tx
    .select({
      id: category.id,
      name: category.name,
      kind: category.kind,
      parentId: category.parentId,
      archived: category.archived,
    })
    .from(category)
    .where(and(eq(category.userId, userId), eq(category.kind, kind)))
}

function topLevelNames(categories: readonly CatalogCategory[]): string[] {
  return categories
    .filter((c) => !c.archived && c.parentId === null)
    .map((c) => c.name)
    .sort((a, b) => a.localeCompare(b, "es"))
}
