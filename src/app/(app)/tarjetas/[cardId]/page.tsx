import { Suspense } from "react"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ChevronLeft, ChevronRight, Info } from "lucide-react"
import { z } from "zod"

import { PageTitle } from "@/components/app-header"
import { CardArchiveButton } from "@/components/cards/card-archive-button"
import { CardDialog } from "@/components/cards/card-dialog"
import {
  PayStatementButton,
  StatementDatesButton,
  UnpayStatementButton,
  type StatementForActions,
} from "@/components/cards/statement-actions"
import { CardSwatch, CreditUsage, MoneyStack, StatLabel } from "@/components/cards/card-ui"
import {
  relativeDay,
  StatementBadge,
  statementState,
  type StatementState,
} from "@/components/cards/statement-status"
import { CategoryBadge } from "@/components/category-badge"
import { LinkPending } from "@/components/link-pending"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  addPeriods,
  availableCredit,
  cardColor,
  cardOverview,
  effectiveStatementRate,
  formatPeriod,
  isValidPeriod,
  proposeStatementDates,
  type StatementSummary,
} from "@/lib/cards"
import { categoryLabels } from "@/lib/category-tree"
import { formatIsoForDisplay, todayInAr } from "@/lib/dates"
import { convertToArs, formatMoney } from "@/lib/money"
import { assertCurrency } from "@/lib/movement-asserts"
import { fetchSuggestedRate, type RatePreference } from "@/lib/rate"
import { cn } from "@/lib/utils"
import { listStatementInstallments } from "@/server/card-queries"
import { getCardDetailData, getStatementDetailData } from "@/server/page-data"
import type { Category } from "@/server/queries"
import { resolveOfficialRate } from "@/server/rate"
import { requireSettings } from "@/server/session"

type Props = {
  params: Promise<{ cardId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function TarjetaPage({ params, searchParams }: Props) {
  const [{ cardId }, rawSearch] = await Promise.all([params, searchParams])
  if (!z.uuid().safeParse(cardId).success) notFound()

  const { user, settings } = await requireSettings()
  const today = todayInAr()
  // La tarjeta sale junto con todo lo que no depende del resumen elegido:
  // una sola transacción, y las cotizaciones en paralelo.
  const [{ card, statements, categories, unpaid }, officialRate, suggested] = await Promise.all([
    getCardDetailData(user.id, cardId),
    resolveOfficialRate(user.id, settings),
    fetchSuggestedRate(settings.preferredRate as RatePreference),
  ])
  if (!card) notFound()
  const { open, current } = cardOverview(card, statements, today)

  const rawPeriod = rawSearch.periodo
  const requested = typeof rawPeriod === "string" && isValidPeriod(rawPeriod) ? rawPeriod : null
  const period =
    requested ?? (current && current.paidDate === null && current.totals.count > 0 ? current.period : open.period)

  const statement: StatementSummary & { usdPaidArsCents?: number | null } =
    statements.find((s) => s.period === period) ?? {
      ...proposeStatementDates(card, period),
      id: null,
      paidDate: null,
      totals: { arsCents: 0, usdCents: 0, count: 0 },
    }

  const needsUsdPaymentInfo = statement.totals.usdCents > 0 && statement.paidDate === null
  const { usdBalanceCents } = needsUsdPaymentInfo
    ? await getStatementDetailData(user.id, settings, today, null, true)
    : { usdBalanceCents: 0 }
  const suggestedRate = needsUsdPaymentInfo ? suggested : null

  const forActions: StatementForActions = {
    id: statement.id,
    cardId: card.id,
    cardName: card.name,
    period: statement.period,
    closingDate: statement.closingDate,
    dueDate: statement.dueDate,
    paidDate: statement.paidDate,
    arsCents: statement.totals.arsCents,
    usdCents: statement.totals.usdCents,
    count: statement.totals.count,
  }

  const periods = [...new Set([...statements.map((s) => s.period), open.period, period])].sort()
  const usdPaidArsCents = statement.usdPaidArsCents ?? null
  const effRate =
    usdPaidArsCents !== null
      ? effectiveStatementRate(usdPaidArsCents, statement.totals.usdCents)
      : null
  const officialSellRate = officialRate?.venta ?? null

  const color = cardColor(card)
  const available = availableCredit(card.creditLimitCents, unpaid, officialSellRate)
  const stateByPeriod = new Map<string, StatementState>(
    statements.map((s) => [s.period, statementState(s, today)]),
  )
  const isOpen = statement.closingDate >= today
  const state = statementState(statement, today)
  const showUsdNote =
    usdPaidArsCents !== null ||
    (statement.paidDate === null && statement.totals.usdCents > 0 && officialSellRate !== null)

  return (
    <div className="space-y-5">
      <PageTitle title={card.name} />

      {/* La tarjeta: su ciclo y las acciones sobre ella. */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <CardSwatch color={color} className="h-4 w-6" />
          <p className="text-muted-foreground text-sm">
            Cierra el {card.closingDay} y vence el {card.dueDay} de cada mes
          </p>
          {card.archived && <Badge variant="secondary">Archivada</Badge>}
        </div>
        <div className="flex items-center gap-1">
          <CardDialog card={card} />
          <CardArchiveButton id={card.id} name={card.name} archived={card.archived} />
        </div>
      </div>

      <nav aria-label="Resúmenes" className="flex items-center gap-1">
        <Link
          href={`/tarjetas/${card.id}?periodo=${addPeriods(period, -1)}`}
          aria-label="Resumen anterior"
          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        >
          <ChevronLeft />
        </Link>
        <ul className="flex min-w-0 gap-0.5 overflow-x-auto rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] p-0.5 [scrollbar-width:none]">
          {periods.map((p) => {
            const pState = stateByPeriod.get(p)
            const active = p === period
            return (
              <li key={p} className="shrink-0">
                <Link
                  href={`/tarjetas/${card.id}?periodo=${p}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                    active
                      ? "bg-foreground/[0.08] text-paper shadow-sm"
                      : "text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground",
                  )}
                >
                  <LinkPending className="inline-flex items-center gap-1.5">
                    {pState && STATE_DOT[pState] && (
                      <span aria-hidden className={cn("size-1.5 rounded-full", STATE_DOT[pState])} />
                    )}
                    {formatPeriod(p)}
                    {pState && STATE_LABEL[pState] && (
                      <span className="sr-only"> ({STATE_LABEL[pState]})</span>
                    )}
                  </LinkPending>
                </Link>
              </li>
            )
          })}
        </ul>
        <Link
          href={`/tarjetas/${card.id}?periodo=${addPeriods(period, 1)}`}
          aria-label="Resumen siguiente"
          className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
        >
          <ChevronRight />
        </Link>
      </nav>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        {/* Izquierda: el resumen elegido, leído de arriba abajo. */}
        <div className="space-y-4">
          <Card size="sm" className="gap-0 py-0">
            <div className="flex items-center justify-between gap-2 px-4 pt-4">
              <h2 className="text-sm font-medium text-paper">
                Resumen de {formatPeriod(statement.period)}
              </h2>
              <StatementBadge statement={statement} today={today} />
            </div>

            <div className="space-y-1 px-4 pt-3 pb-4">
              <StatLabel>{isOpen ? "Acumulado hasta hoy" : "Total del resumen"}</StatLabel>
              <MoneyStack
                arsCents={statement.totals.arsCents}
                usdCents={statement.totals.usdCents}
                size="xl"
              />
            </div>

            <dl className="divide-y divide-foreground/[0.05] border-t border-foreground/[0.05] text-sm">
              <DateRow
                label="Cierre"
                date={formatIsoForDisplay(statement.closingDate)}
                relative={`${isOpen ? "cierra" : "cerró"} ${relativeDay(statement.closingDate, today)}`}
              />
              <DateRow
                label="Vencimiento"
                date={formatIsoForDisplay(statement.dueDate)}
                relative={`${statement.dueDate >= today ? "vence" : "venció"} ${relativeDay(statement.dueDate, today)}`}
                alert={state === "overdue"}
              />
            </dl>

            {showUsdNote && (
              <div className="text-muted-foreground mx-4 mb-4 flex gap-2 rounded-lg bg-foreground/[0.03] px-3 py-2.5 text-xs tabular-nums">
                <Info className="mt-px size-3.5 shrink-0" aria-hidden />
                {usdPaidArsCents !== null ? (
                  <p>
                    Los {formatMoney(statement.totals.usdCents, "USD")} se pagaron con{" "}
                    <span className="text-foreground">{formatMoney(usdPaidArsCents, "ARS")}</span>
                    {effRate !== null &&
                      ` (TC efectivo ${formatMoney(Math.round(effRate * 100), "ARS")})`}
                    .
                  </p>
                ) : (
                  <p>
                    Si pagás los {formatMoney(statement.totals.usdCents, "USD")} en pesos serían{" "}
                    <span className="text-foreground">
                      ≈{" "}
                      {formatMoney(
                        convertToArs(statement.totals.usdCents, officialSellRate ?? 0),
                        "ARS",
                      )}
                    </span>{" "}
                    al oficial vendedor de hoy.
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2 border-t border-foreground/[0.05] p-4 [&>button]:flex-1">
              <StatementDatesButton statement={forActions} />
              {statement.paidDate ? (
                <UnpayStatementButton statement={forActions} />
              ) : (
                <PayStatementButton
                  statement={forActions}
                  today={today}
                  officialSellRate={officialSellRate}
                  suggestedBuyRate={suggestedRate?.buyRate ?? null}
                  usdBalanceCents={usdBalanceCents}
                />
              )}
            </div>
          </Card>

          {available !== null && card.creditLimitCents !== null && (
            <Card size="sm" className="px-4">
              <CreditUsage
                limitCents={card.creditLimitCents}
                availableCents={available.arsCents}
                unconvertedUsdCents={available.unconvertedUsdCents}
                color={color}
              />
            </Card>
          )}
        </div>

        {/* Derecha: las compras que forman el resumen. */}
        <Suspense key={statement.id ?? period} fallback={<StatementPurchasesSkeleton />}>
          <StatementPurchases
            userId={user.id}
            statementId={statement.id}
            categories={categories}
            isOpen={isOpen}
          />
        </Suspense>
      </div>
    </div>
  )
}

async function StatementPurchases({
  userId,
  statementId,
  categories,
  isOpen,
}: {
  userId: string
  statementId: string | null
  categories: Category[]
  isOpen: boolean
}) {
  const installments = statementId ? await listStatementInstallments(userId, statementId) : []
  const labels = categoryLabels(categories)

  return (
    <Card size="sm" className="gap-0 py-0">
      <div className="text-muted-foreground flex items-center justify-between border-b border-foreground/[0.05] px-4 py-3 text-xs">
        <span>Compras · {installments.length}</span>
        {installments.length > 0 && <span>Importe</span>}
      </div>
      {installments.length === 0 ? (
        <p className="text-muted-foreground px-4 py-6 text-sm">
          {isOpen ? "Todavía no hay compras en este resumen." : "No hubo compras en este resumen."}
        </p>
      ) : (
        <ul className="divide-y divide-foreground/[0.05]">
          {installments.map((i) => {
            const label = i.categoryId ? labels.get(i.categoryId) : undefined
            return (
              <li
                key={i.id}
                className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-foreground/[0.015]"
              >
                <div className="min-w-0 space-y-1">
                  <p className="flex min-w-0 items-center gap-2 text-sm">
                    <span className="truncate text-paper">{i.description}</span>
                    {i.total > 1 && (
                      <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                        Cuota {i.number}/{i.total}
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs tabular-nums">
                    {formatIsoForDisplay(i.date)}
                    {label && <CategoryBadge {...label} />}
                  </p>
                </div>
                <span className="shrink-0 text-sm text-paper tabular-nums">
                  {formatMoney(i.amountCents, assertCurrency(i.currency))}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

function StatementPurchasesSkeleton() {
  return (
    <Card size="sm" className="gap-0 py-0" aria-hidden>
      <div className="border-b border-foreground/[0.05] px-4 py-3">
        <div className="h-3.5 w-24 animate-pulse rounded bg-foreground/[0.04]" />
      </div>
      <div className="divide-y divide-foreground/[0.05]">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="space-y-1.5">
              <div className="h-4 w-40 animate-pulse rounded bg-foreground/[0.04]" />
              <div className="h-3 w-24 animate-pulse rounded bg-foreground/[0.03]" />
            </div>
            <div className="h-4 w-20 animate-pulse rounded bg-foreground/[0.04]" />
          </div>
        ))}
      </div>
    </Card>
  )
}

/** Una fecha del resumen como renglón: rótulo a la izquierda, fecha y "en N días" a la derecha. */
function DateRow({
  label,
  date,
  relative,
  alert = false,
}: {
  label: string
  date: string
  relative: string
  alert?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-right tabular-nums">
        <span className="text-paper">{date}</span>
        <span className={cn("ml-2 text-xs", alert ? "text-coral-red" : "text-muted-foreground")}>
          {relative}
        </span>
      </dd>
    </div>
  )
}

const STATE_DOT: Partial<Record<StatementState, string>> = {
  overdue: "bg-coral-red",
  due: "bg-ember-orange",
  paid: "bg-pulse-green",
}

const STATE_LABEL: Partial<Record<StatementState, string>> = {
  overdue: "vencido",
  due: "a pagar",
  paid: "pagado",
}
