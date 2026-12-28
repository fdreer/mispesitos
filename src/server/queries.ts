import "server-only"

import { cache } from "react"

import {
  aliasedTable,
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm"

import { withUser, type Tx } from "@/db/client"
import {
  cardStatement,
  category,
  creditCard,
  installment,
  movement,
  movementTag,
  tag,
  userSettings,
} from "@/db/schema"
import { perceivedPayments } from "@/lib/cards"
import type { IsoDate } from "@/lib/dates"
import { parseAmountToCents } from "@/lib/money"
import { assertPaidDate } from "@/lib/movement-asserts"
import {
  type FilterTotals,
  type StatusCounts,
  type SummaryTotals,
} from "@/lib/movement-list-view"
import {
  CARD_FILTER_CASH,
  movementFiltersFromQuery,
  PAGE_SIZE,
  type DateField,
  type MovementKindFilter,
  type MovementQuery,
  type Page,
} from "@/lib/movement-query"

export type Settings = typeof userSettings.$inferSelect

export const getSettings = cache(async (userId: string): Promise<Settings | null> => {
  const rows = await withUser(userId, (tx) =>
    tx.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1),
  )
  return rows[0] ?? null
})

export type Category = Omit<typeof category.$inferSelect, "userId">
export type Tag = typeof tag.$inferSelect
export type TagSummary = { id: string; name: string; color?: string | null }
export type Movement = typeof movement.$inferSelect
export type Installment = typeof installment.$inferSelect
export type InstallmentRow = Installment & { statementPeriod: string | null }
export type MovementWithInstallments = Movement & {
  installments: InstallmentRow[]
  tags: TagSummary[]
}
export type InstallmentListItem = Omit<InstallmentRow, "userId">
export type MovementListItem = Pick<
  Movement,
  "id" | "kind" | "description" | "categoryId" | "date" | "currency" | "amountCents" | "creditCardId"
> & {
  installments: InstallmentListItem[]
  tags: TagSummary[]
}
export type MovementInstallmentItem = {
  installmentId: string
  number: number
  totalInstallments: number
  paidInstallmentsCount: number
  amountCents: number
  dueDate: IsoDate
  paid: boolean
  paidDate: IsoDate | null
  statementId: string | null
  statementPeriod: string | null
  movementId: string
  kind: string
  description: string
  categoryId: string | null
  date: IsoDate
  currency: string
  movementAmountCents: number
  creditCardId: string | null
  tags: TagSummary[]
}
export type ExchangeRow = Pick<
  Movement,
  "id" | "date" | "direction" | "rate" | "amountCents" | "description"
>

const CATEGORY_COLS = {
  id: category.id,
  name: category.name,
  kind: category.kind,
  archived: category.archived,
  parentId: category.parentId,
  color: category.color,
  icon: category.icon,
} as const

const MOVEMENT_LIST_COLS = {
  id: movement.id,
  kind: movement.kind,
  description: movement.description,
  categoryId: movement.categoryId,
  date: movement.date,
  currency: movement.currency,
  amountCents: movement.amountCents,
  creditCardId: movement.creditCardId,
} as const

const INSTALLMENT_LIST_COLS = {
  id: installment.id,
  movementId: installment.movementId,
  number: installment.number,
  amountCents: installment.amountCents,
  dueDate: installment.dueDate,
  paid: installment.paid,
  paidDate: installment.paidDate,
  statementId: installment.statementId,
} as const

export function selectUserTags(tx: Tx, userId: string): Promise<TagSummary[]> {
  return tx
    .select({ id: tag.id, name: tag.name, color: tag.color })
    .from(tag)
    .where(eq(tag.userId, userId))
    .orderBy(asc(tag.name))
}

export const listUserTags = cache(async function listUserTags(
  userId: string,
): Promise<TagSummary[]> {
  return withUser(userId, (tx) => selectUserTags(tx, userId))
})

export function selectCategories(
  tx: Tx,
  userId: string,
  kind?: "income" | "expense",
  includeArchived = false,
): Promise<Category[]> {
  const conditions = [eq(category.userId, userId)]
  if (kind) conditions.push(eq(category.kind, kind))
  if (!includeArchived) conditions.push(eq(category.archived, false))

  return tx
    .select(CATEGORY_COLS)
    .from(category)
    .where(and(...conditions))
    .orderBy(asc(category.name))
}

export const listCategories = cache(async function listCategories(
  userId: string,
  kind?: "income" | "expense",
  includeArchived = false,
): Promise<Category[]> {
  return withUser(userId, (tx) => selectCategories(tx, userId, kind, includeArchived))
})

export async function selectCategoryMovementCounts(
  tx: Tx,
  userId: string,
): Promise<Map<string, number>> {
  const rows = await tx
    .select({ categoryId: movement.categoryId, total: count() })
    .from(movement)
    .where(and(eq(movement.userId, userId), isNotNull(movement.categoryId)))
    .groupBy(movement.categoryId)
  return new Map(rows.map((r) => [r.categoryId!, r.total]))
}

export const countMovementsByCategory = cache(async function countMovementsByCategory(
  userId: string,
): Promise<Map<string, number>> {
  return withUser(userId, (tx) => selectCategoryMovementCounts(tx, userId))
})

export type MovementFilters = {
  kind?: "income" | "expense" | "exchange"
  categoryId?: string
  categoryIds?: string[]
  tagIds?: string[]
  cardId?: string
  currency?: "ARS" | "USD"
  from?: string
  to?: string
  dateField?: DateField
  minCents?: number
  maxCents?: number
  search?: string
}

function escapeLike(term: string): string {
  return term.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")
}

function movementConditions(userId: string, filters: MovementFilters) {
  const conditions = [eq(movement.userId, userId)]
  if (filters.kind) conditions.push(eq(movement.kind, filters.kind))

  const selectedCategories = [
    ...(filters.categoryId ? [filters.categoryId] : []),
    ...(filters.categoryIds ?? []),
  ]
  if (selectedCategories.length > 0) {
    const idsSql = sql.join(
      selectedCategories.map((id) => sql`${id}`),
      sql`, `,
    )
    // Subconsulta NO correlacionada: Postgres resuelve una vez el puñado de
    // ids (las elegidas y sus hijas) y cruza por `movement_category_idx`, en
    // vez de evaluar un EXISTS por cada movimiento.
    conditions.push(
      sql`${movement.categoryId} IN (
        SELECT c."id" FROM "category" c
        WHERE c."user_id" = ${userId}
          AND (c."id" IN (${idsSql}) OR c."parent_id" IN (${idsSql}))
      )`,
    )
  }

  if (filters.tagIds && filters.tagIds.length > 0) {
    // Lógica AND: el movimiento debe tener TODAS las etiquetas elegidas.
    for (const tagId of new Set(filters.tagIds)) {
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM "movement_tag" mt
          WHERE mt."movement_id" = ${movement.id}
            AND mt."user_id" = ${userId}
            AND mt."tag_id" = ${tagId}
        )`,
      )
    }
  }

  if (filters.cardId === CARD_FILTER_CASH) {
    conditions.push(isNull(movement.creditCardId))
  } else if (filters.cardId) {
    conditions.push(eq(movement.creditCardId, filters.cardId))
  }

  if (filters.currency) conditions.push(eq(movement.currency, filters.currency))
  if (filters.dateField === "paid" && (filters.from || filters.to)) {
    const paidBounds = [
      sql`i."movement_id" = ${movement.id}`,
      sql`i."user_id" = ${userId}`,
      sql`i."paid" = true`,
    ]
    if (filters.from) paidBounds.push(sql`i."paid_date" >= ${filters.from}`)
    if (filters.to) paidBounds.push(sql`i."paid_date" <= ${filters.to}`)
    conditions.push(
      sql`EXISTS (SELECT 1 FROM "installment" i WHERE ${sql.join(paidBounds, sql` AND `)})`,
    )
  } else {
    if (filters.from) conditions.push(gte(movement.date, filters.from))
    if (filters.to) conditions.push(lte(movement.date, filters.to))
  }
  if (filters.minCents !== undefined) conditions.push(gte(movement.amountCents, filters.minCents))
  if (filters.maxCents !== undefined) conditions.push(lte(movement.amountCents, filters.maxCents))

  if (filters.search) {
    const pattern = `%${escapeLike(filters.search)}%`
    const searchOr = [
      ilike(movement.description, pattern),
      // Busca también en el nombre de la categoría y de su padre. Igual que
      // el filtro por categoría: una subconsulta no correlacionada.
      sql`${movement.categoryId} IN (
        SELECT c."id" FROM "category" c
        LEFT JOIN "category" p ON p."id" = c."parent_id" AND p."user_id" = c."user_id"
        WHERE c."user_id" = ${userId}
          AND (c."name" ILIKE ${pattern} OR p."name" ILIKE ${pattern})
      )`,
    ]

    const cleanedAmount = filters.search.trim().replace(/^(?:US\$|\$)\s*/i, "")
    const amountCents = parseAmountToCents(cleanedAmount)
    if (amountCents !== null && amountCents >= 0) {
      searchOr.push(eq(movement.amountCents, amountCents))
    }

    conditions.push(or(...searchOr)!)
  }
  return conditions
}

function groupedMovementConditions(userId: string, filters: MovementFilters): SQL[] {
  const conditions: SQL[] = [eq(movement.userId, userId)]
  if (filters.kind) conditions.push(eq(movement.kind, filters.kind))

  const selectedCategories = [
    ...(filters.categoryId ? [filters.categoryId] : []),
    ...(filters.categoryIds ?? []),
  ]
  if (selectedCategories.length > 0) {
    const idsSql = sql.join(
      selectedCategories.map((id) => sql`${id}`),
      sql`, `,
    )
    conditions.push(
      sql`${movement.categoryId} IN (
        SELECT c."id" FROM "category" c
        WHERE c."user_id" = ${userId}
          AND (c."id" IN (${idsSql}) OR c."parent_id" IN (${idsSql}))
      )`,
    )
  }

  if (filters.tagIds && filters.tagIds.length > 0) {
    for (const tagId of new Set(filters.tagIds)) {
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM "movement_tag" mt
          WHERE mt."movement_id" = ${movement.id}
            AND mt."user_id" = ${userId}
            AND mt."tag_id" = ${tagId}
        )`,
      )
    }
  }

  if (filters.cardId === CARD_FILTER_CASH) {
    conditions.push(isNull(movement.creditCardId))
  } else if (filters.cardId) {
    conditions.push(eq(movement.creditCardId, filters.cardId))
  }

  if (filters.currency) conditions.push(eq(movement.currency, filters.currency))

  if (filters.from || filters.to) {
    if (filters.dateField === "date") {
      if (filters.from) conditions.push(gte(movement.date, filters.from))
      if (filters.to) conditions.push(lte(movement.date, filters.to))
    } else if (filters.dateField === "paid") {
      const paidBounds = [
        sql`i."movement_id" = ${movement.id}`,
        sql`i."user_id" = ${userId}`,
        sql`i."paid" = true`,
      ]
      if (filters.from) paidBounds.push(sql`i."paid_date" >= ${filters.from}`)
      if (filters.to) paidBounds.push(sql`i."paid_date" <= ${filters.to}`)
      conditions.push(
        sql`EXISTS (SELECT 1 FROM "installment" i WHERE ${sql.join(paidBounds, sql` AND `)})`,
      )
    } else {
      const effectiveBounds = [
        sql`i."movement_id" = ${movement.id}`,
        sql`i."user_id" = ${userId}`,
      ]
      if (filters.from) {
        effectiveBounds.push(sql`coalesce(i."paid_date", i."due_date") >= ${filters.from}`)
      }
      if (filters.to) {
        effectiveBounds.push(sql`coalesce(i."paid_date", i."due_date") <= ${filters.to}`)
      }
      conditions.push(
        sql`EXISTS (SELECT 1 FROM "installment" i WHERE ${sql.join(effectiveBounds, sql` AND `)})`,
      )
    }
  }

  if (filters.minCents !== undefined) conditions.push(gte(movement.amountCents, filters.minCents))
  if (filters.maxCents !== undefined) conditions.push(lte(movement.amountCents, filters.maxCents))

  if (filters.search) {
    const pattern = `%${escapeLike(filters.search)}%`
    const searchOr = [
      ilike(movement.description, pattern),
      sql`${movement.categoryId} IN (
        SELECT c."id" FROM "category" c
        LEFT JOIN "category" p ON p."id" = c."parent_id" AND p."user_id" = c."user_id"
        WHERE c."user_id" = ${userId}
          AND (c."name" ILIKE ${pattern} OR p."name" ILIKE ${pattern})
      )`,
    ]

    const cleanedAmount = filters.search.trim().replace(/^(?:US\$|\$)\s*/i, "")
    const amountCents = parseAmountToCents(cleanedAmount)
    if (amountCents !== null && amountCents >= 0) {
      searchOr.push(eq(movement.amountCents, amountCents))
      searchOr.push(
        sql`EXISTS (
          SELECT 1 FROM "installment" i
          WHERE i."movement_id" = ${movement.id}
            AND i."user_id" = ${userId}
            AND i."amount_cents" = ${amountCents}
        )`,
      )
    }

    conditions.push(or(...searchOr)!)
  }

  return conditions
}

/**
 * El orden de las dos listas. El `id` al final no lo pide ninguna pantalla: es
 * el desempate que hace determinista al LIMIT/OFFSET de `queryMovementsView`.
 * Sin él, dos movimientos del mismo día cargados en la misma transacción
 * comparten `(date, created_at)` y Postgres puede devolverlos en distinto orden
 * en cada consulta — o sea, la misma fila en dos páginas y otra en ninguna.
 */
const MOVEMENT_ORDER = [desc(movement.date), desc(movement.createdAt), desc(movement.id)]

/**
 * `ORDER BY` de la lista de cuotas según `sort` y `dir`. Siempre termina con
 * desempates determinísticos (`created_at`, `installment.number`, `installment.id`)
 * para que LIMIT/OFFSET nunca duplique ni saltee filas entre páginas.
 */
function installmentOrderBy(query: Pick<MovementQuery, "sort" | "dir">): SQL[] {
  const effectiveDateSql = sql`coalesce(${installment.paidDate}, ${installment.dueDate})`
  const tieBreak = [desc(movement.createdAt), asc(installment.number), asc(installment.id)]
  const dir = query.dir === "asc" ? sql`asc` : sql`desc`
  switch (query.sort) {
    case "effectiveDate":
      return query.dir === "asc"
        ? [sql`${effectiveDateSql} asc`, asc(movement.createdAt), asc(installment.number), asc(installment.id)]
        : [sql`${effectiveDateSql} desc`, ...tieBreak]
    case "date":
      return query.dir === "asc"
        ? [asc(movement.date), asc(movement.createdAt), asc(installment.number), asc(installment.id)]
        : [desc(movement.date), ...tieBreak]
    case "amount":
      return [sql`${installment.amountCents} ${dir}`, ...tieBreak]
    case "description":
      return [sql`lower(${movement.description}) ${dir}`, ...tieBreak]
    case "category":
      return [sql`lower(${category.name}) ${dir} nulls last`, ...tieBreak]
    case "due":
    default:
      return [
        sql`case when ${installment.paid} = false then ${installment.dueDate} else null end ${dir} nulls last`,
        sql`${effectiveDateSql} desc`,
        ...tieBreak,
      ]
  }
}

function installmentViewConditions(userId: string, filters: MovementFilters): SQL[] {
  const conditions: SQL[] = [eq(installment.userId, userId), eq(movement.userId, userId)]
  if (filters.kind) conditions.push(eq(movement.kind, filters.kind))

  const selectedCategories = [
    ...(filters.categoryId ? [filters.categoryId] : []),
    ...(filters.categoryIds ?? []),
  ]
  if (selectedCategories.length > 0) {
    const idsSql = sql.join(
      selectedCategories.map((id) => sql`${id}`),
      sql`, `,
    )
    conditions.push(
      sql`${movement.categoryId} IN (
        SELECT c."id" FROM "category" c
        WHERE c."user_id" = ${userId}
          AND (c."id" IN (${idsSql}) OR c."parent_id" IN (${idsSql}))
      )`,
    )
  }

  if (filters.tagIds && filters.tagIds.length > 0) {
    for (const tagId of new Set(filters.tagIds)) {
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM "movement_tag" mt
          WHERE mt."movement_id" = ${movement.id}
            AND mt."user_id" = ${userId}
            AND mt."tag_id" = ${tagId}
        )`,
      )
    }
  }

  if (filters.cardId === CARD_FILTER_CASH) {
    conditions.push(isNull(movement.creditCardId))
  } else if (filters.cardId) {
    conditions.push(eq(movement.creditCardId, filters.cardId))
  }

  if (filters.currency) conditions.push(eq(movement.currency, filters.currency))

  if (filters.from || filters.to) {
    if (filters.dateField === "paid") {
      conditions.push(eq(installment.paid, true))
      if (filters.from) conditions.push(gte(installment.paidDate, filters.from))
      if (filters.to) conditions.push(lte(installment.paidDate, filters.to))
    } else if (filters.dateField === "date") {
      if (filters.from) conditions.push(gte(movement.date, filters.from))
      if (filters.to) conditions.push(lte(movement.date, filters.to))
    } else {
      const effectiveDateSql = sql`coalesce(${installment.paidDate}, ${installment.dueDate})`
      if (filters.from) conditions.push(sql`${effectiveDateSql} >= ${filters.from}`)
      if (filters.to) conditions.push(sql`${effectiveDateSql} <= ${filters.to}`)
    }
  }

  if (filters.minCents !== undefined) conditions.push(gte(installment.amountCents, filters.minCents))
  if (filters.maxCents !== undefined) conditions.push(lte(installment.amountCents, filters.maxCents))

  if (filters.search) {
    const pattern = `%${escapeLike(filters.search)}%`
    const searchOr = [
      ilike(movement.description, pattern),
      sql`${movement.categoryId} IN (
        SELECT c."id" FROM "category" c
        LEFT JOIN "category" p ON p."id" = c."parent_id" AND p."user_id" = c."user_id"
        WHERE c."user_id" = ${userId}
          AND (c."name" ILIKE ${pattern} OR p."name" ILIKE ${pattern})
      )`,
    ]

    const cleanedAmount = filters.search.trim().replace(/^(?:US\$|\$)\s*/i, "")
    const amountCents = parseAmountToCents(cleanedAmount)
    if (amountCents !== null && amountCents >= 0) {
      searchOr.push(eq(installment.amountCents, amountCents))
      searchOr.push(eq(movement.amountCents, amountCents))
    }

    conditions.push(or(...searchOr)!)
  }

  return conditions
}

function installmentStatusCondition(
  status: MovementQuery["status"],
  today: IsoDate,
): SQL | undefined {
  if (status === "paid") return eq(installment.paid, true)
  if (status === "unpaid") return eq(installment.paid, false)
  if (status === "overdue") {
    return and(eq(installment.paid, false), sql`${installment.dueDate} < ${today}`)
  }
  if (status === "pending") {
    return and(eq(installment.paid, false), sql`${installment.dueDate} >= ${today}`)
  }
  return undefined
}

/** Le cuelga a cada movimiento sus cuotas (ordenadas por número) y sus etiquetas. */
async function attachDetails<
  M extends { id: string },
  I extends { movementId: string },
>(
  tx: Tx,
  userId: string,
  movements: M[],
  fetchInstallments: (movementIds: string[]) => Promise<I[]>,
): Promise<(M & { installments: I[]; tags: TagSummary[] })[]> {
  if (movements.length === 0) return []

  const movementIds = movements.map((m) => m.id)
  const [installments, tagRows] = await Promise.all([
    fetchInstallments(movementIds),
    tx
      .select({
        movementId: movementTag.movementId,
        id: tag.id,
        name: tag.name,
        color: tag.color,
      })
      .from(movementTag)
      .innerJoin(tag, and(eq(tag.id, movementTag.tagId), eq(tag.userId, movementTag.userId)))
      .where(
        and(
          eq(movementTag.userId, userId),
          inArray(movementTag.movementId, movementIds),
        ),
      )
      .orderBy(asc(tag.name)),
  ])

  const byMovement = new Map<string, I[]>()
  for (const row of installments) {
    const list = byMovement.get(row.movementId) ?? []
    list.push(row)
    byMovement.set(row.movementId, list)
  }

  const tagsByMovement = new Map<string, TagSummary[]>()
  for (const row of tagRows) {
    const list = tagsByMovement.get(row.movementId) ?? []
    list.push({ id: row.id, name: row.name, color: row.color })
    tagsByMovement.set(row.movementId, list)
  }

  return movements.map((m) => ({
    ...m,
    installments: byMovement.get(m.id) ?? [],
    tags: tagsByMovement.get(m.id) ?? [],
  }))
}

async function conCuotas(
  tx: Tx,
  userId: string,
  movements: Movement[],
): Promise<MovementWithInstallments[]> {
  return attachDetails(tx, userId, movements, async (movementIds) => {
    const rows = await tx
      .select({ installment, statementPeriod: cardStatement.period })
      .from(installment)
      .leftJoin(cardStatement, eq(installment.statementId, cardStatement.id))
      .where(
        and(
          eq(installment.userId, userId),
          inArray(installment.movementId, movementIds),
        ),
      )
      .orderBy(asc(installment.number))
    return rows.map(({ installment: row, statementPeriod }) => ({ ...row, statementPeriod }))
  })
}

async function conCuotasParaVista(
  tx: Tx,
  userId: string,
  movements: Omit<MovementListItem, "installments" | "tags">[],
): Promise<MovementListItem[]> {
  return attachDetails(tx, userId, movements, (movementIds) =>
    tx
      .select({ ...INSTALLMENT_LIST_COLS, statementPeriod: cardStatement.period })
      .from(installment)
      .leftJoin(cardStatement, eq(installment.statementId, cardStatement.id))
      .where(
        and(
          eq(installment.userId, userId),
          inArray(installment.movementId, movementIds),
        ),
      )
      .orderBy(asc(installment.number)),
  )
}

/** Los movimientos que pasan el filtro, con las cuotas colgadas. */
export async function listMovements(
  userId: string,
  filters: MovementFilters = {},
): Promise<MovementWithInstallments[]> {
  return withUser(userId, async (tx) => {
    const movements = await tx
      .select()
      .from(movement)
      .where(and(...movementConditions(userId, filters)))
      .orderBy(...MOVEMENT_ORDER)

    return conCuotas(tx, userId, movements)
  })
}

/** Carga un movimiento completo (con todas sus cuotas y etiquetas) para el modal de detalle / edición. */
export async function selectMovementDetail(
  tx: Tx,
  userId: string,
  movementId: string,
): Promise<MovementListItem | null> {
  const rows = await tx
    .select(MOVEMENT_LIST_COLS)
    .from(movement)
    .where(
      and(
        eq(movement.id, movementId),
        eq(movement.userId, userId),
        inArray(movement.kind, ["income", "expense"]),
      ),
    )
    .limit(1)
  if (rows.length === 0) return null
  const [item] = await conCuotasParaVista(tx, userId, rows)
  return item ?? null
}

export async function getMovementDetail(
  userId: string,
  movementId: string,
): Promise<MovementListItem | null> {
  return withUser(userId, (tx) => selectMovementDetail(tx, userId, movementId))
}

export type MovementGroupedListView = Page<MovementListItem> & {
  view: "movements"
  statusCounts: StatusCounts
  totals: FilterTotals
  summaryTotals: SummaryTotals
}

export type MovementInstallmentListView = Page<MovementInstallmentItem> & {
  view: "installments"
  statusCounts: StatusCounts
  totals: FilterTotals
  summaryTotals: SummaryTotals
}

export type MovementListView = MovementGroupedListView | MovementInstallmentListView

const ZERO_TOTALS: FilterTotals = {
  pending: { arsCents: 0, usdCents: 0 },
  overdue: { arsCents: 0, usdCents: 0 },
  paid: { arsCents: 0, usdCents: 0 },
}

const ZERO_SUMMARY_TOTALS: SummaryTotals = {
  income: { arsCents: 0, usdCents: 0 },
  expense: { arsCents: 0, usdCents: 0 },
}

type RawInstallmentViewRow = Omit<
  MovementInstallmentItem,
  "totalInstallments" | "paidInstallmentsCount" | "tags"
>

async function attachInstallmentRowMeta(
  tx: Tx,
  userId: string,
  rows: RawInstallmentViewRow[],
): Promise<MovementInstallmentItem[]> {
  if (rows.length === 0) return []
  const movementIds = [...new Set(rows.map((r) => r.movementId))]

  const [countsRows, tagRows] = await Promise.all([
    tx
      .select({
        movementId: installment.movementId,
        totalInstallments: sql<number>`count(*)::int`,
        paidInstallmentsCount: sql<number>`count(*) filter (where ${installment.paid} = true)::int`,
      })
      .from(installment)
      .where(and(eq(installment.userId, userId), inArray(installment.movementId, movementIds)))
      .groupBy(installment.movementId),
    tx
      .select({
        movementId: movementTag.movementId,
        id: tag.id,
        name: tag.name,
        color: tag.color,
      })
      .from(movementTag)
      .innerJoin(tag, and(eq(tag.id, movementTag.tagId), eq(tag.userId, movementTag.userId)))
      .where(and(eq(movementTag.userId, userId), inArray(movementTag.movementId, movementIds)))
      .orderBy(asc(tag.name)),
  ])

  const countsByMovement = new Map(
    countsRows.map((c) => [
      c.movementId,
      { total: c.totalInstallments, paid: c.paidInstallmentsCount },
    ]),
  )
  const tagsByMovement = new Map<string, TagSummary[]>()
  for (const row of tagRows) {
    const list = tagsByMovement.get(row.movementId) ?? []
    list.push({ id: row.id, name: row.name, color: row.color })
    tagsByMovement.set(row.movementId, list)
  }

  return rows.map((row) => {
    const meta = countsByMovement.get(row.movementId)
    return {
      ...row,
      totalInstallments: meta?.total ?? 1,
      paidInstallmentsCount: meta?.paid ?? (row.paid ? 1 : 0),
      tags: tagsByMovement.get(row.movementId) ?? [],
    }
  })
}

function movementOrderBy(
  query: Pick<MovementQuery, "sort" | "dir">,
  nextUnpaidDue: SQL,
  lastPaidDate: SQL,
): SQL[] {
  const tieBreak = [desc(movement.createdAt), desc(movement.id)]
  const dir = query.dir === "asc" ? sql`asc` : sql`desc`
  const effectiveExpr = sql`coalesce(${nextUnpaidDue}, ${lastPaidDate}, ${movement.date})`
  switch (query.sort) {
    case "date":
      return [sql`${movement.date} ${dir}`, ...tieBreak]
    case "effectiveDate":
      return [sql`${effectiveExpr} ${dir}`, ...tieBreak]
    case "amount":
      return [sql`${movement.amountCents} ${dir}`, ...tieBreak]
    case "description":
      return [sql`lower(${movement.description}) ${dir}`, ...tieBreak]
    case "category":
      return [sql`lower(${category.name}) ${dir} nulls last`, ...tieBreak]
    case "due":
    default:
      return [
        sql`${nextUnpaidDue} ${dir} nulls last`,
        sql`coalesce(${lastPaidDate}, ${movement.date}) desc`,
        ...tieBreak,
      ]
  }
}

/**
 * Vista agrupada (1 fila = 1 movimiento) para /movimientos. Calcula en SQL el
 * estado resumido por movimiento (overdue/pending/paid), los conteos de
 * pastillas antes del filtro de estado, los totales de `movement.amount_cents`,
 * el resumen ingresos/gastos sin restringir por tipo y el ordenamiento
 * determinístico. Para las filas de la página actual adjunta todas sus cuotas
 * (con `statementPeriod`) y etiquetas en la misma transacción.
 */
async function selectGroupedMovementsView(
  tx: Tx,
  userId: string,
  kind: MovementKindFilter,
  query: MovementQuery,
  today: IsoDate,
  {
    includeTotals = true,
    includeSummaryTotals = includeTotals,
  }: { includeTotals?: boolean; includeSummaryTotals?: boolean } = {},
): Promise<MovementGroupedListView> {
  const filterParams = movementFiltersFromQuery(query)
  const baseConditions = [
    ...groupedMovementConditions(userId, {
      ...(kind === "all" ? {} : { kind }),
      ...filterParams,
    }),
    ...(kind === "all" ? [inArray(movement.kind, ["income", "expense"])] : []),
  ]
  const baseWhere = and(...baseConditions)

  const instAgg = tx.$with("inst_agg").as(
    tx
      .select({
        movementId: sql<string>`${installment.movementId}`.as("agg_movement_id"),
        unpaidCount: sql<number>`count(*) filter (where ${installment.paid} = false)::int`.as(
          "agg_unpaid_count",
        ),
        overdueCount:
          sql<number>`count(*) filter (where ${installment.paid} = false and ${installment.dueDate} < ${today})::int`.as(
            "agg_overdue_count",
          ),
        nextUnpaidDue:
          sql<IsoDate | null>`min(${installment.dueDate}) filter (where ${installment.paid} = false)`.as(
            "agg_next_unpaid_due",
          ),
        lastPaidDate:
          sql<IsoDate | null>`max(coalesce(${installment.paidDate}, ${installment.dueDate})) filter (where ${installment.paid} = true)`.as(
            "agg_last_paid_date",
          ),
      })
      .from(installment)
      .where(eq(installment.userId, userId))
      .groupBy(installment.movementId),
  )

  const unpaidCountExpr = sql`coalesce(${instAgg.unpaidCount}, 0)`
  const overdueCountExpr = sql`coalesce(${instAgg.overdueCount}, 0)`
  const isOverdueExpr = sql`(${unpaidCountExpr} > 0 and ${overdueCountExpr} > 0)`
  const isPendingExpr = sql`(${unpaidCountExpr} > 0 and ${overdueCountExpr} = 0)`
  const isPaidExpr = sql`(${unpaidCountExpr} = 0)`
  const isUnpaidExpr = sql`(${unpaidCountExpr} > 0)`

  const statusFilter =
    query.status === "overdue"
      ? isOverdueExpr
      : query.status === "pending"
        ? isPendingExpr
        : query.status === "paid"
          ? isPaidExpr
          : query.status === "unpaid"
            ? isUnpaidExpr
            : undefined

  const summaryBaseConditions =
    kind === "all"
      ? baseConditions
      : [
          ...groupedMovementConditions(userId, filterParams),
          inArray(movement.kind, ["income", "expense"]),
        ]
  const summaryWhere = statusFilter
    ? and(...summaryBaseConditions, statusFilter)
    : and(...summaryBaseConditions)

  const countsPromise = tx
    .with(instAgg)
    .select({
      all: sql<number>`count(*)::int`,
      overdue: sql<number>`count(*) filter (where ${isOverdueExpr})::int`,
      pending: sql<number>`count(*) filter (where ${isPendingExpr})::int`,
      paid: sql<number>`count(*) filter (where ${isPaidExpr})::int`,
    })
    .from(movement)
    .leftJoin(instAgg, eq(instAgg.movementId, movement.id))
    .where(baseWhere)

  const summaryPromise = includeSummaryTotals
    ? tx
        .with(instAgg)
        .select({
          incomeArs: sql<string>`coalesce(sum(${movement.amountCents}) filter (where ${movement.kind} = 'income' and ${movement.currency} = 'ARS'), 0)`,
          incomeUsd: sql<string>`coalesce(sum(${movement.amountCents}) filter (where ${movement.kind} = 'income' and ${movement.currency} = 'USD'), 0)`,
          expenseArs: sql<string>`coalesce(sum(${movement.amountCents}) filter (where ${movement.kind} = 'expense' and ${movement.currency} = 'ARS'), 0)`,
          expenseUsd: sql<string>`coalesce(sum(${movement.amountCents}) filter (where ${movement.kind} = 'expense' and ${movement.currency} = 'USD'), 0)`,
        })
        .from(movement)
        .leftJoin(instAgg, eq(instAgg.movementId, movement.id))
        .where(summaryWhere)
    : Promise.resolve(null)

  const [[countsRow], summaryRows] = await Promise.all([countsPromise, summaryPromise])
  const summaryRow = summaryRows?.[0]
  const summaryTotals: SummaryTotals = includeSummaryTotals
    ? {
        income: {
          arsCents: Number(summaryRow?.incomeArs ?? 0),
          usdCents: Number(summaryRow?.incomeUsd ?? 0),
        },
        expense: {
          arsCents: Number(summaryRow?.expenseArs ?? 0),
          usdCents: Number(summaryRow?.expenseUsd ?? 0),
        },
      }
    : ZERO_SUMMARY_TOTALS

  const statusCounts: StatusCounts = {
    all: countsRow?.all ?? 0,
    overdue: countsRow?.overdue ?? 0,
    pending: countsRow?.pending ?? 0,
    paid: countsRow?.paid ?? 0,
  }

  const totalCount =
    query.status === "unpaid"
      ? statusCounts.pending + statusCounts.overdue
      : statusCounts[query.status]
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const current = Math.min(Math.max(1, query.page), totalPages)

  if (totalCount === 0) {
    return {
      view: "movements",
      items: [],
      page: current,
      totalPages,
      totalCount: 0,
      statusCounts,
      totals: ZERO_TOTALS,
      summaryTotals,
    }
  }

  const filteredWhere = statusFilter ? and(...baseConditions, statusFilter) : baseWhere

  const totalsPromise = includeTotals
    ? tx
        .with(instAgg)
        .select({
          pendingArs: sql<string>`coalesce(sum(${movement.amountCents}) filter (where ${movement.currency} = 'ARS' and ${isPendingExpr}), 0)`,
          pendingUsd: sql<string>`coalesce(sum(${movement.amountCents}) filter (where ${movement.currency} = 'USD' and ${isPendingExpr}), 0)`,
          overdueArs: sql<string>`coalesce(sum(${movement.amountCents}) filter (where ${movement.currency} = 'ARS' and ${isOverdueExpr}), 0)`,
          overdueUsd: sql<string>`coalesce(sum(${movement.amountCents}) filter (where ${movement.currency} = 'USD' and ${isOverdueExpr}), 0)`,
          paidArs: sql<string>`coalesce(sum(${movement.amountCents}) filter (where ${movement.currency} = 'ARS' and ${isPaidExpr}), 0)`,
          paidUsd: sql<string>`coalesce(sum(${movement.amountCents}) filter (where ${movement.currency} = 'USD' and ${isPaidExpr}), 0)`,
        })
        .from(movement)
        .leftJoin(instAgg, eq(instAgg.movementId, movement.id))
        .where(filteredWhere)
    : Promise.resolve(null)

  const orderBy = movementOrderBy(
    query,
    sql`${instAgg.nextUnpaidDue}`,
    sql`${instAgg.lastPaidDate}`,
  )

  let rowsQuery = tx
    .with(instAgg)
    .select(MOVEMENT_LIST_COLS)
    .from(movement)
    .leftJoin(instAgg, eq(instAgg.movementId, movement.id))
    .$dynamic()

  if (query.sort === "category") {
    rowsQuery = rowsQuery.leftJoin(
      category,
      and(eq(category.id, movement.categoryId), eq(category.userId, movement.userId)),
    )
  }

  const rowsPromise = rowsQuery
    .where(filteredWhere)
    .orderBy(...orderBy)
    .limit(PAGE_SIZE)
    .offset((current - 1) * PAGE_SIZE)

  const [totalsRows, rawRows] = await Promise.all([totalsPromise, rowsPromise])
  const totalsRow = totalsRows?.[0]
  const totals: FilterTotals = includeTotals
    ? {
        pending: {
          arsCents: Number(totalsRow?.pendingArs ?? 0),
          usdCents: Number(totalsRow?.pendingUsd ?? 0),
        },
        overdue: {
          arsCents: Number(totalsRow?.overdueArs ?? 0),
          usdCents: Number(totalsRow?.overdueUsd ?? 0),
        },
        paid: {
          arsCents: Number(totalsRow?.paidArs ?? 0),
          usdCents: Number(totalsRow?.paidUsd ?? 0),
        },
      }
    : ZERO_TOTALS

  const items = await conCuotasParaVista(tx, userId, rawRows)

  return {
    view: "movements",
    items,
    page: current,
    totalPages,
    totalCount,
    statusCounts,
    totals,
    summaryTotals,
  }
}

/**
 * Consulta compartida de /movimientos (y la carga incremental móvil):
 * despacha a la vista agrupada (1 fila = 1 movimiento) o a la vista por cuota
 * (`view === "installments"`) según `query.view`.
 */
export async function selectMovementsView(
  tx: Tx,
  userId: string,
  kind: MovementKindFilter,
  query: MovementQuery,
  today: IsoDate,
  options: { includeTotals?: boolean; includeSummaryTotals?: boolean } = {},
): Promise<MovementListView> {
  if (query.view === "installments") {
    return selectInstallmentsView(tx, userId, kind, query, today, options)
  }
  return selectGroupedMovementsView(tx, userId, kind, query, today, options)
}

async function selectInstallmentsView(
  tx: Tx,
  userId: string,
  kind: MovementKindFilter,
  query: MovementQuery,
  today: IsoDate,
  {
    includeTotals = true,
    includeSummaryTotals = includeTotals,
  }: { includeTotals?: boolean; includeSummaryTotals?: boolean } = {},
): Promise<MovementInstallmentListView> {
  const filterParams = movementFiltersFromQuery(query)
  const baseConditions = [
    ...installmentViewConditions(userId, {
      ...(kind === "all" ? {} : { kind }),
      ...filterParams,
    }),
    ...(kind === "all" ? [inArray(movement.kind, ["income", "expense"])] : []),
  ]
  const baseWhere = and(...baseConditions)

  const statusFilter = installmentStatusCondition(query.status, today)

  const summaryBaseConditions =
    kind === "all"
      ? baseConditions
      : [
          ...installmentViewConditions(userId, filterParams),
          inArray(movement.kind, ["income", "expense"]),
        ]
  const summaryWhere = statusFilter
    ? and(...summaryBaseConditions, statusFilter)
    : and(...summaryBaseConditions)

  const countsPromise = tx
    .select({
      all: sql<number>`count(*)::int`,
      overdue: sql<number>`count(*) filter (where ${installment.paid} = false and ${installment.dueDate} < ${today})::int`,
      pending: sql<number>`count(*) filter (where ${installment.paid} = false and ${installment.dueDate} >= ${today})::int`,
      paid: sql<number>`count(*) filter (where ${installment.paid} = true)::int`,
    })
    .from(installment)
    .innerJoin(
      movement,
      and(eq(movement.id, installment.movementId), eq(movement.userId, installment.userId)),
    )
    .where(baseWhere)

  const summaryPromise = includeSummaryTotals
    ? tx
        .select({
          incomeArs: sql<string>`coalesce(sum(${installment.amountCents}) filter (where ${movement.kind} = 'income' and ${movement.currency} = 'ARS'), 0)`,
          incomeUsd: sql<string>`coalesce(sum(${installment.amountCents}) filter (where ${movement.kind} = 'income' and ${movement.currency} = 'USD'), 0)`,
          expenseArs: sql<string>`coalesce(sum(${installment.amountCents}) filter (where ${movement.kind} = 'expense' and ${movement.currency} = 'ARS'), 0)`,
          expenseUsd: sql<string>`coalesce(sum(${installment.amountCents}) filter (where ${movement.kind} = 'expense' and ${movement.currency} = 'USD'), 0)`,
        })
        .from(installment)
        .innerJoin(
          movement,
          and(eq(movement.id, installment.movementId), eq(movement.userId, installment.userId)),
        )
        .where(summaryWhere)
    : Promise.resolve(null)

  const [[countsRow], summaryRows] = await Promise.all([countsPromise, summaryPromise])
  const summaryRow = summaryRows?.[0]
  const summaryTotals: SummaryTotals = includeSummaryTotals
    ? {
        income: {
          arsCents: Number(summaryRow?.incomeArs ?? 0),
          usdCents: Number(summaryRow?.incomeUsd ?? 0),
        },
        expense: {
          arsCents: Number(summaryRow?.expenseArs ?? 0),
          usdCents: Number(summaryRow?.expenseUsd ?? 0),
        },
      }
    : ZERO_SUMMARY_TOTALS

  const statusCounts: StatusCounts = {
    all: countsRow?.all ?? 0,
    overdue: countsRow?.overdue ?? 0,
    pending: countsRow?.pending ?? 0,
    paid: countsRow?.paid ?? 0,
  }

  const totalCount =
    query.status === "unpaid"
      ? statusCounts.pending + statusCounts.overdue
      : statusCounts[query.status]
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))
  const current = Math.min(Math.max(1, query.page), totalPages)

  if (totalCount === 0) {
    return {
      view: "installments",
      items: [],
      page: current,
      totalPages,
      totalCount: 0,
      statusCounts,
      totals: ZERO_TOTALS,
      summaryTotals,
    }
  }

  const filteredWhere = statusFilter ? and(...baseConditions, statusFilter) : baseWhere

  const totalsPromise = includeTotals
    ? tx
        .select({
          pendingArs: sql<string>`coalesce(sum(${installment.amountCents}) filter (where ${movement.currency} = 'ARS' and ${installment.paid} = false and ${installment.dueDate} >= ${today}), 0)`,
          pendingUsd: sql<string>`coalesce(sum(${installment.amountCents}) filter (where ${movement.currency} = 'USD' and ${installment.paid} = false and ${installment.dueDate} >= ${today}), 0)`,
          overdueArs: sql<string>`coalesce(sum(${installment.amountCents}) filter (where ${movement.currency} = 'ARS' and ${installment.paid} = false and ${installment.dueDate} < ${today}), 0)`,
          overdueUsd: sql<string>`coalesce(sum(${installment.amountCents}) filter (where ${movement.currency} = 'USD' and ${installment.paid} = false and ${installment.dueDate} < ${today}), 0)`,
          paidArs: sql<string>`coalesce(sum(${installment.amountCents}) filter (where ${movement.currency} = 'ARS' and ${installment.paid} = true), 0)`,
          paidUsd: sql<string>`coalesce(sum(${installment.amountCents}) filter (where ${movement.currency} = 'USD' and ${installment.paid} = true), 0)`,
        })
        .from(installment)
        .innerJoin(
          movement,
          and(eq(movement.id, installment.movementId), eq(movement.userId, installment.userId)),
        )
        .where(filteredWhere)
    : Promise.resolve(null)

  const orderBy = installmentOrderBy(query)

  let rowsQuery = tx
    .select({
      installmentId: installment.id,
      number: installment.number,
      amountCents: installment.amountCents,
      dueDate: installment.dueDate,
      paid: installment.paid,
      paidDate: installment.paidDate,
      statementId: installment.statementId,
      statementPeriod: cardStatement.period,
      movementId: movement.id,
      kind: movement.kind,
      description: movement.description,
      categoryId: movement.categoryId,
      date: movement.date,
      currency: movement.currency,
      movementAmountCents: movement.amountCents,
      creditCardId: movement.creditCardId,
    })
    .from(installment)
    .innerJoin(
      movement,
      and(eq(movement.id, installment.movementId), eq(movement.userId, installment.userId)),
    )
    .leftJoin(cardStatement, eq(installment.statementId, cardStatement.id))
    .$dynamic()

  if (query.sort === "category") {
    rowsQuery = rowsQuery.leftJoin(
      category,
      and(eq(category.id, movement.categoryId), eq(category.userId, movement.userId)),
    )
  }

  const rowsPromise = rowsQuery
    .where(filteredWhere)
    .orderBy(...orderBy)
    .limit(PAGE_SIZE)
    .offset((current - 1) * PAGE_SIZE)

  const [totalsRows, rawRows] = await Promise.all([totalsPromise, rowsPromise])
  const totalsRow = totalsRows?.[0]
  const totals: FilterTotals = includeTotals
    ? {
        pending: {
          arsCents: Number(totalsRow?.pendingArs ?? 0),
          usdCents: Number(totalsRow?.pendingUsd ?? 0),
        },
        overdue: {
          arsCents: Number(totalsRow?.overdueArs ?? 0),
          usdCents: Number(totalsRow?.overdueUsd ?? 0),
        },
        paid: {
          arsCents: Number(totalsRow?.paidArs ?? 0),
          usdCents: Number(totalsRow?.paidUsd ?? 0),
        },
      }
    : ZERO_TOTALS

  const items = await attachInstallmentRowMeta(tx, userId, rawRows)

  return {
    view: "installments",
    items,
    page: current,
    totalPages,
    totalCount,
    statusCounts,
    totals,
    summaryTotals,
  }
}

export async function queryMovementsView(
  userId: string,
  kind: MovementKindFilter,
  query: MovementQuery,
  today: IsoDate,
  options: { includeTotals?: boolean; includeSummaryTotals?: boolean } = {},
): Promise<MovementListView> {
  return withUser(userId, (tx) => selectMovementsView(tx, userId, kind, query, today, options))
}

/**
 * Las cuotas pagadas, ya leídas como lo percibido (`perceivedPayments`). Con
 * `from` sólo las pagadas desde esa fecha: el dashboard las quiere para los
 * gráficos y los totales del mes, no para el saldo (eso es `getBalances`).
 *
 * El piso no parte un resumen pagado en pesos: todas sus cuotas comparten la
 * fecha de pago del resumen (trigger `installment_matches_statement`).
 */
export async function selectPaidInstallments(
  tx: Tx,
  userId: string,
  { from }: { from?: IsoDate } = {},
) {
  const conditions = [eq(installment.userId, userId), eq(installment.paid, true)]
  if (from) conditions.push(gte(installment.paidDate, from))

  const rows = await tx
    .select({
      paidDate: installment.paidDate,
      amountCents: installment.amountCents,
      currency: movement.currency,
      kind: movement.kind,
      categoryId: movement.categoryId,
      statementId: installment.statementId,
      usdPaidArsCents: cardStatement.usdPaidArsCents,
    })
    .from(installment)
    .innerJoin(movement, eq(installment.movementId, movement.id))
    .leftJoin(cardStatement, eq(installment.statementId, cardStatement.id))
    .where(and(...conditions))

  return perceivedPayments(rows.map((r) => ({ ...r, paidDate: assertPaidDate(r.paidDate) })))
}

export async function listPaidInstallments(userId: string, options: { from?: IsoDate } = {}) {
  return withUser(userId, (tx) => selectPaidInstallments(tx, userId, options))
}

export type ReportPaidFilters = {
  from?: IsoDate
  to?: IsoDate
  categoryIds?: string[]
  tagIds?: string[]
  cardId?: string
  minCents?: number
  maxCents?: number
  search?: string
}

/**
 * Cuotas pagadas para el informe de Ingresos vs Gastos, acotadas por
 * `paid_date` más los filtros de la barra compartida. Pasa por
 * `perceivedPayments` igual que `listPaidInstallments`.
 */
export async function selectPaidInstallmentsForReport(
  tx: Tx,
  userId: string,
  filters: ReportPaidFilters = {},
) {
  const conditions = [
    eq(installment.userId, userId),
    eq(installment.paid, true),
    inArray(movement.kind, ["income", "expense"]),
    ...movementConditions(userId, {
      categoryIds: filters.categoryIds,
      tagIds: filters.tagIds,
      cardId: filters.cardId,
      minCents: filters.minCents,
      maxCents: filters.maxCents,
      search: filters.search,
    }),
  ]
  if (filters.from) conditions.push(gte(installment.paidDate, filters.from))
  if (filters.to) conditions.push(lte(installment.paidDate, filters.to))

  /*
   * El total en dólares de cada resumen pagado en pesos, calculado una vez
   * por resumen y no con una subconsulta por cada cuota. Hace falta entero
   * (sin los filtros del informe) para repartir los pesos en proporción.
   */
  const i2 = aliasedTable(installment, "i2")
  const m2 = aliasedTable(movement, "m2")
  const s2 = aliasedTable(cardStatement, "s2")
  const statementConditions = [
    eq(i2.userId, userId),
    eq(m2.currency, "USD"),
    isNotNull(s2.usdPaidArsCents),
  ]
  // Una cuota de un resumen comparte su fecha de pago: los resúmenes que
  // importan son los pagados dentro del mismo rango.
  if (filters.from) statementConditions.push(gte(s2.paidDate, filters.from))
  if (filters.to) statementConditions.push(lte(s2.paidDate, filters.to))
  const statementUsd = tx.$with("statement_usd").as(
    tx
      .select({
        // Nombres propios: drizzle referencia las columnas del CTE sin
        // calificar, y `statement_id` chocaría con la de `installment`.
        statementId: sql<string>`${i2.statementId}`.as("usd_statement_id"),
        usdCents: sql<string>`sum(${i2.amountCents})`.as("statement_usd_cents"),
      })
      .from(i2)
      .innerJoin(m2, eq(m2.id, i2.movementId))
      .innerJoin(s2, eq(s2.id, i2.statementId))
      .where(and(...statementConditions))
      .groupBy(i2.statementId),
  )

  const rows = await tx
    .with(statementUsd)
    .select({
      paidDate: installment.paidDate,
      amountCents: installment.amountCents,
      currency: movement.currency,
      kind: movement.kind,
      categoryId: movement.categoryId,
      statementId: installment.statementId,
      usdPaidArsCents: cardStatement.usdPaidArsCents,
      statementUsdCents: sql<string | null>`case when ${cardStatement.usdPaidArsCents} is null then null else coalesce(${statementUsd.usdCents}, 0) end`,
    })
    .from(installment)
    .innerJoin(movement, eq(installment.movementId, movement.id))
    .leftJoin(cardStatement, eq(installment.statementId, cardStatement.id))
    .leftJoin(statementUsd, eq(statementUsd.statementId, installment.statementId))
    .where(and(...conditions))

  return perceivedPayments(
    rows.map((r) => ({
      ...r,
      paidDate: assertPaidDate(r.paidDate),
      statementUsdCents: r.statementUsdCents === null ? null : Number(r.statementUsdCents),
    })),
  )
}

export async function listPaidInstallmentsForReport(
  userId: string,
  filters: ReportPaidFilters = {},
) {
  return withUser(userId, (tx) => selectPaidInstallmentsForReport(tx, userId, filters))
}

/** Todas las cuotas pendientes, para deudas, cobros y proyección. */
export function selectPendingInstallments(tx: Tx, userId: string) {
  return tx
    .select({
      id: installment.id,
      number: installment.number,
      dueDate: installment.dueDate,
      amountCents: installment.amountCents,
      movementId: movement.id,
      description: movement.description,
      currency: movement.currency,
      kind: movement.kind,
      // Para que el dashboard muestre un resumen de tarjeta como un solo
      // renglón y no cada cuota suelta (§1.4 del plan v2).
      statementId: installment.statementId,
      statementPeriod: cardStatement.period,
      cardId: creditCard.id,
      cardName: creditCard.name,
    })
    .from(installment)
    .innerJoin(movement, eq(installment.movementId, movement.id))
    .leftJoin(cardStatement, eq(installment.statementId, cardStatement.id))
    .leftJoin(creditCard, eq(cardStatement.cardId, creditCard.id))
    .where(and(eq(installment.userId, userId), eq(installment.paid, false)))
    .orderBy(asc(installment.dueDate))
}

export async function listPendingInstallments(userId: string) {
  return withUser(userId, (tx) => selectPendingInstallments(tx, userId))
}

/**
 * Cambios de divisa, para /cambios. Trae TODOS, sin piso de fecha. El saldo
 * no los necesita: lo calcula `getBalances` en la base.
 */
export async function listExchanges(userId: string): Promise<ExchangeRow[]> {
  return withUser(userId, (tx) =>
    tx
      .select({
        id: movement.id,
        date: movement.date,
        direction: movement.direction,
        rate: movement.rate,
        amountCents: movement.amountCents,
        description: movement.description,
      })
      .from(movement)
      .where(and(eq(movement.userId, userId), eq(movement.kind, "exchange")))
      .orderBy(asc(movement.date)),
  )
}

export type BalanceStart = {
  initialArsCents: number
  initialUsdCents: number
  initialDate: IsoDate
}

/**
 * El saldo en pesos y dólares a `asOf` (inclusive), sumado en la base en vez
 * de traer a Node todo el historial de cuotas pagadas y cambios. Es la misma
 * cuenta que `computeBalances(perceivedPayments(...))` — los tests de
 * `queries.db.test.ts` comparan las dos sobre los mismos datos:
 *
 * - Cada cuota pagada entre `initialDate` y `asOf`, con signo según el tipo.
 * - Lo percibido: las cuotas en dólares de un resumen pagado en pesos no
 *   restan dólares; el resumen resta sus `usd_paid_ars_cents` en pesos. Todas
 *   comparten la fecha de pago del resumen, así que el corte de fechas no lo
 *   parte, y son siempre egresos (sólo un egreso va con tarjeta).
 * - Cada cambio de divisa en la ventana, con la pata en pesos redondeada por
 *   cambio en doble precisión, igual que `convertToArs` (`Math.round`).
 */
export async function selectBalances(
  tx: Tx,
  userId: string,
  start: BalanceStart,
  asOf: IsoDate,
): Promise<{ arsCents: number; usdCents: number }> {
  const rows = await tx.execute<{ ars_cents: string | null; usd_cents: string | null }>(sql`
    with paid as (
      select
        m.currency,
        case when m.kind = 'income' then i.amount_cents else -i.amount_cents end as signed_cents,
        i.amount_cents,
        i.statement_id,
        s.usd_paid_ars_cents
      from ${installment} i
      join ${movement} m on m.id = i.movement_id and m.user_id = i.user_id
      left join ${cardStatement} s on s.id = i.statement_id and s.user_id = i.user_id
      where i.user_id = ${userId}
        and i.paid = true
        and i.paid_date >= ${start.initialDate}
        and i.paid_date <= ${asOf}
    ),
    paid_in_pesos as (
      select statement_id, max(usd_paid_ars_cents) as ars_cents
      from paid
      where currency = 'USD' and statement_id is not null and usd_paid_ars_cents is not null
      group by statement_id
      having sum(amount_cents) > 0
    ),
    fx as (
      select
        m.direction,
        m.amount_cents as usd_cents,
        floor(m.amount_cents::float8 * m.rate::float8 + 0.5)::bigint as ars_cents
      from ${movement} m
      where m.user_id = ${userId}
        and m.kind = 'exchange'
        and m.date >= ${start.initialDate}
        and m.date <= ${asOf}
    )
    select
      coalesce((select sum(signed_cents) from paid where currency = 'ARS'), 0)
        - coalesce((select sum(ars_cents) from paid_in_pesos), 0)
        + coalesce((select sum(case when direction = 'sell' then ars_cents else -ars_cents end) from fx), 0)
        as ars_cents,
      coalesce((
        select sum(signed_cents) from paid
        where currency = 'USD' and (statement_id is null or usd_paid_ars_cents is null)
      ), 0)
        + coalesce((select sum(case when direction = 'buy' then usd_cents else -usd_cents end) from fx), 0)
        as usd_cents
  `)
  const [row] = [...rows]
  return {
    arsCents: start.initialArsCents + Number(row?.ars_cents ?? 0),
    usdCents: start.initialUsdCents + Number(row?.usd_cents ?? 0),
  }
}

export async function getBalances(userId: string, start: BalanceStart, asOf: IsoDate) {
  return withUser(userId, (tx) => selectBalances(tx, userId, start, asOf))
}

/** El punto de partida del saldo, tal como lo guarda `user_settings`. */
export function balanceStart(settings: Settings): BalanceStart {
  return {
    initialArsCents: settings.initialBalanceArsCents,
    initialUsdCents: settings.initialBalanceUsdCents,
    initialDate: settings.initialBalanceDate,
  }
}
