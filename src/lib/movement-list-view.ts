import { formatDayLabel, formatMonthLabel, isValidIsoDate, monthKey, addDaysIso, type IsoDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { assertCurrency } from "@/lib/movement-asserts"
import { summarizeMovementStatus, type MovementStatus } from "@/lib/movement-status"

export type InstallmentLike = {
  amountCents: number
  dueDate: IsoDate
  paid: boolean
}

export type MovementForList = {
  id: string
  date: IsoDate
  amountCents: number
  currency: string
  createdAt?: Date | number | string
  installments: InstallmentLike[]
}

export type StatusCounts = {
  all: number
  overdue: number
  pending: number
  paid: number
}

export function summarizeMovementCounts(
  movements: readonly MovementForList[],
  today: IsoDate,
): StatusCounts {
  let overdue = 0
  let pending = 0
  let paid = 0

  for (const m of movements) {
    const { status } = summarizeMovementStatus(m.installments, today)
    if (status === "overdue") overdue++
    else if (status === "pending") pending++
    else paid++
  }

  return { all: movements.length, overdue, pending, paid }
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

export function summarizeMovementTotals(
  movements: readonly MovementForList[],
  today: IsoDate,
): FilterTotals {
  const totals: FilterTotals = {
    pending: { arsCents: 0, usdCents: 0 },
    overdue: { arsCents: 0, usdCents: 0 },
    paid: { arsCents: 0, usdCents: 0 },
  }

  for (const m of movements) {
    const currency = assertCurrency(m.currency)
    for (const i of m.installments) {
      const bucket: MovementStatus = i.paid
        ? "paid"
        : i.dueDate < today
          ? "overdue"
          : "pending"
      if (currency === "ARS") totals[bucket].arsCents += i.amountCents
      else totals[bucket].usdCents += i.amountCents
    }
  }

  return totals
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

export function earliestUnpaidDueDate(installments: readonly InstallmentLike[]): IsoDate | null {
  let min: IsoDate | null = null
  for (const i of installments) {
    if (!i.paid && (min === null || i.dueDate < min)) min = i.dueDate
  }
  return min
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

function createdAtMs(value?: Date | number | string): number {
  if (value === undefined) return 0
  if (value instanceof Date) return value.getTime()
  if (typeof value === "number") return value
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? 0 : parsed
}

function compareDateDesc(a: MovementForList, b: MovementForList): number {
  if (a.date !== b.date) return a.date > b.date ? -1 : 1
  const diffCreated = createdAtMs(b.createdAt) - createdAtMs(a.createdAt)
  if (diffCreated !== 0) return diffCreated
  return a.id > b.id ? -1 : a.id < b.id ? 1 : 0
}

export function sortMovements<T extends MovementForList & { description?: string }>(
  movements: readonly T[],
  sort: MovementSort,
): T[] {
  const copy = [...movements]
  if (sort === "date" || sort === "category") return copy.sort(compareDateDesc)
  if (sort === "description") {
    return copy.sort((a, b) => {
      const diff = (a.description ?? "").localeCompare(b.description ?? "", "es", {
        sensitivity: "base",
      })
      return diff !== 0 ? diff : compareDateDesc(a, b)
    })
  }
  if (sort === "amount") {
    return copy.sort((a, b) => {
      const diff = b.amountCents - a.amountCents
      return diff !== 0 ? diff : compareDateDesc(a, b)
    })
  }
  return copy.sort((a, b) => {
    const dueA = earliestUnpaidDueDate(a.installments)
    const dueB = earliestUnpaidDueDate(b.installments)
    if (dueA !== null && dueB !== null) {
      if (dueA !== dueB) return dueA < dueB ? -1 : 1
      return compareDateDesc(a, b)
    }
    if (dueA !== null) return -1
    if (dueB !== null) return 1
    return compareDateDesc(a, b)
  })
}

export type MovementGroupMode = "due" | "month" | "none"

export type MovementGroup<T> = {
  key: string
  label: string | null
  items: T[]
}

export function groupModeFor(
  kind: "income" | "expense",
  sort: MovementSort,
  dir: SortDir = naturalDir(sort),
): MovementGroupMode {
  if (sort === "due") return dir === "asc" ? "due" : "none"
  if (sort === "date") return "month"
  return "none"
}

export function groupMovements<T extends MovementForList>(
  movements: readonly T[],
  mode: MovementGroupMode,
  today: IsoDate,
  paidLabel = "Pagados",
): MovementGroup<T>[] {
  if (movements.length === 0) return []
  if (mode === "none") return [{ key: "all", label: null, items: [...movements] }]

  if (mode === "month") {
    const groups: MovementGroup<T>[] = []
    const byKey = new Map<string, MovementGroup<T>>()
    for (const m of movements) {
      const key = isValidIsoDate(m.date) ? monthKey(m.date) : "sin-fecha"
      let group = byKey.get(key)
      if (!group) {
        group = {
          key,
          label: key === "sin-fecha" ? "Sin fecha" : formatMonthLabel(key),
          items: [],
        }
        byKey.set(key, group)
        groups.push(group)
      }
      group.items.push(m)
    }
    return groups
  }

  const weekEnd = addDaysIso(today, 6)
  const currentMonth = monthKey(today)
  const buckets: Record<"overdue" | "week" | "month" | "later" | "paid", MovementGroup<T>> = {
    overdue: { key: "overdue", label: "Vencidos", items: [] },
    week: { key: "week", label: "Esta semana", items: [] },
    month: { key: "month", label: "Este mes", items: [] },
    later: { key: "later", label: "Más adelante", items: [] },
    paid: { key: "paid", label: paidLabel, items: [] },
  }

  for (const m of movements) {
    const due = earliestUnpaidDueDate(m.installments)
    if (due === null) {
      buckets.paid.items.push(m)
    } else if (due < today) {
      buckets.overdue.items.push(m)
    } else if (due <= weekEnd) {
      buckets.week.items.push(m)
    } else if (monthKey(due) === currentMonth) {
      buckets.month.items.push(m)
    } else {
      buckets.later.items.push(m)
    }
  }

  return Object.values(buckets).filter((g) => g.items.length > 0)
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
