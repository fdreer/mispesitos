"use client"

import { useState } from "react"
import Link from "next/link"

import { DynamicCategoryPie, DynamicMonthlyBars } from "@/components/charts/dynamic-charts"
import { InfoHint } from "@/components/info-hint"
import { Segmented } from "@/components/segmented"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { SpendGroup } from "@/lib/category-tree"
import type { MonthlyBarPoint } from "@/lib/dashboard-view"
import { formatMoney, type Currency } from "@/lib/money"

const CURRENCY_OPTIONS = [
  { value: "ARS", label: "$" },
  { value: "USD", label: "US$" },
] as const

const LINK_CLASS =
  "text-muted-foreground text-xs underline underline-offset-2 hover:text-foreground"

export function CategorySpendCard({ data }: { data: { ars: SpendGroup[]; usd: SpendGroup[] } }) {
  const [currency, setCurrency] = useState<Currency>("ARS")
  const hasAny = data.ars.length > 0 || data.usd.length > 0

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5 text-base">
          Gastos de este mes
          <InfoHint label="Cómo se calcula: Gastos de este mes">
            Suma lo que pagaste este mes, por la fecha de pago de cada cuota, separado por moneda.
            Un resumen de tarjeta pagado con pesos cuenta en pesos; pagado con dólares, en dólares.
          </InfoHint>
        </CardTitle>
        <CardDescription className="text-xs">Por categoría</CardDescription>
        {hasAny && (
          <CardAction>
            <Segmented
              label="Moneda de gastos por categoría"
              size="sm"
              value={currency}
              onChange={setCurrency}
              options={CURRENCY_OPTIONS}
            />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <DynamicCategoryPie data={data} currency={currency} onCurrencyChange={setCurrency} />
      </CardContent>
    </Card>
  )
}

export function MonthlyHistoryCard({
  data,
  historyMonths,
  monthIncomeArsCents,
  monthIncomeUsdCents,
  monthExpenseArsCents,
  monthExpenseUsdCents,
}: {
  data: { ars: MonthlyBarPoint[]; usd: MonthlyBarPoint[] }
  historyMonths: number
  monthIncomeArsCents: number
  monthIncomeUsdCents: number
  monthExpenseArsCents: number
  monthExpenseUsdCents: number
}) {
  const [currency, setCurrency] = useState<Currency>("ARS")
  const incomeCents = currency === "USD" ? monthIncomeUsdCents : monthIncomeArsCents
  const expenseCents = currency === "USD" ? monthExpenseUsdCents : monthExpenseArsCents
  const digits = currency === "USD" ? 2 : 0

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5 text-base">
          Cobrado y pagado
          <InfoHint label="Cómo se calcula: Cobrado y pagado">
            Con el mismo criterio que la torta: cada cuota cobrada o pagada, en el mes de su fecha
            de pago, sin mezclar monedas. Lo pendiente no entra hasta que lo marcás pagado.
          </InfoHint>
        </CardTitle>
        <CardDescription className="text-xs">Últimos {historyMonths} meses</CardDescription>
        <CardAction className="flex items-center gap-3">
          <Segmented
            label="Moneda de ingresos y gastos"
            size="sm"
            value={currency}
            onChange={setCurrency}
            options={CURRENCY_OPTIONS}
          />
          <Link href="/informes?tab=ingresos-gastos" className={LINK_CLASS}>
            Ver informe
          </Link>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground tabular-nums">
          Este mes · Ingresos:{" "}
          <span className="font-medium text-foreground">
            {formatMoney(incomeCents, currency, digits)}
          </span>
          {" · "}Gastos:{" "}
          <span className="font-medium text-foreground">
            {formatMoney(expenseCents, currency, digits)}
          </span>
        </p>
        <DynamicMonthlyBars data={data} currency={currency} onCurrencyChange={setCurrency} />
      </CardContent>
    </Card>
  )
}
