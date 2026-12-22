import { AlertCircle, ArrowDownLeft, ArrowUpRight, CheckCircle2, Clock, Scale } from "lucide-react"

import { PillLinkTabs } from "@/components/pill-link-tabs"
import { formatMoney, formatSignedMoney } from "@/lib/money"
import {
  formatCurrencyBucket,
  type FilterTotals,
  type MovementSort,
  type StatusCounts,
  type SummaryTotals,
} from "@/lib/movement-list-view"
import { buildMovementHref, type MovementQuery } from "@/lib/movement-query"
import type { MovementStatus } from "@/lib/movement-status"
import { cn } from "@/lib/utils"

type StatusOption = {
  value: MovementStatus | "all"
  label: string
  count?: number
  icon?: typeof AlertCircle
  iconClass?: string
}

export function MovementStatusPills({
  basePath,
  query,
  defaultSort,
  counts,
  extraParams,
}: {
  basePath: string
  query: MovementQuery
  defaultSort: MovementSort
  counts: StatusCounts
  extraParams?: Record<string, string | undefined>
}) {
  const options: StatusOption[] = [
    { value: "all", label: "Todos" },
    {
      value: "overdue",
      label: "Vencidos",
      count: counts.overdue,
      icon: AlertCircle,
      iconClass: "text-coral-red",
    },
    {
      value: "pending",
      label: "Pendientes",
      count: counts.pending,
      icon: Clock,
      iconClass: "text-ember-orange",
    },
    {
      value: "paid",
      label: "Pagados",
      icon: CheckCircle2,
      iconClass: "text-pulse-green",
    },
  ]

  return (
    <PillLinkTabs
      label="Estado"
      value={query.status}
      size="sm"
      layout="auto"
      items={options.map((opt) => {
        const Icon = opt.icon
        return {
          value: opt.value,
          href: buildMovementHref(basePath, query, { status: opt.value }, defaultSort, extraParams),
          label: (
            <>
              {Icon && <Icon className={cn("size-3.5", opt.iconClass)} aria-hidden />}
              <span>
                {opt.label}
                {opt.count !== undefined ? ` (${opt.count})` : ""}
              </span>
            </>
          ),
        }
      })}
    />
  )
}

/**
 * Totales del filtro arriba de la lista (§4: "Pendiente: $X · Vencido: $Y ·
 * Pagado: $Z"). Muestra cada estado con su icono además del color.
 */
export function MovementTotalsBar({ totals }: { totals: FilterTotals }) {
  const items = [
    {
      key: "pending",
      label: "Pendiente",
      value: formatCurrencyBucket(totals.pending),
      Icon: Clock,
      color: "text-ember-orange",
    },
    {
      key: "overdue",
      label: "Vencido",
      value: formatCurrencyBucket(totals.overdue),
      Icon: AlertCircle,
      color: "text-coral-red",
    },
    {
      key: "paid",
      label: "Pagado",
      value: formatCurrencyBucket(totals.paid),
      Icon: CheckCircle2,
      color: "text-pulse-green",
    },
  ] as const

  return (
    <div
      aria-label="Totales del filtro"
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground"
    >
      {items.map(({ key, label, value, Icon, color }) => (
        <span key={key} className="inline-flex items-center gap-1.5">
          <Icon className={cn("size-3.5", color)} aria-hidden />
          <span>{label}:</span>
          <span className="font-medium text-foreground tabular-nums">{value}</span>
        </span>
      ))}
    </div>
  )
}

function formatNetBucket(arsCents: number, usdCents: number): string {
  if (arsCents === 0 && usdCents === 0) return formatMoney(0, "ARS")
  return [
    arsCents !== 0 ? formatSignedMoney(arsCents, "ARS", undefined, 2) : null,
    usdCents !== 0 ? formatSignedMoney(usdCents, "USD", undefined, 2) : null,
  ]
    .filter(Boolean)
    .join(" · ")
}

/**
 * Barra de resumen para la vista "Todos": `Ingresos · Egresos · Neto` en ARS y
 * USD sumando las cuotas filtradas.
 */
export function MovementSummaryBar({ summary }: { summary: SummaryTotals }) {
  const netArs = summary.income.arsCents - summary.expense.arsCents
  const netUsd = summary.income.usdCents - summary.expense.usdCents

  const items = [
    {
      key: "income",
      label: "Ingresos",
      value: formatCurrencyBucket(summary.income),
      Icon: ArrowDownLeft,
      color: "text-pulse-green",
      valueClass: "text-pulse-green",
    },
    {
      key: "expense",
      label: "Egresos",
      value: formatCurrencyBucket(summary.expense),
      Icon: ArrowUpRight,
      color: "text-coral-red",
      valueClass: "text-foreground",
    },
    {
      key: "net",
      label: "Neto",
      value: formatNetBucket(netArs, netUsd),
      Icon: Scale,
      color: "text-muted-foreground",
      valueClass: netArs > 0 && netUsd >= 0 ? "text-pulse-green" : "text-foreground",
    },
  ] as const

  return (
    <div
      aria-label="Resumen del filtro"
      className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground"
    >
      {items.map(({ key, label, value, Icon, color, valueClass }) => (
        <span key={key} className="inline-flex items-center gap-1.5">
          <Icon className={cn("size-3.5", color)} aria-hidden />
          <span>{label}:</span>
          <span className={cn("font-medium tabular-nums", valueClass)}>{value}</span>
        </span>
      ))}
    </div>
  )
}
