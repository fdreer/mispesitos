"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ChevronRight } from "lucide-react"

import { CardSwatch, MoneyStack } from "@/components/cards/card-ui"
import {
  relativeDay,
  shortDate,
  statementState,
} from "@/components/cards/statement-status"
import { InfoHint } from "@/components/info-hint"
import { LinkPending } from "@/components/link-pending"
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  formatPeriod,
  type AvailableCredit,
  type StatementSummary,
} from "@/lib/cards"
import type { IsoDate } from "@/lib/dates"
import { formatMoney } from "@/lib/money"
import { cn } from "@/lib/utils"
import type { CreditCard } from "@/server/card-queries"

export type CardStatementSummary = StatementSummary & { usdPaidArsCents?: number | null }

export type CardView = {
  card: CreditCard
  color: string
  open: CardStatementSummary
  current: CardStatementSummary | null
  available: AvailableCredit | null
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function CardsTable({
  views,
  today,
}: {
  views: CardView[]
  today: IsoDate
}) {
  const router = useRouter()

  const toPay = views
    .map((v) => v.current)
    .filter(
      (s): s is CardStatementSummary =>
        s !== null && ["due", "overdue"].includes(statementState(s, today)),
    )
  const toPayArs = toPay.reduce((acc, s) => acc + s.totals.arsCents, 0)
  const toPayUsd = toPay.reduce((acc, s) => acc + s.totals.usdCents, 0)

  const openArs = views.reduce((acc, v) => acc + v.open.totals.arsCents, 0)
  const openUsd = views.reduce((acc, v) => acc + v.open.totals.usdCents, 0)

  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <Table>
        <TableHeader className="bg-muted/40 [&_tr]:border-b [&_tr]:border-border/80">
          <TableRow className="border-b border-border/80 hover:bg-transparent">
            <TableHead className="h-10 min-w-[160px] px-3 text-xs font-medium text-muted-foreground/85">
              Tarjeta
            </TableHead>
            <TableHead className="h-10 min-w-[115px] px-3 text-xs font-medium text-muted-foreground/85">
              Resumen
            </TableHead>
            <TableHead className="h-10 min-w-[95px] px-3 text-xs font-medium text-muted-foreground/85">
              Cierre
            </TableHead>
            <TableHead className="h-10 min-w-[120px] px-3 text-xs font-medium text-muted-foreground/85">
              Vencimiento
            </TableHead>
            <TableHead className="h-10 min-w-[130px] px-3 text-right text-xs font-medium text-muted-foreground/85">
              <span className="inline-flex items-center justify-end gap-1.5">
                A pagar
                <InfoHint label="Qué significa A pagar" className="align-middle">
                  Resúmenes que ya cerraron y todavía no pagaste.
                </InfoHint>
              </span>
            </TableHead>
            <TableHead className="h-10 min-w-[130px] px-3 text-right text-xs font-medium text-muted-foreground/85">
              <span className="inline-flex items-center justify-end gap-1.5">
                En curso
                <InfoHint label="Qué significa En curso" className="align-middle">
                  Lo que ya cargaste en el resumen abierto. Se paga cuando cierre y venza.
                </InfoHint>
              </span>
            </TableHead>
            <TableHead className="h-10 min-w-[130px] px-3 text-right text-xs font-medium text-muted-foreground/85">
              <span className="inline-flex items-center justify-end gap-1.5">
                Disponible
                <InfoHint label="Qué significa Disponible" className="align-middle">
                  Límite de la tarjeta menos las cuotas y consumos impagos (los USD se descuentan
                  al oficial venta).
                </InfoHint>
              </span>
            </TableHead>
            <TableHead className="h-10 w-10 px-3">
              <span className="sr-only">Abrir</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {views.map((view) => {
            const { card, color, open, current, available } = view
            const currentState = current !== null ? statementState(current, today) : null
            const hasPending = currentState === "due" || currentState === "overdue"
            // La fila habla siempre de un solo resumen: el cerrado impago si
            // hay deuda; si está al día, el resumen abierto actual.
            const focus = hasPending && current !== null ? current : open
            const isDueOverdue = hasPending && currentState === "overdue"
            const focusLabel = isDueOverdue
              ? "Vencido"
              : hasPending
                ? "Cerrado"
                : "Abierto"
            const href = `/tarjetas/${card.id}`

            return (
              <TableRow
                key={card.id}
                tabIndex={0}
                className="group/row cursor-pointer border-b border-border/50 transition-colors hover:bg-foreground/[0.025] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                onClick={(e) => {
                  const target = e.target as HTMLElement
                  if (target.closest("a, button")) return
                  router.push(href)
                }}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    router.push(href)
                  }
                }}
              >
                <TableCell className="px-3 py-3 align-middle">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <CardSwatch color={color} />
                    <Link
                      href={href}
                      className="block truncate text-sm font-medium text-paper outline-none hover:underline underline-offset-4"
                    >
                      <LinkPending className="block truncate">{card.name}</LinkPending>
                    </Link>
                  </div>
                </TableCell>

                <TableCell className="px-3 py-3 align-middle">
                  <div className="space-y-0.5">
                    <p className="text-sm text-foreground">{formatPeriod(focus.period)}</p>
                    <p
                      className={cn(
                        "text-[11px] leading-tight",
                        isDueOverdue ? "text-coral-red/90" : "text-muted-foreground",
                      )}
                    >
                      {focusLabel}
                    </p>
                  </div>
                </TableCell>

                <TableCell className="px-3 py-3 align-middle text-sm tabular-nums text-foreground">
                  {shortDate(focus.closingDate)}
                </TableCell>

                <TableCell className="px-3 py-3 align-middle">
                  <div className="space-y-0.5 tabular-nums">
                    <p className="text-sm text-foreground">{shortDate(focus.dueDate)}</p>
                    <p
                      className={cn(
                        "text-[11px] leading-tight",
                        isDueOverdue ? "text-coral-red/90" : "text-muted-foreground",
                      )}
                    >
                      {capitalize(relativeDay(focus.dueDate, today))}
                    </p>
                  </div>
                </TableCell>

                <TableCell className="px-3 py-3 text-right align-middle">
                  {hasPending && current !== null ? (
                    <MoneyStack
                      arsCents={current.totals.arsCents}
                      usdCents={current.totals.usdCents}
                      size="md"
                      align="right"
                    />
                  ) : (
                    <span className="text-muted-foreground text-sm">—</span>
                  )}
                </TableCell>

                <TableCell className="px-3 py-3 text-right align-middle">
                  <MoneyStack
                    arsCents={open.totals.arsCents}
                    usdCents={open.totals.usdCents}
                    size="md"
                    align="right"
                    muted={open.totals.count === 0}
                  />
                </TableCell>

                <TableCell className="px-3 py-3 text-right align-middle tabular-nums">
                  {available !== null && card.creditLimitCents !== null ? (
                    <span
                      className={cn(
                        "text-sm font-medium whitespace-nowrap",
                        available.arsCents < 0 ? "text-coral-red" : "text-paper",
                      )}
                    >
                      {formatMoney(available.arsCents, "ARS", 0)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground text-sm">—</span>
                  )}
                </TableCell>

                <TableCell className="px-3 py-3 text-right align-middle">
                  <ChevronRight
                    className="ml-auto size-4 text-muted-foreground/70 transition-colors group-hover/row:text-foreground"
                    aria-hidden
                  />
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
        <TableFooter className="border-t border-border/80 bg-muted/35">
          <TableRow className="hover:bg-transparent">
            <TableCell className="px-3 py-2.5 text-xs font-medium text-muted-foreground">
              Total
            </TableCell>
            <TableCell className="px-3 py-2.5" />
            <TableCell className="px-3 py-2.5" />
            <TableCell className="px-3 py-2.5" />
            <TableCell className="px-3 py-2.5 text-right font-semibold tracking-tight tabular-nums">
              {toPay.length > 0 ? (
                <MoneyStack arsCents={toPayArs} usdCents={toPayUsd} size="md" align="right" />
              ) : (
                <span className="text-muted-foreground font-normal">—</span>
              )}
            </TableCell>
            <TableCell className="px-3 py-2.5 text-right font-semibold tracking-tight tabular-nums">
              <MoneyStack
                arsCents={openArs}
                usdCents={openUsd}
                size="md"
                align="right"
                muted={openArs === 0 && openUsd === 0}
              />
            </TableCell>
            <TableCell className="px-3 py-2.5" />
            <TableCell className="px-3 py-2.5" />
          </TableRow>
        </TableFooter>
      </Table>
    </div>
  )
}
