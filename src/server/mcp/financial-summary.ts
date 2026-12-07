import "server-only"

import { z } from "zod"

import { withUser } from "@/db/client"
import { addDaysIso, todayInAr, type IsoDate } from "@/lib/dates"
import type { OfficialRateSnapshot } from "@/lib/rate"
import { buildCashflowReport } from "@/lib/reports-cashflow"
import { selectStatementSummaries } from "@/server/card-queries"
import {
  centsToNumber,
  exchangeRateOutput,
  formatExchangeRate,
  isoDate,
  loadSettingsOrDefault,
  resolveRateForMcp,
} from "@/server/mcp/helpers"
import { selectBalances, selectPendingInstallments } from "@/server/queries"

export const financialSummaryInput = z.object({
  as_of: isoDate.optional().describe("Fecha de referencia (AAAA-MM-DD). Default: hoy."),
})

export type FinancialSummaryInput = z.output<typeof financialSummaryInput>

export const financialSummaryOutput = z.object({
  today: z.string(),
  balances: z.object({
    ars: z.number(),
    usd: z.number(),
    usd_in_ars: z.number().nullable(),
    total_in_ars: z.number(),
  }),
  exchange_rate: exchangeRateOutput,
  overdue: z.object({
    expense_ars: z.number(),
    income_ars: z.number(),
    expense_count: z.number(),
    income_count: z.number(),
    unconverted_usd_expense: z.number(),
    unconverted_usd_income: z.number(),
  }),
  next_30_days: z.object({
    due_expenses_ars: z.number(),
    due_expenses_usd: z.number(),
    expected_income_ars: z.number(),
    expected_income_usd: z.number(),
    upcoming_cards_count: z.number(),
  }),
})

export type FinancialSummaryOutput = z.infer<typeof financialSummaryOutput>

export async function getFinancialSummary(
  userId: string,
  input: FinancialSummaryInput = {},
  today: IsoDate = todayInAr(),
  opts?: { officialRate?: OfficialRateSnapshot | null },
): Promise<FinancialSummaryOutput> {
  const refDate = input.as_of ?? today

  const { balances, pending, unpaidStatements, rateBackup } = await withUser(userId, async (tx) => {
    const settings = await loadSettingsOrDefault(tx, userId)
    const [bal, pend, stmts] = await Promise.all([
      selectBalances(tx, userId, settings.balanceStart, refDate),
      selectPendingInstallments(tx, userId),
      selectStatementSummaries(tx, userId, { onlyUnpaid: true }),
    ])
    return { balances: bal, pending: pend, unpaidStatements: stmts, rateBackup: settings.rateBackup }
  })

  const officialRate = await resolveRateForMcp(userId, rateBackup, opts?.officialRate)

  const report = buildCashflowReport({
    today: refDate,
    from: refDate,
    to: refDate,
    granularity: "mensual",
    balances,
    pending,
    officialRate,
  })

  const in30Days = addDaysIso(refDate, 30)
  let dueExpensesArs = 0
  let dueExpensesUsd = 0
  let expectedIncomeArs = 0
  let expectedIncomeUsd = 0

  for (const p of pending) {
    if (p.dueDate < refDate || p.dueDate > in30Days) continue
    if (p.kind === "income") {
      if (p.currency === "USD") expectedIncomeUsd += p.amountCents
      else expectedIncomeArs += p.amountCents
    } else if (p.kind === "expense") {
      if (p.currency === "USD") dueExpensesUsd += p.amountCents
      else dueExpensesArs += p.amountCents
    }
  }

  const upcomingCardsCount = unpaidStatements.filter(
    (s) => s.totals.count > 0 && s.dueDate >= refDate && s.dueDate <= in30Days,
  ).length

  return {
    today: refDate,
    balances: {
      ars: centsToNumber(balances.arsCents),
      usd: centsToNumber(balances.usdCents),
      usd_in_ars:
        report.usdBalanceInArsCents === null ? null : centsToNumber(report.usdBalanceInArsCents),
      total_in_ars: centsToNumber(report.currentBalanceCents),
    },
    exchange_rate: formatExchangeRate(officialRate),
    overdue: {
      expense_ars: centsToNumber(report.overdue.expenseCents),
      income_ars: centsToNumber(report.overdue.incomeCents),
      expense_count: report.overdue.expenseCount,
      income_count: report.overdue.incomeCount,
      unconverted_usd_expense: centsToNumber(report.overdue.unconvertedUsdExpenseCents),
      unconverted_usd_income: centsToNumber(report.overdue.unconvertedUsdIncomeCents),
    },
    next_30_days: {
      due_expenses_ars: centsToNumber(dueExpensesArs),
      due_expenses_usd: centsToNumber(dueExpensesUsd),
      expected_income_ars: centsToNumber(expectedIncomeArs),
      expected_income_usd: centsToNumber(expectedIncomeUsd),
      upcoming_cards_count: upcomingCardsCount,
    },
  }
}
