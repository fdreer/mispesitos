import Link from "next/link"

import { ReportGranularity } from "@/components/reports/report-granularity"
import { buildReportHref, type ReportQuery } from "@/lib/report-query"
import { cn } from "@/lib/utils"

const TABS = [
  { id: "flujo" as const, label: "Flujo de caja" },
  { id: "ingresos-gastos" as const, label: "Ingresos vs Gastos" },
]

export function ReportControls({ query }: { query: ReportQuery }) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <nav aria-label="Tipo de informe" className="flex flex-wrap items-center gap-1.5">
        {TABS.map((tab) => {
          const active = query.tab === tab.id
          return (
            <Link
              key={tab.id}
              href={buildReportHref(query, { tab: tab.id })}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center rounded-lg border px-3.5 text-sm font-medium transition-colors",
                active
                  ? "border-mist/40 bg-accent text-paper"
                  : "border-border bg-foreground/[0.02] text-muted-foreground hover:bg-accent/50 hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          )
        })}
      </nav>

      {query.tab === "flujo" && <ReportGranularity query={query} />}
    </div>
  )
}
