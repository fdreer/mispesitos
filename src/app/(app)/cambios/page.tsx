import { Suspense } from "react"
import { ArrowLeftRight, Info } from "lucide-react"

import { DeleteMovementButton } from "@/components/delete-movement-button"
import { ExchangeForm } from "@/components/exchange-form"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { formatIsoForDisplay, todayInAr } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { fetchSuggestedRate, type RatePreference } from "@/lib/rate"
import { listExchanges, type ExchangeRow } from "@/server/queries"
import { requireSettings } from "@/server/session"

const RATE_FORMAT = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

function FilaDeCambio({ exchange }: { exchange: ExchangeRow }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5">
      <div className="flex min-w-0 items-center gap-2">
        <Badge variant={exchange.direction === "buy" ? "success" : "warning"}>
          {exchange.direction === "buy" ? "Compra" : "Venta"}
        </Badge>
        <span className="truncate text-muted-foreground text-sm tabular-nums">
          {formatIsoForDisplay(exchange.date)} · a {RATE_FORMAT.format(Number(exchange.rate))}
        </span>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <span className="tabular-nums">{formatMoney(exchange.amountCents, "USD")}</span>
        <DeleteMovementButton id={exchange.id} description={exchange.description} />
      </div>
    </li>
  )
}

async function CambiosBody() {
  const { user, settings } = await requireSettings()
  const today = todayInAr()

  const [todosLosCambios, rate] = await Promise.all([
    listExchanges(user.id),
    fetchSuggestedRate(settings.preferredRate as RatePreference),
  ])

  const exchanges = todosLosCambios.filter((e) => e.date >= settings.initialBalanceDate)
  const anteriores = todosLosCambios.filter((e) => e.date < settings.initialBalanceDate)

  return (
    <>
      <ExchangeForm buyRate={rate?.buyRate ?? null} sellRate={rate?.sellRate ?? null} today={today} />

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-base">Operaciones</CardTitle>
        </CardHeader>
        <CardContent>
          {exchanges.length === 0 ? (
            <Empty className="border-0 py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ArrowLeftRight aria-hidden />
                </EmptyMedia>
                <EmptyTitle>Sin operaciones todavía</EmptyTitle>
                <EmptyDescription>
                  Todavía no registraste ninguna compra ni venta de dólares.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="divide-y">
              {exchanges.map((e) => (
                <FilaDeCambio key={e.id} exchange={e} />
              ))}
            </ul>
          )}

          {anteriores.length > 0 && (
            <div className="mt-6 space-y-3 border-t pt-4">
              <Alert>
                <Info aria-hidden />
                <AlertDescription>
                  {anteriores.length === 1
                    ? "Hay 1 operación anterior"
                    : `Hay ${anteriores.length} operaciones anteriores`}{" "}
                  al {formatIsoForDisplay(settings.initialBalanceDate)}, la fecha de tu saldo
                  inicial. No afectan tu saldo actual. Si la fecha quedó mal tipeada, borralas y
                  cargalas de nuevo.
                </AlertDescription>
              </Alert>
              <ul className="divide-y opacity-60">
                {anteriores.map((e) => (
                  <FilaDeCambio key={e.id} exchange={e} />
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  )
}

function CambiosSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <Skeleton className="h-[180px] rounded-lg" />
      <Skeleton className="h-[140px] rounded-lg" />
    </div>
  )
}

export default function CambiosPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Suspense fallback={<CambiosSkeleton />}>
        <CambiosBody />
      </Suspense>
    </div>
  )
}
