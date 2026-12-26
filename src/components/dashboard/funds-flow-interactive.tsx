"use client"

import { useId, useMemo, useState } from "react"
import Link from "next/link"
import { ChevronDown } from "lucide-react"

import { DynamicCashflowChart } from "@/components/charts/dynamic-charts"
import {
  buildCashflowChartSeries,
  formatCashflowPeriodLabel,
} from "@/lib/cashflow-chart-math"
import { formatMoney, formatSignedMoney } from "@/lib/money"
import { buildCashflowMovementsHref, type CashflowRow } from "@/lib/reports-cashflow"
import { cn } from "@/lib/utils"

const FLOW_LINK_CLASS = "underline-offset-2 hover:underline"

const ars = (cents: number) => formatMoney(cents, "ARS", 0)
const signedArs = (cents: number) =>
  cents === 0 ? ars(0) : formatSignedMoney(cents, "ARS", cents < 0 ? "-" : "+", 0)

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
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [desktopTableOpen, setDesktopTableOpen] = useState(true)
  const [selectedKey, setSelectedKey] = useState<string | null>(rows[0]?.key ?? null)
  const detailsListId = useId()
  const desktopTableId = useId()

  const series = useMemo(
    () => buildCashflowChartSeries(rows, currentBalanceCents),
    [rows, currentBalanceCents],
  )

  if (rows.length === 0) return null

  const totalFrom = rows[0].from
  const totalTo = rows[rows.length - 1].to
  const selectedRow = rows.find((r) => r.key === selectedKey) ?? rows[0]
  const selectedPeriodLabel = formatCashflowPeriodLabel(selectedRow.key, selectedRow.label)

  return (
    <div className="space-y-3">
      {/* Móvil (< 640px): inspector fijo del mes seleccionado */}
      <div
        aria-live="polite"
        className="space-y-2 rounded-lg border border-border/60 bg-foreground/[0.02] px-3 py-2.5 sm:hidden"
      >
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-medium text-paper">{selectedPeriodLabel}</span>
          <span className="flex items-baseline gap-1.5 whitespace-nowrap">
            <span className="text-[11px] text-muted-foreground">Queda</span>
            <span
              className={cn(
                "text-sm font-semibold tabular-nums",
                selectedRow.closingCents < 0 ? "text-coral-red" : "text-paper",
              )}
            >
              {ars(selectedRow.closingCents)}
            </span>
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 tabular-nums">
          <FlowCell
            label="Entra"
            value={selectedRow.inflowsCents > 0 ? ars(selectedRow.inflowsCents) : null}
            href={
              selectedRow.inflowsCents > 0
                ? buildCashflowMovementsHref({
                    kind: "income",
                    from: selectedRow.from,
                    to: selectedRow.to,
                  })
                : undefined
            }
            tone="positive"
          />
          <FlowCell
            label="Sale"
            value={selectedRow.outflowsCents > 0 ? ars(selectedRow.outflowsCents) : null}
            href={
              selectedRow.outflowsCents > 0
                ? buildCashflowMovementsHref({
                    kind: "expense",
                    from: selectedRow.from,
                    to: selectedRow.to,
                  })
                : undefined
            }
            tone="negative"
          />
          <FlowCell
            label="Neto"
            value={selectedRow.netCents !== 0 ? signedArs(selectedRow.netCents) : null}
            href={
              selectedRow.netCents !== 0
                ? buildCashflowMovementsHref({ from: selectedRow.from, to: selectedRow.to })
                : undefined
            }
            tone={
              selectedRow.netCents > 0
                ? "positive"
                : selectedRow.netCents < 0
                  ? "negative"
                  : "neutral"
            }
          />
        </div>
      </div>

      {/* Gráfico combinado: Ingresos, Egresos y Saldo acumulado */}
      <DynamicCashflowChart
        rows={rows}
        currentBalanceCents={currentBalanceCents}
        interactiveMode="tooltip"
        activeKey={selectedRow.key}
        pinnedKey={selectedRow.key}
        onSelectKey={setSelectedKey}
        showMonthRail
        height={240}
      />

      {/* Móvil (< 640px): lista detallada en grilla de 3 columnas por mes */}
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
                const periodLabel = formatCashflowPeriodLabel(row.key, row.label)
                const isSelected = row.key === selectedRow.key
                return (
                  <li
                    key={row.key}
                    onClick={() => setSelectedKey(row.key)}
                    className={cn(
                      "space-y-1.5 rounded-md px-1.5 py-2.5 transition-colors",
                      isSelected && "bg-foreground/[0.035]",
                    )}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={cn("font-medium", isSelected ? "text-paper" : "text-foreground")}>
                        {periodLabel}
                      </span>
                      <span className="flex items-baseline gap-1.5 whitespace-nowrap">
                        <span className="text-[11px] text-muted-foreground">Queda</span>
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            row.closingCents < 0 ? "text-coral-red" : "text-paper",
                          )}
                        >
                          {ars(row.closingCents)}
                        </span>
                      </span>
                    </div>
                    {row.inflowsCents === 0 && row.outflowsCents === 0 ? (
                      <p className="text-xs text-muted-foreground">Sin movimientos</p>
                    ) : (
                      <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                        <FlowCell
                          label="Entra"
                          value={row.inflowsCents > 0 ? ars(row.inflowsCents) : null}
                          href={
                            row.inflowsCents > 0
                              ? buildCashflowMovementsHref({
                                  kind: "income",
                                  from: row.from,
                                  to: row.to,
                                })
                              : undefined
                          }
                          tone="positive"
                        />
                        <FlowCell
                          label="Sale"
                          value={row.outflowsCents > 0 ? ars(row.outflowsCents) : null}
                          href={
                            row.outflowsCents > 0
                              ? buildCashflowMovementsHref({
                                  kind: "expense",
                                  from: row.from,
                                  to: row.to,
                                })
                              : undefined
                          }
                          tone="negative"
                        />
                        <FlowCell
                          label="Neto"
                          value={row.netCents !== 0 ? signedArs(row.netCents) : null}
                          href={
                            row.netCents !== 0
                              ? buildCashflowMovementsHref({ from: row.from, to: row.to })
                              : undefined
                          }
                          tone={
                            row.netCents > 0
                              ? "positive"
                              : row.netCents < 0
                                ? "negative"
                                : "neutral"
                          }
                        />
                      </div>
                    )}
                  </li>
                )
              })}
              <li className="space-y-1.5 border-t border-border/80 px-1.5 pt-2.5 pb-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Total ({rows.length}m)
                  </span>
                  <span className="flex items-baseline gap-1.5 whitespace-nowrap">
                    <span className="text-[11px] text-muted-foreground">Queda</span>
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
                        projectedEndBalanceCents < 0 ? "text-coral-red" : "text-paper",
                      )}
                    >
                      {ars(projectedEndBalanceCents)}
                    </span>
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 tabular-nums">
                  <FlowCell
                    label="Entra"
                    value={series.totalInflowsCents > 0 ? ars(series.totalInflowsCents) : null}
                    href={
                      series.totalInflowsCents > 0
                        ? buildCashflowMovementsHref({
                            kind: "income",
                            from: totalFrom,
                            to: totalTo,
                          })
                        : undefined
                    }
                    tone="positive"
                  />
                  <FlowCell
                    label="Sale"
                    value={series.totalOutflowsCents > 0 ? ars(series.totalOutflowsCents) : null}
                    href={
                      series.totalOutflowsCents > 0
                        ? buildCashflowMovementsHref({
                            kind: "expense",
                            from: totalFrom,
                            to: totalTo,
                          })
                        : undefined
                    }
                    tone="negative"
                  />
                  <FlowCell
                    label="Neto"
                    value={series.totalNetCents !== 0 ? signedArs(series.totalNetCents) : null}
                    href={
                      series.totalNetCents !== 0
                        ? buildCashflowMovementsHref({ from: totalFrom, to: totalTo })
                        : undefined
                    }
                    tone={
                      series.totalNetCents > 0
                        ? "positive"
                        : series.totalNetCents < 0
                          ? "negative"
                          : "neutral"
                    }
                  />
                </div>
              </li>
            </ul>
            {series.trailingZeroInflowRange && (
              <p className="px-2 text-[11px] text-muted-foreground">
                {series.trailingZeroInflowRange.fromLabel}–{series.trailingZeroInflowRange.toLabel}{" "}
                sin ingresos proyectados cargados
              </p>
            )}
          </div>
        )}
      </div>

      {/* Desktop (>= 640px): tabla limpia de 5 columnas + totales */}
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
                  {rows.map((row) => {
                    const periodLabel = formatCashflowPeriodLabel(row.key, row.label)
                    return (
                      <tr
                        key={row.key}
                        className="transition-colors hover:bg-accent/30"
                      >
                        <td className="py-2 pr-2 pl-1.5 text-foreground whitespace-nowrap">
                          {periodLabel}
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap">
                          {row.inflowsCents > 0 ? (
                            <Link
                              href={buildCashflowMovementsHref({
                                kind: "income",
                                from: row.from,
                                to: row.to,
                              })}
                              className={cn("text-pulse-green", FLOW_LINK_CLASS)}
                            >
                              {ars(row.inflowsCents)}
                            </Link>
                          ) : (
                            <Dash />
                          )}
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap">
                          {row.outflowsCents > 0 ? (
                            <Link
                              href={buildCashflowMovementsHref({
                                kind: "expense",
                                from: row.from,
                                to: row.to,
                              })}
                              className={cn("text-coral-red/90", FLOW_LINK_CLASS)}
                            >
                              {ars(row.outflowsCents)}
                            </Link>
                          ) : (
                            <Dash />
                          )}
                        </td>
                        <td className="px-2 py-2 text-right whitespace-nowrap">
                          {row.netCents !== 0 ? (
                            <Link
                              href={buildCashflowMovementsHref({ from: row.from, to: row.to })}
                              className={cn(
                                "font-medium",
                                FLOW_LINK_CLASS,
                                row.netCents > 0 ? "text-pulse-green" : "text-coral-red",
                              )}
                            >
                              {signedArs(row.netCents)}
                            </Link>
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
                        <Link
                          href={buildCashflowMovementsHref({
                            kind: "income",
                            from: totalFrom,
                            to: totalTo,
                          })}
                          className={cn("text-pulse-green", FLOW_LINK_CLASS)}
                        >
                          {ars(series.totalInflowsCents)}
                        </Link>
                      ) : (
                        <Dash />
                      )}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      {series.totalOutflowsCents > 0 ? (
                        <Link
                          href={buildCashflowMovementsHref({
                            kind: "expense",
                            from: totalFrom,
                            to: totalTo,
                          })}
                          className={cn("text-coral-red/90", FLOW_LINK_CLASS)}
                        >
                          {ars(series.totalOutflowsCents)}
                        </Link>
                      ) : (
                        <Dash />
                      )}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap">
                      {series.totalNetCents !== 0 ? (
                        <Link
                          href={buildCashflowMovementsHref({ from: totalFrom, to: totalTo })}
                          className={cn(
                            "font-medium",
                            FLOW_LINK_CLASS,
                            series.totalNetCents > 0 ? "text-pulse-green" : "text-coral-red",
                          )}
                        >
                          {signedArs(series.totalNetCents)}
                        </Link>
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

function FlowCell({
  label,
  value,
  href,
  tone,
}: {
  label: string
  value: string | null
  href?: string
  tone: "positive" | "negative" | "neutral"
}) {
  const valueClass = cn(
    "block text-[11px] font-medium leading-tight tracking-tight whitespace-nowrap sm:text-xs sm:tracking-normal",
    tone === "positive"
      ? "text-pulse-green"
      : tone === "negative"
        ? "text-coral-red/90"
        : "text-muted-foreground",
  )

  const content = (
    <>
      <span className="block text-[10px] leading-tight text-muted-foreground">{label}</span>
      <span className={valueClass}>{value ?? "—"}</span>
    </>
  )

  if (href && value) {
    return (
      <Link
        href={href}
        onClick={(e) => e.stopPropagation()}
        className="block min-w-0 space-y-0.5 rounded py-0.5 transition-colors hover:bg-accent/40"
      >
        {content}
      </Link>
    )
  }

  return <div className="min-w-0 space-y-0.5 py-0.5">{content}</div>
}
