import "server-only"

import { z } from "zod"

import { withUser } from "@/db/client"
import { addMonthsClamped, monthKey, monthRange, todayInAr, type IsoDate } from "@/lib/dates"
import type { OfficialRateSnapshot } from "@/lib/rate"
import { buildCashflowReport } from "@/lib/reports-cashflow"
import {
  McpToolError,
  centsToNumber,
  exchangeRateOutput,
  formatExchangeRate,
  isoDate,
  loadSettingsOrDefault,
  resolveRateForMcp,
} from "@/server/mcp/helpers"
import { selectBalances, selectPendingInstallments } from "@/server/queries"

export const cashflowInput = z.object({
  months: z
    .number()
    .int()
    .min(1)
    .max(24)
    .default(3)
    .describe("Cantidad de meses a proyectar (1 a 24). Default: 3. Se ignora si se pasa to."),
  from: isoDate.optional().describe("Fecha desde (AAAA-MM-DD). Default: hoy."),
  to: isoDate.optional().describe("Fecha hasta (AAAA-MM-DD). Default: fin del mes según months."),
  granularity: z
    .enum(["monthly", "weekly"])
    .default("monthly")
    .describe("Periodicidad: monthly o weekly. Default: monthly."),
  include_items: z
    .boolean()
    .default(false)
    .describe("Incluir cuotas pendientes del período. Default: false."),
})

export type CashflowToolInput = z.output<typeof cashflowInput>

export const cashflowOutput = z.object({
  today: z.string(),
  granularity: z.enum(["monthly", "weekly"]),
  current_balance_ars: z.number(),
  projected_end_balance_ars: z.number(),
  missing_rate_for_usd: z.boolean(),
  exchange_rate: exchangeRateOutput,
  balances: z.object({
    ars: z.number(),
    usd: z.number(),
    usd_in_ars: z.number().nullable(),
  }),
  overdue: z.object({
    expense_ars: z.number(),
    income_ars: z.number(),
    net_ars: z.number(),
    expense_count: z.number(),
    income_count: z.number(),
    unconverted_usd_expense: z.number(),
    unconverted_usd_income: z.number(),
  }),
  negative_alert: z
    .object({
      period_key: z.string(),
      period_label: z.string(),
      shortage_ars: z.number(),
      includes_overdue: z.boolean(),
    })
    .nullable(),
  upcoming_cards: z.array(
    z.object({
      card_name: z.string(),
      period: z.string(),
      due_date: z.string(),
      ars: z.number(),
      usd: z.number(),
      usd_in_ars: z.number().nullable(),
    }),
  ),
  periods: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      from: z.string(),
      to: z.string(),
      initial: z.number(),
      inflows: z.number(),
      outflows: z.number(),
      net: z.number(),
      closing: z.number(),
    }),
  ),
  items: z
    .array(
      z.object({
        due_date: z.string(),
        description: z.string(),
        kind: z.enum(["expense", "income"]),
        amount: z.number(),
        currency: z.enum(["ARS", "USD"]),
        card: z.string().nullable(),
        statement_period: z.string().nullable(),
      }),
    )
    .optional(),
})

export type CashflowToolOutput = z.infer<typeof cashflowOutput>

export async function getCashflow(
  userId: string,
  input: CashflowToolInput,
  today: IsoDate = todayInAr(),
  opts?: { officialRate?: OfficialRateSnapshot | null },
): Promise<CashflowToolOutput> {
  const from = input.from ?? today
  const to = input.to ?? monthRange(monthKey(addMonthsClamped(from, input.months - 1))).to
  if (from > to) {
    throw new McpToolError("La fecha 'from' no puede ser posterior a 'to'.")
  }

  const { balances, pending, rateBackup } = await withUser(userId, async (tx) => {
    const settings = await loadSettingsOrDefault(tx, userId)
    const [bal, pend] = await Promise.all([
      selectBalances(tx, userId, settings.balanceStart, today),
      selectPendingInstallments(tx, userId),
    ])
    return { balances: bal, pending: pend, rateBackup: settings.rateBackup }
  })

  const officialRate = await resolveRateForMcp(userId, rateBackup, opts?.officialRate)

  const report = buildCashflowReport({
    today,
    from,
    to,
    granularity: input.granularity === "weekly" ? "semanal" : "mensual",
    balances,
    pending,
    officialRate,
  })

  const rangeStart = report.rows[0]?.from ?? (from < today ? today : from)
  const rangeEnd = report.rows.at(-1)?.to ?? to

  return {
    today,
    granularity: input.granularity,
    current_balance_ars: centsToNumber(report.currentBalanceCents),
    projected_end_balance_ars: centsToNumber(report.projectedEndBalanceCents),
    missing_rate_for_usd: report.missingRateForUsd,
    exchange_rate: formatExchangeRate(officialRate),
    balances: {
      ars: centsToNumber(report.balances.arsCents),
      usd: centsToNumber(report.balances.usdCents),
      usd_in_ars:
        report.usdBalanceInArsCents === null ? null : centsToNumber(report.usdBalanceInArsCents),
    },
    overdue: {
      expense_ars: centsToNumber(report.overdue.expenseCents),
      income_ars: centsToNumber(report.overdue.incomeCents),
      net_ars: centsToNumber(report.overdue.netCents),
      expense_count: report.overdue.expenseCount,
      income_count: report.overdue.incomeCount,
      unconverted_usd_expense: centsToNumber(report.overdue.unconvertedUsdExpenseCents),
      unconverted_usd_income: centsToNumber(report.overdue.unconvertedUsdIncomeCents),
    },
    negative_alert: report.negativeAlert
      ? {
          period_key: report.negativeAlert.periodKey,
          period_label: report.negativeAlert.periodLabel,
          shortage_ars: centsToNumber(report.negativeAlert.shortageCents),
          includes_overdue: report.negativeAlert.includesOverdue,
        }
      : null,
    upcoming_cards: report.upcomingCards.map((c) => ({
      card_name: c.cardName,
      period: c.period,
      due_date: c.dueDate,
      ars: centsToNumber(c.arsCents),
      usd: centsToNumber(c.usdCents),
      usd_in_ars: c.usdInArsCents === null ? null : centsToNumber(c.usdInArsCents),
    })),
    periods: report.rows.map((r) => ({
      key: r.key,
      label: r.label,
      from: r.from,
      to: r.to,
      initial: centsToNumber(r.initialCents),
      inflows: centsToNumber(r.inflowsCents),
      outflows: centsToNumber(r.outflowsCents),
      net: centsToNumber(r.netCents),
      closing: centsToNumber(r.closingCents),
    })),
    ...(input.include_items
      ? {
          items: pending
            .filter((p) => p.dueDate >= rangeStart && p.dueDate <= rangeEnd)
            .map((p) => ({
              due_date: p.dueDate,
              description: p.description,
              kind: p.kind as "expense" | "income",
              amount: centsToNumber(p.amountCents),
              currency: p.currency as "ARS" | "USD",
              card: p.cardName ?? null,
              statement_period: p.statementPeriod ?? null,
            })),
        }
      : {}),
  }
}
