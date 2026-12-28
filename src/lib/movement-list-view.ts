import { formatDayLabel, type IsoDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { type MovementStatus } from "@/lib/movement-status"

export type InstallmentLike = {
  amountCents: number
  dueDate: IsoDate
  paid: boolean
}

export type StatusCounts = {
  all: number
  overdue: number
  pending: number
  paid: number
}

export type CurrencyBucket = {
  arsCents: number
  usdCents: number
}

export type SummaryTotals = {
  income: CurrencyBucket
  expense: CurrencyBucket
}

export type FilterTotals = {
  pending: CurrencyBucket
  overdue: CurrencyBucket
  paid: CurrencyBucket
}

export function sumFilterTotals(totals: FilterTotals): CurrencyBucket {
  return {
    arsCents: totals.pending.arsCents + totals.overdue.arsCents + totals.paid.arsCents,
    usdCents: totals.pending.usdCents + totals.overdue.usdCents + totals.paid.usdCents,
  }
}

export function formatCurrencyBucket(bucket: CurrencyBucket): string {
  if (bucket.arsCents === 0 && bucket.usdCents === 0) return formatMoney(0, "ARS")
  return [
    bucket.arsCents !== 0 ? formatMoney(bucket.arsCents, "ARS") : null,
    bucket.usdCents !== 0 ? formatMoney(bucket.usdCents, "USD") : null,
  ]
    .filter(Boolean)
    .join(" + ")
}

export type MovementSort =
  | "effectiveDate"
  | "due"
  | "date"
  | "description"
  | "category"
  | "amount"

export type SortDir = "asc" | "desc"

/**
 * Fecha efectiva (percibida/flujo) de una cuota: `paidDate` si está pagada,
 * `dueDate` si sigue pendiente o vencida.
 */
export function effectiveInstallmentDate(item: {
  paid: boolean
  paidDate: IsoDate | null
  dueDate: IsoDate
}): IsoDate {
  return item.paid && item.paidDate ? item.paidDate : item.dueDate
}

type MovementInstallmentSummaryInput = {
  number?: number
  paid: boolean
  paidDate: IsoDate | null
  dueDate: IsoDate
}

/**
 * Próxima cuota impaga de un movimiento (menor `dueDate`, desempatando por
 * `number`). Devuelve `null` si todas están pagadas.
 */
export function nextUnpaidInstallment<T extends MovementInstallmentSummaryInput>(
  installments: readonly T[],
): T | null {
  let best: T | null = null
  for (const inst of installments) {
    if (inst.paid) continue
    if (
      best === null ||
      inst.dueDate < best.dueDate ||
      (inst.dueDate === best.dueDate && (inst.number ?? 0) < (best.number ?? 0))
    ) {
      best = inst
    }
  }
  return best
}

/**
 * Última cuota pagada de un movimiento (mayor `paidDate ?? dueDate`,
 * desempatando por `number`). Devuelve `null` si ninguna está pagada.
 */
export function lastPaidInstallment<T extends MovementInstallmentSummaryInput>(
  installments: readonly T[],
): T | null {
  let best: T | null = null
  let bestDate = ""
  for (const inst of installments) {
    if (!inst.paid) continue
    const d = inst.paidDate ?? inst.dueDate
    if (
      best === null ||
      d > bestDate ||
      (d === bestDate && (inst.number ?? 0) > (best.number ?? 0))
    ) {
      best = inst
      bestDate = d
    }
  }
  return best
}

/**
 * Fecha efectiva de un movimiento agrupado: próxima cuota impaga si queda
 * alguna, si no el último pago, y si no la fecha de operación.
 */
export function effectiveMovementDate(item: {
  date: IsoDate
  installments: readonly MovementInstallmentSummaryInput[]
}): IsoDate {
  const nextUnpaid = nextUnpaidInstallment(item.installments)
  if (nextUnpaid) return nextUnpaid.dueDate
  const lastPaid = lastPaidInstallment(item.installments)
  if (lastPaid) return lastPaid.paidDate ?? lastPaid.dueDate
  return item.date
}

/** Estado puntual de una cuota individual respecto a `today`. */
export function installmentStatus(
  item: { paid: boolean; dueDate: IsoDate },
  today: IsoDate,
): MovementStatus {
  if (item.paid) return "paid"
  return item.dueDate < today ? "overdue" : "pending"
}

/**
 * Sentido "natural" de cada orden: el que aplica el primer click en el
 * encabezado y el que se asume cuando la URL no trae `dir`. Fechas e importes
 * van de mayor a menor; texto y vencimientos, de menor a mayor.
 */
export function naturalDir(sort: MovementSort): SortDir {
  return sort === "date" || sort === "effectiveDate" || sort === "amount" ? "desc" : "asc"
}

export type DayMovementGroup<T> = {
  key: IsoDate
  label: string
  arsCents: number
  usdCents: number
  hasArs: boolean
  hasUsd: boolean
  items: T[]
}

export type DayGroupItem = {
  date: IsoDate
  amountCents: number
  currency: string
  kind: string
}

/**
 * Agrupa los movimientos o cuotas por día (`Hoy`, `Ayer` o fecha) preservando
 * el orden en que llegan y acumulando el neto diario separado por moneda.
 */
export function groupMovementsByDay<T extends DayGroupItem>(
  movements: readonly T[],
  today: IsoDate,
  getDate: (item: T) => IsoDate = (m) => m.date,
): DayMovementGroup<T>[] {
  const groups: DayMovementGroup<T>[] = []
  const byDate = new Map<string, DayMovementGroup<T>>()

  for (const m of movements) {
    const key = getDate(m)
    let group = byDate.get(key)
    if (!group) {
      group = {
        key,
        label: formatDayLabel(key, today),
        arsCents: 0,
        usdCents: 0,
        hasArs: false,
        hasUsd: false,
        items: [],
      }
      byDate.set(key, group)
      groups.push(group)
    }
    group.items.push(m)
    const signed = m.kind === "income" ? m.amountCents : -m.amountCents
    if (m.currency === "USD") {
      group.usdCents += signed
      group.hasUsd = true
    } else {
      group.arsCents += signed
      group.hasArs = true
    }
  }

  return groups
}

export { pluralize } from "@/lib/utils"
