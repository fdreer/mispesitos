import Link from "next/link"

import { InfoHint } from "@/components/info-hint"
import { KpiCard } from "@/components/kpi-card"
import { PnlCategoryTableCard } from "@/components/reports/pnl-category-table-card"
import { PnlChartCard } from "@/components/reports/pnl-chart-card"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { formatMoney } from "@/lib/money"
import type { MovementQuery } from "@/lib/movement-query"
import type { ReportCurrency } from "@/lib/report-query"
import type { PnlReportView } from "@/lib/reports-pnl"

function formatSavingsRate(pct: number | null): string {
  if (pct === null) return "—"
  return `${pct.toLocaleString("es-AR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`
}

export function PnlReport({
  view,
  initialCurrency = "ARS",
  filters,
  hasActiveFilters,
}: {
  view: PnlReportView
  initialCurrency?: ReportCurrency
  filters: MovementQuery
  hasActiveFilters: boolean
}) {
  const { summary, chart, incomeRows, expenseRows, months, effectiveFrom, effectiveTo, totalsByMonth, grandTotal } =
    view
  const hasAnyData = incomeRows.length > 0 || expenseRows.length > 0
  const hasUsd = summary.usd.incomeCents !== 0 || summary.usd.expenseCents !== 0

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <KpiCard
          title="Total ingresos"
          value={formatMoney(summary.ars.incomeCents, "ARS", 0)}
          subtitle={
            summary.usd.incomeCents !== 0
              ? formatMoney(summary.usd.incomeCents, "USD")
              : undefined
          }
        />

        <KpiCard
          title="Total gastos"
          value={formatMoney(summary.ars.expenseCents, "ARS", 0)}
          subtitle={
            summary.usd.expenseCents !== 0
              ? formatMoney(summary.usd.expenseCents, "USD")
              : undefined
          }
        />

        <KpiCard
          title="Resultado"
          value={formatMoney(summary.ars.netCents, "ARS", 0)}
          subtitle={hasUsd ? formatMoney(summary.usd.netCents, "USD") : undefined}
        />

        <KpiCard
          title="Tasa de ahorro"
          tooltip="Resultado neto dividido entre el total de ingresos del período, por moneda."
          value={formatSavingsRate(summary.ars.savingsRatePct)}
          subtitle={
            summary.usd.savingsRatePct !== null
              ? `US$: ${formatSavingsRate(summary.usd.savingsRatePct)}`
              : undefined
          }
        />
      </div>

      {hasAnyData ? (
        <>
          <PnlChartCard chart={chart} initialCurrency={initialCurrency} />
          <PnlCategoryTableCard
            view={{
              effectiveFrom,
              effectiveTo,
              months,
              incomeRows,
              expenseRows,
              totalsByMonth,
              grandTotal,
            }}
            filters={filters}
          />
        </>
      ) : (
        <>
          <Card size="sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-base">
                Ingresos y gastos por mes
                <InfoHint label="Cómo se calcula: Ingresos y gastos por mes">
                  Suma cuotas pagadas según su fecha de pago (criterio de lo percibido), sin
                  mezclar monedas. Un resumen de tarjeta pagado con pesos cuenta en pesos; pagado
                  con dólares, en dólares. Los cambios de dólares no son ingreso ni gasto.
                </InfoHint>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground py-8 text-center text-sm">
                No hay movimientos pagados en este período.
              </p>
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5 text-base">
                Estado por categoría
                <InfoHint label="Cómo leer esta tabla">
                  Cada celda muestra pesos y, debajo, dólares cuando los hay, sin convertir entre
                  monedas. Tocá cualquier importe para ver esos movimientos en el listado.
                </InfoHint>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <p className="text-muted-foreground text-sm">
                  {hasActiveFilters
                    ? "Ningún movimiento pagado entra en los filtros elegidos."
                    : "Todavía no tenés cuotas pagadas en este período."}
                </p>
                {hasActiveFilters && (
                  <Link
                    href="/informes"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Limpiar filtros
                  </Link>
                )}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
