import Link from "next/link"
import { ArrowUpRight } from "lucide-react"

import { InfoHint } from "@/components/info-hint"
import { cn } from "@/lib/utils"

export type KpiCardProps = {
  title: string
  value: React.ReactNode
  subtitle?: React.ReactNode
  tooltip?: React.ReactNode
  valueClassName?: string
  href?: string
  linkLabel?: string
  className?: string
}

/**
 * Tarjeta compacta de indicador clave (KPI) compartida entre Dashboard,
 * Tarjetas e Informes.
 */
export function KpiCard({
  title,
  value,
  subtitle,
  tooltip,
  valueClassName,
  href,
  linkLabel,
  className,
}: KpiCardProps) {
  return (
    <div
      data-slot="kpi-card"
      className={cn(
        "group relative flex min-h-[84px] w-full min-w-0 flex-col justify-between rounded-md border border-border bg-card px-3 py-2.5 text-card-foreground",
        href &&
          "transition-colors hover:border-smoke has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-ring",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div
          data-slot="card-title"
          className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-xs font-medium"
        >
          <span className="truncate">{title}</span>
          {tooltip && (
            <InfoHint
              label={`Más información sobre ${title}`}
              className="text-muted-foreground/70 relative z-10 shrink-0 rounded-sm focus-visible:ring-2"
            >
              {tooltip}
            </InfoHint>
          )}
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
