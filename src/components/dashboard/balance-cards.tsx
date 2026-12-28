import { shortDate } from "@/components/cards/statement-status"
import { KpiCard } from "@/components/kpi-card"
import { formatPeriod } from "@/lib/cards"
import type { CommittedFunds, NextCardDue } from "@/lib/dashboard-view"
import { diffDaysIso, formatRelativeDue, monthKey, monthRange, type IsoDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { formatOfficialRateLabel, type OfficialRateSnapshot } from "@/lib/rate"
import { cn, pluralize } from "@/lib/utils"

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
  const { to: monthEnd } = monthRange(monthKey(today))

  return (
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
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
          href="/movimientos?tipo=expense&vista=cuotas&status=unpaid"
          linkLabel="Ver egresos pendientes y vencidos"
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
          href={`/movimientos?tipo=expense&vista=cuotas&status=unpaid&to=${monthEnd}`}
          linkLabel="Ver egresos pendientes hasta fin de mes"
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
            paymentsThisMonth.usdCents > 0 ? (
              <div className="space-y-1">
                <p>
                  Egresos pendientes que vencen este mes, más los vencidos de meses anteriores,
                  separados por moneda.
                </p>
                <p className="text-muted-foreground tabular-nums">
                  Además: + {formatMoney(paymentsThisMonth.usdCents, "USD", 0)}.
                </p>
              </div>
            ) : undefined
          }
      />
    </div>
  )
}

function NextCardDueCard({ item, today }: { item: NextCardDue | null; today: IsoDate }) {
  if (item === null) {
    return (
      <KpiCard
        title="Próxima tarjeta"
        href="/tarjetas"
        linkLabel="Ver tarjetas"
        value="—"
        valueClassName="text-muted-foreground"
        subtitle="Sin resúmenes por pagar"
      />
    )
  }

  const days = diffDaysIso(item.dueDate, today)
  const urgent = days <= 3
  const onlyUsd = item.totalArsCents === 0 && item.totalUsdCents > 0
  const hasMultipleCards = item.upcomingByCard.length > 1

  return (
    <KpiCard
      title="Próxima tarjeta"
      value={
        onlyUsd
          ? formatMoney(item.totalUsdCents, "USD")
          : formatMoney(item.totalArsCents, "ARS", 0)
      }
      subtitle={
        <>
          <span className={cn(urgent && "font-medium text-coral-red")}>
            {capitalize(formatRelativeDue(item.dueDate, today, shortDate(item.dueDate)))}
          </span>
          {" · "}
          <span className="text-foreground">{item.cardName}</span>
        </>
      }
      href={hasMultipleCards ? "/tarjetas" : `/tarjetas/${item.cardId}?periodo=${item.period}`}
      linkLabel={
        hasMultipleCards
          ? "Ver próximos vencimientos de tarjetas"
          : `${item.cardName} · ${formatPeriod(item.period)}`
      }
      tooltip={
        <div className="space-y-1.5">
          {hasMultipleCards ? (
            <>
              <p>
                Suma del próximo resumen impago de cada tarjeta ({item.upcomingByCard.length}{" "}
                tarjetas):
              </p>
              <ul className="space-y-1 text-muted-foreground tabular-nums">
                {item.upcomingByCard.map((st) => {
                  const stOnlyUsd = st.arsCents === 0 && st.usdCents > 0
                  return (
                    <li key={st.id} className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-foreground">
                        {st.cardName} ({shortDate(st.dueDate)})
                      </span>
                      <span className="shrink-0 whitespace-nowrap">
                        {stOnlyUsd
                          ? formatMoney(st.usdCents, "USD")
                          : formatMoney(st.arsCents, "ARS", 0)}
                        {!stOnlyUsd && st.usdCents > 0 && ` + ${formatMoney(st.usdCents, "USD")}`}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </>
          ) : (
            <p>
              Próximo resumen a vencer: {item.cardName} ({formatPeriod(item.period)}), vence el{" "}
              {shortDate(item.dueDate)}.
            </p>
          )}
          {!onlyUsd && item.totalUsdCents > 0 && (
            <p className="text-muted-foreground tabular-nums">
              Incluye + {formatMoney(item.totalUsdCents, "USD")}
              {item.totalUsdInArsCents !== null &&
                ` ≈ ${formatMoney(item.totalUsdInArsCents, "ARS", 0)}`}
              .
            </p>
          )}
          {!hasMultipleCards && item.laterCount > 0 && (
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
