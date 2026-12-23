import "server-only"

import { z } from "zod"

import { withUser } from "@/db/client"
import { availableCredit } from "@/lib/cards"
import { todayInAr, type IsoDate } from "@/lib/dates"
import { resolveCard } from "@/lib/mcp-resolve"
import { convertToArs } from "@/lib/money"
import type { OfficialRateSnapshot } from "@/lib/rate"
import {
  selectCards,
  selectStatementInstallmentsByIds,
  selectStatementSummaries,
  selectUnpaidCardInstallments,
} from "@/server/card-queries"
import {
  McpToolError,
  buildCategoryPathMap,
  centsToNumber,
  exchangeRateOutput,
  formatExchangeRate,
  loadSettingsOrDefault,
  resolveRateForMcp,
  yearMonthSchema,
} from "@/server/mcp/helpers"
import { selectCategories } from "@/server/queries"

export const cardStatementsInput = z.object({
  card: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe("Nombre o id de la tarjeta. Si se omite, devuelve todas las activas."),
  status: z
    .enum(["unpaid", "paid", "all"])
    .default("unpaid")
    .describe("Estado de los resúmenes. Default: unpaid."),
  period: yearMonthSchema.optional().describe("Período específico (AAAA-MM)."),
  include_items: z
    .boolean()
    .default(false)
    .describe("Incluir el detalle de cuotas de cada resumen. Default: false."),
})

export type CardStatementsInput = z.output<typeof cardStatementsInput>

const statementItemOutput = z.object({
  description: z.string(),
  installment: z.string(),
  amount: z.number(),
  currency: z.enum(["ARS", "USD"]),
  category: z.string().nullable(),
  purchase_date: z.string(),
})

const statementOutput = z.object({
  period: z.string(),
  closing_date: z.string(),
  due_date: z.string(),
  paid_date: z.string().nullable(),
  total_ars: z.number(),
  total_usd: z.number(),
  estimated_total_ars: z.number().nullable(),
  items_count: z.number(),
  items: z.array(statementItemOutput).optional(),
})

export const cardStatementsOutput = z.object({
  today: z.string(),
  exchange_rate: exchangeRateOutput,
  cards: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      closing_day: z.number(),
      due_day: z.number(),
      credit_limit: z.number().nullable(),
      used_credit_ars: z.number(),
      used_credit_usd: z.number(),
      available_credit_ars: z.number().nullable(),
      statements: z.array(statementOutput),
    }),
  ),
})

export type CardStatementsOutput = z.infer<typeof cardStatementsOutput>

export async function getCardStatements(
  userId: string,
  input: CardStatementsInput,
  today: IsoDate = todayInAr(),
  opts?: { officialRate?: OfficialRateSnapshot | null },
): Promise<CardStatementsOutput> {
  const { targetCards, filteredStatements, unpaidInstallments, itemsByStatement, categoryPaths, rateBackup } =
    await withUser(userId, async (tx) => {
      const [allCards, settings] = await Promise.all([
        selectCards(tx, userId, true),
        loadSettingsOrDefault(tx, userId),
      ])

      let cards = allCards.filter((c) => !c.archived)
      let cardId: string | undefined
      if (input.card !== undefined) {
        const resolved = resolveCard(allCards, input.card)
        if (!resolved.ok) throw new McpToolError(resolved.error)
        const matched = allCards.find((c) => c.id === resolved.value.id)!
        cards = [matched]
        cardId = matched.id
      }

      const [allStatements, unpaid, categories] = await Promise.all([
        selectStatementSummaries(tx, userId, {
          cardId,
          onlyUnpaid: input.status === "unpaid",
        }),
        selectUnpaidCardInstallments(tx, userId, cardId),
        input.include_items ? selectCategories(tx, userId, "expense", true) : Promise.resolve([]),
      ])

      const cardIds = new Set(cards.map((c) => c.id))
      const statements = allStatements.filter((s) => {
        if (!cardIds.has(s.cardId)) return false
        if (input.status === "paid" && s.paidDate === null) return false
        if (input.status === "unpaid" && s.paidDate !== null) return false
        if (input.period !== undefined && s.period !== input.period) return false
        return true
      })

      const itemsMap = new Map<
        string,
        Awaited<ReturnType<typeof selectStatementInstallmentsByIds>>
      >()
      if (input.include_items && statements.length > 0) {
        const allItems = await selectStatementInstallmentsByIds(
          tx,
          userId,
          statements.map((s) => s.id),
        )
        for (const item of allItems) {
          if (!item.statementId) continue
          const list = itemsMap.get(item.statementId) ?? []
          list.push(item)
          itemsMap.set(item.statementId, list)
        }
      }

      return {
        targetCards: cards,
        filteredStatements: statements,
        unpaidInstallments: unpaid,
        itemsByStatement: itemsMap,
        categoryPaths: buildCategoryPathMap(categories),
        rateBackup: settings.rateBackup,
      }
    })

  const officialRate = await resolveRateForMcp(userId, rateBackup, opts?.officialRate)

  const unpaidByCard = new Map<string, typeof unpaidInstallments>()
  for (const row of unpaidInstallments) {
    if (!row.cardId) continue
    const list = unpaidByCard.get(row.cardId) ?? []
    list.push(row)
    unpaidByCard.set(row.cardId, list)
  }

  const statementsByCard = new Map<string, typeof filteredStatements>()
  for (const s of filteredStatements) {
    const list = statementsByCard.get(s.cardId) ?? []
    list.push(s)
    statementsByCard.set(s.cardId, list)
  }

  return {
    today,
    exchange_rate: formatExchangeRate(officialRate),
    cards: targetCards.map((card) => {
      const cardUnpaid = unpaidByCard.get(card.id) ?? []
      let usedArsCents = 0
      let usedUsdCents = 0
      for (const u of cardUnpaid) {
        if (u.currency === "USD") usedUsdCents += u.amountCents
        else usedArsCents += u.amountCents
      }
      const avail = availableCredit(card.creditLimitCents, cardUnpaid, officialRate?.venta ?? null)
      const cardStmts = statementsByCard.get(card.id) ?? []

      return {
        id: card.id,
        name: card.name,
        closing_day: card.closingDay,
        due_day: card.dueDay,
        credit_limit: card.creditLimitCents === null ? null : centsToNumber(card.creditLimitCents),
        used_credit_ars: centsToNumber(usedArsCents),
        used_credit_usd: centsToNumber(usedUsdCents),
        available_credit_ars: avail === null ? null : centsToNumber(avail.arsCents),
        statements: cardStmts.map((s) => {
          let estimatedTotalArs: number | null
          if (s.paidDate !== null && s.usdPaidArsCents !== null) {
            estimatedTotalArs = centsToNumber(s.totals.arsCents + s.usdPaidArsCents)
          } else if (s.totals.usdCents === 0) {
            estimatedTotalArs = centsToNumber(s.totals.arsCents)
          } else if (officialRate !== null) {
            estimatedTotalArs = centsToNumber(
              s.totals.arsCents + convertToArs(s.totals.usdCents, officialRate.venta),
            )
          } else {
            estimatedTotalArs = null
          }

          const rawItems = itemsByStatement.get(s.id)
          return {
            period: s.period,
            closing_date: s.closingDate,
            due_date: s.dueDate,
            paid_date: s.paidDate,
            total_ars: centsToNumber(s.totals.arsCents),
            total_usd: centsToNumber(s.totals.usdCents),
            estimated_total_ars: estimatedTotalArs,
            items_count: s.totals.count,
            ...(input.include_items
              ? {
                  items: (rawItems ?? []).map((item) => ({
                    description: item.description,
                    installment: `${item.number}/${item.total}`,
                    amount: centsToNumber(item.amountCents),
                    currency: item.currency as "ARS" | "USD",
                    category: item.categoryId === null ? null : (categoryPaths.get(item.categoryId) ?? null),
                    purchase_date: item.date,
                  })),
                }
              : {}),
          }
        }),
      }
    }),
  }
}
