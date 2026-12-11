"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"

import { Segmented } from "@/components/segmented"
import {
  buildReportHref,
  type CashflowGranularity,
  type ReportQuery,
} from "@/lib/report-query"
import { cn } from "@/lib/utils"

const GRANULARITY_OPTIONS: { value: CashflowGranularity; label: string }[] = [
  { value: "mensual", label: "Mensual" },
  { value: "semanal", label: "Semanal (3 meses)" },
]

export function ReportGranularity({ query }: { query: ReportQuery }) {
  const { push } = useRouter()
  const [pending, startTransition] = useTransition()

  function navigate(href: string) {
    startTransition(() => {
      push(href)
    })
  }

  return (
    <div
      className={cn("w-full transition-opacity sm:w-64", pending && "opacity-60")}
      aria-busy={pending}
    >
      <Segmented
        label="Granularidad"
        size="sm"
        value={query.granularity}
        onChange={(granularity) => navigate(buildReportHref(query, { granularity }))}
        options={GRANULARITY_OPTIONS}
      />
    </div>
  )
}
