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
  const detailsListId = useId()
  const desktopTableId = useId()

  const series = useMemo(
    () => buildCashflowChartSeries(rows, currentBalanceCents),
    [rows, currentBalanceCents],
  )

  if (rows.length === 0) return null

  const totalFrom = rows[0].from
  const totalTo = rows[rows.length - 1].to

  return (
    <div className="space-y-3">
      {/* Gráfico combinado: Ingresos, Egresos y Saldo acumulado */}
      <DynamicCashflowChart
        rows={rows}
        currentBalanceCents={currentBalanceCents}
        interactiveMode="tooltip"
        height={240}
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
                const periodLabel = formatCashflowPeriodLabel(row.key, row.label)
                return (
                  <li key={row.key} className="space-y-0.5 px-1.5 py-2.5">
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
                            <Link
                              href={buildCashflowMovementsHref({
                                kind: "income",
                                from: row.from,
                                to: row.to,
                              })}
                              className={cn("text-pulse-green", FLOW_LINK_CLASS)}
                            >
                              Entra {ars(row.inflowsCents)}
                            </Link>
                          )}
                          {row.inflowsCents > 0 && row.outflowsCents > 0 && " · "}
                          {row.outflowsCents > 0 && (
                            <Link
                              href={buildCashflowMovementsHref({
                                kind: "expense",
                                from: row.from,
                                to: row.to,
                              })}
                              className={cn("text-coral-red/90", FLOW_LINK_CLASS)}
                            >
                              Sale {ars(row.outflowsCents)}
                            </Link>
                          )}
                          {" · "}
                          {row.netCents !== 0 ? (
                            <Link
                              href={buildCashflowMovementsHref({ from: row.from, to: row.to })}
                              className={cn(
                                "font-medium",
                                FLOW_LINK_CLASS,
                                row.netCents > 0 ? "text-pulse-green" : "text-coral-red",
                              )}
                            >
                              Neto {signedArs(row.netCents)}
                            </Link>
                          ) : (
                            <span className="font-medium text-muted-foreground">
                              Neto {signedArs(row.netCents)}
                            </span>
                          )}
                        </>
                      )}
                    </p>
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
                  {series.totalInflowsCents > 0 ? (
                    <Link
                      href={buildCashflowMovementsHref({
                        kind: "income",
                        from: totalFrom,
                        to: totalTo,
                      })}
                      className={cn("text-pulse-green", FLOW_LINK_CLASS)}
                    >
                      Entra {ars(series.totalInflowsCents)}
                    </Link>
                  ) : (
                    <span>Entra {ars(series.totalInflowsCents)}</span>
                  )}
                  {" · "}
                  {series.totalOutflowsCents > 0 ? (
                    <Link
                      href={buildCashflowMovementsHref({
                        kind: "expense",
                        from: totalFrom,
                        to: totalTo,
                      })}
                      className={cn("text-coral-red/90", FLOW_LINK_CLASS)}
                    >
                      Sale {ars(series.totalOutflowsCents)}
                    </Link>
                  ) : (
                    <span>Sale {ars(series.totalOutflowsCents)}</span>
                  )}
                  {" · "}
                  {series.totalNetCents !== 0 ? (
                    <Link
                      href={buildCashflowMovementsHref({ from: totalFrom, to: totalTo })}
                      className={cn(
                        "font-medium",
                        FLOW_LINK_CLASS,
                        series.totalNetCents > 0 ? "text-pulse-green" : "text-coral-red",
                      )}
                    >
                      Neto {signedArs(series.totalNetCents)}
                    </Link>
                  ) : (
                    <span className="font-medium text-muted-foreground">
                      Neto {signedArs(series.totalNetCents)}
                    </span>
                  )}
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
