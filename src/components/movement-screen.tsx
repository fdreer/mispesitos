import { Suspense } from "react"

import { MovementColumnsMenu } from "@/components/movement-columns-menu"
import { MovementFilters } from "@/components/movement-filters"
import { MovementKindTabs } from "@/components/movement-kind-tabs"
import { MovementList } from "@/components/movement-list"
import { MovementPagination } from "@/components/movement-pagination"
import { MovementViewToggle } from "@/components/movement-view-toggle"
import { MovementStatusPills } from "@/components/movement-status-pills"
import {
  NewMovementButton,
  NewMovementProvider,
  QuickAddButton,
} from "@/components/new-movement-button"
import { MovimientosSkeleton } from "@/components/page-skeletons"
import { todayInAr, type IsoDate } from "@/lib/dates"
import {
  defaultSortForKind,
  hayFiltrosActivos,
  parseMovementKind,
  parseMovementQuery,
  parseMovementView,
  type MovementKindFilter,
  type MovementQuery,
} from "@/lib/movement-query"
import { MOVEMENTS_PATH } from "@/lib/movement-routes"
import { getMovementScreenData } from "@/server/page-data"
import { requireSettings } from "@/server/session"

type Props = {
  kind?: MovementKindFilter
  searchParams: Record<string, string | string[] | undefined>
}

async function MovementScreenBody({
  kind,
  query,
  today,
}: {
  kind: MovementKindFilter
  query: MovementQuery
  today: IsoDate
}) {
  const { user } = await requireSettings()
  const defaultSort = defaultSortForKind(kind, query.view)
  const extraParams = kind === "all" ? undefined : { tipo: kind }

  const { categories, tags, cards, cardOptions, vista, suggestions } =
    await getMovementScreenData(user.id, kind, query, today)

  const { page, totalPages, totalCount, statusCounts, totals, summaryTotals } = vista
  const filtered = hayFiltrosActivos(query)
  const emptyMessage = filtered
    ? "Ningún movimiento entra en el filtro."
    : kind === "income"
      ? "Todavía no cargaste ningún ingreso."
      : kind === "expense"
        ? "Todavía no cargaste ningún egreso."
        : "Todavía no cargaste ningún movimiento."

  const mobileAction =
    kind === "all" ? (
      <QuickAddButton circle />
    ) : (
      <NewMovementButton
        circle
        ariaLabel={kind === "income" ? "Nuevo ingreso" : "Nuevo egreso"}
      />
    )

  const trailingDesktop = (
    <>
      <MovementColumnsMenu kind={kind} />
      {kind === "all" ? <QuickAddButton /> : <NewMovementButton />}
    </>
  )

  const content = (
    <div className="space-y-4">
      <MovementFilters
        basePath={MOVEMENTS_PATH}
        extraParams={extraParams}
        query={query}
        defaultSort={defaultSort}
        today={today}
        categories={categories}
        cards={cards}
        tags={tags}
        showPaymentMethod={kind !== "income"}
        layout="toolbar"
        searchPlaceholder="Buscar almuerzo, transporte, sueldo..."
        mobileAction={mobileAction}
        trailing={trailingDesktop}
        middleSlot={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <MovementKindTabs kind={kind} query={query} categories={categories} />
            <MovementViewToggle kind={kind} query={query} />
          </div>
        }
      />

      <div className="hidden items-center lg:flex">
        <div className="shrink-0">
          <MovementStatusPills
            basePath={MOVEMENTS_PATH}
            query={query}
            defaultSort={defaultSort}
            counts={statusCounts}
            extraParams={extraParams}
          />
        </div>
      </div>

      {vista.view === "movements" ? (
        <MovementList
          view="movements"
          movements={vista.items}
          categories={categories}
          cards={cards}
          tags={tags}
          today={today}
          emptyMessage={emptyMessage}
          hasActiveFilters={filtered}
          basePath={MOVEMENTS_PATH}
          kind={kind}
          extraParams={extraParams}
          query={query}
          defaultSort={defaultSort}
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          totals={kind === "all" ? undefined : totals}
          summaryTotals={kind === "all" ? summaryTotals : undefined}
        />
      ) : (
        <MovementList
          view="installments"
          movements={vista.items}
          categories={categories}
          cards={cards}
          tags={tags}
          today={today}
          emptyMessage={emptyMessage}
          hasActiveFilters={filtered}
          basePath={MOVEMENTS_PATH}
          kind={kind}
          extraParams={extraParams}
          query={query}
          defaultSort={defaultSort}
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          totals={kind === "all" ? undefined : totals}
          summaryTotals={kind === "all" ? summaryTotals : undefined}
        />
      )}

      <MovementPagination
        basePath={MOVEMENTS_PATH}
        query={query}
        defaultSort={defaultSort}
        extraParams={extraParams}
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
      />
    </div>
  )

  return (
    <NewMovementProvider
      kind={kind}
      categories={categories}
      cards={cardOptions}
      tags={tags}
      today={today}
      suggestions={suggestions}
    >
      {content}
    </NewMovementProvider>
  )
}

export function MovementScreen({ kind, searchParams }: Props) {
  const activeKind = kind ?? parseMovementKind(searchParams)
  const activeView = parseMovementView(searchParams)
  const defaultSort = defaultSortForKind(activeKind, activeView)
  const query = parseMovementQuery(searchParams, defaultSort)
  const today = todayInAr()

  return (
    <Suspense fallback={<MovimientosSkeleton />}>
      <MovementScreenBody kind={activeKind} query={query} today={today} />
    </Suspense>
  )
}
