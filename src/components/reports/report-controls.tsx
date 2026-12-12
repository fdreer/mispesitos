import { PillLinkTabs } from "@/components/pill-link-tabs"
import { ReportGranularity } from "@/components/reports/report-granularity"
import { buildReportHref, type ReportQuery } from "@/lib/report-query"

const TABS = [
  { id: "flujo" as const, label: "Flujo de caja" },
  { id: "ingresos-gastos" as const, label: "Ingresos vs Gastos" },
]

export function ReportControls({ query }: { query: ReportQuery }) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <PillLinkTabs
        label="Tipo de informe"
        value={query.tab}
        layout="equal"
        className="sm:max-w-sm"
        items={TABS.map((tab) => ({
          value: tab.id,
          href: buildReportHref(query, { tab: tab.id }),
          label: tab.label,
        }))}
      />

      {query.tab === "flujo" && <ReportGranularity query={query} />}
    </div>
  )
}
