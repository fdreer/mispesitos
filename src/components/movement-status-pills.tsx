import { AlertCircle, CheckCircle2, Clock } from "lucide-react"

import { PillLinkTabs } from "@/components/pill-link-tabs"
import {
  formatCurrencyBucket,
  type FilterTotals,
  type MovementSort,
  type StatusCounts,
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
