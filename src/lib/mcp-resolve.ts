import { normalizeSearch } from "@/lib/category-tree"
import { parseAmountToCents } from "@/lib/money"

/*
 * Cómo el servidor MCP traduce lo que escribe un agente ("Super", "Visa",
 * 15000.5) a lo que guarda la app (ids y centavos). Sin base de datos, para
 * poder probarlo solo.
 */

export type CatalogCategory = {
  id: string
  name: string
  kind: string
  parentId: string | null
  archived: boolean
}

export type CatalogCard = {
  id: string
  name: string
  archived: boolean
}

export type Resolved<T> = { ok: true; value: T; partial: boolean } | { ok: false; error: string }

/** Las categorías donde se puede cargar, con su ruta: "Comida > Super", o "Sueldo" si no tiene padre. */
export function leafCategoryPaths(
  categories: readonly CatalogCategory[],
  kind: string,
): { id: string; path: string }[] {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const parents = new Set(categories.map((c) => c.parentId).filter((id) => id !== null))
  return categories
    .filter((c) => c.kind === kind && !c.archived && !parents.has(c.id))
    .map((c) => {
      const parent = c.parentId === null ? undefined : byId.get(c.parentId)
      return { id: c.id, path: parent ? `${parent.name} > ${c.name}` : c.name }
    })
    .sort((a, b) => a.path.localeCompare(b.path, "es"))
}

const MAX_CANDIDATES = 12

function listForError(paths: string[]): string {
  const shown = paths.slice(0, MAX_CANDIDATES).map((p) => `"${p}"`)
  const rest = paths.length - shown.length
  return shown.join(", ") + (rest > 0 ? ` y ${rest} más (ver get_context)` : "")
}

/**
 * Una categoría a partir de su id, su ruta ("Comida > Super") o el nombre de
 * la hoja ("Super"), sin distinguir mayúsculas ni tildes. Si nada coincide
 * exacto, acepta una coincidencia parcial ÚNICA y lo marca (`partial`), para
 * que la respuesta muestre qué se eligió. Ambigüedades y categorías con
 * subcategorías vuelven como error, con las opciones.
 */
export function resolveCategory(
  categories: readonly CatalogCategory[],
  kind: "income" | "expense",
  query: string,
): Resolved<{ id: string; path: string }> {
  const leaves = leafCategoryPaths(categories, kind)
  const tipo = kind === "income" ? "ingresos" : "egresos"

  const byId = leaves.find((l) => l.id === query.trim())
  if (byId) return { ok: true, value: byId, partial: false }

  const q = normalizeSearch(query.replace(/\s*[>/]\s*/g, " > "))
  if (q === "") return { ok: false, error: "Falta la categoría." }

  const leafName = (path: string) => normalizeSearch(path.split(" > ").at(-1)!)

  const exact = leaves.filter((l) => normalizeSearch(l.path) === q || leafName(l.path) === q)
  if (exact.length === 1) return { ok: true, value: exact[0], partial: false }
  if (exact.length > 1) {
    return {
      ok: false,
      error: `"${query}" es ambigua en ${tipo}: ${listForError(exact.map((l) => l.path))}. Usá la ruta completa.`,
    }
  }

  // Un padre: no se carga en él, sino en una de sus hijas.
  const parent = categories.find(
    (c) => c.kind === kind && !c.archived && c.parentId === null && normalizeSearch(c.name) === q,
  )
  if (parent) {
    const children = leaves.filter((l) => l.path.startsWith(`${parent.name} > `))
    if (children.length > 0) {
      return {
        ok: false,
        error: `"${parent.name}" tiene subcategorías: elegí una de ${listForError(children.map((l) => l.path))}.`,
      }
    }
  }

  const partial = leaves.filter((l) => normalizeSearch(l.path).includes(q))
  if (partial.length === 1) return { ok: true, value: partial[0], partial: true }
  if (partial.length > 1) {
    return {
      ok: false,
      error: `"${query}" coincide con varias categorías de ${tipo}: ${listForError(partial.map((l) => l.path))}.`,
    }
  }

  const archived = categories.find(
    (c) => c.kind === kind && c.archived && normalizeSearch(c.name) === leafName(q),
  )
  if (archived) return { ok: false, error: `La categoría "${archived.name}" está archivada.` }

  return {
    ok: false,
    error: `No hay una categoría de ${tipo} "${query}". Opciones: ${listForError(leaves.map((l) => l.path))}.`,
  }
}

/** Una tarjeta activa por id o nombre (exacto, o parcial si es único). */
export function resolveCard(cards: readonly CatalogCard[], query: string): Resolved<CatalogCard> {
  const active = cards.filter((c) => !c.archived)
  const byId = cards.find((c) => c.id === query.trim())
  if (byId) {
    return byId.archived
      ? { ok: false, error: `La tarjeta "${byId.name}" está archivada.` }
      : { ok: true, value: byId, partial: false }
  }

  const q = normalizeSearch(query)
  if (q === "") return { ok: false, error: "Falta la tarjeta." }
  const names = () => active.map((c) => `"${c.name}"`).join(", ") || "ninguna"

  const exact = active.filter((c) => normalizeSearch(c.name) === q)
  if (exact.length === 1) return { ok: true, value: exact[0], partial: false }

  const partial = active.filter((c) => normalizeSearch(c.name).includes(q))
  if (partial.length === 1) return { ok: true, value: partial[0], partial: true }
  if (partial.length > 1) {
    return { ok: false, error: `"${query}" coincide con varias tarjetas: ${partial.map((c) => `"${c.name}"`).join(", ")}.` }
  }

  const archived = cards.find((c) => c.archived && normalizeSearch(c.name) === q)
  if (archived) return { ok: false, error: `La tarjeta "${archived.name}" está archivada.` }
  return { ok: false, error: `No hay una tarjeta "${query}". Tarjetas activas: ${names()}.` }
}

/**
 * La categoría de la última vez que se usó esta descripción (sin distinguir
 * mayúsculas ni tildes), si sigue siendo una hoja activa. Es la misma
 * sugerencia que hace el formulario al autocompletar.
 */
export function categoryFromHistory(
  history: readonly { description: string; categoryId: string | null }[],
  leaves: readonly { id: string; path: string }[],
  description: string,
): { id: string; path: string } | null {
  const q = normalizeSearch(description)
  const match = history.find((h) => h.categoryId !== null && normalizeSearch(h.description) === q)
  if (!match) return null
  return leaves.find((l) => l.id === match.categoryId) ?? null
}

/**
 * Un importe tal como lo manda un agente: número en unidades (15000.5) o
 * texto con separadores ("15.000,50", "15,000.50"). Devuelve centavos, o null
 * si no es un importe positivo representable.
 *
 * Más de dos decimales se rechaza en vez de redondear: casi siempre es un
 * separador de miles mal interpretado ("25,000" escrito a la inglesa daría
 * 25 pesos en lugar de 25 mil), y guardarlo sería un dato mal en silencio.
 */
export function amountToCents(amount: number | string): number | null {
  let cents: number | null
  if (typeof amount === "number") {
    if (!Number.isFinite(amount)) return null
    const raw = amount * 100
    cents = Math.round(raw)
    if (Math.abs(raw - cents) > 1e-6 * Math.max(1, Math.abs(raw))) return null
  } else {
    const text = amount.replace(/[$\s]|ARS|USD|U\$S/gi, "")
    // "25,000": ¿25 pesos (coma decimal) o 25 mil (coma de miles)? Mejor que lo diga como número.
    if (/^\d{1,3},\d{3}$/.test(text)) return null
    const thousandsOnly = /^\d{1,3}(?:([.,])\d{3})(?:\1\d{3})*$/.test(text)
    const decimals = /[.,](\d+)$/.exec(text)?.[1]
    if (!thousandsOnly && decimals !== undefined && decimals.length > 2) return null
    cents = parseAmountToCents(text)
  }
  if (cents === null || !Number.isSafeInteger(cents) || cents <= 0) return null
  return cents
}

/** Centavos a texto plano para la respuesta: "15000.50". */
export function centsToPlain(cents: number): string {
  return (cents / 100).toFixed(2)
}
