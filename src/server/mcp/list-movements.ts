import "server-only"

import { and, desc, eq, gte, ilike, inArray, lte } from "drizzle-orm"
import { z } from "zod"

import { withUser } from "@/db/client"
import { category, creditCard, installment, movement } from "@/db/schema"
import { isValidIsoDate, type IsoDate } from "@/lib/dates"
import { centsToPlain } from "@/lib/mcp-resolve"
import { UNDO_WINDOW_HOURS } from "@/server/mcp/undo"

const isoDate = z.string().refine(isValidIsoDate, "Fecha inválida: usá AAAA-MM-DD.")

export const listMovementsInput = z.object({
  kind: z.enum(["expense", "income"]).optional().describe("Sólo egresos o sólo ingresos. Default: ambos."),
  search: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe("Texto que tiene que aparecer en la descripción (sin distinguir mayúsculas)."),
  from: isoDate.optional().describe("Fecha del movimiento desde (AAAA-MM-DD, inclusive)."),
  to: isoDate.optional().describe("Fecha del movimiento hasta (AAAA-MM-DD, inclusive)."),
  limit: z.number().int().min(1).max(50).default(20).describe("Cuántos devolver. Default 20."),
})

export type ListMovementsInput = z.output<typeof listMovementsInput>

export type ListedMovement = {
  id: string
  kind: "expense" | "income"
  date: IsoDate
  description: string
  amount: string
  currency: "ARS" | "USD"
  category: string | null
  payment: string
  installments: number
  paid: boolean
  /** Cuándo se cargó, hora de Argentina ("2026-11-30 14:05"). */
  loaded_at: string
  /** Si todavía se puede deshacer con undo_movements. */
  can_undo: boolean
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

/**
 * Los últimos ingresos y egresos cargados (los más nuevos primero, por
 * momento de carga), para que un agente pueda ver qué ya está, encontrar el
 * id de algo que hay que corregir aunque se haya cargado en otra
 * conversación, y no volver a cargar lo mismo.
 */
export async function listMovements(
  userId: string,
  input: ListMovementsInput,
  now = new Date(),
): Promise<{ movements: ListedMovement[] }> {
  const undoAfter = now.getTime() - UNDO_WINDOW_HOURS * 3600_000

  return withUser(userId, async (tx) => {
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
        createdAt: movement.createdAt,
      })
      .from(movement)
      .leftJoin(creditCard, and(eq(creditCard.id, movement.creditCardId), eq(creditCard.userId, userId)))
      .where(
        and(
          eq(movement.userId, userId),
          inArray(movement.kind, input.kind ? [input.kind] : ["expense", "income"]),
          input.search ? ilike(movement.description, `%${escapeLike(input.search)}%`) : undefined,
          input.from ? gte(movement.date, input.from) : undefined,
          input.to ? lte(movement.date, input.to) : undefined,
        ),
      )
      .orderBy(desc(movement.createdAt), desc(movement.id))
      .limit(input.limit)
    if (rows.length === 0) return { movements: [] }

    const ids = rows.map((r) => r.id)
    const [cats, cuotas] = await Promise.all([
      tx
        .select({ id: category.id, name: category.name, parentId: category.parentId })
        .from(category)
        .where(eq(category.userId, userId)),
      tx
        .select({ movementId: installment.movementId, paid: installment.paid })
        .from(installment)
        .where(and(eq(installment.userId, userId), inArray(installment.movementId, ids))),
    ])
    const catById = new Map(cats.map((c) => [c.id, c]))
    const path = (id: string | null) => {
      const c = id === null ? undefined : catById.get(id)
      if (!c) return null
      const parent = c.parentId === null ? undefined : catById.get(c.parentId)
      return parent ? `${parent.name} > ${c.name}` : c.name
    }

    return {
      movements: rows.map((r) => {
        const mine = cuotas.filter((c) => c.movementId === r.id)
        const paid = mine.length > 0 && mine.every((c) => c.paid)
        const paidOnCard = r.cardName !== null && mine.some((c) => c.paid)
        return {
          id: r.id,
          kind: r.kind as ListedMovement["kind"],
          date: r.date as IsoDate,
          description: r.description,
          amount: centsToPlain(r.amountCents),
          currency: r.currency as ListedMovement["currency"],
          category: path(r.categoryId),
          payment: r.cardName === null ? "efectivo/débito" : `tarjeta ${r.cardName}`,
          installments: mine.length,
          paid,
          loaded_at: AR_DATETIME.format(r.createdAt),
          can_undo: r.createdAt.getTime() >= undoAfter && !paidOnCard,
        }
      }),
    }
  })
}
