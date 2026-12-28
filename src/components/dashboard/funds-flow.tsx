import Link from "next/link"
import { AlertCircle, AlertTriangle, ChevronRight } from "lucide-react"

import { FundsFlowInteractive } from "@/components/dashboard/funds-flow-interactive"
import { formatMoney } from "@/lib/money"
import type { CashflowOverdue, CashflowReportView } from "@/lib/reports-cashflow"
import { cn } from "@/lib/utils"

const ars = (cents: number) => formatMoney(cents, "ARS", 0)

function OverdueStrip({ overdue }: { overdue: CashflowOverdue }) {
  const hasExpenses = overdue.expenseCount > 0
  const hasIncomes = overdue.incomeCount > 0
  if (!hasExpenses && !hasIncomes) return null

  const href = hasExpenses
    ? "/egresos?vista=cuotas&status=overdue"
    : "/ingresos?vista=cuotas&status=overdue"

  const expenseLabel =
    overdue.expenseCents > 0
      ? ars(overdue.expenseCents)
      : overdue.unconvertedUsdExpenseCents > 0
        ? formatMoney(overdue.unconvertedUsdExpenseCents, "USD")
        : null

  const incomeLabel =
    overdue.incomeCents > 0
      ? ars(overdue.incomeCents)
      : overdue.unconvertedUsdIncomeCents > 0
        ? formatMoney(overdue.unconvertedUsdIncomeCents, "USD")
        : null

  return (
    <Link
      href={href}
      className={cn(
        "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors",
        hasExpenses
          ? "border-coral-red/35 bg-coral-red/10 hover:bg-coral-red/15"
          : "border-ember-orange/35 bg-ember-orange/10 hover:bg-ember-orange/15",
      )}
    >
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
        <AlertCircle
          className={cn(
            "size-3.5 shrink-0",
            hasExpenses ? "text-coral-red" : "text-ember-orange",
          )}
          aria-hidden
        />
        <span className={cn("font-medium", hasExpenses ? "text-coral-red" : "text-ember-orange")}>
          Vencido:
        </span>
        {expenseLabel && (
          <span className="font-medium text-coral-red">Sale {expenseLabel}</span>
        )}
        {expenseLabel && incomeLabel && (
          <span className="text-muted-foreground" aria-hidden>
            ·
          </span>
        )}
        {incomeLabel && (
          <span className={cn(hasExpenses ? "text-foreground" : "font-medium text-paper")}>
            Entra {incomeLabel}
          </span>
        )}
      </span>
      <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  )
}

/**
 * El flujo de fondos de los próximos meses: alertas, strip compacto accionable
 * para lo vencido (fuera de la serie temporal) y el bloque interactivo con
 * bandas sincronizadas Stock + Flujo, inspector superior y tabla/detalle.
 */
export function FundsFlow({ view }: { view: CashflowReportView }) {
  const {
    rows,
    overdue,
    negativeAlert,
    missingRateForUsd,
    currentBalanceCents,
    projectedEndBalanceCents,
  } = view
  const hasOverdue = overdue.expenseCount > 0 || overdue.incomeCount > 0

  return (
    <div className="space-y-3">
      {(negativeAlert || missingRateForUsd) && (
        <div className="space-y-2">
          {negativeAlert && (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-coral-red/40 bg-coral-red/10 px-3 py-2 text-sm text-paper"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-coral-red" aria-hidden />
              <span>
                En {negativeAlert.periodLabel} te faltarían{" "}
                <span className="font-medium tabular-nums">{ars(negativeAlert.shortageCents)}</span>
                {negativeAlert.includesOverdue && (
                  <span className="text-muted-foreground"> (contando lo vencido)</span>
                )}
                .
              </span>
            </p>
          )}
          {missingRateForUsd && (
            <p
              role="status"
              className="flex items-start gap-2 rounded-lg border border-ember-orange/40 bg-ember-orange/10 px-3 py-2 text-sm"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-ember-orange" aria-hidden />
              <span>
                Sin cotización oficial del dólar: los importes en dólares no entran en la proyección.
              </span>
            </p>
          )}
        </div>
      )}

      {hasOverdue && <OverdueStrip overdue={overdue} />}

      {rows.length > 0 && (
        <FundsFlowInteractive
          rows={rows}
          currentBalanceCents={currentBalanceCents}
          projectedEndBalanceCents={projectedEndBalanceCents}
        />
      )}
    </div>
  )
}
