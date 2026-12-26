import { Suspense } from "react"
import Link from "next/link"
import { CreditCard as CreditCardIcon } from "lucide-react"

import { CardArchiveButton } from "@/components/cards/card-archive-button"
import { CardDialog } from "@/components/cards/card-dialog"
import { CardSwatch } from "@/components/cards/card-ui"
import {
  CardsTable,
  type CardStatementSummary,
  type CardView,
} from "@/components/cards/cards-table"
import { shortDate, statementState } from "@/components/cards/statement-status"
import { KpiCard } from "@/components/kpi-card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { TarjetasSkeleton } from "@/components/page-skeletons"
import { availableCredit, cardColor, cardOverview, formatPeriod } from "@/lib/cards"
import { formatIsoForDisplay, formatRelativeDue, todayInAr, type IsoDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { pluralize } from "@/lib/utils"
import { type StatementRow } from "@/server/card-queries"
import { getCardsOverviewData } from "@/server/page-data"
import { resolveOfficialRate } from "@/server/rate"
import { requireSettings } from "@/server/session"

/**
 * Las tres cifras que se vienen a mirar: lo que hay que pagar de resúmenes
 * cerrados, el próximo vencimiento y lo que se viene acumulando.
 */
function Overview({ views, today }: { views: CardView[]; today: IsoDate }) {
  const toPay = views
    .map((v) => ({ v, s: v.current }))
    .filter(
      (x): x is { v: CardView; s: CardStatementSummary } =>
        x.s !== null && ["due", "overdue"].includes(statementState(x.s, today)),
    )
  const toPayArs = toPay.reduce((acc, x) => acc + x.s.totals.arsCents, 0)
  const toPayUsd = toPay.reduce((acc, x) => acc + x.s.totals.usdCents, 0)
  const overdue = toPay.filter((x) => statementState(x.s, today) === "overdue").length
  const next = toPay.toSorted((a, b) => (a.s.dueDate < b.s.dueDate ? -1 : 1))[0]

  const openArs = views.reduce((acc, v) => acc + v.open.totals.arsCents, 0)
  const openUsd = views.reduce((acc, v) => acc + v.open.totals.usdCents, 0)
  const openCount = views.reduce((acc, v) => acc + v.open.totals.count, 0)

  return (
    <div className="grid min-w-0 flex-1 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:max-w-4xl">
      <KpiCard
        title="A pagar"
        tooltip="Resúmenes que ya cerraron y todavía no pagaste, de todas las tarjetas activas."
        value={formatMoney(toPayArs, "ARS", 0)}
        subtitle={
          <>
            {toPayUsd > 0 && <>{`+ ${formatMoney(toPayUsd, "USD")} · `}</>}
            {toPay.length === 0 ? (
              "Nada pendiente"
            ) : (
              <>
                {pluralize(toPay.length, "resumen", "resúmenes")}
                {overdue > 0 && (
                  <span className="text-coral-red">
                    {" "}
                    · {pluralize(overdue, "vencido", "vencidos")}
                  </span>
                )}
              </>
            )}
          </>
        }
      />

      <KpiCard
        title="Próximo vencimiento"
        className="order-last col-span-2 sm:order-none sm:col-span-1"
        value={next ? formatIsoForDisplay(next.s.dueDate) : "—"}
        valueClassName={next ? undefined : "text-muted-foreground"}
        subtitle={
          next ? (
            <>
              <span className={overdue > 0 ? "text-coral-red" : undefined}>
                {formatRelativeDue(next.s.dueDate, today, shortDate(next.s.dueDate))}
              </span>{" "}
              · {next.v.card.name}
            </>
          ) : (
            "Sin resúmenes por pagar"
          )
        }
        href={next ? `/tarjetas/${next.v.card.id}?periodo=${next.s.period}` : undefined}
        linkLabel={next ? `${next.v.card.name} · ${formatPeriod(next.s.period)}` : undefined}
      />

      <KpiCard
        title="En curso"
        tooltip="Lo que ya cargaste en los resúmenes abiertos. Se paga cuando cada uno cierre y venza."
        value={formatMoney(openArs, "ARS", 0)}
        subtitle={
          <>
            {openUsd > 0 && <>{`+ ${formatMoney(openUsd, "USD")} · `}</>}
            {pluralize(openCount, "compra", "compras")}
          </>
        }
      />
    </div>
  )
}

async function TarjetasBody() {
  const { user, settings } = await requireSettings()
  const today = todayInAr()
  const [{ cards, statements, unpaid }, officialRate] = await Promise.all([
    getCardsOverviewData(user.id),
    resolveOfficialRate(user.id, settings),
  ])

  const archived = cards.filter((c) => c.archived)
  const officialSellRate = officialRate?.venta ?? null

  if (cards.length === 0) {
    return (
      <Empty className="rounded-xl bg-foreground/[0.02] px-6 py-12">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CreditCardIcon aria-hidden />
          </EmptyMedia>
          <EmptyTitle>Todavía no cargaste ninguna tarjeta</EmptyTitle>
          <EmptyDescription>
            Cada compra con tarjeta cae en su resumen y cuenta como gasto el día que pagás el
            resumen.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <CardDialog />
        </EmptyContent>
      </Empty>
    )
  }

  const views: CardView[] = cards
    .filter((c) => !c.archived)
    .map((card) => {
      const own: StatementRow[] = statements.filter((s) => s.cardId === card.id)
      const { open, current } = cardOverview(card, own, today)
      return {
        card,
        color: cardColor(card),
        open: own.find((s) => s.period === open.period) ?? open,
        current: current ? (own.find((s) => s.period === current.period) ?? current) : null,
        available: availableCredit(
          card.creditLimitCents,
          unpaid.filter((i) => i.cardId === card.id),
          officialSellRate,
        ),
      }
    })

  return (
    <>
      {views.length > 0 ? (
        <>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="order-first flex justify-end lg:order-last lg:shrink-0">
              <CardDialog />
            </div>
            <Overview views={views} today={today} />
          </div>
          <CardsTable views={views} today={today} />
        </>
      ) : (
        <div className="flex justify-end">
          <CardDialog />
        </div>
      )}

      {archived.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-muted-foreground text-xs font-medium">
            Archivadas · {archived.length}
          </h2>
          <ul className="divide-y divide-foreground/[0.05] overflow-hidden rounded-xl bg-foreground/[0.02]">
            {archived.map((card) => (
              <li key={card.id} className="flex items-center justify-between gap-2 py-1.5 pr-2 pl-4">
                <Link
                  href={`/tarjetas/${card.id}`}
                  className="text-muted-foreground flex min-w-0 items-center gap-2.5 text-sm hover:text-foreground"
                >
                  <CardSwatch color={cardColor(card)} className="opacity-50" />
                  <span className="truncate">{card.name}</span>
                </Link>
                <CardArchiveButton id={card.id} name={card.name} archived />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

export default function TarjetasPage() {
  return (
    <div className="space-y-6">
      <Suspense fallback={<TarjetasSkeleton />}>
        <TarjetasBody />
      </Suspense>
    </div>
  )
}
