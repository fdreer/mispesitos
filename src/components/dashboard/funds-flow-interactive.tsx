"use client"

import { useCallback, useId, useMemo, useState, type KeyboardEvent } from "react"
import { ArrowRight, ChevronDown, X } from "lucide-react"

import { DynamicCashflowChart } from "@/components/charts/dynamic-charts"
import { computeMicroBarPercent } from "@/lib/cashflow-chart-math"
import { formatMoney, formatSignedMoney } from "@/lib/money"
import type { CashflowRow } from "@/lib/reports-cashflow"
import { cn } from "@/lib/utils"

const ars = (cents: number) => formatMoney(cents, "ARS", 0)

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

  const activeRow = useMemo(
    () => (activeKey ? (rows.find((r) => r.key === activeKey) ?? null) : null),
    [activeKey, rows],
  )

  const { maxInflowCents, maxOutflowCents } = useMemo(() => {
    let maxIn = 0
    let maxOut = 0
    for (const r of rows) {
      if (r.inflowsCents > maxIn) maxIn = r.inflowsCents
      if (r.outflowsCents > maxOut) maxOut = r.outflowsCents
    }
    return { maxInflowCents: maxIn, maxOutflowCents: maxOut }
  }, [rows])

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

  const lastRow = rows[rows.length - 1]
  const deltaCents = projectedEndBalanceCents - currentBalanceCents
  const horizonLabel =
    rows.length === 1 ? "Proyección 1 mes" : `Proyección ${rows.length} meses`

  return (
    <div className="space-y-3">
      {/* Inspector superior dinámico (altura estable sin layout shift) */}
      <div
        aria-live="polite"
        data-testid="cashflow-inspector"
        className="flex min-h-[48px] flex-col justify-center gap-1 border-b border-border/60 pb-2.5"
      >
        {activeRow ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs">
                <span className="font-medium tracking-wide text-muted-foreground uppercase">
                  {activeRow.label}
                </span>
                <span className="text-muted-foreground" aria-hidden>
                  ·
                </span>
                <span className="text-muted-foreground">Queda</span>
                <span
                  className={cn(
                    "text-sm font-semibold tabular-nums",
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
                      ? "font-medium text-pulse-green/90"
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
                      ? "font-medium text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {ars(activeRow.outflowsCents)}
                </span>
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs">
              <span className="font-medium tracking-wide text-muted-foreground uppercase">
                {horizonLabel}
              </span>
              <span
                className={cn(
                  "font-medium tabular-nums",
                  deltaCents < 0
                    ? "text-coral-red"
                    : deltaCents > 0
                      ? "text-pulse-green"
                      : "text-muted-foreground",
                )}
              >
                {deltaCents === 0
                  ? ars(0)
                  : formatSignedMoney(deltaCents, "ARS", deltaCents < 0 ? "-" : "+", 0)}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs tabular-nums sm:text-sm">
              <span className="text-muted-foreground">Hoy</span>
              <span className="font-medium text-paper">{ars(currentBalanceCents)}</span>
              <ArrowRight className="inline size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span className="text-muted-foreground capitalize">{lastRow.label}</span>
              <span
                className={cn(
                  "font-semibold",
                  projectedEndBalanceCents < 0 ? "text-coral-red" : "text-paper",
                )}
              >
                {ars(projectedEndBalanceCents)}
              </span>
            </div>
          </>
        )}
      </div>

      {/* Bandas sincronizadas Stock + Flujo (+ riel táctil en móvil) */}
      <DynamicCashflowChart
        rows={rows}
        interactiveMode="inspector"
        activeKey={activeKey}
        pinnedKey={pinnedKey}
        onHoverKey={setHoveredKey}
        onSelectKey={handleTogglePin}
        showMonthRail={rows.length <= 6}
        balanceHeight={112}
        flowHeight={84}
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
          <ul
            id={detailsListId}
            aria-label="Flujo de fondos"
            className="divide-y divide-foreground/[0.05] text-sm"
          >
            {rows.map((row) => {
              const isSelected = activeKey === row.key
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
                      <span className="text-foreground capitalize">{row.label}</span>
                      <span
                        className={cn(
                          "font-medium tabular-nums",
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
                            <span className="text-pulse-green/90">
                              Entra {ars(row.inflowsCents)}
                            </span>
                          )}
                          {row.inflowsCents > 0 && row.outflowsCents > 0 && " · "}
                          {row.outflowsCents > 0 && <span>Sale {ars(row.outflowsCents)}</span>}
                        </>
                      )}
                    </p>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Desktop (>= 640px): tabla de 4 columnas con micro-barras y sync bidireccional */}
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
          <div id={desktopTableId} className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="text-muted-foreground border-b text-xs">
              <th className="py-2 pr-2 text-left font-medium">Mes</th>
              <th className="px-2 py-2 text-right font-medium">Entra</th>
              <th className="px-2 py-2 text-right font-medium">Sale</th>
              <th className="py-2 pl-2 text-right font-medium">Queda</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-foreground/[0.05]">
            {rows.map((row, index) => {
              const isActive = activeKey === row.key
              const isPinned = pinnedKey === row.key
              const inflowPct = computeMicroBarPercent(row.inflowsCents, maxInflowCents)
              const outflowPct = computeMicroBarPercent(row.outflowsCents, maxOutflowCents)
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
                  <td className="py-2 pr-2 pl-1.5 text-foreground capitalize whitespace-nowrap">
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
                      {row.label}
                    </span>
                  </td>
                  <td className="relative px-2 py-2 text-right whitespace-nowrap">
                    {inflowPct > 0 && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-y-1 right-1 rounded-xs bg-pulse-green/12"
                        style={{ width: `calc(${inflowPct}% - 0.25rem)` }}
                      />
                    )}
                    <span className="relative text-pulse-green/90">
                      {row.inflowsCents > 0 ? ars(row.inflowsCents) : <Dash />}
                    </span>
                  </td>
                  <td className="relative px-2 py-2 text-right whitespace-nowrap">
                    {outflowPct > 0 && (
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-y-1 right-1 rounded-xs bg-coral-red/12"
                        style={{ width: `calc(${outflowPct}% - 0.25rem)` }}
                      />
                    )}
                    <span className="relative">
                      {row.outflowsCents > 0 ? ars(row.outflowsCents) : <Dash />}
                    </span>
                  </td>
                  <td
                    className={cn(
                      "py-2 pr-1.5 pl-2 text-right font-medium whitespace-nowrap",
                      row.closingCents < 0 ? "text-coral-red" : "text-paper",
                    )}
                  >
                    {ars(row.closingCents)}
                  </td>
                </tr>
              )
            })}
          </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

function Dash() {
  return <span className="text-muted-foreground">—</span>
}
