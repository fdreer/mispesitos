import { Suspense } from "react"

import { ExchangeForm } from "@/components/exchange-form"
import { ExchangeHistory } from "@/components/exchange-history"
import { KpiCard } from "@/components/kpi-card"
import { CambiosSkeleton } from "@/components/page-skeletons"
import { todayInAr } from "@/lib/dates"
import { convertToArs, formatMoney, formatSignedMoney } from "@/lib/money"
import { fetchSuggestedRate, type RatePreference } from "@/lib/rate"
import { pluralize } from "@/lib/utils"
import { listExchanges, type ExchangeRow } from "@/server/queries"
import { requireSettings } from "@/server/session"

const RATE_FORMAT = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function summarizeExchanges(rows: ExchangeRow[]) {
  let boughtUsdCents = 0
  let boughtArsCents = 0
  let boughtCount = 0
  let soldUsdCents = 0
  let soldArsCents = 0
  let soldCount = 0

  for (const row of rows) {
    const arsCents = convertToArs(row.amountCents, Number(row.rate))
    if (row.direction === "buy") {
      boughtUsdCents += row.amountCents
      boughtArsCents += arsCents
      boughtCount += 1
    } else {
      soldUsdCents += row.amountCents
      soldArsCents += arsCents
      soldCount += 1
    }
  }

  return {
    boughtUsdCents,
    boughtArsCents,
    boughtCount,
    soldUsdCents,
    soldArsCents,
    soldCount,
    netUsdCents: boughtUsdCents - soldUsdCents,
    avgBuyRate: boughtUsdCents > 0 ? boughtArsCents / boughtUsdCents : null,
  }
}

async function CambiosBody() {
  const { user, settings } = await requireSettings()
  const today = todayInAr()
  const preferredRate = settings.preferredRate as RatePreference

  const [todosLosCambios, rate] = await Promise.all([
    listExchanges(user.id),
    fetchSuggestedRate(preferredRate),
  ])

  const newestFirst = todosLosCambios.toSorted((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const exchanges = newestFirst.filter((e) => e.date >= settings.initialBalanceDate)
  const anteriores = newestFirst.filter((e) => e.date < settings.initialBalanceDate)
  const summary = summarizeExchanges(exchanges)

  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <KpiCard
          title="Comprado"
          tooltip="Total de dólares comprados desde la fecha de tu saldo inicial."
          value={formatMoney(summary.boughtUsdCents, "USD")}
          valueClassName={summary.boughtCount === 0 ? "text-muted-foreground" : undefined}
          subtitle={
            summary.boughtCount === 0
              ? "Sin compras"
              : `${formatMoney(summary.boughtArsCents, "ARS", 0)} · ${pluralize(summary.boughtCount, "operación", "operaciones")}`
          }
        />

        <KpiCard
          title="Vendido"
          tooltip="Total de dólares vendidos desde la fecha de tu saldo inicial."
          value={formatMoney(summary.soldUsdCents, "USD")}
          valueClassName={summary.soldCount === 0 ? "text-muted-foreground" : undefined}
          subtitle={
            summary.soldCount === 0
              ? "Sin ventas"
              : `${formatMoney(summary.soldArsCents, "ARS", 0)} · ${pluralize(summary.soldCount, "operación", "operaciones")}`
          }
        />

        <KpiCard
          title="Neto en dólares"
          className="order-last col-span-2 sm:order-none sm:col-span-1"
          tooltip="Diferencia entre dólares comprados y vendidos desde tu saldo inicial. No incluye el saldo inicial ni ingresos/egresos en USD."
          value={
            summary.netUsdCents === 0
              ? formatMoney(0, "USD")
              : formatSignedMoney(summary.netUsdCents, "USD", undefined, 2)
          }
          valueClassName={
            summary.netUsdCents > 0
              ? "text-pulse-green"
              : summary.netUsdCents < 0
                ? "text-ember-orange"
                : "text-muted-foreground"
          }
          subtitle={
            summary.avgBuyRate !== null
              ? `Promedio compra $${RATE_FORMAT.format(summary.avgBuyRate)}`
              : "Balance de operaciones"
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start xl:grid-cols-[400px_minmax(0,1fr)]">
        <ExchangeForm
          buyRate={rate?.buyRate ?? null}
          sellRate={rate?.sellRate ?? null}
          preferredRate={preferredRate}
          today={today}
        />

        <ExchangeHistory
          exchanges={exchanges}
          anteriores={anteriores}
          initialBalanceDate={settings.initialBalanceDate}
        />
      </div>
    </>
  )
}

export default function CambiosPage() {
  return (
    <div className="space-y-6">
      <Suspense fallback={<CambiosSkeleton />}>
        <CambiosBody />
      </Suspense>
    </div>
  )
}
