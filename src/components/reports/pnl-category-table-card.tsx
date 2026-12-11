"use client"

import { Fragment, useState } from "react"
import Link from "next/link"
import { ChevronDown, ChevronRight } from "lucide-react"

import { InfoHint } from "@/components/info-hint"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { categoryHue, hueColor } from "@/lib/category-color"
import { formatMoney, type Currency } from "@/lib/money"
import type { MovementQuery } from "@/lib/movement-query"
import {
  buildPnlCellHref,
  formatShortMonth,
  type PnlParentRow,
  type PnlReportView,
} from "@/lib/reports-pnl"
import { cn } from "@/lib/utils"

export type PnlTableView = Omit<PnlReportView, "summary" | "chart">

function formatAmountCompact(cents: number, currency: Currency): string {
  return formatMoney(cents, currency, cents % 100 === 0 ? 0 : 2)
}

function formatVar(pct: number | null): string {
  if (pct === null) return "—"
  const rounded = Math.round(pct * 10) / 10
  const sign = rounded > 0 ? "+" : ""
  return `${sign}${rounded.toLocaleString("es-AR", {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 1,
    maximumFractionDigits: 1,
  })}%`
}

function DualCurrencyCell({
  arsCents,
  usdCents,
  arsVarPct,
  usdVarPct,
  showVariation,
  href,
  muted,
}: {
  arsCents: number
  usdCents: number
  arsVarPct?: number | null
  usdVarPct?: number | null
  showVariation?: boolean
  href: string | null
  muted?: boolean
}) {
  if (arsCents === 0 && usdCents === 0) {
    return (
      <>
        <span className="text-muted-foreground">—</span>
        {showVariation && (
          <span className="text-muted-foreground block text-[11px] font-normal">—</span>
        )}
      </>
    )
  }

  const content = (
    <>
      {(arsCents !== 0 || usdCents === 0) && (
        <span className="block">{formatAmountCompact(arsCents, "ARS")}</span>
      )}
      {usdCents !== 0 && (
        <span
          className={cn(
            "block",
            arsCents !== 0 && "text-xs text-muted-foreground font-normal",
          )}
        >
          {formatAmountCompact(usdCents, "USD")}
        </span>
      )}
    </>
  )

  return (
    <>
      {href ? (
        <Link
          href={href}
          className={cn(
            "inline-block underline-offset-4 hover:underline",
            muted ? "hover:text-foreground" : "hover:text-paper",
          )}
        >
          {content}
        </Link>
      ) : (
        content
      )}
      {showVariation && (
        <span className="text-muted-foreground block text-[11px] font-normal">
          {arsCents !== 0 || usdCents === 0 ? formatVar(arsVarPct ?? null) : formatVar(usdVarPct ?? null)}
        </span>
      )}
    </>
  )
}

function CategorySectionRows({
  kind,
  title,
  totalLabel,
  rows,
  view,
  filters,
  expanded,
  toggle,
  showVariation,
}: {
  kind: "income" | "expense"
  title: string
  totalLabel: string
  rows: PnlParentRow[]
  view: PnlTableView
  filters: MovementQuery
  expanded: Set<string>
  toggle: (key: string) => void
  showVariation: boolean
}) {
  const { months, effectiveFrom, effectiveTo, totalsByMonth, grandTotal } = view
  const sectionTotalArs =
    kind === "income" ? grandTotal.ars.incomeCents : grandTotal.ars.expenseCents
  const sectionTotalUsd =
    kind === "income" ? grandTotal.usd.incomeCents : grandTotal.usd.expenseCents

  return (
    <>
      <TableRow className="bg-muted/30 hover:bg-muted/30">
        <TableCell
          colSpan={months.length + 2}
          className="py-1.5 text-xs font-medium text-muted-foreground"
        >
          {title}
        </TableCell>
      </TableRow>

      {rows.length === 0 ? (
        <TableRow className="hover:bg-transparent">
          <TableCell
            colSpan={months.length + 2}
            className="text-muted-foreground py-3 text-xs"
          >
            Sin {title.toLocaleLowerCase()} en este período.
          </TableCell>
        </TableRow>
      ) : (
        rows.map((row) => {
          const rowKey = `${kind}:${row.name}`
          const expandable = row.children.length > 0
          const isOpen = expanded.has(rowKey)
          const color = hueColor(row.hue ?? categoryHue(row.name))
          const canLink = row.categoryIds.length > 0

          return (
            <Fragment key={rowKey}>
              <TableRow>
                <TableCell className="sticky left-0 z-10 bg-card font-medium text-foreground">
                  <div className="flex items-center gap-1.5">
                    {expandable ? (
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-label={`${isOpen ? "Contraer" : "Expandir"} ${row.name}`}
                        onClick={() => toggle(rowKey)}
                        className="text-muted-foreground hover:text-foreground -ml-1 inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm"
                      >
                        {isOpen ? (
                          <ChevronDown className="size-3.5" />
                        ) : (
                          <ChevronRight className="size-3.5" />
                        )}
                      </button>
                    ) : (
                      <span aria-hidden className="inline-block w-5 shrink-0" />
                    )}
                    <span
                      aria-hidden
                      className="size-2.5 shrink-0 rounded-[2px]"
                      style={{ backgroundColor: color }}
                    />
                    <span className="truncate">{row.name}</span>
                  </div>
                </TableCell>

                {row.cells.map((cell) => {
                  const hasValue = cell.arsCents !== 0 || cell.usdCents !== 0
                  const href =
                    canLink && hasValue
                      ? buildPnlCellHref({
                          kind,
                          categoryIds: row.categoryIds,
                          month: cell.month,
                          effectiveFrom,
                          effectiveTo,
                          filters,
                        })
                      : null

                  return (
                    <TableCell key={cell.month} className="text-right tabular-nums">
                      <DualCurrencyCell
                        arsCents={cell.arsCents}
                        usdCents={cell.usdCents}
                        arsVarPct={cell.arsVariationPct}
                        usdVarPct={cell.usdVariationPct}
                        showVariation={showVariation}
                        href={href}
                      />
                    </TableCell>
                  )
                })}

                <TableCell className="text-right font-medium tabular-nums">
                  <DualCurrencyCell
                    arsCents={row.totalArsCents}
                    usdCents={row.totalUsdCents}
                    href={
                      canLink
                        ? buildPnlCellHref({
                            kind,
                            categoryIds: row.categoryIds,
                            month: null,
                            effectiveFrom,
                            effectiveTo,
                            filters,
                          })
                        : null
                    }
                  />
                </TableCell>
              </TableRow>

              {expandable &&
                isOpen &&
                row.children.map((child) => {
                  const childCanLink = child.categoryIds.length > 0
                  return (
                    <TableRow key={`${rowKey}:${child.name}`} className="bg-muted/15">
                      <TableCell className="sticky left-0 z-10 bg-card pl-9 text-muted-foreground">
                        <span className="truncate">{child.name}</span>
                      </TableCell>
                      {child.cells.map((cell) => {
                        const hasValue = cell.arsCents !== 0 || cell.usdCents !== 0
                        const href =
                          childCanLink && hasValue
                            ? buildPnlCellHref({
                                kind,
                                categoryIds: child.categoryIds,
                                month: cell.month,
                                effectiveFrom,
                                effectiveTo,
                                filters,
                              })
                            : null
                        return (
                          <TableCell
                            key={cell.month}
                            className="text-right text-muted-foreground tabular-nums"
                          >
                            <DualCurrencyCell
                              arsCents={cell.arsCents}
                              usdCents={cell.usdCents}
                              arsVarPct={cell.arsVariationPct}
                              usdVarPct={cell.usdVariationPct}
                              showVariation={showVariation}
                              href={href}
                              muted
                            />
                          </TableCell>
                        )
                      })}
                      <TableCell className="text-right text-muted-foreground tabular-nums">
                        <DualCurrencyCell
                          arsCents={child.totalArsCents}
                          usdCents={child.totalUsdCents}
                          href={
                            childCanLink
                              ? buildPnlCellHref({
                                  kind,
                                  categoryIds: child.categoryIds,
                                  month: null,
                                  effectiveFrom,
                                  effectiveTo,
                                  filters,
                                })
                              : null
                          }
                          muted
                        />
                      </TableCell>
                    </TableRow>
                  )
                })}
            </Fragment>
          )
        })
      )}

      <TableRow className="bg-muted/20 font-medium">
        <TableCell className="sticky left-0 z-10 bg-card text-foreground">
          {totalLabel}
        </TableCell>
        {totalsByMonth.map((m) => {
          const ars = kind === "income" ? m.incomeArsCents : m.expenseArsCents
          const usd = kind === "income" ? m.incomeUsdCents : m.expenseUsdCents
          const arsVar = kind === "income" ? m.incomeArsVarPct : m.expenseArsVarPct
          const usdVar = kind === "income" ? m.incomeUsdVarPct : m.expenseUsdVarPct
          const href =
            ars !== 0 || usd !== 0
              ? buildPnlCellHref({
                  kind,
                  categoryIds: filters.categoryIds,
                  month: m.month,
                  effectiveFrom,
                  effectiveTo,
                  filters,
                })
              : null

          return (
            <TableCell key={m.month} className="text-right tabular-nums">
              <DualCurrencyCell
                arsCents={ars}
                usdCents={usd}
                arsVarPct={arsVar}
                usdVarPct={usdVar}
                showVariation={showVariation}
                href={href}
              />
            </TableCell>
          )
        })}
        <TableCell className="text-right tabular-nums">
          <DualCurrencyCell
            arsCents={sectionTotalArs}
            usdCents={sectionTotalUsd}
            href={
              sectionTotalArs !== 0 || sectionTotalUsd !== 0
                ? buildPnlCellHref({
                    kind,
                    categoryIds: filters.categoryIds,
                    month: null,
                    effectiveFrom,
                    effectiveTo,
                    filters,
                  })
                : null
            }
          />
        </TableCell>
      </TableRow>
    </>
  )
}

export function PnlCategoryTableCard({
  view,
  filters,
}: {
  view: PnlTableView
  filters: MovementQuery
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const [showVariation, setShowVariation] = useState(false)

  function toggle(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const { incomeRows, expenseRows, months, totalsByMonth, grandTotal } = view

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5 text-base">
          Estado por categoría
          <InfoHint label="Cómo leer esta tabla">
            Cada celda muestra pesos y, debajo, dólares cuando los hay, sin convertir entre monedas.
            Tocá cualquier importe para ver esos movimientos en el listado.
          </InfoHint>
        </CardTitle>
        <CardAction>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={showVariation}
            onClick={() => setShowVariation((v) => !v)}
            className={cn(showVariation && "border-mist/40 bg-accent text-paper")}
          >
            Variación %
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="sticky left-0 z-10 min-w-44 bg-card">Categoría</TableHead>
              {months.map((m) => (
                <TableHead key={m} className="min-w-24 text-right">
                  {formatShortMonth(m)}
                </TableHead>
              ))}
              <TableHead className="min-w-28 text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <CategorySectionRows
              kind="income"
              title="Ingresos"
              totalLabel="Total ingresos"
              rows={incomeRows}
              view={view}
              filters={filters}
              expanded={expanded}
              toggle={toggle}
              showVariation={showVariation}
            />
            <CategorySectionRows
              kind="expense"
              title="Gastos"
              totalLabel="Total gastos"
              rows={expenseRows}
              view={view}
              filters={filters}
              expanded={expanded}
              toggle={toggle}
              showVariation={showVariation}
            />
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="sticky left-0 z-10 bg-card font-semibold text-paper">
                Resultado neto
              </TableCell>
              {totalsByMonth.map((m) => (
                <TableCell
                  key={m.month}
                  className="text-right font-semibold text-paper tabular-nums"
                >
                  <DualCurrencyCell
                    arsCents={m.netArsCents}
                    usdCents={m.netUsdCents}
                    arsVarPct={m.netArsVarPct}
                    usdVarPct={m.netUsdVarPct}
                    showVariation={showVariation}
                    href={null}
                  />
                </TableCell>
              ))}
              <TableCell className="text-right font-semibold text-paper tabular-nums">
                <DualCurrencyCell
                  arsCents={grandTotal.ars.netCents}
                  usdCents={grandTotal.usd.netCents}
                  href={null}
                />
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </CardContent>
    </Card>
  )
}
