import "server-only"

import { randomInt, randomUUID } from "node:crypto"
import { and, eq, exists, gte, inArray, isNotNull, not, sql } from "drizzle-orm"

import type { Tx } from "@/db/client"
import { category, installment, movement, movementTag, tag } from "@/db/schema"
import { CATEGORY_COLOR_KEYS } from "@/lib/category-color"
import type { IsoDate } from "@/lib/dates"
import { normalizeTagName } from "@/lib/schemas"
import { failure, success, type ActionResult } from "@/server/actions/result"
import { planCardInstallments } from "@/server/card-plan"

/*
 * El alta de un ingreso o egreso, sin nada de la Server Action: ni FormData,
 * ni sesión, ni revalidación. La usan `createMovement` (el formulario) y el
 * servidor MCP (`/api/mcp`), así las reglas viven en un solo lugar.
 */

export const CATEGORIA_NO_HOJA = "Esa categoría tiene subcategorías: elegí una de ellas."
export const CATEGORIA_ARCHIVADA = "Esa categoría está archivada."
export const SOLO_EGRESOS = "Sólo un egreso se puede pagar con tarjeta."
export const PAGADO_FUTURO =
  "Con fecha futura no puede estar pagado: desmarcá “Ya está pagado” o elegí una fecha hasta hoy."
export const RESUMEN_CAMBIO = "Un resumen de la tarjeta cambió mientras cargabas. Probá de nuevo."
export const TARJETA_PAGADA = "Una compra con tarjeta se paga con el resumen: no se carga como pagada."

type CategoryState = {
  /** Null si la categoría no existe (o es de otro usuario). */
  kind: string | null
  archived: boolean
  hasChildren: boolean
}

/**
 * Lo que las acciones necesitan saber de una categoría antes de usarla, en
 * una sola consulta: si está archivada, si tiene hijas (sólo se carga en
 * hojas) y de qué tipo es.
 */
export async function categoryState(
  tx: Tx,
  userId: string,
  categoryId: string,
): Promise<CategoryState> {
  const [row] = await tx
    .select({
      kind: category.kind,
      archived: category.archived,
      hasChildren: sql<boolean>`exists (
        select 1 from ${category} ch
        where ch."parent_id" = ${category.id} and ch."user_id" = ${userId}
      )`,
    })
    .from(category)
    .where(and(eq(category.id, categoryId), eq(category.userId, userId)))
    .limit(1)
  return row ?? { kind: null, archived: false, hasChildren: false }
}

export const categoryNotLeaf = () => failure(CATEGORIA_NO_HOJA, { categoryId: [CATEGORIA_NO_HOJA] })
export const categoryArchived = () =>
  failure(CATEGORIA_ARCHIVADA, { categoryId: [CATEGORIA_ARCHIVADA] })

export type NewMovementInput = {
  kind: "income" | "expense"
  description: string
  categoryId: string
  date: IsoDate
  currency: "ARS" | "USD"
  amountCents: number
  /** El plan de cuotas. Con `settled` se ignora y se guarda una sola, pagada. */
  installments: { amountCents: number; dueDate: IsoDate }[]
  /** "Ya está pagado": una sola cuota, pagada en la fecha del movimiento. */
  settled: boolean
  /** Null: efectivo, débito o transferencia. */
  cardId: string | null
  /** El token de API con el que lo cargó un agente (servidor MCP). Desde la app, se omite. */
  apiTokenId?: string | null
  /** Nombres de etiquetas opcionales (ingresos/egresos desde el formulario). */
  tags?: string[]
}

/**
 * Borra etiquetas del usuario que quedaron sin ningún movimiento asociado.
 */
export async function deleteOrphanTags(tx: Tx, userId: string): Promise<void> {
  await tx.delete(tag).where(
    and(
      eq(tag.userId, userId),
      not(
        exists(
          tx
            .select({ one: sql`1` })
            .from(movementTag)
            .where(and(eq(movementTag.tagId, tag.id), eq(movementTag.userId, userId))),
        ),
      ),
    ),
  )
}

/**
 * Sincroniza las etiquetas de un movimiento dentro de la transacción abierta:
 * normaliza y deduplica los nombres, crea al vuelo las etiquetas nuevas con
 * `ON CONFLICT DO NOTHING`, reemplaza las asociaciones en `movement_tag` y
 * limpia etiquetas huérfanas del usuario.
 */
export async function syncMovementTags(
  tx: Tx,
  userId: string,
  movementId: string,
  tagNames: readonly string[],
): Promise<void> {
  const normalized: string[] = []
  const seen = new Set<string>()
  for (const raw of tagNames) {
    const name = normalizeTagName(raw)
    if (!name || seen.has(name)) continue
    seen.add(name)
    normalized.push(name)
  }

  await tx
    .delete(movementTag)
    .where(and(eq(movementTag.movementId, movementId), eq(movementTag.userId, userId)))

  if (normalized.length > 0) {
    await tx
      .insert(tag)
      .values(
        normalized.map((name) => ({
          id: randomUUID(),
          userId,
          name,
          color: CATEGORY_COLOR_KEYS[randomInt(CATEGORY_COLOR_KEYS.length)],
        })),
      )
      .onConflictDoNothing({ target: [tag.userId, tag.name] })

    const tagRows = await tx
      .select({ id: tag.id })
      .from(tag)
      .where(and(eq(tag.userId, userId), inArray(tag.name, normalized)))

    if (tagRows.length > 0) {
      await tx
        .insert(movementTag)
        .values(tagRows.map((t) => ({ userId, movementId, tagId: t.id })))
    }
  }

  await deleteOrphanTags(tx, userId)
}

export type SavedInstallment = {
  number: number
  amountCents: number
  dueDate: IsoDate
  paid: boolean
  paidDate: IsoDate | null
  statementId: string | null
}

export type InsertMovementResult =
  | { ok: true; id: string; installments: SavedInstallment[] }
  | Extract<ActionResult, { ok: false }>

/**
 * Valida y guarda un movimiento con sus cuotas, adentro de una transacción
 * `withUser` ya abierta. Las validaciones de forma (importe positivo, suma de
 * cuotas, largo de la descripción) las hace quien llama, con `movementSchema`.
 *
 * `today` entra como parámetro para que la regla de "pagado a futuro" no
 * dependa del reloj de quien la prueba.
 */
export async function insertMovement(
  tx: Tx,
  userId: string,
  input: NewMovementInput,
  today: IsoDate,
): Promise<InsertMovementResult> {
  if (input.cardId !== null && input.kind !== "expense") return asFailure(failure(SOLO_EGRESOS))
  if (input.cardId !== null && input.settled) return asFailure(failure(TARJETA_PAGADA))
  // Misma regla que `resolvePaidDate`: la plata no puede haberse movido en un
  // día que todavía no llegó. Lo cargado a futuro queda pendiente.
  if (input.settled && input.date > today) {
    return asFailure(failure(PAGADO_FUTURO, { date: [PAGADO_FUTURO] }))
  }

  // A propósito NO se valida acá que la categoría exista ni que sea del tipo
  // del movimiento: eso lo hace cumplir la FK compuesta (user_id, kind,
  // category_id), y el error genérico que sale de ahí no revela si una
  // categoría ajena existe. Ver los tests "NO BORRAR NI RELAJAR" de
  // actions.db.test.ts.
  const cat = await categoryState(tx, userId, input.categoryId)
  if (cat.archived) return asFailure(categoryArchived())
  if (cat.hasChildren) return asFailure(categoryNotLeaf())

  const plan = input.settled
    ? [{ amountCents: input.amountCents, dueDate: input.date }]
    : input.installments

  const cardPlan =
    input.cardId === null
      ? null
      : await planCardInstallments(tx, userId, {
          cardId: input.cardId,
          purchaseDate: input.date,
          amounts: plan.map((c) => c.amountCents),
          previous: [],
          previousCardId: null,
          previousPurchaseDate: null,
        })
  if (cardPlan && !cardPlan.ok) return asFailure(cardPlan.result)

  const id = randomUUID()
  await tx.insert(movement).values({
    id,
    userId,
    kind: input.kind,
    description: input.description,
    categoryId: input.categoryId,
    date: input.date,
    currency: input.currency,
    amountCents: input.amountCents,
    rate: null,
    direction: null,
    creditCardId: input.cardId,
    apiTokenId: input.apiTokenId ?? null,
  })

  const rows: SavedInstallment[] = cardPlan
    ? cardPlan.rows.map((cuota, index) => ({
        number: index + 1,
        amountCents: cuota.amountCents,
        dueDate: cuota.dueDate,
        paid: cuota.paid,
        paidDate: cuota.paidDate,
        statementId: cuota.statementId,
      }))
    : plan.map((cuota, index) => ({
        number: index + 1,
        amountCents: cuota.amountCents,
        dueDate: cuota.dueDate,
        paid: input.settled,
        paidDate: input.settled ? cuota.dueDate : null,
        statementId: null,
      }))

  await tx
    .insert(installment)
    .values(rows.map((cuota) => ({ id: randomUUID(), movementId: id, userId, ...cuota })))

  if (input.tags && input.tags.length > 0) {
    await syncMovementTags(tx, userId, id, input.tags)
  }

  return { ok: true, id, installments: rows }
}

function asFailure(result: ActionResult): Extract<ActionResult, { ok: false }> {
  if (result.ok) throw new Error("Se esperaba un resultado fallido")
  return result
}

export const RESUMEN_PAGADO_BORRAR =
  "Tiene cuotas en un resumen de tarjeta ya pagado: desmarcalo antes de borrar la compra."

/**
 * Borra un movimiento (sus cuotas caen por ON DELETE CASCADE), adentro de una
 * transacción `withUser` ya abierta. La usan `deleteMovement` y el "deshacer"
 * del servidor MCP, que además pasa `createdAfter` para no poder borrar más
 * que lo que se cargó hace poco.
 */
export async function deleteMovementRow(
  tx: Tx,
  userId: string,
  id: string,
  options: { createdAfter?: Date; apiTokenId?: string } = {},
): Promise<ActionResult> {
  const byId = and(
    eq(movement.id, id),
    eq(movement.userId, userId),
    options.createdAfter ? gte(movement.createdAt, options.createdAfter) : undefined,
    options.apiTokenId ? eq(movement.apiTokenId, options.apiTokenId) : undefined,
  )
  /*
   * Una cuota de tarjeta pagada implica un resumen pagado (trigger
   * `installment_matches_statement`). Borrar la compra alteraría en
   * silencio el total de un resumen cerrado y ya pagado. Sólo se bloquea
   * eso: en efectivo/débito borrar un movimiento pagado está permitido.
   *
   * La regla va adentro del DELETE: en el caso común es una sola
   * sentencia. Las cuotas caen solas por el ON DELETE CASCADE.
   */
  const paidOnCard = and(
    isNotNull(movement.creditCardId),
    exists(
      tx
        .select({ one: sql`1` })
        .from(installment)
        .where(
          and(
            eq(installment.movementId, movement.id),
            eq(installment.userId, userId),
            eq(installment.paid, true),
          ),
        ),
    ),
  )!
  const deleted = await tx
    .delete(movement)
    .where(and(byId, not(paidOnCard)))
    .returning({ id: movement.id })
  if (deleted.length > 0) {
    await deleteOrphanTags(tx, userId)
    return success()
  }

  // No borró nada: o no existe, o lo frenó la regla de arriba.
  const [blocked] = await tx.select({ id: movement.id }).from(movement).where(byId).limit(1)
  if (blocked) return failure(RESUMEN_PAGADO_BORRAR)
  return failure("Ese movimiento no existe.")
}
