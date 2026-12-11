import "server-only"

import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, sql } from "drizzle-orm"
import { z } from "zod"

import { withUser } from "@/db/client"
import { cardStatement, category, creditCard, installment, movement, movementTag, tag } from "@/db/schema"
import { normalizeSearch } from "@/lib/category-tree"
import type { IsoDate } from "@/lib/dates"
import { centsToPlain, resolveCard } from "@/lib/mcp-resolve"
import { movementTagsSchema } from "@/lib/schemas"
import {
  McpToolError,
  buildCategoryPathMap,
  isoDate,
  resolveCategoryFilterIds,
  resolveTagFilterIds,
} from "@/server/mcp/helpers"
import { UNDO_WINDOW_HOURS } from "@/server/mcp/undo"
import { selectUserTags } from "@/server/queries"

export const listMovementsInput = z.object({
  kind: z.enum(["expense", "income"]).optional().describe("Sólo egresos o sólo ingresos. Default: ambos."),
  search: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe("Texto que tiene que aparecer en la descripción (sin distinguir mayúsculas)."),
  from: isoDate.optional().describe("Fecha desde (AAAA-MM-DD, inclusive)."),
  to: isoDate.optional().describe("Fecha hasta (AAAA-MM-DD, inclusive)."),
  date_field: z
    .enum(["date", "due", "paid"])
    .default("date")
    .describe("Qué fecha filtran from/to: date (compra/operación), due (vencimiento de cuota) o paid (fecha de pago). Default: date."),
  card: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe("Nombre o id de tarjeta, o 'cash' / 'efectivo' para movimientos sin tarjeta."),
  category: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe("Categoría padre o hija (ej. 'Comida' o 'Comida > Supermercado')."),
  tags: movementTagsSchema
    .optional()
    .describe("Filtrar por etiquetas (ej. [\"vacaciones\"]). Si se pasan varias, exige que el movimiento tenga todas."),
  currency: z.enum(["ARS", "USD"]).optional().describe("Filtrar por moneda (ARS o USD)."),
  status: z
    .enum(["paid", "pending", "all"])
    .default("all")
    .describe("Estado de pago: paid (todas sus cuotas pagadas), pending (alguna impaga), all. Default: all."),
  sort: z
    .enum(["created_at", "date", "amount"])
    .default("created_at")
    .describe("Orden descendente por: created_at (carga), date (fecha) o amount (importe). Default: created_at."),
  limit: z.number().int().min(1).max(50).default(20).describe("Cuántos devolver (1..50). Default 20."),
  offset: z.number().int().min(0).default(0).describe("Desplazamiento para paginar. Default 0."),
  include_installments: z
    .boolean()
    .default(false)
    .describe("Incluir el detalle de cada cuota (número, importe, vencimiento, estado y resumen). Default: false."),
})

export type ListMovementsInput = z.output<typeof listMovementsInput>

export const installmentDetailOutput = z.object({
  n: z.number(),
  amount: z.string(),
  due: z.string(),
  paid: z.boolean(),
  paid_date: z.string().nullable(),
  statement: z.string().nullable(),
})

export const listedMovementOutput = z.object({
  id: z.string(),
  kind: z.enum(["expense", "income"]),
  date: z.string(),
  description: z.string(),
  amount: z.string(),
  currency: z.enum(["ARS", "USD"]),
  category: z.string().nullable(),
  tags: z.array(z.string()),
  payment: z.string(),
  installments: z.number(),
  paid: z.boolean(),
  loaded_at: z.string(),
  can_undo: z.boolean(),
  installment_details: z.array(installmentDetailOutput).optional(),
})

export const listMovementsOutput = z.object({
  total_count: z.number(),
  has_more: z.boolean(),
  movements: z.array(listedMovementOutput),
})

export type InstallmentDetail = z.infer<typeof installmentDetailOutput>

export type ListedMovement = {
  id: string
  kind: "expense" | "income"
  date: IsoDate
  description: string
  amount: string
  currency: "ARS" | "USD"
  category: string | null
  tags: string[]
  payment: string
  installments: number
  paid: boolean
  /** Cuándo se cargó, hora de Argentina ("2026-11-30 14:05"). */
  loaded_at: string
  /** Si todavía se puede deshacer con undo_movements: lo cargó este mismo token hace menos de 24 h. */
  can_undo: boolean
  installment_details?: InstallmentDetail[]
}

export type ListMovementsResult = {
  total_count: number
  has_more: boolean
  movements: ListedMovement[]
}

const AR_DATETIME = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Argentina/Buenos_Aires",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
})

const escapeLike = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`)

const CASH_ALIASES = new Set(["cash", "efectivo", "debito", "efectivo/debito"])

/**
 * Los ingresos y egresos cargados con paginación y filtros por fecha (compra,
 * vencimiento o pago), tarjeta, categoría, moneda y estado, para consultar el
 * historial o encontrar un id a corregir.
 */
export async function listMovements(
  userId: string,
  input: ListMovementsInput,
  apiTokenId: string | null = null,
  now = new Date(),
): Promise<ListMovementsResult> {
  if (input.from && input.to && input.from > input.to) {
    throw new McpToolError("La fecha 'from' no puede ser posterior a 'to'.")
  }

  const undoAfter = now.getTime() - UNDO_WINDOW_HOURS * 3600_000

  return withUser(userId, async (tx) => {
    const [cats, cards, userTags] = await Promise.all([
      tx
        .select({
          id: category.id,
          name: category.name,
          kind: category.kind,
          parentId: category.parentId,
          archived: category.archived,
        })
        .from(category)
        .where(eq(category.userId, userId)),
      input.card !== undefined
        ? tx
            .select({ id: creditCard.id, name: creditCard.name, archived: creditCard.archived })
            .from(creditCard)
            .where(eq(creditCard.userId, userId))
        : Promise.resolve([]),
      input.tags && input.tags.length > 0 ? selectUserTags(tx, userId) : Promise.resolve([]),
    ])

    let categoryIds: string[] | undefined
    if (input.category !== undefined) {
      categoryIds = resolveCategoryFilterIds(cats, input.category, input.kind)
    }

    let tagIds: string[] | undefined
    if (input.tags && input.tags.length > 0) {
      tagIds = resolveTagFilterIds(userTags, input.tags)
    }

    let cardFilter: "cash" | string | undefined
    if (input.card !== undefined) {
      const normalizedCard = normalizeSearch(input.card)
      if (CASH_ALIASES.has(normalizedCard)) {
        cardFilter = "cash"
      } else {
        const resolved = resolveCard(cards, input.card)
        if (!resolved.ok) throw new McpToolError(resolved.error)
        cardFilter = resolved.value.id
      }
    }

    const conditions = [
      eq(movement.userId, userId),
      inArray(movement.kind, input.kind ? [input.kind] : ["expense", "income"]),
    ]

    if (input.search) {
      conditions.push(ilike(movement.description, `%${escapeLike(input.search)}%`))
    }
    if (categoryIds !== undefined) {
      conditions.push(inArray(movement.categoryId, categoryIds))
    }
    if (tagIds !== undefined) {
      for (const tagId of tagIds) {
        conditions.push(
          sql`EXISTS (SELECT 1 FROM "movement_tag" mt WHERE mt."movement_id" = ${movement.id} AND mt."user_id" = ${userId} AND mt."tag_id" = ${tagId})`,
        )
      }
    }
    if (cardFilter === "cash") {
      conditions.push(isNull(movement.creditCardId))
    } else if (cardFilter !== undefined) {
      conditions.push(eq(movement.creditCardId, cardFilter))
    }
    if (input.currency) {
      conditions.push(eq(movement.currency, input.currency))
    }

    if (input.date_field === "date") {
      if (input.from) conditions.push(gte(movement.date, input.from))
      if (input.to) conditions.push(lte(movement.date, input.to))
    } else if (input.from || input.to) {
      const bounds = [sql`i."movement_id" = ${movement.id}`, sql`i."user_id" = ${userId}`]
      if (input.date_field === "paid") {
        bounds.push(sql`i."paid" = true`)
        if (input.from) bounds.push(sql`i."paid_date" >= ${input.from}`)
        if (input.to) bounds.push(sql`i."paid_date" <= ${input.to}`)
      } else {
        if (input.from) bounds.push(sql`i."due_date" >= ${input.from}`)
        if (input.to) bounds.push(sql`i."due_date" <= ${input.to}`)
      }
      conditions.push(
        sql`EXISTS (SELECT 1 FROM "installment" i WHERE ${sql.join(bounds, sql` AND `)})`,
      )
    }

    if (input.status === "paid") {
      conditions.push(
        sql`NOT EXISTS (SELECT 1 FROM "installment" i WHERE i."movement_id" = ${movement.id} AND i."user_id" = ${userId} AND i."paid" = false)`,
      )
    } else if (input.status === "pending") {
      conditions.push(
        sql`EXISTS (SELECT 1 FROM "installment" i WHERE i."movement_id" = ${movement.id} AND i."user_id" = ${userId} AND i."paid" = false)`,
      )
    }

    const whereClause = and(...conditions)
    const orderBy =
      input.sort === "date"
        ? [desc(movement.date), desc(movement.createdAt), desc(movement.id)]
        : input.sort === "amount"
          ? [desc(movement.amountCents), desc(movement.date), desc(movement.id)]
          : [desc(movement.createdAt), desc(movement.id)]

    const rows = await tx
      .select({
        id: movement.id,
        kind: movement.kind,
        date: movement.date,
        description: movement.description,
        amountCents: movement.amountCents,
        currency: movement.currency,
        categoryId: movement.categoryId,
        cardName: creditCard.name,
        apiTokenId: movement.apiTokenId,
        createdAt: movement.createdAt,
        totalCount: sql<number>`count(*) OVER()::int`,
      })
      .from(movement)
      .leftJoin(creditCard, and(eq(creditCard.id, movement.creditCardId), eq(creditCard.userId, userId)))
      .where(whereClause)
      .orderBy(...orderBy)
      .offset(input.offset)
      .limit(input.limit)

    if (rows.length === 0) {
      if (input.offset === 0) {
        return { total_count: 0, has_more: false, movements: [] }
      }
      const [{ count }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(movement)
        .where(whereClause)
      return { total_count: count, has_more: false, movements: [] }
    }

    const totalCount = rows[0].totalCount
    const hasMore = input.offset + rows.length < totalCount
    const ids = rows.map((r) => r.id)

    const [cuotas, tagRows] = await Promise.all([
      tx
        .select({
          movementId: installment.movementId,
          number: installment.number,
          amountCents: installment.amountCents,
          dueDate: installment.dueDate,
          paid: installment.paid,
          paidDate: installment.paidDate,
          statementPeriod: cardStatement.period,
        })
        .from(installment)
        .leftJoin(cardStatement, eq(cardStatement.id, installment.statementId))
        .where(and(eq(installment.userId, userId), inArray(installment.movementId, ids)))
        .orderBy(asc(installment.number)),
      tx
        .select({
          movementId: movementTag.movementId,
          name: tag.name,
        })
        .from(movementTag)
        .innerJoin(tag, and(eq(tag.id, movementTag.tagId), eq(tag.userId, movementTag.userId)))
        .where(and(eq(movementTag.userId, userId), inArray(movementTag.movementId, ids)))
        .orderBy(asc(tag.name)),
    ])

    const cuotasByMovement = new Map<string, typeof cuotas>()
    for (const c of cuotas) {
      const list = cuotasByMovement.get(c.movementId) ?? []
      list.push(c)
      cuotasByMovement.set(c.movementId, list)
    }

    const tagsByMovement = new Map<string, string[]>()
    for (const row of tagRows) {
      const list = tagsByMovement.get(row.movementId) ?? []
      list.push(row.name)
      tagsByMovement.set(row.movementId, list)
    }

    const categoryPaths = buildCategoryPathMap(cats)

    return {
      total_count: totalCount,
      has_more: hasMore,
      movements: rows.map((r) => {
        const mine = cuotasByMovement.get(r.id) ?? []
        const paid = mine.length > 0 && mine.every((c) => c.paid)
        const paidOnCard = r.cardName !== null && mine.some((c) => c.paid)
        return {
          id: r.id,
          kind: r.kind as ListedMovement["kind"],
          date: r.date as IsoDate,
          description: r.description,
          amount: centsToPlain(r.amountCents),
          currency: r.currency as ListedMovement["currency"],
          category: r.categoryId === null ? null : (categoryPaths.get(r.categoryId) ?? null),
          tags: tagsByMovement.get(r.id) ?? [],
          payment: r.cardName === null ? "efectivo/débito" : `tarjeta ${r.cardName}`,
          installments: mine.length,
          paid,
          loaded_at: AR_DATETIME.format(r.createdAt),
          can_undo:
            apiTokenId !== null && r.apiTokenId === apiTokenId && r.createdAt.getTime() >= undoAfter && !paidOnCard,
          ...(input.include_installments
            ? {
                installment_details: mine.map((c) => ({
                  n: c.number,
                  amount: centsToPlain(c.amountCents),
                  due: c.dueDate,
                  paid: c.paid,
                  paid_date: c.paidDate,
                  statement: c.statementPeriod,
                })),
              }
            : {}),
        }
      }),
    }
  })
}
