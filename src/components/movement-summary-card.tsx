import { formatSignedMoney } from "@/lib/money"
import type { SummaryTotals } from "@/lib/movement-list-view"
import { cn } from "@/lib/utils"

type Props = {
  summary: SummaryTotals
  className?: string
}

/**
 * Tarjeta resumen de 3 columnas (`Ingresos | Gastos | Balance`). Muestra ARS
 * como línea principal y, si hay montos en USD distintos de cero, apila la
 * línea USD debajo en cada columna.
 */
export function MovementSummaryCard({ summary, className }: Props) {
  const balanceArs = summary.income.arsCents - summary.expense.arsCents
  const balanceUsd = summary.income.usdCents - summary.expense.usdCents
  const hasUsd = summary.income.usdCents !== 0 || summary.expense.usdCents !== 0

  const columns = [
    {
      key: "income",
      label: "Ingresos",
      ars: formatSignedMoney(summary.income.arsCents, "ARS", "+"),
      usd: formatSignedMoney(summary.income.usdCents, "USD", "+"),
      arsClass: "text-pulse-green",
      usdClass: "text-pulse-green/90",
    },
    {
      key: "expense",
      label: "Gastos",
      ars: formatSignedMoney(summary.expense.arsCents, "ARS", "-"),
      usd: formatSignedMoney(summary.expense.usdCents, "USD", "-"),
      arsClass: "text-paper",
      usdClass: "text-muted-foreground",
    },
    {
      key: "balance",
      label: "Balance",
      ars: formatSignedMoney(balanceArs, "ARS"),
      usd: formatSignedMoney(balanceUsd, "USD"),
      arsClass: balanceArs > 0 ? "text-pulse-green" : "text-paper",
      usdClass: balanceUsd > 0 ? "text-pulse-green/90" : "text-muted-foreground",
    },
  ] as const

  return (
    <section
      aria-label="Resumen de movimientos"
      className={cn(
        "grid grid-cols-3 divide-x divide-border rounded-2xl border border-border bg-card py-3.5 text-center",
        className,
      )}
    >
      {columns.map((col) => (
        <div key={col.key} className="flex min-w-0 flex-col items-center justify-center gap-0.5 px-2">
          <span className="text-xs text-muted-foreground">{col.label}</span>
          <span className={cn("max-w-full truncate text-base font-semibold tabular-nums", col.arsClass)}>
            {col.ars}
          </span>
          {hasUsd && (
            <span className={cn("max-w-full truncate text-xs font-medium tabular-nums", col.usdClass)}>
              {col.usd}
            </span>
          )}
        </div>
      ))}
    </section>
  )
}
