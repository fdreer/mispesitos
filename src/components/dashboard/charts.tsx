"use client"

import { memo, useId, useMemo, useState } from "react"
import { ChevronRight } from "lucide-react"
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from "recharts"

import {
  AXIS_TICK,
  CORAL_RED,
  PULSE_GREEN,
  TOOLTIP_FORMATTER_ARS,
  TOOLTIP_FORMATTER_USD,
  toUnits,
} from "@/components/charts/chart-helpers"
import { Segmented } from "@/components/segmented"
import {
  ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart"
import { categoryHue, hueColor } from "@/lib/category-color"
import type { SpendGroup } from "@/lib/category-tree"
import type { MonthlyBarPoint } from "@/lib/dashboard-view"
import { formatAxisPesosCompact, formatMoney, type Currency } from "@/lib/money"
import { cn } from "@/lib/utils"

const MONTHLY_CONFIG = {
  Ingresos: { label: "Ingresos", color: PULSE_GREEN },
  Egresos: { label: "Egresos", color: CORAL_RED },
} satisfies ChartConfig

const PIE_CONFIG = { value: { label: "Importe" } } satisfies ChartConfig

const CURRENCY_OPTIONS = [
  { value: "ARS", label: "$" },
  { value: "USD", label: "US$" },
] as const

const SHORT_MONTHS = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
] as const

export function formatMonthTick(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month)
  if (!match) return month
  const idx = Number(match[2]) - 1
  const label = SHORT_MONTHS[idx]
  if (!label) return month
  return idx === 0 ? `${label} ${match[1].slice(2)}` : label
}

const groupColor = (g: { name: string; hue: number | null }) =>
  hueColor(g.hue ?? categoryHue(g.name))

export const CategoryPie = memo(function CategoryPie({
  data,
}: {
  data: { ars: SpendGroup[]; usd: SpendGroup[] }
}) {
  const [currency, setCurrency] = useState<Currency>("ARS")
  const active = currency === "USD" ? data.usd : data.ars
  const hasAny = data.ars.length > 0 || data.usd.length > 0

  const chartData = useMemo(
    () =>
      active.map((d) => ({
        name: d.name,
        value: toUnits(d.arsCents),
        fill: groupColor(d),
      })),
    [active],
  )
  const total = useMemo(() => active.reduce((acc, d) => acc + d.arsCents, 0), [active])

  if (!hasAny) {
    return (
      <p className="text-muted-foreground py-8 text-center text-sm">
        Todavía no pagaste nada este mes.
      </p>
    )
  }

  const formatter = currency === "USD" ? TOOLTIP_FORMATTER_USD : TOOLTIP_FORMATTER_ARS

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Segmented
          label="Moneda de gastos por categoría"
          size="sm"
          value={currency}
          onChange={setCurrency}
          options={CURRENCY_OPTIONS}
        />
      </div>
      {active.length === 0 ? (
        <p className="text-muted-foreground py-8 text-center text-sm">
          Sin gastos pagados en {currency === "USD" ? "dólares" : "pesos"} este mes.
        </p>
      ) : (
        <>
          <ChartContainer config={PIE_CONFIG} className="aspect-auto h-[200px] w-full">
            <PieChart>
              <Pie
                data={chartData}
                dataKey="value"
                nameKey="name"
                outerRadius={80}
                stroke="var(--card)"
                isAnimationActive={false}
              >
                {chartData.map((d) => (
                  <Cell key={d.name} fill={d.fill} />
                ))}
              </Pie>
              <ChartTooltip content={<ChartTooltipContent formatter={formatter} />} />
            </PieChart>
          </ChartContainer>
          <CategoryBreakdown data={active} total={total} currency={currency} />
        </>
      )}
    </div>
  )
})

function CategoryBreakdown({
  data,
  total,
  currency,
}: {
  data: SpendGroup[]
  total: number
  currency: Currency
}) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const toggle = (name: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  const percent = (cents: number) => (total > 0 ? Math.round((cents / total) * 100) : 0)
  const idPrefix = useId()

  return (
    <ul aria-label="Gastos por categoría" className="divide-y divide-border text-sm">
      {data.map((group, index) => {
        const expandable = group.children.length > 0
        const isOpen = open.has(group.name)
        const detailsId = `${idPrefix}-desglose-${index}`
        const row = (
          <>
            <span
              aria-hidden
              className="size-2.5 shrink-0 rounded-[2px]"
              style={{ backgroundColor: groupColor(group) }}
            />
            <span className="min-w-0 flex-1 truncate text-left">{group.name}</span>
            <span className="text-muted-foreground tabular-nums">{percent(group.arsCents)}%</span>
            <span className="w-auto min-w-[5.5rem] text-right font-mono tabular-nums sm:w-28">
              {formatMoney(group.arsCents, currency)}
            </span>
          </>
        )
        return (
          <li key={group.name}>
            {expandable ? (
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={detailsId}
                onClick={() => toggle(group.name)}
                className="flex min-h-10 w-full items-center gap-2 rounded-sm hover:bg-accent/50"
              >
                <ChevronRight
                  aria-hidden
                  className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90")}
                />
                {row}
              </button>
            ) : (
              <div className="flex min-h-10 items-center gap-2">
                <span aria-hidden className="size-4 shrink-0" />
                {row}
              </div>
            )}
            {expandable && isOpen && (
              <ul id={detailsId} className="pb-2 pl-7 sm:pl-10">
                {group.children.map((child) => (
                  <li key={child.name} className="flex min-h-8 items-center gap-2 text-muted-foreground">
                    <span className="min-w-0 flex-1 truncate">{child.name}</span>
                    <span className="tabular-nums">{percent(child.arsCents)}%</span>
                    <span className="w-auto min-w-[5.5rem] text-right font-mono tabular-nums sm:w-28">
                      {formatMoney(child.arsCents, currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export const MonthlyBars = memo(function MonthlyBars({
  data,
}: {
  data: { ars: MonthlyBarPoint[]; usd: MonthlyBarPoint[] }
}) {
  const [currency, setCurrency] = useState<Currency>("ARS")
  const active = currency === "USD" ? data.usd : data.ars
  const formatter = currency === "USD" ? TOOLTIP_FORMATTER_USD : TOOLTIP_FORMATTER_ARS
  const chartData = useMemo(
    () =>
      active.map((d) => ({
        month: d.month,
        Ingresos: toUnits(d.incomeCents),
        Egresos: toUnits(d.expenseCents),
      })),
    [active],
  )

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Segmented
          label="Moneda de ingresos y gastos"
          size="sm"
          value={currency}
          onChange={setCurrency}
          options={CURRENCY_OPTIONS}
        />
      </div>
      <ChartContainer config={MONTHLY_CONFIG} className="aspect-auto h-[220px] w-full">
        <BarChart data={chartData}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tick={AXIS_TICK}
            tickFormatter={formatMonthTick}
          />
          <YAxis
            width={52}
            tickLine={false}
            axisLine={false}
            tick={AXIS_TICK}
            tickFormatter={formatAxisPesosCompact}
          />
          <ChartTooltip content={<ChartTooltipContent formatter={formatter} />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar dataKey="Ingresos" fill="var(--color-Ingresos)" radius={4} isAnimationActive={false} />
          <Bar dataKey="Egresos" fill="var(--color-Egresos)" radius={4} isAnimationActive={false} />
        </BarChart>
      </ChartContainer>
    </div>
  )
})
