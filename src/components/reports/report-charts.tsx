"use client"

import { memo, useCallback, useId, useMemo, useSyncExternalStore } from "react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { formatAxisPesos, formatAxisPesosCompact, formatMoney, type Currency } from "@/lib/money"
import type { CashflowGranularity } from "@/lib/report-query"
import { cn } from "@/lib/utils"

const PNL_CONFIG = {
  Ingresos: { label: "Ingresos", color: PULSE_GREEN },
  Egresos: { label: "Egresos", color: CORAL_RED },
  Neto: { label: "Resultado neto", color: SIGNAL_TEAL },
} satisfies ChartConfig

const CASHFLOW_CONFIG = {
  entradas: { label: "Entra", color: PULSE_GREEN },
  salidasPos: { label: "Sale", color: CORAL_RED },
  salidasNeg: { label: "Sale", color: CORAL_RED },
  saldo: { label: "Saldo proyectado", color: SIGNAL_TEAL },
} satisfies ChartConfig

const PNL_LINE_DOT = { r: 3 }
const BALANCE_MARGIN = { left: 2, right: 6, top: 8, bottom: 2 }
const FLOW_MARGIN = { left: 2, right: 6, top: 6, bottom: 0 }
const AREA_ACTIVE_DOT = { r: 4.5, strokeWidth: 2, stroke: "var(--card)" }
const BAR_TOP_RADIUS: [number, number, number, number] = [3, 3, 0, 0]
const BAR_BOTTOM_RADIUS: [number, number, number, number] = [0, 0, 3, 3]
const COMPACT_QUERY = "(max-width: 639px)"

const formatArsTooltip = (cents: number) =>
  formatMoney(cents, "ARS", cents % 100 === 0 ? 0 : 2)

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
    <div className="border-border/60 bg-background grid min-w-[11rem] gap-1.5 rounded-lg border px-2.5 py-2 text-xs shadow-xl">
      <div className="font-medium text-paper capitalize">{point.label}</div>
      <div className="grid gap-1 tabular-nums">
        {point.initialCents !== undefined && (
          <div className="flex items-center justify-between gap-4">
            <span className="text-muted-foreground">Saldo inicial</span>
            <span className="font-mono text-foreground">{formatArsTooltip(point.initialCents)}</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-[2px] bg-pulse-green" aria-hidden />
            Entra
          </span>
          <span
            className={cn(
              "font-mono",
              point.inflowsCents > 0 ? "text-pulse-green" : "text-muted-foreground",
            )}
          >
            {formatArsTooltip(point.inflowsCents)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-[2px] bg-coral-red" aria-hidden />
            Sale
          </span>
          <span className="font-mono text-foreground">{formatArsTooltip(point.outflowsCents)}</span>
        </div>
        <div className="border-border/60 mt-0.5 flex items-center justify-between gap-4 border-t pt-1">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className={cn(
                "size-2 rounded-[2px]",
                point.closingCents < 0 ? "bg-coral-red" : "bg-signal-teal",
              )}
              aria-hidden
            />
            Queda
          </span>
          <span
            className={cn(
              "font-mono font-medium",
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
  granularity?: CashflowGranularity
  interactiveMode?: "inspector" | "tooltip"
  activeKey?: string | null
  pinnedKey?: string | null
  onHoverKey?: (key: string | null) => void
  onSelectKey?: (key: string) => void
  showMonthRail?: boolean
  balanceHeight?: number
  flowHeight?: number
}

/**
 * Bandas sincronizadas Stock + Flujo:
 * - Banda superior (Stock): Saldo proyectado (`Queda`) como área anclada en $ 0
 *   cuando todos los saldos son >= 0, o con split-gradient teal/coral + línea
 *   punteada en $ 0 cuando algún período cruza a negativo.
 * - Banda inferior (Flujo): `Entra` y `Sale` en su propia escala. Se adapta
 *   automáticamente a modo "Salidas comprometidas" cuando no hay ingresos
 *   futuros, a barras divergentes (+verde / -coral) cuando hay ingresos, o a un
 *   estado vacío limpio si no hay movimientos.
 */
export const CashflowChart = memo(function CashflowChart({
  rows,
  granularity = "mensual",
  interactiveMode = "tooltip",
  activeKey = null,
  pinnedKey = null,
  onHoverKey,
  onSelectKey,
  showMonthRail = false,
  balanceHeight = 112,
  flowHeight = 84,
}: CashflowChartProps) {
  const isCompact = useIsCompactViewport()
  const instanceId = useId()
  const cleanId = instanceId.replace(/[^\w-]/g, "")
  const syncId = `cashflow-${cleanId}`
  const strokeGradId = `saldo-stroke-${cleanId}`
  const fillGradId = `saldo-fill-${cleanId}`

  const series = useMemo(() => buildCashflowChartSeries(rows), [rows])
  const shouldShowRail = showMonthRail && series.points.length > 0 && series.points.length <= 6
  const hideSvgXAxis = shouldShowRail && isCompact

  const yAxisWidth = isCompact ? 46 : 54
  const tickFontSize = isCompact ? 10 : 11
  const balanceTickCount = isCompact ? 3 : 4
  const flowTickCount = isCompact ? 3 : 4

  const saldoTick = useMemo(
    () => ({ fill: SIGNAL_TEAL, fontSize: tickFontSize }),
    [tickFontSize],
  )
  const flowTick = useMemo(
    () => ({ fill: FOG, fontSize: tickFontSize }),
    [tickFontSize],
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
      const isSelected = payload.key === activeKey
      const color = payload.closingCents < 0 ? CORAL_RED : SIGNAL_TEAL
      return (
        <circle
          key={`dot-${payload.key}`}
          cx={cx}
          cy={cy}
          r={isSelected ? 4.5 : 2.5}
          fill={color}
          stroke={isSelected ? "var(--card)" : "none"}
          strokeWidth={isSelected ? 2 : 0}
        />
      )
    },
    [activeKey],
  )

  const offsetPct = `${Math.round(series.balanceGradientOffset * 1000) / 10}%`
  const flowLabel = series.hasAnyInflows
    ? granularity === "semanal"
      ? "Flujo semanal"
      : "Flujo mensual"
    : "Salidas comprometidas"

  return (
    <div className="space-y-1.5">
      {/* Banda 1: Stock (Saldo proyectado) */}
      <div>
        <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-medium text-muted-foreground">Saldo proyectado</span>
          <span className="hidden items-center gap-1.5 text-muted-foreground sm:inline-flex">
            <span className="size-2 rounded-full bg-signal-teal" aria-hidden />
            Queda
          </span>
        </div>
        <ChartContainer
          config={CASHFLOW_CONFIG}
          className="aspect-auto w-full"
          style={{ height: balanceHeight }}
        >
          <AreaChart
            data={series.points}
            syncId={syncId}
            margin={BALANCE_MARGIN}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            onClick={handleClick}
          >
            <defs>
              <linearGradient id={strokeGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset={offsetPct} stopColor={SIGNAL_TEAL} />
                <stop offset={offsetPct} stopColor={CORAL_RED} />
              </linearGradient>
              <linearGradient id={fillGradId} x1="0" y1="0" x2="0" y2="1">
                {series.allNegative ? (
                  <>
                    <stop offset="0%" stopColor={CORAL_RED} stopOpacity={0.06} />
                    <stop offset="100%" stopColor={CORAL_RED} stopOpacity={0.28} />
                  </>
                ) : series.goesNegative ? (
                  <>
                    <stop offset="0%" stopColor={SIGNAL_TEAL} stopOpacity={0.26} />
                    <stop offset={offsetPct} stopColor={SIGNAL_TEAL} stopOpacity={0.04} />
                    <stop offset={offsetPct} stopColor={CORAL_RED} stopOpacity={0.08} />
                    <stop offset="100%" stopColor={CORAL_RED} stopOpacity={0.28} />
                  </>
                ) : (
                  <>
                    <stop offset="0%" stopColor={SIGNAL_TEAL} stopOpacity={0.26} />
                    <stop offset="100%" stopColor={SIGNAL_TEAL} stopOpacity={0.02} />
                  </>
                )}
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
            <XAxis dataKey="shortLabel" hide />
            <YAxis
              width={yAxisWidth}
              tickLine={false}
              axisLine={false}
              tick={saldoTick}
              tickCount={balanceTickCount}
              domain={series.balanceDomain}
              tickFormatter={formatAxisPesosCompact}
            />
            {series.goesNegative && (
              <ReferenceLine
                y={0}
                stroke={CORAL_RED}
                strokeDasharray="3 3"
                strokeOpacity={0.85}
              />
            )}
            {activePoint && (
              <ReferenceLine
                x={activePoint.shortLabel}
                stroke="var(--foreground)"
                strokeOpacity={0.22}
                strokeDasharray="2 2"
              />
            )}
            {interactiveMode === "tooltip" ? (
              <ChartTooltip content={<CashflowUnifiedTooltip />} />
            ) : (
              <ChartTooltip cursor={false} content={<EmptyTooltipContent />} />
            )}
            <Area
              type="monotone"
              dataKey="saldo"
              baseValue={0}
              stroke={
                series.allNegative
                  ? CORAL_RED
                  : series.goesNegative
                    ? `url(#${strokeGradId})`
                    : SIGNAL_TEAL
              }
              strokeWidth={2}
              fill={`url(#${fillGradId})`}
              dot={renderBalanceDot}
              activeDot={interactiveMode === "tooltip" ? AREA_ACTIVE_DOT : false}
              isAnimationActive={false}
            />
          </AreaChart>
        </ChartContainer>
      </div>

      {/* Banda 2: Flujo (Entra / Sale) */}
      <div>
        {!series.hasAnyFlow ? (
          <div className="flex min-h-9 items-center justify-center rounded-md border border-dashed border-border/70 px-3 py-2 text-center text-xs text-muted-foreground">
            Sin ingresos ni egresos pendientes en el período.
          </div>
        ) : (
          <>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px]">
              <span className="font-medium text-muted-foreground">
                {flowLabel}
                {!series.hasAnyInflows && (
                  <span className="font-normal text-muted-foreground/75">
                    {" "}
                    · sin ingresos futuros
                  </span>
                )}
              </span>
              <span className="inline-flex items-center gap-2.5 text-muted-foreground">
                {series.hasAnyInflows && (
                  <span className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-[2px] bg-pulse-green" aria-hidden />
                    Entra
                  </span>
                )}
                <span className="inline-flex items-center gap-1">
                  <span className="size-2 rounded-[2px] bg-coral-red" aria-hidden />
                  Sale
                </span>
              </span>
            </div>
            <ChartContainer
              config={CASHFLOW_CONFIG}
              className="aspect-auto w-full"
              style={{ height: hideSvgXAxis ? Math.max(60, flowHeight - 20) : flowHeight }}
            >
              <BarChart
                data={series.points}
                syncId={syncId}
                margin={FLOW_MARGIN}
                stackOffset={series.hasAnyInflows ? "sign" : undefined}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleMouseLeave}
                onClick={handleClick}
              >
                <CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.6} />
                <XAxis
                  dataKey="shortLabel"
                  hide={hideSvgXAxis}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={6}
                  tick={flowTick}
                  interval={series.points.length <= 6 ? 0 : "preserveStartEnd"}
                />
                <YAxis
                  width={yAxisWidth}
                  tickLine={false}
                  axisLine={false}
                  tick={flowTick}
                  tickCount={flowTickCount}
                  tickFormatter={formatAxisPesosCompact}
                />
                {series.hasAnyInflows && <ReferenceLine y={0} stroke="var(--border)" />}
                {activePoint && (
                  <ReferenceLine
                    x={activePoint.shortLabel}
                    stroke="var(--foreground)"
                    strokeOpacity={0.22}
                    strokeDasharray="2 2"
                  />
                )}
                {interactiveMode === "tooltip" ? (
                  <ChartTooltip content={<CashflowUnifiedTooltip />} />
                ) : (
                  <ChartTooltip cursor={false} content={<EmptyTooltipContent />} />
                )}
                {series.hasAnyInflows ? (
                  <>
                    <Bar
                      dataKey="entradas"
                      stackId="flow"
                      fill={PULSE_GREEN}
                      radius={BAR_TOP_RADIUS}
                      maxBarSize={24}
                      isAnimationActive={false}
                    >
                      {series.points.map((point) => (
                        <Cell
                          key={`in-${point.key}`}
                          fill={PULSE_GREEN}
                          fillOpacity={activeKey && point.key !== activeKey ? 0.35 : 0.88}
                        />
                      ))}
                    </Bar>
                    <Bar
                      dataKey="salidasNeg"
                      stackId="flow"
                      fill={CORAL_RED}
                      radius={BAR_BOTTOM_RADIUS}
                      maxBarSize={24}
                      isAnimationActive={false}
                    >
                      {series.points.map((point) => (
                        <Cell
                          key={`out-${point.key}`}
                          fill={CORAL_RED}
                          fillOpacity={activeKey && point.key !== activeKey ? 0.35 : 0.85}
                        />
                      ))}
                    </Bar>
                  </>
                ) : (
                  <Bar
                    dataKey="salidasPos"
                    fill={CORAL_RED}
                    radius={BAR_TOP_RADIUS}
                    maxBarSize={26}
                    isAnimationActive={false}
                  >
                    {series.points.map((point) => (
                      <Cell
                        key={`out-only-${point.key}`}
                        fill={CORAL_RED}
                        fillOpacity={activeKey && point.key !== activeKey ? 0.35 : 0.82}
                      />
                    ))}
                  </Bar>
                )}
              </BarChart>
            </ChartContainer>
          </>
        )}
      </div>

      {/* Riel táctil de meses (móvil < 640px, <= 6 períodos) */}
      {shouldShowRail && (
        <div
          role="group"
          aria-label="Seleccionar mes"
          className="grid gap-1 pt-0.5 sm:hidden"
          style={{
            paddingLeft: yAxisWidth,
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
                  "flex min-h-9 items-center justify-center rounded-md px-1 text-[11px] leading-none transition-colors",
                  isSelected
                    ? "bg-foreground/10 font-medium text-paper ring-1 ring-foreground/15"
                    : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
                )}
              >
                {point.shortLabel}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
})
