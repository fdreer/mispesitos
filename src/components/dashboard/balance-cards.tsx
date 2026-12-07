import Link from "next/link"
import { ArrowUpRight, Info } from "lucide-react"

import { shortDate } from "@/components/cards/statement-status"
import { InfoHint } from "@/components/info-hint"
import { CardHeader, CardTitle } from "@/components/ui/card"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { formatPeriod } from "@/lib/cards"
import type { CommittedFunds, NextCardDue } from "@/lib/dashboard-view"
import { diffDaysIso, formatRelativeDue, type IsoDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { formatOfficialRateLabel, type OfficialRateSnapshot } from "@/lib/rate"
import { cn, pluralize } from "@/lib/utils"

export function BalanceHeader({ title, hint }: { title: string; hint?: React.ReactNode }) {
  return (
    <CardHeader className="pb-1">
      <CardTitle className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
        {title}
        {hint && <InfoHint label={`Qué significa: ${title}`}>{hint}</InfoHint>}
      </CardTitle>
    </CardHeader>
  )
}

/**
 * El número, con el mismo tamaño y la misma alineación en todas las cards. Es
 * lo único que se viene a mirar acá, así que es lo único que se lee de lejos.
 */
export function BalanceAmount({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return <p className={cn("text-xl tabular-nums whitespace-nowrap", className)}>{children}</p>
}

/** La línea de contexto: un solo renglón, siempre debajo del número. */
export function BalanceNote({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return <p className={cn("text-muted-foreground text-xs", className)}>{children}</p>
}

function KpiCard({
  title,
  value,
  subtitle,
  tooltip,
  valueClassName,
  href,
  linkLabel,
}: {
  title: string
  value: React.ReactNode
  subtitle?: React.ReactNode
  tooltip: React.ReactNode
  valueClassName?: string
  href?: string
  linkLabel?: string
}) {
  return (
    <div
      data-slot="kpi-card"
      className={cn(
        "group relative flex min-h-[84px] w-[160px] shrink-0 flex-col justify-between rounded-md border border-border bg-card px-3 py-2.5 text-card-foreground",
        href &&
          "transition-colors hover:border-smoke has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-ring",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          data-slot="card-title"
          className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium"
        >
          <span className="truncate">{title}</span>
          <Tooltip>
            <TooltipTrigger
              aria-label={`Más información sobre ${title}`}
              className="text-muted-foreground/70 hover:text-foreground focus-visible:ring-ring/50 relative z-10 -m-1 inline-flex shrink-0 cursor-pointer rounded-sm p-1 transition-colors outline-none focus-visible:ring-2"
            >
              <Info className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent align="start" side="top">
              {tooltip}
            </TooltipContent>
          </Tooltip>
        </div>

        {href && (
          <ArrowUpRight
            className="text-muted-foreground size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100"
            aria-hidden
          />
        )}
      </div>

      <div className="mt-1.5 min-w-0">
        <p
          className={cn(
            "truncate text-xl leading-tight font-semibold tracking-tight text-paper tabular-nums",
            valueClassName,
          )}
        >
          {value}
        </p>

        {subtitle ? (
          <p className="text-muted-foreground mt-1 truncate text-[11px] tabular-nums">
            {subtitle}
          </p>
        ) : (
          <p className="mt-1 text-[11px] select-none" aria-hidden>
            &nbsp;
          </p>
        )}
      </div>

      {href && (
        <Link
          href={href}
          aria-label={linkLabel ?? title}
          className="absolute inset-0 rounded-md outline-none"
        />
      )}
    </div>
  )
}

type Props = {
  today: IsoDate
  arsCents: number
  usdCents: number
  consolidatedArsCents: number | null
  officialRate: OfficialRateSnapshot | null
  committed: CommittedFunds
  nextCardDue: NextCardDue | null
  paymentsThisMonth: { arsCents: number; usdCents: number; count: number; overdueCount: number }
}

/**
 * Las cuatro cifras que se vienen a mirar al abrir la app, en orden de
 * importancia: cuánta plata hay hoy, cuánta ya tiene destino, cuándo vence la
 * próxima tarjeta y qué falta pagar este mes.
 */
export function KeyFigures({
  today,
  arsCents,
  usdCents,
  consolidatedArsCents,
  officialRate,
  committed,
  nextCardDue,
  paymentsThisMonth,
}: Props) {
  return (
    <TooltipProvider>
      <div className="flex flex-wrap gap-2.5">
        <KpiCard
          title="Disponible hoy"
          value={
            consolidatedArsCents === null
              ? formatMoney(arsCents, "ARS", 0)
              : formatMoney(consolidatedArsCents, "ARS", 0)
          }
          subtitle={
            usdCents !== 0
              ? `${formatMoney(arsCents, "ARS", 0)} · ${formatMoney(usdCents, "USD", 0)}`
              : undefined
          }
          tooltip={
            <div className="space-y-1">
              <p>
                Saldo en pesos más saldo en dólares valuado al oficial comprador, igual que el punto
                de partida del flujo de fondos.
              </p>
              <p className="text-muted-foreground tabular-nums">
                {officialRate
                  ? `Dólar ${formatOfficialRateLabel(officialRate.fetchedAt)} · $${Math.round(officialRate.compra).toLocaleString("es-AR")}`
                  : "Sin cotización oficial: los dólares van aparte."}
              </p>
            </div>
          }
        />

        <KpiCard
          title="Comprometido"
          value={formatMoney(committed.totalCents, "ARS", 0)}
          subtitle={
            committed.overdueCents > 0 ? (
              <span className="text-coral-red">
                Incluye {formatMoney(committed.overdueCents, "ARS", 0)} vencido
              </span>
            ) : committed.unconvertedUsdCents > 0 ? (
              `+ ${formatMoney(committed.unconvertedUsdCents, "USD", 0)} sin convertir`
            ) : committed.untilLabel ? (
              `Hasta ${committed.untilLabel}`
            ) : (
              `Entran ${formatMoney(committed.incomingCents, "ARS", 0)}`
            )
          }
          tooltip={
            <div className="space-y-1">
              <p>
                Egresos pendientes desde hoy
                {committed.untilLabel ? ` hasta ${committed.untilLabel}` : ""} (cuotas, resúmenes de
                tarjeta y gastos fijos), más lo vencido. Dólares al oficial vendedor.
              </p>
              <p className="text-muted-foreground tabular-nums">
                Entran {formatMoney(committed.incomingCents, "ARS", 0)} en el mismo período.
              </p>
              {committed.unconvertedUsdCents > 0 && (
                <p className="text-muted-foreground tabular-nums">
                  + {formatMoney(committed.unconvertedUsdCents, "USD", 0)} sin convertir.
                </p>
              )}
            </div>
          }
        />

        <NextCardDueCard item={nextCardDue} today={today} />

        <KpiCard
          title="A pagar este mes"
          value={formatMoney(paymentsThisMonth.arsCents, "ARS", 0)}
          subtitle={
            paymentsThisMonth.count === 0 ? (
              "Estás al día"
            ) : (
              <>
                {pluralize(paymentsThisMonth.count, "concepto", "conceptos")}
                {paymentsThisMonth.overdueCount > 0 && (
                  <span className="text-coral-red">
                    {" "}
                    · {pluralize(paymentsThisMonth.overdueCount, "vencido", "vencidos")}
                  </span>
                )}
              </>
            )
          }
          tooltip={
            <div className="space-y-1">
              <p>
                Egresos pendientes que vencen este mes, más los vencidos de meses anteriores,
                separados por moneda.
              </p>
              {paymentsThisMonth.usdCents > 0 && (
                <p className="text-muted-foreground tabular-nums">
                  Además: + {formatMoney(paymentsThisMonth.usdCents, "USD", 0)}.
                </p>
              )}
            </div>
          }
        />
      </div>
    </TooltipProvider>
  )
}

function NextCardDueCard({ item, today }: { item: NextCardDue | null; today: IsoDate }) {
  if (item === null) {
    return (
      <KpiCard
        title="Próxima tarjeta"
        value="—"
        valueClassName="text-muted-foreground"
        subtitle="Sin resúmenes por pagar"
        tooltip="Muestra el próximo resumen de tarjeta de crédito pendiente de pago."
      />
    )
  }

  const days = diffDaysIso(item.dueDate, today)
  const urgent = days <= 3
  const onlyUsd = item.arsCents === 0 && item.usdCents > 0

  return (
    <KpiCard
      title="Próxima tarjeta"
      value={onlyUsd ? formatMoney(item.usdCents, "USD") : formatMoney(item.arsCents, "ARS", 0)}
      subtitle={
        <>
          <span className={cn(urgent && "font-medium text-coral-red")}>
            {capitalize(formatRelativeDue(item.dueDate, today, shortDate(item.dueDate)))}
          </span>
          {" · "}
          <span className="text-foreground">{item.cardName}</span>
        </>
      }
      href={`/tarjetas/${item.cardId}?periodo=${item.period}`}
      linkLabel={`${item.cardName} · ${formatPeriod(item.period)}`}
      tooltip={
        <div className="space-y-1">
          <p>
            Próximo resumen a vencer: {item.cardName} ({formatPeriod(item.period)}), vence el{" "}
            {shortDate(item.dueDate)}.
          </p>
          {!onlyUsd && item.usdCents > 0 && (
            <p className="text-muted-foreground tabular-nums">
              Incluye + {formatMoney(item.usdCents, "USD")}
              {item.usdInArsCents !== null && ` ≈ ${formatMoney(item.usdInArsCents, "ARS", 0)}`}.
            </p>
          )}
          {item.laterCount > 0 && (
            <p className="text-muted-foreground">
              {pluralize(item.laterCount, "resumen más", "resúmenes más")} después.
            </p>
          )}
        </div>
      }
    />
  )
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}
