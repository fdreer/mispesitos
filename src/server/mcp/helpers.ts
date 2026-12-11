import "server-only"

import { eq } from "drizzle-orm"
import { z } from "zod"

import type { Tx } from "@/db/client"
import { userSettings } from "@/db/schema"
import { isValidPeriod } from "@/lib/cards"
import { normalizeSearch } from "@/lib/category-tree"
import { isValidIsoDate } from "@/lib/dates"
import type { CatalogCategory } from "@/lib/mcp-resolve"
import type { OfficialRateSnapshot } from "@/lib/rate"
import { normalizeTagName } from "@/lib/schemas"
import { balanceStart, type BalanceStart, type Settings } from "@/server/queries"
import { resolveOfficialRate } from "@/server/rate"

export class McpToolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "McpToolError"
  }
}

export const isoDate = z.string().refine(isValidIsoDate, "Fecha inválida: usá AAAA-MM-DD.")

export const yearMonthSchema = z.string().refine(isValidPeriod, "Período inválido: usá AAAA-MM.")

export function centsToNumber(cents: number): number {
  return Math.round(cents) / 100
}

export function roundPct(pct: number | null): number | null {
  return pct === null ? null : Math.round(pct * 10) / 10
}

export const exchangeRateOutput = z
  .object({
    type: z.literal("oficial"),
    buy: z.number(),
    sell: z.number(),
    stale: z.boolean(),
    updated_at: z.string(),
  })
  .nullable()

export type ExchangeRateOutput = z.infer<typeof exchangeRateOutput>

export function formatExchangeRate(rate: OfficialRateSnapshot | null): ExchangeRateOutput {
  if (!rate) return null
  return {
    type: "oficial",
    buy: rate.compra,
    sell: rate.venta,
    stale: rate.stale,
    updated_at: rate.fetchedAt.toISOString(),
  }
}

export type RateBackup = Pick<Settings, "lastOfficialBuy" | "lastOfficialSell" | "lastOfficialAt">

const DEFAULT_BALANCE_START: BalanceStart = {
  initialArsCents: 0,
  initialUsdCents: 0,
  initialDate: "1970-01-01",
}

const DEFAULT_RATE_BACKUP: RateBackup = {
  lastOfficialBuy: null,
  lastOfficialSell: null,
  lastOfficialAt: null,
}

export async function loadSettingsOrDefault(
  tx: Tx,
  userId: string,
): Promise<{ balanceStart: BalanceStart; rateBackup: RateBackup }> {
  const rows = await tx.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1)
  const settings = rows[0] ?? null
  if (!settings) {
    return { balanceStart: DEFAULT_BALANCE_START, rateBackup: DEFAULT_RATE_BACKUP }
  }
  return {
    balanceStart: balanceStart(settings),
    rateBackup: {
      lastOfficialBuy: settings.lastOfficialBuy,
      lastOfficialSell: settings.lastOfficialSell,
      lastOfficialAt: settings.lastOfficialAt,
    },
  }
}

export async function resolveRateForMcp(
  userId: string,
  rateBackup: RateBackup,
  override?: OfficialRateSnapshot | null,
): Promise<OfficialRateSnapshot | null> {
  if (override !== undefined) return override
  return resolveOfficialRate(userId, rateBackup)
}

export function buildCategoryPathMap(
  categories: readonly { id: string; name: string; parentId: string | null }[],
): Map<string, string> {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const paths = new Map<string, string>()
  for (const c of categories) {
    const parent = c.parentId === null ? undefined : byId.get(c.parentId)
    paths.set(c.id, parent ? `${parent.name} > ${c.name}` : c.name)
  }
  return paths
}

/**
 * Resuelve un nombre, ruta ("Padre > Hija") o id de categoría para filtrar
 * consultas. A diferencia de `resolveCategory` (para cargar, que sólo acepta
 * hojas), acá un padre también es válido y expande a `[padre.id, ...hijas]`.
 */
export function resolveCategoryFilterIds(
  categories: readonly CatalogCategory[],
  query: string,
  kind?: "income" | "expense",
): string[] {
  const pool = kind ? categories.filter((c) => c.kind === kind) : [...categories]
  const paths = buildCategoryPathMap(categories)

  const childrenByParent = new Map<string, string[]>()
  for (const c of pool) {
    if (c.parentId === null) continue
    const list = childrenByParent.get(c.parentId) ?? []
    list.push(c.id)
    childrenByParent.set(c.parentId, list)
  }

  const expand = (id: string) => [id, ...(childrenByParent.get(id) ?? [])]
  const label = (c: CatalogCategory) => paths.get(c.id) ?? c.name

  const trimmed = query.trim()
  const byId = pool.find((c) => c.id === trimmed)
  if (byId) return expand(byId.id)

  const q = normalizeSearch(query.replace(/\s*[>/]\s*/g, " > "))
  if (q === "") throw new McpToolError("Falta la categoría.")

  const exact = pool.filter(
    (c) => normalizeSearch(label(c)) === q || normalizeSearch(c.name) === q,
  )
  const exactActive = exact.filter((c) => !c.archived)
  const exactMatches = exactActive.length > 0 ? exactActive : exact
  if (exactMatches.length === 1) return expand(exactMatches[0].id)
  if (exactMatches.length > 1) {
    const opts = exactMatches.slice(0, 12).map((c) => `"${label(c)}"`).join(", ")
    throw new McpToolError(`"${query}" coincide con varias categorías: ${opts}. Usá la ruta completa.`)
  }

  const partial = pool.filter((c) => normalizeSearch(label(c)).includes(q))
  const partialActive = partial.filter((c) => !c.archived)
  const partialMatches = partialActive.length > 0 ? partialActive : partial
  if (partialMatches.length === 1) return expand(partialMatches[0].id)
  if (partialMatches.length > 1) {
    // Si coincide un padre junto con sus propias hijas, elegir el padre los cubre a todos.
    const matchIds = new Set(partialMatches.map((c) => c.id))
    const roots = partialMatches.filter((c) => c.parentId === null || !matchIds.has(c.parentId))
    if (roots.length === 1) return expand(roots[0].id)
    const opts = partialMatches.slice(0, 12).map((c) => `"${label(c)}"`).join(", ")
    throw new McpToolError(`"${query}" coincide con varias categorías: ${opts}.`)
  }

  const available = pool
    .filter((c) => !c.archived)
    .map((c) => label(c))
    .sort((a, b) => a.localeCompare(b, "es"))
    .slice(0, 12)
    .map((p) => `"${p}"`)
    .join(", ")
  throw new McpToolError(
    available
      ? `No hay una categoría "${query}". Opciones: ${available}.`
      : `No hay una categoría "${query}".`,
  )
}

/**
 * Resuelve nombres (o ids) de etiquetas del usuario para filtrar consultas.
 */
export function resolveTagFilterIds(
  userTags: readonly { id: string; name: string }[],
  queries: readonly string[],
): string[] {
  const byId = new Map(userTags.map((t) => [t.id, t]))
  const byName = new Map(userTags.map((t) => [t.name, t]))
  const resolved: string[] = []
  const missing: string[] = []

  for (const raw of queries) {
    const trimmed = raw.trim()
    const direct = byId.get(trimmed)
    if (direct) {
      resolved.push(direct.id)
      continue
    }
    const normalized = normalizeTagName(trimmed)
    const found = normalized ? byName.get(normalized) : undefined
    if (found) {
      resolved.push(found.id)
    } else {
      missing.push(raw)
    }
  }

  if (missing.length > 0) {
    const available = userTags
      .slice(0, 20)
      .map((t) => `"${t.name}"`)
      .join(", ")
    const missingText = missing.map((m) => `"${m}"`).join(", ")
    throw new McpToolError(
      available
        ? `No existe la etiqueta ${missingText}. Etiquetas disponibles: ${available}.`
        : `No existe la etiqueta ${missingText} (todavía no hay etiquetas cargadas).`,
    )
  }

  return [...new Set(resolved)]
}
