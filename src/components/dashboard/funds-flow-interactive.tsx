"use client"

import { useCallback, useId, useMemo, useState, type KeyboardEvent } from "react"
import { ChevronDown, X } from "lucide-react"

import { DynamicCashflowChart } from "@/components/charts/dynamic-charts"
import {
  buildCashflowChartSeries,
  formatCashflowPeriodLabel,
} from "@/lib/cashflow-chart-math"
import { formatMoney, formatSignedMoney } from "@/lib/money"
import type { CashflowRow } from "@/lib/reports-cashflow"
import { cn } from "@/lib/utils"

const ars = (cents: number) => formatMoney(cents, "ARS", 0)
const signedArs = (cents: number) =>
  cents === 0 ? ars(0) : formatSignedMoney(cents, "ARS", cents < 0 ? "-" : "+", 0)

const PCT_FORMATTER = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 1,
})

function formatDeltaPct(deltaCents: number, baseCents: number): string | null {
  if (baseCents === 0) return null
  const pct = (deltaCents / Math.abs(baseCents)) * 100
  const sign = pct > 0 ? "+" : pct < 0 ? "-" : ""
  return `(${sign}${PCT_FORMATTER.format(Math.abs(pct))}%)`
}

export type FundsFlowInteractiveProps = {
  rows: CashflowRow[]
  currentBalanceCents: number
  projectedEndBalanceCents: number
}

export function FundsFlowInteractive({
  rows,
  currentBalanceCents,
  projectedEndBalanceCents,
}: FundsFlowInteractiveProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null)
  const [pinnedKey, setPinnedKey] = useState<string | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [desktopTableOpen, setDesktopTableOpen] = useState(true)
  const detailsListId = useId()
  const desktopTableId = useId()

  const activeKey = pinnedKey ?? hoveredKey

  const series = useMemo(
    () => buildCashflowChartSeries(rows, currentBalanceCents),
    [rows, currentBalanceCents],
  )

  const activeRow = useMemo(
    () => (activeKey ? (rows.find((r) => r.key === activeKey) ?? null) : null),
    [activeKey, rows],
  )

  const handleTogglePin = useCallback((key: string) => {
    setPinnedKey((prev) => (prev === key ? null : key))
  }, [])

  const handleClearPin = useCallback(() => {
    setPinnedKey(null)
    setHoveredKey(null)
  }, [])

  const handleRowKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTableRowElement>, key: string, index: number) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        handleTogglePin(key)
        return
      }
      if (event.key === "Escape") {
        event.preventDefault()
        handleClearPin()
        return
      }
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault()
        const delta = event.key === "ArrowDown" ? 1 : -1
        const nextIdx = index + delta
        if (nextIdx < 0 || nextIdx >= rows.length) return
        const tbody = event.currentTarget.parentElement
        const nextRow = tbody?.children[nextIdx] as HTMLElement | undefined
        nextRow?.focus()
      }
    },
    [handleClearPin, handleTogglePin, rows.length],
  )

  if (rows.length === 0) return null

  const lastRow = rows[rows.length - 1]!
  const lastPeriodLabel = formatCashflowPeriodLabel(lastRow.key, lastRow.label)
  const deltaCents = projectedEndBalanceCents - currentBalanceCents
  const deltaPct = formatDeltaPct(deltaCents, currentBalanceCents)
  const horizonLabel =
    rows.length === 1 ? "Proyección 1 mes" : `Proyección ${rows.length} meses`

  return (
    <div className="space-y-3">
      {/* Inspector superior dinámico (altura estable sin layout shift) */}
      <div
        aria-live="polite"
        data-testid="cashflow-inspector"
        className="flex min-h-[68px] flex-col justify-center gap-1 border-b border-border/60 pb-2.5"
      >
        {activeRow ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                  {formatCashflowPeriodLabel(activeRow.key, activeRow.label)}
                </span>
                <span className="text-xs text-muted-foreground">Queda</span>
                <span
                  className={cn(
                    "text-base font-semibold tabular-nums sm:text-lg",
                    activeRow.closingCents < 0 ? "text-coral-red" : "text-paper",
                  )}
                >
                  {ars(activeRow.closingCents)}
                </span>
              </div>
              {pinnedKey !== null && (
                <button
                  type="button"
                  onClick={handleClearPin}
                  aria-label="Limpiar selección de mes"
                  className="-my-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-pulse-green" aria-hidden />
                <span className="text-muted-foreground">Entra</span>
                <span
                  className={cn(
                    activeRow.inflowsCents > 0
                      ? "font-medium text-pulse-green"
                      : "text-muted-foreground",
                  )}
                >
                  {ars(activeRow.inflowsCents)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-coral-red" aria-hidden />
                <span className="text-muted-foreground">Sale</span>
                <span
                  className={cn(
                    activeRow.outflowsCents > 0
                      ? "font-medium text-coral-red/90"
                      : "text-muted-foreground",
                  )}
                >
                  {ars(activeRow.outflowsCents)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="text-muted-foreground">Neto</span>
                <span
                  className={cn(
                    "font-medium",
                    activeRow.netCents > 0
                      ? "text-pulse-green"
                      : activeRow.netCents < 0
                        ? "text-coral-red"
                        : "text-muted-foreground",
                  )}
                >
                  {signedArs(activeRow.netCents)}
                </span>
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
              <span className="font-medium tracking-wide text-muted-foreground uppercase">
                {horizonLabel}
              </span>
              <span
                className={cn(
                  "inline-flex items-baseline gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
                  deltaCents < 0
                    ? "bg-coral-red/10 text-coral-red"
                    : deltaCents > 0
                      ? "bg-pulse-green/10 text-pulse-green"
                      : "bg-foreground/[0.05] text-muted-foreground",
                )}
              >
                <span>{signedArs(deltaCents)}</span>
                {deltaPct && <span className="opacity-85">{deltaPct}</span>}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
              <span className="text-xs font-medium text-muted-foreground">{lastPeriodLabel}</span>
              <span
                className={cn(
                  "text-base font-semibold sm:text-lg",
                  projectedEndBalanceCents < 0 ? "text-coral-red" : "text-paper",
                )}
              >
                {ars(projectedEndBalanceCents)}
              </span>
              <span className="text-xs text-muted-foreground">
                desde Hoy <span className="font-medium text-foreground">{ars(currentBalanceCents)}</span>
              </span>
            </div>
            {rows.length >= 2 && series.minPoint && series.maxPoint && (
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
                <span>
                  Mínimo{" "}
                  <span
                    className={cn(
                      "font-medium",
                      series.minPoint.closingCents < 0 ? "text-coral-red" : "text-foreground",
                    )}
                  >
                    {ars(series.minPoint.closingCents)}
                  </span>{" "}
                  ({series.minPoint.periodLabel})
                </span>
                <span aria-hidden>·</span>
                <span>
                  Máximo{" "}
                  <span className="font-medium text-foreground">
                    {ars(series.maxPoint.closingCents)}
                  </span>{" "}
                  ({series.maxPoint.periodLabel})
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Gráfico único de Saldo proyectado (+ riel táctil en móvil) */}
      <DynamicCashflowChart
        rows={rows}
        currentBalanceCents={currentBalanceCents}
        interactiveMode="inspector"
        activeKey={activeKey}
        pinnedKey={pinnedKey}
        onHoverKey={setHoveredKey}
        onSelectKey={handleTogglePin}
        showMonthRail={rows.length <= 6}
        height={196}
      />

      {/* Móvil (< 640px): lista detallada colapsada por defecto */}
      <div className="space-y-2 sm:hidden">
        <button
          type="button"
          aria-expanded={detailsOpen}
          aria-controls={detailsListId}
          onClick={() => setDetailsOpen((prev) => !prev)}
          className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-border/60 px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground"
        >
          <span>
            {detailsOpen ? "Ocultar detalle por mes" : `Ver detalle por mes (${rows.length})`}
          </span>
          <ChevronDown
            className={cn("size-3.5 transition-transform", detailsOpen && "rotate-180")}
            aria-hidden
          />
        </button>

        {detailsOpen && (
          <div className="space-y-2">
            <ul
              id={detailsListId}
              aria-label="Flujo de fondos"
              className="divide-y divide-foreground/[0.05] text-sm"
            >
              {rows.map((row) => {
                const isSelected = activeKey === row.key
                const periodLabel = formatCashflowPeriodLabel(row.key, row.label)
                return (
                  <li key={row.key}>
                    <button
                      type="button"
                      aria-pressed={pinnedKey === row.key}
                      onClick={() => handleTogglePin(row.key)}
                      className={cn(
                        "w-full space-y-0.5 rounded-md px-1.5 py-2.5 text-left transition-colors",
                        isSelected ? "bg-accent/45" : "hover:bg-accent/25",
                      )}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-foreground">{periodLabel}</span>
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            row.closingCents < 0 ? "text-coral-red" : "text-paper",
                          )}
                        >
                          {ars(row.closingCents)}
                        </span>
                      </div>
                      <p className="text-muted-foreground text-xs tabular-nums">
                        {row.inflowsCents === 0 && row.outflowsCents === 0 ? (
                          "Sin movimientos"
                        ) : (
                          <>
                            {row.inflowsCents > 0 && (
                              <span className="text-pulse-green">
                                Entra {ars(row.inflowsCents)}
                              </span>
                            )}
                            {row.inflowsCents > 0 && row.outflowsCents > 0 && " · "}
                            {row.outflowsCents > 0 && (
                              <span className="text-coral-red/90">
                                Sale {ars(row.outflowsCents)}
                              </span>
                            )}
                            {" · "}
                            <span
                              className={cn(
                                "font-medium",
                                row.netCents > 0
                                  ? "text-pulse-green"
                                  : row.netCents < 0
                                    ? "text-coral-red"
                                    : "text-muted-foreground",
                              )}
                            >
                              Neto {signedArs(row.netCents)}
                            </span>
                          </>
                        )}
                      </p>
                    </button>
                  </li>
                )
              })}
              <li className="border-t border-border/80 px-1.5 pt-2.5 pb-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Total ({rows.length}m)
                  </span>
                  <span
                    className={cn(
                      "font-semibold tabular-nums",
                      projectedEndBalanceCents < 0 ? "text-coral-red" : "text-paper",
                    )}
                  >
                    {ars(projectedEndBalanceCents)}
                  </span>
                </div>
                <p className="text-muted-foreground text-xs tabular-nums">
                  <span className={series.totalInflowsCents > 0 ? "text-pulse-green" : undefined}>
                    Entra {ars(series.totalInflowsCents)}
                  </span>
                  {" · "}
                  <span className={series.totalOutflowsCents > 0 ? "text-coral-red/90" : undefined}>
                    Sale {ars(series.totalOutflowsCents)}
                  </span>
                  {" · "}
                  <span
                    className={cn(
                      "font-medium",
                      series.totalNetCents > 0
                        ? "text-pulse-green"
                        : series.totalNetCents < 0
                          ? "text-coral-red"
                          : "text-muted-foreground",
                    )}
                  >
                    Neto {signedArs(series.totalNetCents)}
                  </span>
                </p>
              </li>
            </ul>
            {series.trailingZeroInflowRange && (
              <p className="px-1.5 text-[11px] text-muted-foreground">
                {series.trailingZeroInflowRange.fromLabel}–{series.trailingZeroInflowRange.toLabel}{" "}
                sin ingresos proyectados cargados
              </p>
            )}
          </div>
        )}
      </div>

      {/* Desktop (>= 640px): tabla limpia de 5 columnas + totales y sync bidireccional */}
      <div className="hidden space-y-2 sm:block">
        <div className="flex justify-end">
          <button
            type="button"
            aria-expanded={desktopTableOpen}
            aria-controls={desktopTableId}
            onClick={() => setDesktopTableOpen((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>{desktopTableOpen ? "Ocultar tabla" : `Ver tabla (${rows.length})`}</span>
            <ChevronDown
              className={cn("size-3.5 transition-transform", desktopTableOpen && "rotate-180")}
              aria-hidden
            />
          </button>
        </div>
        {desktopTableOpen && (
          <div id={desktopTableId} className="space-y-1.5">
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr className="text-muted-foreground border-b text-xs">
                    <th className="py-2 pr-2 text-left font-medium">Mes</th>
                    <th className="px-2 py-2 text-right font-medium">Entra</th>
                    <th className="px-2 py-2 text-right font-medium">Sale</th>
                    <th className="px-2 py-2 text-right font-medium">Neto</th>
                    <th className="py-2 pl-2 text-right font-medium">Queda</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-foreground/[0.05]">
                  {rows.map((row, index) => {
                    const isActive = activeKey === row.key
                    const isPinned = pinnedKey === row.key
                    const periodLabel = formatCashflowPeriodLabel(row.key, row.label)
                    return (
                      <tr
                        key={row.key}
                        tabIndex={0}
                        data-active={isActive ? "true" : undefined}
                        aria-selected={isPinned}
                        onMouseEnter={() => setHoveredKey(row.key)}
                        onMouseLeave={() =>
                          setHoveredKey((prev) => (prev === row.key ? null : prev))
                        }
                        onFocus={() => setHoveredKey(row.key)}
                        onBlur={() =>
                          setHoveredKey((prev) => (prev === row.key ? null : prev))
                        }
                        onClick={() => handleTogglePin(row.key)}
                        onKeyDown={(e) => handleRowKeyDown(e, row.key, index)}
                        className={cn(
                          "cursor-pointer transition-colors outline-none focus-visible:bg-accent/50",
                          isActive ? "bg-accent/45" : "hover:bg-accent/30",
                        )}
                      >
                        <td className="py-2 pr-2 pl-1.5 text-foreground whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              aria-hidden
                              className={cn(
                                "size-1.5 rounded-full transition-opacity",
                                isPinned
                                  ? "bg-signal-teal opacity-100"
                                  : isActive
                                    ? "bg-foreground/50 opacity-100"
                                    : "opacity-0",
                              )}
                            />
                            {periodLabel}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap">
                          {row.inflowsCents > 0 ? (
                            <span className="text-pulse-green">{ars(row.inflowsCents)}</span>
                          ) : (
                            <Dash />
                          )}
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap">
                          {row.outflowsCents > 0 ? (
                            <span className="text-coral-red/90">{ars(row.outflowsCents)}</span>
                          ) : (
                            <Dash />
                          )}
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap">
                          {row.netCents !== 0 ? (
                            <span
                              className={cn(
                                "font-medium",
                                row.netCents > 0 ? "text-pulse-green" : "text-coral-red",
                              )}
                            >
                              {signedArs(row.netCents)}
                            </span>
                          ) : (
                            <Dash />
                          )}
                        </td>
                        <td
                          className={cn(
                            "py-2 pr-1.5 pl-2 text-right font-semibold whitespace-nowrap",
                            row.closingCents < 0 ? "text-coral-red" : "text-paper",
                          )}
                        >
                          {ars(row.closingCents)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border/80 text-xs font-medium">
                    <td className="py-2 pr-2 pl-1.5 text-muted-foreground whitespace-nowrap">
                      Total ({rows.length}m)
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      {series.totalInflowsCents > 0 ? (
                        <span className="text-pulse-green">{ars(series.totalInflowsCents)}</span>
                      ) : (
                        <Dash />
                      )}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      {series.totalOutflowsCents > 0 ? (
                        <span className="text-coral-red/90">
                          {ars(series.totalOutflowsCents)}
                        </span>
                      ) : (
                        <Dash />
                      )}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      {series.totalNetCents !== 0 ? (
                        <span
                          className={cn(
                            "font-medium",
                            series.totalNetCents > 0 ? "text-pulse-green" : "text-coral-red",
                          )}
                        >
                          {signedArs(series.totalNetCents)}
                        </span>
                      ) : (
                        <Dash />
                      )}
                    </td>
                    <td
                      className={cn(
                        "py-2 pr-1.5 pl-2 text-right font-semibold whitespace-nowrap",
                        projectedEndBalanceCents < 0 ? "text-coral-red" : "text-paper",
                      )}
                    >
                      {ars(projectedEndBalanceCents)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {series.trailingZeroInflowRange && (
              <p className="px-1.5 text-[11px] text-muted-foreground">
                {series.trailingZeroInflowRange.fromLabel}–{series.trailingZeroInflowRange.toLabel}{" "}
                sin ingresos proyectados cargados
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function Dash() {
  return <span className="text-muted-foreground">—</span>
}
