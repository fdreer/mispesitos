import "server-only"

import { and, eq, inArray, sql } from "drizzle-orm"
import { z } from "zod"

import { withUser, type Tx } from "@/db/client"
import { cardStatement, category, creditCard, movement } from "@/db/schema"
import { isCheckViolation } from "@/lib/db-errors"
import { diffDaysIso, isValidIsoDate, type IsoDate } from "@/lib/dates"
import { buildInstallments, installmentsSumMatches, MAX_INSTALLMENTS } from "@/lib/installments"
import { logDbError } from "@/lib/log-db-error"
import {
  amountToCents,
  categoryFromHistory,
  centsToPlain,
  leafCategoryPaths,
  resolveCard,
  resolveCategory,
} from "@/lib/mcp-resolve"
import { normalizeSearch } from "@/lib/category-tree"
import { movementTagsSchema } from "@/lib/schemas"
import { queryDescriptionSuggestions } from "@/server/card-queries"
import { CATEGORIA_NO_HOJA, insertMovement, RESUMEN_CAMBIO } from "@/server/movement-writes"

export const MAX_BATCH = 50

/** Más allá de esto la fecha se guarda, pero vuelve con un aviso: suele ser un año o un mes mal calculado. */
const FAR_PAST_DAYS = 60
const FAR_FUTURE_DAYS = 31

const isoDate = z.string().refine(isValidIsoDate, "Fecha inválida: usá AAAA-MM-DD.")

export const movementItemSchema = z.object({
  kind: z.enum(["expense", "income"]).describe("expense = egreso (gasto); income = ingreso."),
  description: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .describe(
      "Resumen corto de EN QUÉ consistió (2 a 5 palabras, con mayúscula inicial, sin importe, fecha ni medio de pago): \"Almuerzo con amigos\", \"Supermercado Coto\", \"Sueldo noviembre\". Si la persona nombra el comercio, usalo.",
    ),
  amount: z
    .union([z.number(), z.string()])
    .describe(
      "Importe TOTAL como número en unidades de la moneda, no en centavos, hasta 2 decimales: 25000 o 15000.5. Con cuotas, el total de la compra.",
    ),
  currency: z.enum(["ARS", "USD"]).default("ARS").describe("Moneda. Default ARS."),
  date: isoDate
    .optional()
    .describe("Fecha del movimiento (AAAA-MM-DD, hora de Argentina). Default: hoy."),
  category: z
    .string()
    .optional()
    .describe(
      "Categoría elegida por vos (no le preguntes a la persona): ruta \"Padre > Hija\" de get_context. Si se omite, se usa la de la última vez que se cargó la misma descripción; si no hay historial, es un error.",
    ),
  card: z
    .string()
    .optional()
    .describe(
      "Sólo egresos: tarjeta de crédito (nombre o id), SÓLO si la persona la mencionó. Omitido = efectivo/débito/transferencia. Con tarjeta, los vencimientos los define el resumen en que cae cada cuota.",
    ),
  installments: z
    .number()
    .int()
    .min(1)
    .max(MAX_INSTALLMENTS)
    .default(1)
    .describe(
      "Cantidad de cuotas. El total se reparte en partes iguales (la última absorbe el redondeo). \"12 cuotas de 10000\" = installments 12 y amount 120000.",
    ),
  installment_amounts: z
    .array(z.union([z.number(), z.string()]))
    .min(2)
    .max(MAX_INSTALLMENTS)
    .optional()
    .describe(
      "Sólo si las cuotas NO son iguales (con interés, o la primera distinta): el importe de cada una, en orden. Tienen que sumar amount y ser tantas como installments.",
    ),
  first_due_date: isoDate
    .optional()
    .describe(
      "Sin tarjeta y con cuotas: vencimiento de la primera; las siguientes, un mes después cada una. Default: la fecha del movimiento.",
    ),
  paid: z
    .boolean()
    .optional()
    .describe(
      "Si la plata ya se movió. Default: true si es sin tarjeta, en 1 cuota y con fecha hasta hoy; si no, false (queda pendiente). Con tarjeta siempre false: se paga con el resumen.",
    ),
  tags: movementTagsSchema
    .optional()
    .describe(
      "Etiquetas opcionales (hasta 10, se normalizan a minúsculas; ej. [\"vacaciones\", \"reembolsable\"]). Reutilizá las de get_context cuando encajen.",
    ),
})

export const addMovementsInput = z.object({
  movements: z.array(movementItemSchema).min(1).max(MAX_BATCH),
  dry_run: z
    .boolean()
    .default(false)
    .describe("true: valida y muestra exactamente lo que se guardaría (cuotas, resúmenes), sin guardar nada."),
  allow_duplicates: z
    .boolean()
    .default(false)
    .describe(
      "Por defecto, un movimiento igual a uno ya cargado (mismo tipo, fecha, importe, moneda y descripción) se rechaza como posible duplicado. true para cargarlo igual.",
    ),
})

export type MovementItem = z.output<typeof movementItemSchema>
export type AddMovementsInput = z.output<typeof addMovementsInput>

type InstallmentOut = { n: number; amount: string; due: IsoDate; paid: boolean; statement?: string }

export type ItemResult = {
  i: number
  status: "saved" | "ok" | "error" | "duplicate"
  id?: string
  kind?: MovementItem["kind"]
  description?: string
  date?: IsoDate
  amount?: string
  currency?: MovementItem["currency"]
  category?: string
  /** De dónde salió la categoría cuando no vino exacta. */
  category_note?: string
  /** Se guardó, pero conviene que la persona lo vea (fecha lejana, repetido en el lote). */
  warnings?: string[]
  card?: string
  /** Cómo se pagó: "efectivo/débito" o "tarjeta <nombre>". Para que el agente lo diga al confirmar. */
  payment?: string
  paid?: boolean
  tags?: string[]
  installments?: InstallmentOut[]
  errors?: string[]
}

export type AddMovementsResult = {
  saved: boolean
  dry_run: boolean
  /** Cuántos se guardaron (o se guardarían, en dry_run). */
  count: number
  message: string
  results: ItemResult[]
}

type Prepared = {
  item: MovementItem
  result: ItemResult
  input?: Parameters<typeof insertMovement>[2]
}

/** Para deshacer la transacción entera (dry_run, o un ítem que falló en la base). */
class Rollback extends Error {
  constructor(readonly results: ItemResult[]) {
    super("rollback")
  }
}

/**
 * Carga un lote de ingresos y egresos con las mismas reglas que el formulario
 * (las de `insertMovement`). Todo o nada: si un ítem tiene un error, no se
 * guarda ninguno y la respuesta dice cuál y por qué, así el agente corrige y
 * reenvía el lote entero sin preguntarse qué quedó guardado.
 *
 * `dry_run` corre exactamente lo mismo y deshace la transacción al final: lo
 * que muestra (resúmenes de tarjeta, vencimientos) es lo que se guardaría.
 */
export async function addMovements(
  userId: string,
  input: AddMovementsInput,
  today: IsoDate,
  apiTokenId: string | null = null,
): Promise<AddMovementsResult> {
  let results: ItemResult[]
  try {
    results = await withUser(userId, async (tx) => {
      /*
       * Una carga por usuario a la vez. Sin esto, un agente que reintenta
       * mientras su primera llamada sigue en curso (timeout del cliente) corre
       * dos transacciones que no ven la inserción de la otra, y la detección
       * de duplicados deja pasar las dos. El lock es de la transacción: se
       * suelta solo al confirmar o deshacer.
       */
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`mcp.add_movements:${userId}`}, 0))`)
      const prepared = await prepare(tx, userId, input, today, apiTokenId)
      if (prepared.some((p) => p.result.status !== "ok")) throw new Rollback(prepared.map((p) => p.result))

      for (const p of prepared) {
        const saved = await insertMovement(tx, userId, p.input!, today)
        if (!saved.ok) {
          p.result.status = "error"
          p.result.errors = [
            saved.message,
            ...Object.values(saved.fieldErrors ?? {}).flat().filter((m) => m !== saved.message),
          ]
          continue
        }
        p.result.id = saved.id
        p.result.paid = saved.installments.every((c) => c.paid)
        p.result.installments = saved.installments.map((c) => ({
          n: c.number,
          amount: centsToPlain(c.amountCents),
          due: c.dueDate,
          paid: c.paid,
          ...(c.statementId ? { statement: c.statementId } : {}),
        }))
      }

      await labelStatements(tx, userId, prepared)
      const out = prepared.map((p) => compact(p.result))
      if (input.dry_run || out.some((r) => r.status === "error")) {
        // Sin `id`: esas filas se deshacen y un agente no tiene que poder referirse a ellas.
        throw new Rollback(out.map(({ id, ...rest }) => (void id, rest)))
      }
      for (const r of out) r.status = "saved"
      return out
    })
  } catch (error) {
    if (error instanceof Rollback) {
      const failed = error.results.filter((r) => r.status === "error" || r.status === "duplicate")
      if (failed.length === 0) {
        return {
          saved: false,
          dry_run: true,
          count: error.results.length,
          message: `Vista previa: se guardarían ${error.results.length} movimiento(s). Nada se guardó.`,
          results: error.results,
        }
      }
      return {
        saved: false,
        dry_run: input.dry_run,
        count: 0,
        message:
          `No se guardó nada: ${failed.length} de ${error.results.length} movimiento(s) con problemas. ` +
          "Corregilos y reenviá el lote completo.",
        results: error.results,
      }
    }
    logDbError("mcp.addMovements", error)
    const message = isCheckViolation(error, "movement_category_is_leaf")
      ? CATEGORIA_NO_HOJA
      : isCheckViolation(error, "installment_matches_statement")
        ? RESUMEN_CAMBIO
        : "No pudimos guardar los movimientos. Probá de nuevo."
    return { saved: false, dry_run: input.dry_run, count: 0, message, results: [] }
  }

  return {
    saved: true,
    dry_run: false,
    count: results.length,
    message: `Se guardaron ${results.length} movimiento(s).`,
    results,
  }
}

/** Resuelve nombres, aplica defaults y valida cada ítem, sin escribir nada. */
async function prepare(
  tx: Tx,
  userId: string,
  input: AddMovementsInput,
  today: IsoDate,
  apiTokenId: string | null,
): Promise<Prepared[]> {
  const kinds = [...new Set(input.movements.map((m) => m.kind))]
  const needsHistory = (kind: MovementItem["kind"]) =>
    input.movements.some((m) => m.kind === kind && !m.category)

  const [categories, cards, expenseHistory, incomeHistory] = await Promise.all([
    tx
      .select({
        id: category.id,
        name: category.name,
        kind: category.kind,
        parentId: category.parentId,
        archived: category.archived,
      })
      .from(category)
      .where(and(eq(category.userId, userId), inArray(category.kind, kinds))),
    input.movements.some((m) => m.card)
      ? tx
          .select({ id: creditCard.id, name: creditCard.name, archived: creditCard.archived })
          .from(creditCard)
          .where(eq(creditCard.userId, userId))
      : Promise.resolve([]),
    needsHistory("expense") ? queryDescriptionSuggestions(tx, userId, "expense") : Promise.resolve([]),
    needsHistory("income") ? queryDescriptionSuggestions(tx, userId, "income") : Promise.resolve([]),
  ])
  const leaves = {
    expense: leafCategoryPaths(categories, "expense"),
    income: leafCategoryPaths(categories, "income"),
  }
  const history = { expense: expenseHistory, income: incomeHistory }

  const prepared = input.movements.map((item, i): Prepared => {
    const errors: string[] = []
    const date = item.date ?? today
    const result: ItemResult = {
      i,
      status: "ok",
      kind: item.kind,
      description: item.description,
      date,
      currency: item.currency,
    }

    const amountCents = amountToCents(item.amount)
    if (amountCents === null) {
      errors.push(
        `Importe inválido: ${JSON.stringify(item.amount)}. Mandalo como número en unidades, mayor a cero y con hasta 2 decimales (25000, 15000.5).`,
      )
    }
    else result.amount = centsToPlain(amountCents)

    let categoryId: string | null = null
    if (item.category) {
      const cat = resolveCategory(categories, item.kind, item.category)
      if (!cat.ok) errors.push(cat.error)
      else {
        categoryId = cat.value.id
        result.category = cat.value.path
        if (cat.partial) result.category_note = `"${item.category}" interpretada como "${cat.value.path}".`
      }
    } else {
      const fromHistory = categoryFromHistory(history[item.kind], leaves[item.kind], item.description)
      if (fromHistory) {
        categoryId = fromHistory.id
        result.category = fromHistory.path
        result.category_note = "Tomada de la última vez que se cargó esta descripción."
      } else {
        errors.push(
          `Falta la categoría: "${item.description}" no tiene historial. Elegí una con get_context.`,
        )
      }
    }

    let cardId: string | null = null
    if (item.card) {
      if (item.kind !== "expense") errors.push("Sólo un egreso se puede pagar con tarjeta.")
      const card = resolveCard(cards, item.card)
      if (!card.ok) errors.push(card.error)
      else {
        cardId = card.value.id
        result.card = card.value.name
      }
    }

    const isCard = item.card !== undefined
    result.payment = isCard ? `tarjeta ${result.card ?? item.card}` : "efectivo/débito"
    const defaultPaid = !isCard && item.installments === 1 && date <= today
    const paid = item.paid ?? defaultPaid
    if (paid && isCard) errors.push("Una compra con tarjeta se paga con el resumen: no puede ir paid=true.")
    if (paid && item.installments > 1) {
      errors.push("Un movimiento ya pagado va en una sola cuota: sacá paid o installments.")
    }
    if (paid && date > today) errors.push(`Con fecha futura (${date}) no puede estar pagado.`)
    if (item.first_due_date && isCard) {
      errors.push("Con tarjeta, los vencimientos los define el resumen: sacá first_due_date.")
    }
    if (amountCents !== null && amountCents < item.installments) {
      errors.push("El importe es demasiado chico para esa cantidad de cuotas.")
    }

    let customAmounts: number[] | null = null
    if (item.installment_amounts) {
      const cents = item.installment_amounts.map(amountToCents)
      const bad = cents.findIndex((c) => c === null)
      if (item.installment_amounts.length !== item.installments) {
        errors.push(
          `Mandaste ${item.installment_amounts.length} importes de cuota pero installments es ${item.installments}: tienen que coincidir.`,
        )
      } else if (bad !== -1) {
        errors.push(
          `Importe de la cuota ${bad + 1} inválido: ${JSON.stringify(item.installment_amounts[bad])}. Número mayor a cero, hasta 2 decimales.`,
        )
      } else if (amountCents !== null && !installmentsSumMatches(amountCents, cents as number[])) {
        const sum = (cents as number[]).reduce((a, b) => a + b, 0)
        errors.push(
          `Las cuotas suman ${centsToPlain(sum)} y el importe total es ${centsToPlain(amountCents)}: tienen que coincidir (amount es el total con interés incluido).`,
        )
      } else customAmounts = cents as number[]
    }

    const warnings: string[] = []
    const days = diffDaysIso(date, today)
    if (days < -FAR_PAST_DAYS) warnings.push(`La fecha (${date}) es de hace ${-days} días: confirmásela a la persona.`)
    if (days > FAR_FUTURE_DAYS) warnings.push(`La fecha (${date}) es dentro de ${days} días: confirmásela a la persona.`)
    if (warnings.length > 0) result.warnings = warnings

    if (item.tags && item.tags.length > 0) result.tags = item.tags

    if (errors.length > 0) {
      result.status = "error"
      result.errors = errors
      return { item, result }
    }

    const plan = buildInstallments(amountCents!, item.installments, item.first_due_date ?? date).map((c, k) =>
      customAmounts ? { ...c, amountCents: customAmounts[k] } : c,
    )
    return {
      item,
      result,
      input: {
        kind: item.kind,
        description: item.description,
        categoryId: categoryId!,
        date,
        currency: item.currency,
        amountCents: amountCents!,
        installments: plan.map((c) => ({ amountCents: c.amountCents, dueDate: c.dueDate })),
        settled: paid,
        cardId,
        apiTokenId,
        ...(item.tags && item.tags.length > 0 ? { tags: item.tags } : {}),
      },
    }
  })

  warnRepeatedInBatch(prepared)
  if (!input.allow_duplicates) await markDuplicates(tx, userId, prepared)
  return prepared
}

const duplicateKey = (m: { kind: string; date: string; currency: string; amountCents: number; description: string }) =>
  [m.kind, m.date, m.currency, m.amountCents, normalizeSearch(m.description)].join("|")

/**
 * Dos ítems iguales en el mismo lote pueden ser dos cafés o el mismo pedido
 * repetido por el agente. No se frena (sería molesto en el caso legítimo),
 * pero vuelve con un aviso para que se lo confirme a la persona.
 */
function warnRepeatedInBatch(prepared: Prepared[]): void {
  const firstByKey = new Map<string, number>()
  for (const p of prepared) {
    if (!p.input) continue
    const key = duplicateKey(p.input)
    const first = firstByKey.get(key)
    if (first === undefined) firstByKey.set(key, p.result.i)
    else {
      p.result.warnings = [
        ...(p.result.warnings ?? []),
        `Es igual al ítem ${first} de este mismo lote: confirmá con la persona que son dos movimientos distintos.`,
      ]
    }
  }
}

/**
 * Marca como `duplicate` lo que ya está cargado igual: mismo tipo, fecha,
 * moneda, importe y descripción. Es la red contra el reintento de un agente
 * que no supo si su llamada anterior llegó. Una consulta para todo el lote.
 */
async function markDuplicates(tx: Tx, userId: string, prepared: Prepared[]): Promise<void> {
  const candidates = prepared.filter((p) => p.input)
  if (candidates.length === 0) return

  const existing = await tx
    .select({
      id: movement.id,
      kind: movement.kind,
      date: movement.date,
      currency: movement.currency,
      amountCents: movement.amountCents,
      description: movement.description,
    })
    .from(movement)
    .where(
      and(
        eq(movement.userId, userId),
        inArray(movement.date, [...new Set(candidates.map((p) => p.input!.date))]),
        inArray(movement.amountCents, [...new Set(candidates.map((p) => p.input!.amountCents))]),
      ),
    )

  const byKey = new Map(existing.map((m) => [duplicateKey(m), m.id]))

  for (const p of candidates) {
    const dup = byKey.get(duplicateKey(p.input!))
    if (!dup) continue
    p.result.status = "duplicate"
    p.result.errors = [
      `Ya existe un movimiento igual (id ${dup}). Si es otro distinto, reenviá con allow_duplicates: true.`,
    ]
  }
}

/** Cambia el id del resumen de cada cuota por su período ("2026-12"), que es lo que le sirve al agente. */
async function labelStatements(tx: Tx, userId: string, prepared: Prepared[]): Promise<void> {
  const ids = [
    ...new Set(
      prepared.flatMap((p) => p.result.installments?.map((c) => c.statement).filter((s) => s !== undefined) ?? []),
    ),
  ]
  if (ids.length === 0) return
  const rows = await tx
    .select({ id: cardStatement.id, period: cardStatement.period })
    .from(cardStatement)
    .where(and(eq(cardStatement.userId, userId), inArray(cardStatement.id, ids)))
  const period = new Map(rows.map((r) => [r.id, r.period]))
  for (const p of prepared) {
    for (const c of p.result.installments ?? []) {
      if (c.statement) c.statement = period.get(c.statement) ?? c.statement
    }
  }
}

/** Sin la lista de cuotas cuando es una sola, sin tarjeta y pagada: `paid` y `date` ya lo dicen todo. */
function compact(result: ItemResult): ItemResult {
  if (result.installments?.length === 1 && !result.card && result.paid) {
    const { installments, ...rest } = result
    void installments
    return rest
  }
  return result
}
