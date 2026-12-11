"use client"

import dynamic from "next/dynamic"

function ChartSkeleton({ className }: { className: string }) {
  return <div aria-hidden className={`w-full animate-pulse rounded-lg bg-foreground/[0.03] ${className}`} />
}

export const DynamicCategoryPie = dynamic(
  () => import("@/components/dashboard/charts").then((m) => m.CategoryPie),
  {
    ssr: false,
    loading: () => <ChartSkeleton className="h-[200px]" />,
  },
)

export const DynamicMonthlyBars = dynamic(
  () => import("@/components/dashboard/charts").then((m) => m.MonthlyBars),
  {
    ssr: false,
    loading: () => <ChartSkeleton className="h-[220px]" />,
  },
)

export const DynamicCashflowChart = dynamic(
  () => import("@/components/reports/report-charts").then((m) => m.CashflowChart),
  {
    ssr: false,
    loading: () => <ChartSkeleton className="h-[260px]" />,
  },
)

export const DynamicPnlChart = dynamic(
  () => import("@/components/reports/report-charts").then((m) => m.PnlChart),
  {
    ssr: false,
    loading: () => <ChartSkeleton className="h-[260px]" />,
  },
)
