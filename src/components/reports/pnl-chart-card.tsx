"use client"

import { useState } from "react"

import { DynamicPnlChart } from "@/components/charts/dynamic-charts"
import { InfoHint } from "@/components/info-hint"
import { Segmented } from "@/components/segmented"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { Currency } from "@/lib/money"
import type { ReportCurrency } from "@/lib/report-query"
import type { PnlChartPoint } from "@/lib/reports-pnl"

export function PnlChartCard({
  chart,
  initialCurrency = "ARS",
}: {
  chart: { ars: PnlChartPoint[]; usd: PnlChartPoint[] }
  initialCurrency?: ReportCurrency
}) {
  const [chartCurrency, setChartCurrency] = useState<Currency>(initialCurrency)

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5 text-base">
          Ingresos y gastos por mes
          <InfoHint label="Cómo se calcula: Ingresos y gastos por mes">
            Suma cuotas pagadas según su fecha de pago (criterio de lo percibido), sin mezclar
            monedas. Un resumen de tarjeta pagado con pesos cuenta en pesos; pagado con dólares, en
            dólares. Los cambios de dólares no son ingreso ni gasto.
          </InfoHint>
        </CardTitle>
        <CardAction>
          <Segmented
            label="Moneda del gráfico"
            size="sm"
            value={chartCurrency}
            onChange={setChartCurrency}
            options={[
              { value: "ARS", label: "$" },
              { value: "USD", label: "US$" },
            ]}
          />
        </CardAction>
      </CardHeader>
      <CardContent>
        <DynamicPnlChart
          data={chartCurrency === "USD" ? chart.usd : chart.ars}
          currency={chartCurrency}
        />
      </CardContent>
    </Card>
  )
}
