import type { IsoDate } from "@/lib/dates"
import type { CashflowRow } from "@/lib/reports-cashflow"

export type CashflowChartInputRow = Pick<
  CashflowRow,
  "key" | "label" | "inflowsCents" | "outflowsCents" | "closingCents"
> & {
  from?: IsoDate
  to?: IsoDate
  initialCents?: number
  netCents?: number
}

export type CashflowChartPoint = {
  key: string
  label: string
  from?: IsoDate
  to?: IsoDate
  periodLabel: string
  shortLabel: string
  ingresos: number
  egresos: number
  saldo: number
  initialCents?: number
  inflowsCents: number
  outflowsCents: number
  closingCents: number
  netCents: number
}

export type BalanceDomain = [number, number]

export type TrailingZeroInflowRange = {
  count: number
  fromLabel: string
  toLabel: string
}

export type CashflowChartSeries = {
  points: CashflowChartPoint[]
  hasAnyInflows: boolean
  hasAnyOutflows: boolean
  hasAnyFlow: boolean
  goesNegative: boolean
  allNegative: boolean
  showsZeroLine: boolean
  balanceGradientOffset: number
  balanceDomain: BalanceDomain
  balanceTicks: number[]
  flowDomain: BalanceDomain
  flowTicks: number[]
  areaBaseValue: number
  minPoint: CashflowChartPoint | null
  maxPoint: CashflowChartPoint | null
  totalInflowsCents: number
  totalOutflowsCents: number
  totalNetCents: number
  trailingZeroInflowRange: TrailingZeroInflowRange | null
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
 * Etiqueta de período sin ambigüedad para tablas, inspector y tooltips:
 * - Mensual (`YYYY-MM`): "Dic '26", "Ene '27", "May '27"
 * - Semanal u otro: conserva `fallbackLabel`
 */
export function formatCashflowPeriodLabel(key: string, fallbackLabel: string): string {
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(key)
  if (monthMatch) {
    const idx = Number(monthMatch[2]) - 1
    const monthName = SHORT_MONTHS[idx]
    if (monthName) {
      return `${monthName} '${monthMatch[1].slice(2)}`
    }
  }
  return fallbackLabel
}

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

function niceStep125(rawStep: number): number {
  if (!Number.isFinite(rawStep) || rawStep <= 0) return 1
  const magnitude = 10 ** Math.floor(Math.log10(rawStep))
  const residual = rawStep / magnitude
  if (residual <= 1) return magnitude
  if (residual <= 2) return 2 * magnitude
  if (residual <= 5) return 5 * magnitude
  return 10 * magnitude
}

function nextNiceStep125(step: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(step))
  const normalized = Math.round(step / magnitude)
  if (normalized < 2) return 2 * magnitude
  if (normalized < 5) return 5 * magnitude
  return 10 * magnitude
}

function minDisplayStepFor(maxAbs: number): number {
  if (maxAbs >= 1_000_000) return 100_000
  if (maxAbs >= 1_000) return 100
  return 1
}

function cleanFloat(value: number): number {
  return Math.abs(value) < 1e-9 ? 0 : Math.round(value * 1e6) / 1e6
}

/**
 * Calcula el dominio `[min, max]` del eje Y de Saldo proyectado con pasos redondos (1-2-5):
 * - Incluye `referenceValue` ("Hoy") cuando se provee para asegurar que la línea sea visible.
 * - Si todos los valores son positivos y `min > max * 0.25`, aplica zoom automático con ~22% de padding
 *   (o ±15% si la serie es plana) y redondea los extremos a pasos `{1, 2, 5} × 10^n`.
 * - Si algún valor se acerca a `0` (`min <= max * 0.25`), cruza cero o todos son negativos,
 *   incluye `0` en el dominio y redondea los extremos con el mismo algoritmo 1-2-5.
 */
export function computeBalanceDomain(
  values: readonly number[],
  referenceValue?: number,
): BalanceDomain {
  if (values.length === 0) return [0, 1]

  const allValues =
    referenceValue !== undefined && Number.isFinite(referenceValue)
      ? [...values, referenceValue]
      : [...values]

  const minVal = Math.min(...allValues)
  const maxVal = Math.max(...allValues)

  if (minVal === 0 && maxVal === 0) return [0, 1]

  const shouldZoomPositive = minVal > 0 && minVal > maxVal * 0.25

  let rawMin: number
  let rawMax: number
  if (shouldZoomPositive) {
    const span = maxVal - minVal
    if (span === 0) {
      const pad = Math.abs(maxVal) * 0.15
      rawMin = Math.max(0, minVal - pad)
      rawMax = maxVal + pad
    } else {
      const pad = span * 0.22
      rawMin = Math.max(0, minVal - pad)
      rawMax = maxVal + pad
    }
  } else {
    const lo = Math.min(0, minVal)
    const hi = Math.max(0, maxVal)
    const span = hi - lo
    rawMin = lo < 0 ? lo - span * 0.12 : 0
    rawMax = hi > 0 ? hi + span * 0.12 : 0
  }

  const maxAbs = Math.max(Math.abs(rawMin), Math.abs(rawMax))
  const minStep = minDisplayStepFor(maxAbs)
  let step = niceStep125(Math.max((rawMax - rawMin) / 4, minStep))

  let domainMin = rawMin === 0 ? 0 : Math.floor(rawMin / step) * step
  let domainMax = rawMax === 0 ? 0 : Math.ceil(rawMax / step) * step

  if (shouldZoomPositive && domainMin < 0) {
    domainMin = 0
  }

  while (Math.round((domainMax - domainMin) / step) > 5) {
    step = nextNiceStep125(step)
    domainMin = rawMin === 0 ? 0 : Math.floor(rawMin / step) * step
    domainMax = rawMax === 0 ? 0 : Math.ceil(rawMax / step) * step
    if (shouldZoomPositive && domainMin < 0) {
      domainMin = 0
    }
  }

  return [cleanFloat(domainMin), cleanFloat(domainMax)]
}

/**
 * Calcula el dominio `[0, max]` del eje Y de Ingresos/Egresos con pasos redondos (1-2-5).
 */
export function computeFlowDomain(values: readonly number[]): BalanceDomain {
  if (values.length === 0) return [0, 1]
  const maxVal = Math.max(0, ...values)
  if (maxVal === 0) return [0, 1]

  const rawMax = maxVal * 1.15
  const minStep = minDisplayStepFor(rawMax)
  let step = niceStep125(Math.max(rawMax / 4, minStep))
  let domainMax = Math.ceil(rawMax / step) * step

  while (Math.round(domainMax / step) > 5) {
    step = nextNiceStep125(step)
    domainMax = Math.ceil(rawMax / step) * step
  }

  return [0, cleanFloat(domainMax)]
}

/**
 * Genera los ticks explícitos y uniformes para `<YAxis ticks={...} />` a partir de un dominio 1-2-5.
 */
export function computeNiceTicks(domain: BalanceDomain): number[] {
  const [min, max] = domain
  const range = max - min
  if (!Number.isFinite(range) || range <= 0) return [min]

  const maxAbs = Math.max(Math.abs(min), Math.abs(max))
  const minStep = minDisplayStepFor(maxAbs)

  let step = niceStep125(Math.max(range / 5, minStep))
  for (let guard = 0; guard < 12; guard++) {
    const count = range / step
    if (count <= 5.0001 && Math.abs(count - Math.round(count)) < 1e-4) {
      const intervals = Math.max(1, Math.round(count))
      return Array.from({ length: intervals + 1 }, (_, i) => cleanFloat(min + i * step))
    }
    step = nextNiceStep125(step)
  }

  // Fallback seguro: 4 intervalos uniformes
  const fallbackStep = range / 4
  return Array.from({ length: 5 }, (_, i) => cleanFloat(min + i * fallbackStep))
}

export function buildCashflowChartSeries(
  rows: readonly CashflowChartInputRow[],
  referenceBalanceCents?: number,
): CashflowChartSeries {
  let hasAnyInflows = false
  let hasAnyOutflows = false
  let goesNegative = false
  let totalInflowsCents = 0
  let totalOutflowsCents = 0
  let totalNetCents = 0
  let minPoint: CashflowChartPoint | null = null
  let maxPoint: CashflowChartPoint | null = null

  const points: CashflowChartPoint[] = rows.map((row) => {
    const netCents = row.netCents ?? row.inflowsCents - row.outflowsCents
    if (row.inflowsCents > 0) hasAnyInflows = true
    if (row.outflowsCents > 0) hasAnyOutflows = true
    if (row.closingCents < 0) goesNegative = true

    totalInflowsCents += row.inflowsCents
    totalOutflowsCents += row.outflowsCents
    totalNetCents += netCents

    const point: CashflowChartPoint = {
      key: row.key,
      label: row.label,
      from: row.from,
      to: row.to,
      periodLabel: formatCashflowPeriodLabel(row.key, row.label),
      shortLabel: formatCashflowShortTick(row.key, row.label),
      ingresos: row.inflowsCents / 100,
      egresos: row.outflowsCents / 100,
      saldo: row.closingCents / 100,
      initialCents: row.initialCents,
      inflowsCents: row.inflowsCents,
      outflowsCents: row.outflowsCents,
      closingCents: row.closingCents,
      netCents,
    }

    if (minPoint === null || point.closingCents < minPoint.closingCents) {
      minPoint = point
    }
    if (maxPoint === null || point.closingCents > maxPoint.closingCents) {
      maxPoint = point
    }

    return point
  })

  const balances = points.map((p) => p.saldo)
  const allNegative = goesNegative && points.every((p) => p.closingCents <= 0)
  const referenceValue =
    referenceBalanceCents !== undefined ? referenceBalanceCents / 100 : undefined

  const balanceDomain = computeBalanceDomain(balances, referenceValue)
  const balanceTicks = computeNiceTicks(balanceDomain)
  const flowValues = points.flatMap((p) => [p.ingresos, p.egresos])
  const flowDomain = computeFlowDomain(flowValues)
  const flowTicks = computeNiceTicks(flowDomain)
  const areaBaseValue = allNegative ? balanceDomain[1] : goesNegative ? 0 : balanceDomain[0]

  let trailingZeroInflowRange: TrailingZeroInflowRange | null = null
  if (hasAnyInflows) {
    let trailingCount = 0
    for (let i = points.length - 1; i >= 0; i--) {
      if (points[i]!.inflowsCents === 0) {
        trailingCount++
      } else {
        break
      }
    }
    if (trailingCount >= 2) {
      const fromPoint = points[points.length - trailingCount]!
      const toPoint = points[points.length - 1]!
      trailingZeroInflowRange = {
        count: trailingCount,
        fromLabel: fromPoint.shortLabel,
        toLabel: toPoint.shortLabel,
      }
    }
  }

  return {
    points,
    hasAnyInflows,
    hasAnyOutflows,
    hasAnyFlow: hasAnyInflows || hasAnyOutflows,
    goesNegative,
    allNegative,
    showsZeroLine: goesNegative,
    balanceGradientOffset: computeBalanceGradientOffset(balances),
    balanceDomain,
    balanceTicks,
    flowDomain,
    flowTicks,
    areaBaseValue,
    minPoint,
    maxPoint,
    totalInflowsCents,
    totalOutflowsCents,
    totalNetCents,
    trailingZeroInflowRange,
  }
}
