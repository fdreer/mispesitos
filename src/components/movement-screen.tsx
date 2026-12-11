import { Suspense } from "react"

import { MovementColumnsMenu } from "@/components/movement-columns-menu"
import { MovementFilters, MovementFiltersSkeleton } from "@/components/movement-filters"
import { MovementKindTabs } from "@/components/movement-kind-tabs"
import { MovementList, MovementListSkeleton } from "@/components/movement-list"
import { MovementPagination } from "@/components/movement-pagination"
import { MovementStatusPills, MovementTotalsBar } from "@/components/movement-status-pills"
import {
  NewMovementButton,
  NewMovementProvider,
  QuickAddButton,
} from "@/components/new-movement-button"
import { todayInAr, type IsoDate } from "@/lib/dates"
import { pluralize } from "@/lib/movement-list-view"
import {
  defaultSortForKind,
  hayFiltrosActivos,
  parseMovementKind,
  parseMovementQuery,
  type MovementKindFilter,
  type MovementQuery,
} from "@/lib/movement-query"
import { MOVEMENTS_PATH } from "@/lib/movement-routes"
import {
  listCardOptions,
  listDescriptionSuggestions,
} from "@/server/card-queries"
import { getMovementScreenCatalogs } from "@/server/page-data"
import { queryMovementsView } from "@/server/queries"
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
  const defaultSort = defaultSortForKind(kind)
  const extraParams = kind === "all" ? undefined : { tipo: kind }

  // Sin `await`: el diálogo las espera solo cuando se abre.
  const suggestions = kind === "all" ? null : listDescriptionSuggestions(user.id, kind)

  const [{ categories, tags }, cards, vista] = await Promise.all([
    getMovementScreenCatalogs(user.id, kind),
    kind === "income" ? Promise.resolve([]) : listCardOptions(user.id, today),
    queryMovementsView(user.id, kind, query, today, {
      includeTotals: kind !== "all",
      includeSummaryTotals: false,
    }),
  ])

  const { items, page, totalPages, totalCount, statusCounts, totals } = vista
  const filtered = hayFiltrosActivos(query)
  const emptyMessage = filtered
    ? "Ningún movimiento entra en el filtro."
    : kind === "income"
      ? "Todavía no cargaste ningún ingreso."
      : kind === "expense"
        ? "Todavía no cargaste ningún egreso."
        : "Todavía no cargaste ningún movimiento."

  const headerTitle = (
    <div>
      <h1 className="font-heading text-2xl font-semibold tracking-tight text-paper">
        Movimientos
      </h1>
      <p className="text-xs text-muted-foreground tabular-nums">
        {pluralize(totalCount, "registro", "registros")}
      </p>
    </div>
  )

  const headerAction =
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
        headerTitle={headerTitle}
        headerAction={headerAction}
        trailing={trailingDesktop}
        middleSlot={<MovementKindTabs kind={kind} query={query} categories={categories} />}
      />

      <div className="hidden items-center justify-between gap-2 lg:flex">
        <MovementStatusPills
          basePath={MOVEMENTS_PATH}
          query={query}
          defaultSort={defaultSort}
          counts={statusCounts}
          extraParams={extraParams}
        />
        {kind !== "all" && <MovementTotalsBar totals={totals} />}
      </div>

      <MovementList
        movements={items}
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
      />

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

  if (kind === "all") return content

  return (
    <NewMovementProvider
      kind={kind}
      categories={categories}
      cards={cards}
      tags={tags}
      today={today}
      suggestions={suggestions!}
    >
      {content}
    </NewMovementProvider>
  )
}

function MovementScreenSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-1.5">
          <div className="h-7 w-36 animate-pulse rounded-md bg-graphite" />
          <div className="h-3.5 w-20 animate-pulse rounded bg-graphite" />
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          <div className="size-10 animate-pulse rounded-full bg-graphite" />
          <div className="size-10 animate-pulse rounded-full bg-graphite" />
        </div>
      </div>

      <MovementFiltersSkeleton layout="toolbar" />

      <div className="h-11 w-full animate-pulse rounded-full bg-foreground/[0.03] md:max-w-md" />
      <div className="h-[74px] w-full animate-pulse rounded-2xl bg-foreground/[0.03]" />

      <MovementListSkeleton />
    </div>
  )
}

export function MovementScreen({ kind, searchParams }: Props) {
  const activeKind = kind ?? parseMovementKind(searchParams)
  const defaultSort = defaultSortForKind(activeKind)
  const query = parseMovementQuery(searchParams, defaultSort)
  const today = todayInAr()

  return (
    <Suspense fallback={<MovementScreenSkeleton />}>
      <MovementScreenBody kind={activeKind} query={query} today={today} />
    </Suspense>
  )
}
