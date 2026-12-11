import "server-only"

import { and, asc, eq, gte, inArray } from "drizzle-orm"

import { withUser } from "@/db/client"
import { cardStatement, category, creditCard } from "@/db/schema"
import { addPeriods, firstStatementPeriod, statementDatesFor } from "@/lib/cards"
import { monthKey, type IsoDate } from "@/lib/dates"
import { leafCategoryPaths } from "@/lib/mcp-resolve"
import { queryDescriptionSuggestions } from "@/server/card-queries"
import { selectUserTags } from "@/server/queries"

/** Cuántas descripciones recientes se mandan por tipo: alcanza para reconocer los hábitos sin inflar el contexto. */
const RECENT_DESCRIPTIONS = 40

export type McpContext = {
  today: IsoDate
  categories: { expense?: string[]; income?: string[] }
  cards?: {
    name: string
    closing_day: number
    due_day: number
    /** El resumen en el que cae una compra hecha hoy. */
    purchase_today: { statement: string; closing: IsoDate; due: IsoDate; paid: boolean }
  }[]
  tags: string[]
  recent: { expense?: [string, string][]; income?: [string, string][] }
}

/**
 * Todo lo que un agente necesita para cargar sin adivinar, en una sola
 * transacción: las categorías donde se puede cargar (rutas "Padre > Hija"),
 * las tarjetas activas con el resumen en que cae una compra de hoy, y las
 * descripciones recientes con su categoría (así puede omitir la categoría
 * cuando repite una descripción conocida).
 */
export async function getMcpContext(
  userId: string,
  today: IsoDate,
  kind?: "expense" | "income",
): Promise<McpContext> {
  const kinds: ("expense" | "income")[] = kind ? [kind] : ["expense", "income"]
  const desde = addPeriods(monthKey(today), -2)

  return withUser(userId, async (tx) => {
    const [categories, cards, statements, userTags, ...histories] = await Promise.all([
      tx
        .select({
          id: category.id,
          name: category.name,
          kind: category.kind,
          parentId: category.parentId,
          archived: category.archived,
        })
        .from(category)
        .where(and(eq(category.userId, userId), inArray(category.kind, kinds))),
      kinds.includes("expense")
        ? tx
            .select()
            .from(creditCard)
            .where(and(eq(creditCard.userId, userId), eq(creditCard.archived, false)))
            .orderBy(asc(creditCard.name))
        : Promise.resolve([]),
      kinds.includes("expense")
        ? tx
            .select({
              cardId: cardStatement.cardId,
              period: cardStatement.period,
              closingDate: cardStatement.closingDate,
              dueDate: cardStatement.dueDate,
              paidDate: cardStatement.paidDate,
            })
            .from(cardStatement)
            .where(and(eq(cardStatement.userId, userId), gte(cardStatement.period, desde)))
        : Promise.resolve([]),
      selectUserTags(tx, userId),
      ...kinds.map((k) => queryDescriptionSuggestions(tx, userId, k)),
    ])

    const result: McpContext = {
      today,
      categories: {},
      tags: userTags.map((t) => t.name),
      recent: {},
    }
    kinds.forEach((k, idx) => {
      const leaves = leafCategoryPaths(categories, k)
      const pathById = new Map(leaves.map((l) => [l.id, l.path]))
      result.categories[k] = leaves.map((l) => l.path)
      result.recent[k] = histories[idx]
        .filter((h) => h.categoryId !== null && pathById.has(h.categoryId))
        .slice(0, RECENT_DESCRIPTIONS)
        .map((h) => [h.description, pathById.get(h.categoryId!)!])
    })

    if (cards.length > 0) {
      result.cards = cards.map((card) => {
        const known = statements.filter((s) => s.cardId === card.id)
        const period = firstStatementPeriod(card, today, known)
        const dates = statementDatesFor(card, period, known)
        const existing = known.find((s) => s.period === period)
        return {
          name: card.name,
          closing_day: card.closingDay,
          due_day: card.dueDay,
          purchase_today: {
            statement: period,
            closing: dates.closingDate,
            due: dates.dueDate,
            paid: existing?.paidDate != null,
          },
        }
      })
    }

    return result
  })
}
