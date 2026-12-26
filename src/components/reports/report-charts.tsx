"use client"

import { memo, useCallback, useId, useMemo, useSyncExternalStore } from "react"
import { useRouter } from "next/navigation"
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts"

import {
  AXIS_TICK,
  CORAL_RED,
  FOG,
  PAPER,
  PULSE_GREEN,
  SIGNAL_TEAL,
  TOOLTIP_FORMATTER_ARS_COMPACT as TOOLTIP_FORMATTER_ARS,
  TOOLTIP_FORMATTER_USD_COMPACT as TOOLTIP_FORMATTER_USD,
  toUnits,
} from "@/components/charts/chart-helpers"
import {
  ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import {
  buildCashflowChartSeries,
  type CashflowChartInputRow,
  type CashflowChartPoint,
} from "@/lib/cashflow-chart-math"
import {
  formatAxisPesos,
  formatAxisPesosCompact,
  formatMoney,
  type Currency,
} from "@/lib/money"
import type { CashflowGranularity } from "@/lib/report-query"
import { buildCashflowMovementsHref } from "@/lib/reports-cashflow"
import { cn } from "@/lib/utils"

const PNL_CONFIG = {
  Ingresos: { label: "Ingresos", color: PULSE_GREEN },
  Egresos: { label: "Egresos", color: CORAL_RED },
  Neto: { label: "Resultado neto", color: SIGNAL_TEAL },
} satisfies ChartConfig

const CASHFLOW_CONFIG = {
  ingresos: { label: "Ingresos", color: PULSE_GREEN },
  egresos: { label: "Egresos", color: CORAL_RED },
  saldo: { label: "Saldo acumulado", color: PAPER },
} satisfies ChartConfig

const PNL_LINE_DOT = { r: 3 }
const BALANCE_MARGIN = { left: 2, right: 2, top: 24, bottom: 4 }
const BAR_RADIUS: [number, number, number, number] = [4, 4, 0, 0]
const X_AXIS_PADDING = { left: 10, right: 10 }
const AREA_ACTIVE_DOT = { r: 5, strokeWidth: 2, stroke: "var(--card)" }
const COMPACT_QUERY = "(max-width: 639px)"
const COMPACT_SHORT_MONTHS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"] as const

function formatCompactMonthTick(label: string): string {
  // Convierte "Ene '27" -> "Ene" en pantallas angostas para evitar colisiones
  return label.replace(/\s+'\d{2}$/, "")
}

function getRailShortLabel(key: string, fallback: string): string {
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(key)
  if (monthMatch) {
    const idx = Number(monthMatch[2]) - 1
    if (COMPACT_SHORT_MONTHS[idx]) return COMPACT_SHORT_MONTHS[idx]
  }
  return formatCompactMonthTick(fallback)
}

const formatArsTooltip = (cents: number) =>
  formatMoney(cents, "ARS", cents % 100 === 0 ? 0 : 2)

const formatNegativeArsTooltip = (cents: number) =>
  cents > 0 ? `−${formatArsTooltip(cents)}` : formatArsTooltip(0)

function formatCompactPointLabel(pesos: number): string {
  if (pesos < 0) {
    return `-$ ${formatAxisPesosCompact(Math.abs(pesos))}`
  }
  return `$ ${formatAxisPesosCompact(pesos)}`
}

function subscribeCompactViewport(callback: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {}
  }
  const mq = window.matchMedia(COMPACT_QUERY)
  mq.addEventListener("change", callback)
  return () => mq.removeEventListener("change", callback)
}

function getCompactViewportSnapshot() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false
  }
  return window.matchMedia(COMPACT_QUERY).matches
}

function getCompactViewportServerSnapshot() {
  return false
}

function useIsCompactViewport() {
  return useSyncExternalStore(
    subscribeCompactViewport,
    getCompactViewportSnapshot,
    getCompactViewportServerSnapshot,
  )
}

function CashflowUnifiedTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: CashflowChartPoint }>
}) {
  if (!active || !payload || payload.length === 0) return null
  const point = payload[0]?.payload
  if (!point) return null

  return (
    <div className="border-border/60 bg-background grid min-w-[12.5rem] gap-1.5 rounded-lg border px-3 py-2.5 text-xs shadow-xl">
      <div className="font-semibold text-paper">{point.periodLabel}</div>
      <div className="grid gap-1 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-[2px] bg-pulse-green" aria-hidden />
            Ingresos
          </span>
          <span
            className={cn(
              "font-mono font-medium",
              point.inflowsCents > 0 ? "text-pulse-green" : "text-muted-foreground",
            )}
          >
            {formatArsTooltip(point.inflowsCents)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-[2px] bg-coral-red" aria-hidden />
            Egresos
          </span>
          <span
            className={cn(
              "font-mono font-medium",
              point.outflowsCents > 0 ? "text-coral-red" : "text-muted-foreground",
            )}
          >
            {formatNegativeArsTooltip(point.outflowsCents)}
          </span>
        </div>
        <div className="border-border/60 mt-0.5 flex items-center justify-between gap-4 border-t pt-1">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className={cn(
                "size-2 rounded-full",
                point.closingCents < 0 ? "bg-coral-red" : "bg-paper",
              )}
              aria-hidden
            />
            Saldo acumulado
          </span>
          <span
            className={cn(
              "font-mono font-semibold",
              point.closingCents < 0 ? "text-coral-red" : "text-paper",
            )}
          >
            {formatArsTooltip(point.closingCents)}
          </span>
        </div>
      </div>
    </div>
  )
}

function EmptyTooltipContent() {
  return null
}

export const PnlChart = memo(function PnlChart({
  data,
  currency,
}: {
  data: { month: string; label: string; incomeCents: number; expenseCents: number; netCents: number }[]
  currency: Currency
}) {
  const formatter = currency === "USD" ? TOOLTIP_FORMATTER_USD : TOOLTIP_FORMATTER_ARS
  const chartData = useMemo(
    () =>
      data.map((d) => ({
        label: d.label,
        Ingresos: toUnits(d.incomeCents),
        Egresos: toUnits(d.expenseCents),
        Neto: toUnits(d.netCents),
      })),
    [data],
  )

  return (
    <ChartContainer config={PNL_CONFIG} className="aspect-auto h-[260px] w-full">
      <ComposedChart data={chartData}>
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} tick={AXIS_TICK} />
        <YAxis
          width={80}
          tickLine={false}
          axisLine={false}
          tick={AXIS_TICK}
          tickFormatter={formatAxisPesos}
        />
        <ReferenceLine y={0} stroke="var(--border)" />
        <ChartTooltip content={<ChartTooltipContent formatter={formatter} />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="Ingresos" fill="var(--color-Ingresos)" radius={4} isAnimationActive={false} />
        <Bar dataKey="Egresos" fill="var(--color-Egresos)" radius={4} isAnimationActive={false} />
        <Line
          type="monotone"
          dataKey="Neto"
          stroke="var(--color-Neto)"
          strokeWidth={2}
          dot={PNL_LINE_DOT}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ChartContainer>
  )
})

export type CashflowChartProps = {
  rows: CashflowChartInputRow[]
  currentBalanceCents?: number
  granularity?: CashflowGranularity
  interactiveMode?: "inspector" | "tooltip"
  activeKey?: string | null
  pinnedKey?: string | null
  onHoverKey?: (key: string | null) => void
  onSelectKey?: (key: string) => void
  showMonthRail?: boolean
  height?: number
}

/**
 * Gráfico combinado de flujo de fondos:
 * - Barras agrupadas (eje Y izquierdo desde 0): Ingresos (`pulse-green`) y Egresos (`coral-red`).
 * - Línea con área suave (eje Y derecho con zoom automático 1-2-5): Saldo acumulado (`paper`,
 *   con split-gradient a `coral-red` y línea punteada en $ 0 si cruza a negativo).
 * - Línea de referencia punteada para "Hoy", etiquetas directas sobre los puntos (<= 6 períodos
 *   en desktop) y tooltip flotante unificado.
 */
export const CashflowChart = memo(function CashflowChart({
  rows,
  currentBalanceCents,
  interactiveMode = "tooltip",
  activeKey = null,
  pinnedKey = null,
  onHoverKey,
  onSelectKey,
  showMonthRail = false,
  height = 260,
}: CashflowChartProps) {
  const router = useRouter()
  const isCompact = useIsCompactViewport()
  const instanceId = useId()
  const cleanId = instanceId.replace(/[^\w-]/g, "")
  const strokeGradId = `saldo-stroke-${cleanId}`
  const fillGradId = `saldo-fill-${cleanId}`

  const series = useMemo(
    () => buildCashflowChartSeries(rows, currentBalanceCents),
    [rows, currentBalanceCents],
  )
  const shouldShowRail = showMonthRail && series.points.length > 0 && series.points.length <= 6
  const hideSvgXAxis = shouldShowRail && isCompact
  const showDirectLabels = !isCompact && series.points.length > 0 && series.points.length <= 6

  const sameAxisScale =
    series.flowDomain[0] === series.balanceDomain[0] &&
    series.flowDomain[1] === series.balanceDomain[1] &&
    series.flowTicks.length === series.balanceTicks.length &&
    series.flowTicks.every((t, i) => t === series.balanceTicks[i])
  const hideRightAxis = isCompact && sameAxisScale

  const leftYAxisWidth = isCompact ? 38 : 56
  const rightYAxisWidth = hideRightAxis ? 0 : isCompact ? 38 : 56
  const tickFontSize = 11
  const highlightActivePoint = interactiveMode === "inspector" || isCompact

  const flowTick = useMemo(
    () => ({ fill: FOG, fontSize: tickFontSize }),
    [tickFontSize],
  )
  const saldoTick = useMemo(
    () => ({ fill: series.allNegative ? CORAL_RED : PAPER, fontSize: tickFontSize }),
    [series.allNegative, tickFontSize],
  )
  const xAxisTick = useMemo(
    () => ({ fill: FOG, fontSize: tickFontSize }),
    [tickFontSize],
  )
  const xAxisTickFormatter = useCallback(
    (value: string) => (isCompact ? formatCompactMonthTick(value) : value),
    [isCompact],
  )
  const todayLabel = useMemo(
    () => ({
      value: "Hoy",
      position: "insideTopRight" as const,
      fill: FOG,
      fontSize: 10,
      offset: 4,
    }),
    [],
  )

  const activePoint = useMemo(
    () => (activeKey ? (series.points.find((p) => p.key === activeKey) ?? null) : null),
    [activeKey, series.points],
  )

  const resolveKeyFromEvent = useCallback(
    (state: { activeTooltipIndex?: number | string | null; activeLabel?: string | number }) => {
      const rawIdx = state.activeTooltipIndex
      if (typeof rawIdx === "number" && rawIdx >= 0 && rawIdx < series.points.length) {
        return series.points[rawIdx]?.key ?? null
      }
      if (typeof rawIdx === "string" && rawIdx !== "") {
        const parsed = Number(rawIdx)
        if (Number.isInteger(parsed) && parsed >= 0 && parsed < series.points.length) {
          return series.points[parsed]?.key ?? null
        }
      }
      if (state.activeLabel !== undefined) {
        const labelStr = String(state.activeLabel)
        return series.points.find((p) => p.shortLabel === labelStr)?.key ?? null
      }
      return null
    },
    [series.points],
  )

  const handleMouseMove = useCallback(
    (state: { activeTooltipIndex?: number | string | null; activeLabel?: string | number }) => {
      if (!onHoverKey) return
      const key = resolveKeyFromEvent(state)
      if (key) onHoverKey(key)
    },
    [onHoverKey, resolveKeyFromEvent],
  )

  const handleMouseLeave = useCallback(() => {
    onHoverKey?.(null)
  }, [onHoverKey])

  const handleBarClick = useCallback(
    (kind: "income" | "expense", barData: { payload?: CashflowChartPoint }) => {
      if (interactiveMode !== "tooltip") return
      const point = barData.payload
      if (!point?.from || !point.to) return
      const cents = kind === "income" ? point.inflowsCents : point.outflowsCents
      if (cents <= 0) return
      router.push(buildCashflowMovementsHref({ kind, from: point.from, to: point.to }))
    },
    [interactiveMode, router],
  )

  const handleIncomeBarClick = useCallback(
    (barData: { payload?: CashflowChartPoint }) => handleBarClick("income", barData),
    [handleBarClick],
  )

  const handleExpenseBarClick = useCallback(
    (barData: { payload?: CashflowChartPoint }) => handleBarClick("expense", barData),
    [handleBarClick],
  )

  const handleClick = useCallback(
    (state: { activeTooltipIndex?: number | string | null; activeLabel?: string | number }) => {
      if (!onSelectKey) return
      const key = resolveKeyFromEvent(state)
      if (key) onSelectKey(key)
    },
    [onSelectKey, resolveKeyFromEvent],
  )

  const renderBalanceDot = useCallback(
    (dotProps: { cx?: number; cy?: number; payload?: CashflowChartPoint; index?: number }) => {
      const { cx, cy, payload, index } = dotProps
      if (typeof cx !== "number" || typeof cy !== "number" || !payload) {
        return <g key={`dot-empty-${index ?? 0}`} />
      }
      const isSelected = highlightActivePoint && payload.key === activeKey
      const color = payload.closingCents < 0 ? CORAL_RED : PAPER
      const labelFill =
        payload.closingCents < 0 ? CORAL_RED : isSelected ? "var(--paper)" : "var(--foreground)"

      return (
        <g key={`dot-${payload.key}`}>
          {isSelected && (
            <circle cx={cx} cy={cy} r={8} fill={color} fillOpacity={0.2} />
          )}
          <circle
            cx={cx}
            cy={cy}
            r={isSelected ? 4.5 : 3.5}
            fill={color}
            stroke="var(--card)"
            strokeWidth={2}
          />
          {showDirectLabels && (
            <text
              x={cx}
              y={cy - 10}
              textAnchor="middle"
              fill={labelFill}
              fontSize={10}
              fontWeight={600}
              style={{ pointerEvents: "none" }}
            >
              {formatCompactPointLabel(payload.saldo)}
            </text>
          )}
        </g>
      )
    },
    [activeKey, highlightActivePoint, showDirectLabels],
  )

  const offsetPct = `${Math.round(series.balanceGradientOffset * 1000) / 10}%`

  return (
    <div className="space-y-1.5">
      <div>
        <div className="mb-1.5 flex flex-wrap items-center justify-start gap-x-3 gap-y-1 text-[11px] text-muted-foreground sm:justify-end sm:gap-x-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-pulse-green" aria-hidden />
            Ingresos
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[2px] bg-coral-red" aria-hidden />
            Egresos
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="relative inline-flex w-4 items-center justify-center" aria-hidden>
              <span className="h-[2px] w-full rounded-full bg-paper" />
              <span className="absolute size-2 rounded-full border-[1.5px] border-card bg-paper" />
            </span>
            Saldo acumulado
          </span>
          {currentBalanceCents !== undefined && (
            <span className="hidden items-center gap-1.5 sm:inline-flex">
              <span
                className="inline-block w-3 border-t border-dashed border-muted-foreground/70"
                aria-hidden
              />
              Hoy
            </span>
          )}
        </div>
        <ChartContainer
          config={CASHFLOW_CONFIG}
          className="aspect-auto w-full"
          style={{ height: hideSvgXAxis ? Math.max(180, height - 20) : height }}
        >
          <ComposedChart
            data={series.points}
            margin={isCompact ? { left: 0, right: hideRightAxis ? 8 : 0, top: 18, bottom: 4 } : BALANCE_MARGIN}
            barGap={isCompact ? 2 : 3}
            barCategoryGap={isCompact ? "18%" : "22%"}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={handleClick}
          >
            <defs>
              <linearGradient id={strokeGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset={offsetPct} stopColor={PAPER} />
                <stop offset={offsetPct} stopColor={CORAL_RED} />
              </linearGradient>
              <linearGradient id={fillGradId} x1="0" y1="0" x2="0" y2="1">
                {series.allNegative ? (
                  <>
                    <stop offset="0%" stopColor={CORAL_RED} stopOpacity={0.04} />
                    <stop offset="100%" stopColor={CORAL_RED} stopOpacity={0.18} />
                  </>
                ) : series.goesNegative ? (
                  <>
                    <stop offset="0%" stopColor={PAPER} stopOpacity={0.12} />
                    <stop offset={offsetPct} stopColor={PAPER} stopOpacity={0.02} />
                    <stop offset={offsetPct} stopColor={CORAL_RED} stopOpacity={0.06} />
                    <stop offset="100%" stopColor={CORAL_RED} stopOpacity={0.2} />
                  </>
                ) : (
                  <>
                    <stop offset="0%" stopColor={PAPER} stopOpacity={0.12} />
                    <stop offset="100%" stopColor={PAPER} stopOpacity={0.01} />
                  </>
                )}
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
            <XAxis
              dataKey="shortLabel"
              hide={hideSvgXAxis}
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              tick={xAxisTick}
              tickFormatter={xAxisTickFormatter}
              padding={isCompact ? { left: 6, right: 6 } : X_AXIS_PADDING}
              minTickGap={isCompact ? 20 : 8}
              interval={isCompact ? "preserveStartEnd" : series.points.length <= 6 ? 0 : "preserveStartEnd"}
            />
            <YAxis
              yAxisId="flow"
              width={leftYAxisWidth}
              tickLine={false}
              axisLine={false}
              tick={flowTick}
              domain={series.flowDomain}
              ticks={series.flowTicks}
              tickFormatter={formatAxisPesosCompact}
            />
            <YAxis
              yAxisId="balance"
              orientation="right"
              hide={hideRightAxis}
              width={rightYAxisWidth}
              tickLine={false}
              axisLine={false}
              tick={saldoTick}
              domain={series.balanceDomain}
              ticks={series.balanceTicks}
              tickFormatter={formatAxisPesosCompact}
            />
            {currentBalanceCents !== undefined && (
              <ReferenceLine
                yAxisId="balance"
                y={currentBalanceCents / 100}
                stroke="var(--muted-foreground)"
                strokeDasharray="3 3"
                strokeOpacity={0.5}
                label={todayLabel}
              />
            )}
            {series.showsZeroLine && (
              <ReferenceLine
                yAxisId="balance"
                y={0}
                stroke={CORAL_RED}
                strokeDasharray="3 3"
                strokeOpacity={0.85}
              />
            )}
            {highlightActivePoint && activePoint && (
              <ReferenceLine
                yAxisId="balance"
                x={activePoint.shortLabel}
                stroke="var(--foreground)"
                strokeOpacity={0.22}
                strokeDasharray="2 2"
              />
            )}
            {interactiveMode === "tooltip" ? (
              <ChartTooltip
                cursor={{ fill: "var(--foreground)", fillOpacity: 0.04 }}
                content={<CashflowUnifiedTooltip />}
              />
            ) : (
              <ChartTooltip cursor={false} content={<EmptyTooltipContent />} />
            )}
            <Bar
              yAxisId="flow"
              dataKey="ingresos"
              fill={PULSE_GREEN}
              fillOpacity={0.9}
              radius={BAR_RADIUS}
              maxBarSize={32}
              isAnimationActive={false}
              className={interactiveMode === "tooltip" ? "cursor-pointer" : undefined}
              onClick={handleIncomeBarClick}
            />
            <Bar
              yAxisId="flow"
              dataKey="egresos"
              fill={CORAL_RED}
              fillOpacity={0.9}
              radius={BAR_RADIUS}
              maxBarSize={32}
              isAnimationActive={false}
              className={interactiveMode === "tooltip" ? "cursor-pointer" : undefined}
              onClick={handleExpenseBarClick}
            />
            <Area
              yAxisId="balance"
              type="monotone"
              dataKey="saldo"
              baseValue={series.areaBaseValue}
              stroke={
                series.allNegative
                  ? CORAL_RED
                  : series.goesNegative
                    ? `url(#${strokeGradId})`
                    : PAPER
              }
              strokeWidth={2.25}
              fill={`url(#${fillGradId})`}
              dot={renderBalanceDot}
              activeDot={interactiveMode === "tooltip" ? AREA_ACTIVE_DOT : false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ChartContainer>
      </div>

      {/* Riel táctil de meses (móvil < 640px, <= 6 períodos) */}
      {shouldShowRail && (
        <div
          role="group"
          aria-label="Seleccionar mes"
          className="grid gap-1 pt-0.5 sm:hidden"
          style={{
            paddingLeft: leftYAxisWidth,
            paddingRight: hideRightAxis ? 8 : rightYAxisWidth,
            gridTemplateColumns: `repeat(${series.points.length}, minmax(0, 1fr))`,
          }}
        >
          {series.points.map((point) => {
            const isSelected = pinnedKey === point.key || activeKey === point.key
            return (
              <button
                key={point.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectKey?.(point.key)}
                className={cn(
                  "flex min-h-9 items-center justify-center rounded-md px-0.5 text-[11px] leading-none whitespace-nowrap transition-colors",
                  isSelected
                    ? "bg-foreground/10 font-medium text-paper ring-1 ring-foreground/15"
                    : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
                )}
              >
                {getRailShortLabel(point.key, point.shortLabel)}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
})
