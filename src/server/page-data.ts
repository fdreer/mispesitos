import "server-only"

import { cache } from "react"

import { withUser } from "@/db/client"
import type { IsoDate } from "@/lib/dates"
import type { MovementKindFilter, MovementQuery } from "@/lib/movement-query"
import {
  queryDescriptionSuggestions,
  selectCard,
  selectCardOptions,
  selectCards,
  selectCardSummaries,
  selectStatementInstallments,
  selectStatementSummaries,
  selectUnpaidCardInstallments,
  type CardSummary,
} from "@/server/card-queries"
import {
  balanceStart,
  selectBalances,
  selectCategories,
  selectCategoryMovementCounts,
  selectMovementsView,
  selectPaidInstallments,
  selectPaidInstallmentsForReport,
  selectPendingInstallments,
  selectUserTags,
  type ReportPaidFilters,
  type Settings,
} from "@/server/queries"

/*
 * Lecturas agrupadas por pantalla: UNA transacción `withUser` por página en
 * vez de una por consulta. Cada `withUser` cuesta una conexión del pool y
 * cuatro idas y vueltas (BEGIN, claims, rol, COMMIT); con seis en paralelo,
 * dos usuarios a la vez ya agotaban un pool de diez. Adentro de la
 * transacción las consultas salen juntas: postgres.js las encola en la misma
 * conexión (pipelining) sin esperar cada respuesta.
 */

/** Todo lo que el dashboard lee de la base. */
export const getDashboardData = cache(async function getDashboardData(
  userId: string,
  settings: Settings,
  today: IsoDate,
  historyFrom: IsoDate,
) {
  return withUser(userId, async (tx) => {
    const [balances, paid, pending, expenseCategories, unpaidStatements] = await Promise.all([
      selectBalances(tx, userId, balanceStart(settings), today),
      selectPaidInstallments(tx, userId, { from: historyFrom }),
      selectPendingInstallments(tx, userId),
      selectCategories(tx, userId, "expense", true),
      selectStatementSummaries(tx, userId, { onlyUnpaid: true }),
    ])
    return { balances, paid, pending, expenseCategories, unpaidStatements }
  })
})

/** El informe de flujo: el saldo de hoy y lo pendiente. */
export async function getCashflowData(userId: string, settings: Settings, today: IsoDate) {
  return withUser(userId, async (tx) => {
    const [balances, pending] = await Promise.all([
      selectBalances(tx, userId, balanceStart(settings), today),
      selectPendingInstallments(tx, userId),
    ])
    return { balances, pending }
  })
}

/** /informes (tab P&L), barra de filtros: categorías y tarjetas livianas en una transacción. */
export const getPnlFilterCatalogs = cache(async function getPnlFilterCatalogs(userId: string) {
  return withUser(userId, async (tx) => {
    const [categories, cards] = await Promise.all([
      selectCategories(tx, userId, undefined, true),
      selectCardSummaries(tx, userId),
    ])
    return { categories, cards }
  })
})

/** /informes (tab P&L): categorías y cuotas pagadas en una sola transacción. */
export async function getPnlReportData(userId: string, filters: ReportPaidFilters) {
  return withUser(userId, async (tx) => {
    const [categories, paid] = await Promise.all([
      selectCategories(tx, userId, undefined, true),
      selectPaidInstallmentsForReport(tx, userId, filters),
    ])
    return { categories, paid }
  })
}

/** /categorias: todas las categorías y el conteo de movimientos en una sola transacción. */
export async function getCategoriesPageData(userId: string) {
  return withUser(userId, async (tx) => {
    const [categories, counts] = await Promise.all([
      selectCategories(tx, userId, undefined, true),
      selectCategoryMovementCounts(tx, userId),
    ])
    return { categories, movementCounts: Object.fromEntries(counts) }
  })
}

/** /tarjetas: las tarjetas, sus resúmenes y lo que deben. */
export async function getCardsOverviewData(userId: string) {
  return withUser(userId, async (tx) => {
    const [cards, statements, unpaid] = await Promise.all([
      selectCards(tx, userId, true),
      selectStatementSummaries(tx, userId),
      selectUnpaidCardInstallments(tx, userId),
    ])
    return { cards, statements, unpaid }
  })
}

/**
 * /tarjetas/[cardId], primer nivel: la tarjeta y todo lo que no depende del
 * resumen elegido, en paralelo (antes la tarjeta iba sola primero).
 */
export async function getCardDetailData(userId: string, cardId: string) {
  return withUser(userId, async (tx) => {
    const [card, statements, categories, unpaid] = await Promise.all([
      selectCard(tx, userId, cardId),
      selectStatementSummaries(tx, userId, { cardId }),
      selectCategories(tx, userId, "expense", true),
      selectUnpaidCardInstallments(tx, userId, cardId),
    ])
    return { card, statements, categories, unpaid }
  })
}

/**
 * /tarjetas/[cardId], segundo nivel: las compras del resumen elegido y, si
 * tiene dólares por pagar, el saldo en dólares para ofrecer pagarlos con eso.
 */
export async function getStatementDetailData(
  userId: string,
  settings: Settings,
  today: IsoDate,
  statementId: string | null,
  needsUsdBalance: boolean,
) {
  if (statementId === null && !needsUsdBalance) {
    return { installments: [], usdBalanceCents: 0 }
  }
  return withUser(userId, async (tx) => {
    const [installments, balances] = await Promise.all([
      statementId ? selectStatementInstallments(tx, userId, statementId) : Promise.resolve([]),
      needsUsdBalance
        ? selectBalances(tx, userId, balanceStart(settings), today)
        : Promise.resolve(null),
    ])
    return { installments, usdBalanceCents: balances?.usdCents ?? 0 }
  })
}

/**
 * /movimientos: todas las lecturas de la pantalla (catálogos, tarjetas,
 * sugerencias y listado paginado) en UNA sola transacción `withUser`.
 */
export async function getMovementScreenData(
  userId: string,
  kind: MovementKindFilter,
  query: MovementQuery,
  today: IsoDate,
) {
  return withUser(userId, async (tx) => {
    const [categories, tags, cardOptions, cardSummaries, vista, suggestions] = await Promise.all([
      selectCategories(tx, userId, kind === "all" ? undefined : kind, true),
      selectUserTags(tx, userId),
      kind === "expense" ? selectCardOptions(tx, userId, today) : Promise.resolve([]),
      kind === "all" ? selectCardSummaries(tx, userId) : Promise.resolve([]),
      selectMovementsView(tx, userId, kind, query, today, {
        includeTotals: kind !== "all",
        includeSummaryTotals: kind === "all",
      }),
      kind === "all" ? Promise.resolve(null) : queryDescriptionSuggestions(tx, userId, kind),
    ])

    const cards: CardSummary[] =
      kind === "expense"
        ? cardOptions.map(({ id, name, archived }) => ({ id, name, archived }))
        : cardSummaries

    return { categories, tags, cards, cardOptions, vista, suggestions }
  })
}
