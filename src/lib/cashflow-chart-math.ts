import type { CashflowRow } from "@/lib/reports-cashflow"

export type CashflowChartInputRow = Pick<
  CashflowRow,
  "key" | "label" | "inflowsCents" | "outflowsCents" | "closingCents"
> & {
  initialCents?: number
  netCents?: number
}

export type CashflowChartPoint = {
  key: string
  label: string
  shortLabel: string
  saldo: number
  entradas: number
  salidasPos: number
  salidasNeg: number
  initialCents?: number
  inflowsCents: number
  outflowsCents: number
  closingCents: number
  netCents: number
}

export type AxisDomainBound = number | "auto"
export type AxisDomain = [AxisDomainBound, AxisDomainBound]

export type CashflowChartSeries = {
  points: CashflowChartPoint[]
  hasAnyInflows: boolean
  hasAnyOutflows: boolean
  hasAnyFlow: boolean
  goesNegative: boolean
  allNegative: boolean
  maxInflowCents: number
  maxOutflowCents: number
  maxFlowCents: number
  balanceGradientOffset: number
  balanceDomain: AxisDomain
}

const SHORT_MONTHS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const

/**
 * Etiqueta corta para el eje X y el riel táctil:
 * - Mensual (`YYYY-MM`): "Dic", "Ene '27", "Feb", …
 * - Semanal (`15/11 – 21/11`): "15/11" (fecha de inicio de semana)
 */
export function formatCashflowShortTick(key: string, fallbackLabel: string): string {
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(key)
  if (monthMatch) {
    const idx = Number(monthMatch[2]) - 1
    const monthName = SHORT_MONTHS[idx]
    if (monthName) {
      return idx === 0 ? `${monthName} '${monthMatch[1].slice(2)}` : monthName
    }
  }
  const rangeParts = fallbackLabel.split("–")
  if (rangeParts.length > 1) {
    return rangeParts[0].trim()
  }
  return fallbackLabel
}

/**
 * Calcula el offset `[0..1]` donde una serie cruza `y = 0` para un
 * `<linearGradient x1="0" y1="0" x2="0" y2="1">` en SVG:
 * - `1` si todos los valores son `>= 0` (100% teal).
 * - `0` si todos los valores son `<= 0` (100% coral).
 * - `max / (max - min)` cuando cruza cero.
 */
export function computeBalanceGradientOffset(values: readonly number[]): number {
  if (values.length === 0) return 1
  const max = Math.max(...values)
  const min = Math.min(...values)
  if (max <= 0 && min < 0) return 0
  if (min >= 0) return 1
  if (max === min) return max < 0 ? 0 : 1
  const offset = max / (max - min)
  return Math.min(1, Math.max(0, offset))
}

/**
 * Dominio honesto para el eje Y de Saldo proyectado:
 * - Anclado en `0` cuando todos los saldos son `>= 0` (el área refleja el colchón real).
 * - Abarca `0` en el borde superior cuando todos los saldos son `<= 0`.
 * - Automático en ambos extremos cuando cruza `0`.
 */
export function computeBalanceDomain(values: readonly number[]): AxisDomain {
  if (values.length === 0) return [0, 1]
  const min = Math.min(...values)
  const max = Math.max(...values)
  if (min === 0 && max === 0) return [0, 1]
  if (min >= 0) return [0, "auto"]
  if (max <= 0) return ["auto", 0]
  return ["auto", "auto"]
}

/**
 * Ancho porcentual `[0..100]` para las micro-barras de fondo en la tabla desktop.
 */
export function computeMicroBarPercent(cents: number, maxCents: number): number {
  if (cents <= 0 || maxCents <= 0) return 0
  return Math.min(100, Math.max(4, Math.round((cents / maxCents) * 100)))
}

export function buildCashflowChartSeries(
  rows: readonly CashflowChartInputRow[],
): CashflowChartSeries {
  let hasAnyInflows = false
  let hasAnyOutflows = false
  let goesNegative = false
  let maxInflowCents = 0
  let maxOutflowCents = 0

  const points: CashflowChartPoint[] = rows.map((row) => {
    if (row.inflowsCents > 0) hasAnyInflows = true
    if (row.outflowsCents > 0) hasAnyOutflows = true
    if (row.closingCents < 0) goesNegative = true
    if (row.inflowsCents > maxInflowCents) maxInflowCents = row.inflowsCents
    if (row.outflowsCents > maxOutflowCents) maxOutflowCents = row.outflowsCents

    return {
      key: row.key,
      label: row.label,
      shortLabel: formatCashflowShortTick(row.key, row.label),
      saldo: row.closingCents / 100,
      entradas: row.inflowsCents / 100,
      salidasPos: row.outflowsCents / 100,
      salidasNeg: -row.outflowsCents / 100,
      initialCents: row.initialCents,
      inflowsCents: row.inflowsCents,
      outflowsCents: row.outflowsCents,
      closingCents: row.closingCents,
      netCents: row.netCents ?? row.inflowsCents - row.outflowsCents,
    }
  })

  const balances = points.map((p) => p.saldo)
  const allNegative = goesNegative && points.every((p) => p.closingCents <= 0)

  return {
    points,
    hasAnyInflows,
    hasAnyOutflows,
    hasAnyFlow: hasAnyInflows || hasAnyOutflows,
    goesNegative,
    allNegative,
    maxInflowCents,
    maxOutflowCents,
    maxFlowCents: Math.max(maxInflowCents, maxOutflowCents),
    balanceGradientOffset: computeBalanceGradientOffset(balances),
    balanceDomain: computeBalanceDomain(balances),
  }
}
