import { Suspense } from "react"
import Link from "next/link"

import { CategorySpendCard, MonthlyHistoryCard } from "@/components/dashboard/analysis-cards"
import { KeyFigures } from "@/components/dashboard/balance-cards"
import { FundsFlow } from "@/components/dashboard/funds-flow"
import { QuickPay } from "@/components/dashboard/quick-pay"
import { InfoHint } from "@/components/info-hint"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { buildDashboardView, isUpcomingStatement } from "@/lib/dashboard-view"
import { addMonthsClamped, monthKey, todayInAr } from "@/lib/dates"
import { fetchSuggestedRate, type RatePreference } from "@/lib/rate"
import { getDashboardData } from "@/server/page-data"
import { resolveOfficialRate } from "@/server/rate"
import { requireSettings } from "@/server/session"

const HORIZON_MONTHS = 6
const HISTORY_MONTHS = 12

const LINK_CLASS =
  "text-muted-foreground text-xs underline underline-offset-2 hover:text-foreground"

function ChartCardHeader({
  title,
  subtitle,
  action,
  children,
}: {
  title: string
  subtitle?: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <CardHeader>
      <CardTitle className="flex items-center gap-1.5 text-base">
        {title}
        <InfoHint label={`Cómo se calcula: ${title}`}>{children}</InfoHint>
      </CardTitle>
      {subtitle && <CardDescription className="text-xs">{subtitle}</CardDescription>}
      {action && <CardAction>{action}</CardAction>}
    </CardHeader>
  )
}

async function DashboardMain({ today, historyFrom }: { today: string; historyFrom: string }) {
  const { user, settings } = await requireSettings()

  const [data, officialRate, suggested] = await Promise.all([
    getDashboardData(user.id, settings, today, historyFrom),
    resolveOfficialRate(user.id, settings),
    // Sale en paralelo y no después: es una lectura del cache de fetch (10
    // min) y esperar a saber si hace falta sumaba una vuelta entera al render.
    fetchSuggestedRate(settings.preferredRate as RatePreference),
  ])

  const view = buildDashboardView({
    today,
    settings: {
      initialBalanceArsCents: settings.initialBalanceArsCents,
      initialBalanceUsdCents: settings.initialBalanceUsdCents,
      initialBalanceDate: settings.initialBalanceDate,
    },
    officialRate,
    balances: data.balances,
    paid: data.paid,
    pending: data.pending,
    statements: data.unpaidStatements,
    expenseCategories: data.expenseCategories,
    horizonMonths: HORIZON_MONTHS,
    historyMonths: HISTORY_MONTHS,
  })

  // La cotización sugerida sólo se usa para precargar el TC de un resumen con
  // dólares que ya se puede pagar desde la lista de pendientes.
  const needsSuggestedRate = view.upcomingPayments.some(
    (p) =>
      isUpcomingStatement(p) &&
      p.usdCents > 0 &&
      p.closingDate !== null &&
      p.closingDate <= today,
  )
  const suggestedRate = needsSuggestedRate ? suggested : null

  return (
    <>
      <KeyFigures
        today={today}
        arsCents={view.arsCents}
        usdCents={view.usdCents}
        consolidatedArsCents={view.consolidatedArsCents}
        officialRate={view.officialRate}
        committed={view.committed}
        nextCardDue={view.nextCardDue}
        paymentsThisMonth={view.paymentsThisMonth}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card size="sm">
          <ChartCardHeader
            title="Flujo de fondos"
            subtitle={`Próximos ${HORIZON_MONTHS} meses`}
            action={
              <Link href="/informes?tab=flujo" className={LINK_CLASS}>
                Ver informe
              </Link>
            }
          >
            Arranca de lo que tenés hoy (pesos más dólares al oficial comprador) y aplica mes a mes
            lo pendiente: cobros en USD al comprador, egresos en USD al vendedor y cada resumen de
            tarjeta en su vencimiento. Lo vencido va en un renglón aparte.
          </ChartCardHeader>
          <CardContent>
            <FundsFlow view={view.cashflow} />
          </CardContent>
        </Card>

        <Card size="sm">
          <ChartCardHeader title="Pendientes">
            Lo que vence este mes y el próximo, más lo vencido. Tocá el círculo para marcar una
            cuota como pagada hoy (podés deshacerlo desde el aviso) o el calendario para elegir otra
            fecha. Los resúmenes de tarjeta se pagan enteros, con el botón Pagar.
          </ChartCardHeader>
          <CardContent>
            <QuickPay
              payments={view.upcomingPayments}
              receivables={view.upcomingReceivables}
              today={today}
              statementContext={{
                officialSellRate: officialRate?.venta ?? null,
                suggestedBuyRate: suggestedRate?.buyRate ?? null,
                usdBalanceCents: view.usdCents,
              }}
            />
          </CardContent>
        </Card>
      </div>
    </>
  )
}

async function DashboardAnalysis({ today, historyFrom }: { today: string; historyFrom: string }) {
  const { user, settings } = await requireSettings()
  const data = await getDashboardData(user.id, settings, today, historyFrom)

  const view = buildDashboardView({
    today,
    settings: {
      initialBalanceArsCents: settings.initialBalanceArsCents,
      initialBalanceUsdCents: settings.initialBalanceUsdCents,
      initialBalanceDate: settings.initialBalanceDate,
    },
    officialRate: null,
    balances: data.balances,
    paid: data.paid,
    pending: data.pending,
    statements: data.unpaidStatements,
    expenseCategories: data.expenseCategories,
    horizonMonths: HORIZON_MONTHS,
    historyMonths: HISTORY_MONTHS,
  })

  return (
    <section aria-labelledby="analisis" className="space-y-3 pt-2">
      <h2 id="analisis" className="text-muted-foreground text-xs font-medium">
        Análisis
      </h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <CategorySpendCard data={view.pie} />
        <MonthlyHistoryCard
          data={view.bars}
          historyMonths={HISTORY_MONTHS}
          monthIncomeArsCents={view.monthIncomeArsCents}
          monthIncomeUsdCents={view.monthIncomeUsdCents}
          monthExpenseArsCents={view.monthExpenseArsCents}
          monthExpenseUsdCents={view.monthExpenseUsdCents}
        />
      </div>
    </section>
  )
}

function DashboardMainSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[84px] w-full min-w-0 animate-pulse rounded-lg bg-foreground/[0.03]" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="h-[360px] animate-pulse rounded-xl bg-foreground/[0.03] lg:h-[520px]" />
        <div className="h-[520px] animate-pulse rounded-xl bg-foreground/[0.03]" />
      </div>
    </div>
  )
}

function DashboardAnalysisSkeleton() {
  return (
    <div className="grid gap-4 pt-2 lg:grid-cols-2" aria-hidden>
      {[0, 1].map((i) => (
        <div key={i} className="h-[320px] animate-pulse rounded-xl bg-foreground/[0.03]" />
      ))}
    </div>
  )
}

export default function DashboardPage() {
  const today = todayInAr()
  const historyFrom = `${monthKey(addMonthsClamped(today, -(HISTORY_MONTHS - 1)))}-01`

  return (
    <div className="space-y-6">
      <Suspense fallback={<DashboardMainSkeleton />}>
        <DashboardMain today={today} historyFrom={historyFrom} />
      </Suspense>
      <Suspense fallback={<DashboardAnalysisSkeleton />}>
        <DashboardAnalysis today={today} historyFrom={historyFrom} />
      </Suspense>
    </div>
  )
}
