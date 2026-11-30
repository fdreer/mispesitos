import "server-only"

import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { withUser } from "@/db/client"
import { category } from "@/db/schema"
import { normalizeSearch } from "@/lib/category-tree"
import { logDbError } from "@/lib/log-db-error"
import type { CatalogCategory } from "@/lib/mcp-resolve"
import { insertCategory, knownDbError } from "@/server/category-writes"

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
