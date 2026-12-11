import "server-only"

import { z } from "zod"

import { withUser } from "@/db/client"
import { addMonthsClamped, monthKey, monthRange, todayInAr, type IsoDate } from "@/lib/dates"
import { buildPnlReport, type PnlCell, type PnlParentRow } from "@/lib/reports-pnl"
import { movementTagsSchema } from "@/lib/schemas"
import {
  McpToolError,
  centsToNumber,
  isoDate,
  resolveCategoryFilterIds,
  resolveTagFilterIds,
  roundPct,
} from "@/server/mcp/helpers"
import { listPaidInstallmentsForReport, selectCategories, selectUserTags } from "@/server/queries"

export const spendingReportInput = z.object({
  from: isoDate.optional().describe("Fecha de pago desde (AAAA-MM-DD). Default: primer día del mes actual."),
  to: isoDate.optional().describe("Fecha de pago hasta (AAAA-MM-DD). Default: hoy."),
  kind: z
    .enum(["expense", "income", "both"])
    .default("both")
    .describe("Tipo de movimientos a analizar. Default: both."),
  category: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe("Filtrar por categoría padre o hija (ej. 'Comida' o 'Comida > Supermercado')."),
  tags: movementTagsSchema
    .optional()
    .describe("Filtrar por etiquetas (ej. [\"vacaciones\"]). Si se pasan varias, exige que el movimiento tenga todas."),
  detail: z
    .enum(["summary", "by_parent", "by_leaf"])
    .default("by_parent")
    .describe("Nivel de detalle por categoría. Default: by_parent."),
})

export type SpendingReportInput = z.output<typeof spendingReportInput>

const categoryMonthCellOutput = z.object({
  month: z.string(),
  ars: z.number(),
  usd: z.number(),
  ars_var_pct: z.number().nullable(),
  usd_var_pct: z.number().nullable(),
})

const categoryChildOutput = z.object({
  name: z.string(),
  total_ars: z.number(),
  total_usd: z.number(),
  by_month: z.array(categoryMonthCellOutput).optional(),
})

const categoryRowOutput = z.object({
  name: z.string(),
  total_ars: z.number(),
  total_usd: z.number(),
  by_month: z.array(categoryMonthCellOutput).optional(),
  children: z.array(categoryChildOutput).optional(),
})

const currencySummaryOutput = z.object({
  income: z.number(),
  expense: z.number(),
  net: z.number(),
  savings_rate_pct: z.number().nullable(),
})

export const spendingReportOutput = z.object({
  from: z.string(),
  to: z.string(),
  months: z.array(z.string()),
  summary: z.object({
    ars: currencySummaryOutput,
    usd: currencySummaryOutput,
  }),
  by_month: z.array(
    z.object({
      month: z.string(),
      income_ars: z.number(),
      expense_ars: z.number(),
      net_ars: z.number(),
      income_ars_var_pct: z.number().nullable(),
      expense_ars_var_pct: z.number().nullable(),
      net_ars_var_pct: z.number().nullable(),
      income_usd: z.number(),
      expense_usd: z.number(),
      net_usd: z.number(),
    }),
  ),
  expense_categories: z.array(categoryRowOutput).optional(),
  income_categories: z.array(categoryRowOutput).optional(),
})

export type SpendingReportOutput = z.infer<typeof spendingReportOutput>

function mapCells(cells: PnlCell[]) {
  return cells.map((c) => ({
    month: c.month,
    ars: centsToNumber(c.arsCents),
    usd: centsToNumber(c.usdCents),
    ars_var_pct: roundPct(c.arsVariationPct),
    usd_var_pct: roundPct(c.usdVariationPct),
  }))
}

function mapCategoryRows(
  rows: PnlParentRow[],
  includeMonths: boolean,
  includeChildren: boolean,
) {
  return rows.map((row) => ({
    name: row.name,
    total_ars: centsToNumber(row.totalArsCents),
    total_usd: centsToNumber(row.totalUsdCents),
    ...(includeMonths ? { by_month: mapCells(row.cells) } : {}),
    ...(includeChildren && row.children.length > 0
      ? {
          children: row.children.map((ch) => ({
            name: ch.name,
            total_ars: centsToNumber(ch.totalArsCents),
            total_usd: centsToNumber(ch.totalUsdCents),
            ...(includeMonths ? { by_month: mapCells(ch.cells) } : {}),
          })),
        }
      : {}),
  }))
}

export async function getSpendingReport(
  userId: string,
  input: SpendingReportInput,
  today: IsoDate = todayInAr(),
): Promise<SpendingReportOutput> {
  const from = input.from ?? monthRange(monthKey(today)).from
  const to = input.to ?? today
  if (from > to) {
    throw new McpToolError("La fecha 'from' no puede ser posterior a 'to'.")
  }

  const [categories, userTags] = await withUser(userId, (tx) =>
    Promise.all([
      selectCategories(tx, userId, undefined, true),
      input.tags && input.tags.length > 0 ? selectUserTags(tx, userId) : Promise.resolve([]),
    ]),
  )

  const categoryIds = input.category
    ? resolveCategoryFilterIds(
        categories,
        input.category,
        input.kind === "both" ? undefined : input.kind,
      )
    : undefined

  const tagIds =
    input.tags && input.tags.length > 0 ? resolveTagFilterIds(userTags, input.tags) : undefined

  const prevMonthFrom = monthRange(monthKey(addMonthsClamped(`${monthKey(from)}-01`, -1))).from
  const allPaid = await listPaidInstallmentsForReport(userId, {
    from: prevMonthFrom,
    to,
    categoryIds,
    tagIds,
  })
  const paidInstallments =
    input.kind === "both" ? allPaid : allPaid.filter((p) => p.kind === input.kind)

  const report = buildPnlReport({
    from,
    to,
    categories,
    paidInstallments,
  })

  const includeMonths = report.months.length > 1
  const includeChildren = input.detail === "by_leaf"

  return {
    from: report.effectiveFrom,
    to: report.effectiveTo,
    months: report.months,
    summary: {
      ars: {
        income: centsToNumber(report.summary.ars.incomeCents),
        expense: centsToNumber(report.summary.ars.expenseCents),
        net: centsToNumber(report.summary.ars.netCents),
        savings_rate_pct: roundPct(report.summary.ars.savingsRatePct),
      },
      usd: {
        income: centsToNumber(report.summary.usd.incomeCents),
        expense: centsToNumber(report.summary.usd.expenseCents),
        net: centsToNumber(report.summary.usd.netCents),
        savings_rate_pct: roundPct(report.summary.usd.savingsRatePct),
      },
    },
    by_month: report.totalsByMonth.map((m) => ({
      month: m.month,
      income_ars: centsToNumber(m.incomeArsCents),
      expense_ars: centsToNumber(m.expenseArsCents),
      net_ars: centsToNumber(m.netArsCents),
      income_ars_var_pct: roundPct(m.incomeArsVarPct),
      expense_ars_var_pct: roundPct(m.expenseArsVarPct),
      net_ars_var_pct: roundPct(m.netArsVarPct),
      income_usd: centsToNumber(m.incomeUsdCents),
      expense_usd: centsToNumber(m.expenseUsdCents),
      net_usd: centsToNumber(m.netUsdCents),
    })),
    ...(input.detail !== "summary" && input.kind !== "income"
      ? { expense_categories: mapCategoryRows(report.expenseRows, includeMonths, includeChildren) }
      : {}),
    ...(input.detail !== "summary" && input.kind !== "expense"
      ? { income_categories: mapCategoryRows(report.incomeRows, includeMonths, includeChildren) }
      : {}),
  }
}
