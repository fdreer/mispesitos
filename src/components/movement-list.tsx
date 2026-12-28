"use client"

import { useCallback, useEffect, useMemo, useOptimistic, useState, useTransition } from "react"
import Link from "next/link"
import { Plus } from "lucide-react"
import { toast } from "sonner"

import { CategoryIconTile } from "@/components/category-icon-tile"
import { DeleteMovementDialog } from "@/components/delete-movement-button"
import { MovementDetailSheet } from "@/components/movement-detail-sheet"
import { MovementFormDialog } from "@/components/movement-form-dialog"
import { MovementTable } from "@/components/movement-table"
import { useNewMovementCardOptions } from "@/components/new-movement-button"
import { STATUS_ICONS } from "@/components/status-badge"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useMediaQuery } from "@/hooks/use-media-query"
import { categoryLabels, type CategoryLabel } from "@/lib/category-tree"
import { playSound } from "@/lib/click-sound"
import { type IsoDate } from "@/lib/dates"
import { formatShortDate } from "@/lib/installments"
import { openQuickAddSheet } from "@/lib/mobile-nav"
import { formatSignedMoney } from "@/lib/money"
import { assertCurrency, assertInstallmentMovementKind } from "@/lib/movement-asserts"
import {
  effectiveInstallmentDate,
  effectiveMovementDate,
  formatCurrencyBucket,
  groupMovementsByDay,
  installmentStatus,
  nextUnpaidInstallment,
  pluralize,
  sumFilterTotals,
  type DayMovementGroup,
  type FilterTotals,
  type MovementSort,
  type SummaryTotals,
} from "@/lib/movement-list-view"
import {
  buildMovementHref,
  FILTER_DEFAULTS,
  type MovementKindFilter,
  type MovementQuery,
} from "@/lib/movement-query"
import { summarizeMovementStatus } from "@/lib/movement-status"
import { cn } from "@/lib/utils"
import {
  ACTIONS_MIN_WIDTH,
  EXPAND_COL_WIDTH,
} from "@/lib/movement-columns"
import {
  deleteMovement,
  fetchCardOptions,
  fetchMovementDetail,
  fetchMovementListPage,
} from "@/server/actions/movements"
import type { CardOption, CardSummary } from "@/server/card-queries"
import type {
  Category,
  MovementInstallmentItem,
  MovementListItem,
  TagSummary,
} from "@/server/queries"

type CommonProps = {
  categories: Category[]
  cards?: CardSummary[]
  cardOptions?: CardOption[]
  tags?: TagSummary[]
  today: IsoDate
  emptyMessage: string
  hasActiveFilters?: boolean
  basePath?: string
  kind?: MovementKindFilter
  extraParams?: Record<string, string | undefined>
  query?: MovementQuery
  /** Orden por defecto de la pantalla: el tercer click en un encabezado vuelve acá. */
  defaultSort?: MovementSort
  page?: number
  totalPages?: number
  totalCount?: number
  totals?: FilterTotals
  summaryTotals?: SummaryTotals
}

export type MovementListProps = CommonProps &
  (
    | { view?: "installments"; movements: MovementInstallmentItem[] }
    | { view: "movements"; movements: MovementListItem[] }
  )

const EMPTY_DELETED_IDS: string[] = []
const EMPTY_INSTALLMENT_ITEMS: MovementInstallmentItem[] = []
const EMPTY_MOVEMENT_ITEMS: MovementListItem[] = []
const EMPTY_INSTALLMENT_GROUPS: DayMovementGroup<MovementInstallmentItem>[] = []
const EMPTY_MOVEMENT_GROUPS: DayMovementGroup<MovementListItem>[] = []

function isCardOptionList(cards: readonly (CardSummary | CardOption)[]): cards is CardOption[] {
  return cards.length > 0 && "statements" in cards[0]
}

function singleItemToMovementDetail(item: MovementInstallmentItem): MovementListItem {
  return {
    id: item.movementId,
    kind: item.kind,
    description: item.description,
    categoryId: item.categoryId,
    date: item.date,
    currency: item.currency,
    amountCents: item.movementAmountCents,
    creditCardId: item.creditCardId,
    tags: item.tags,
    installments: [
      {
        id: item.installmentId,
        movementId: item.movementId,
        number: item.number,
        amountCents: item.amountCents,
        dueDate: item.dueDate,
        paid: item.paid,
        paidDate: item.paidDate,
        statementId: item.statementId,
        statementPeriod: item.statementPeriod,
      },
    ],
  }
}

const SKELETON_COLUMNS = [
  "Operación",
  "Pago / Vto.",
  "Descripción",
  "Categoría",
  "Importe",
  "Estado",
] as const

function SkeletonTableHeader() {
  return (
    <TableHeader className="bg-muted/40 [&_tr]:border-b [&_tr]:border-border/80">
      <TableRow className="border-b border-border/80 hover:bg-transparent">
        <TableHead className="h-10 px-1.5">
          <span className="sr-only">Expandir cuotas</span>
        </TableHead>
        {SKELETON_COLUMNS.map((c) => (
          <TableHead
            key={c}
            className="h-10 px-3 text-xs font-medium text-muted-foreground/85"
          >
            {c}
          </TableHead>
        ))}
        <TableHead className="h-10 px-3">
          <span className="sr-only">Acciones</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

function MovementListEmptyState({
  emptyMessage,
  hasActiveFilters,
  basePath,
  query,
  defaultSort,
  extraParams,
  kind,
  categories,
  resolvedCardOptions,
  tags,
  today,
}: {
  emptyMessage: string
  hasActiveFilters: boolean
  basePath?: string
  query?: MovementQuery
  defaultSort?: MovementSort
  extraParams?: Record<string, string | undefined>
  kind?: MovementKindFilter
  categories: Category[]
  resolvedCardOptions: CardOption[] | null
  tags?: TagSummary[]
  today: IsoDate
}) {
  const clearHref =
    basePath && query
      ? buildMovementHref(
          basePath,
          query,
          { ...FILTER_DEFAULTS, page: 1 },
          defaultSort,
          extraParams,
        )
      : basePath

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-foreground/[0.08] px-4 py-12 text-center">
      <p className="text-muted-foreground text-sm">{emptyMessage}</p>
      {hasActiveFilters && clearHref ? (
        <Link href={clearHref} className={buttonVariants({ variant: "outline" })}>
          Limpiar filtros
        </Link>
      ) : kind === "all" ? (
        <Button sound type="button" onClick={() => openQuickAddSheet()}>
          <Plus />
          Cargar primer movimiento
        </Button>
      ) : (
        kind && (
          <MovementFormDialog
            kind={kind}
            categories={categories.filter((c) => c.kind === kind)}
            cards={kind === "expense" ? (resolvedCardOptions ?? []) : []}
            availableTags={tags}
            today={today}
            triggerLabel={kind === "income" ? "Cargar primer ingreso" : "Cargar primer egreso"}
          />
        )
      )}
    </div>
  )
}

function GroupedMovementCards({
  dayGroups,
  categoryLabel,
  categoryById,
  today,
  onSelect,
  totals,
  showTotalsFooter,
}: {
  dayGroups: DayMovementGroup<MovementListItem>[]
  categoryLabel: Map<string, CategoryLabel>
  categoryById: Map<string, Category>
  today: IsoDate
  onSelect: (item: MovementListItem) => void
  totals?: FilterTotals
  showTotalsFooter: boolean
}) {
  return (
    <div className="space-y-4 lg:hidden">
      {dayGroups.map((group) => (
        <section key={group.key} aria-label={group.label} className="space-y-2">
          <header className="flex items-baseline justify-between gap-2 px-1">
            <h2 className="text-xs font-medium text-muted-foreground">{group.label}</h2>
            <div className="flex flex-col items-end text-xs font-medium tabular-nums">
              {(group.hasArs || !group.hasUsd) && (
                <span className={group.arsCents > 0 ? "text-pulse-green" : "text-muted-foreground"}>
                  {formatSignedMoney(group.arsCents, "ARS")}
                </span>
              )}
              {group.hasUsd && (
                <span className={group.usdCents > 0 ? "text-pulse-green/90" : "text-muted-foreground"}>
                  {formatSignedMoney(group.usdCents, "USD")}
                </span>
              )}
            </div>
          </header>

          <div className="space-y-2">
            {group.items.map((item) => {
              const currency = assertCurrency(item.currency)
              const kind = assertInstallmentMovementKind(item.kind)
              const summary = summarizeMovementStatus(item.installments, today)
              const totalInstallments = item.installments.length
              const paidCount = item.installments.filter((i) => i.paid).length
              const nextUnpaid = nextUnpaidInstallment(item.installments)
              const categoria = item.categoryId ? categoryLabel.get(item.categoryId) : undefined
              const cat = item.categoryId ? categoryById.get(item.categoryId) : undefined
              const parentCat = cat?.parentId ? categoryById.get(cat.parentId) : undefined
              const categoryText = categoria
                ? categoria.parentName
                  ? `${categoria.parentName} › ${categoria.name}`
                  : categoria.name
                : "Sin categoría"
              const showNextDue = nextUnpaid !== null && nextUnpaid.dueDate !== group.key
              const showOpDate = !showNextDue && item.date !== group.key
              const StatusIcon = STATUS_ICONS[summary.status]
              const statusLabel =
                summary.status === "overdue"
                  ? pluralize(summary.overdueCount, "vencida", "vencidas")
                  : summary.status === "pending"
                    ? pluralize(summary.pendingCount, "pendiente", "pendientes")
                    : kind === "income"
                      ? "Cobrado"
                      : "Pagado"

              return (
                <article
                  key={item.id}
                  aria-label={item.description}
                  className="overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:bg-foreground/[0.02]"
                >
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    aria-label={`Ver detalle de ${item.description}`}
                    className="flex min-h-[64px] w-full cursor-pointer items-start gap-2.5 px-3 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <CategoryIconTile
                      icon={cat?.icon ?? parentCat?.icon}
                      hue={categoria?.hue}
                      kind={kind}
                      className="mt-0.5"
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="line-clamp-2 min-w-0 text-sm leading-snug font-medium text-foreground">
                          {item.description}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 text-sm leading-snug font-semibold tabular-nums",
                            kind === "income" ? "text-pulse-green" : "text-foreground",
                          )}
                        >
                          {formatSignedMoney(
                            item.amountCents,
                            currency,
                            kind === "income" ? "+" : "-",
                          )}
                        </span>
                      </div>

                      <p className="truncate text-xs text-muted-foreground">{categoryText}</p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11px] text-muted-foreground">
                        <span
                          role="img"
                          aria-label={statusLabel}
                          title={statusLabel}
                          className={cn(
                            "inline-flex shrink-0 items-center",
                            summary.status === "overdue" && "text-coral-red",
                            summary.status === "pending" && "text-ember-orange",
                            summary.status === "paid" && "text-pulse-green",
                          )}
                        >
                          <StatusIcon className="size-3.5" aria-hidden />
                        </span>
                        {totalInstallments > 1 && (
                          <Badge
                            variant="secondary"
                            className="h-5 shrink-0 rounded-full px-2 text-[11px] tabular-nums"
                          >
                            {paidCount}/{totalInstallments}
                          </Badge>
                        )}
                        {showNextDue && nextUnpaid && (
                          <span
                            className={cn(
                              "shrink-0 tabular-nums",
                              nextUnpaid.dueDate < today && "font-medium text-coral-red",
                            )}
                          >
                            {nextUnpaid.dueDate < today ? "Venció " : "Vence "}
                            {formatShortDate(nextUnpaid.dueDate, today)}
                          </span>
                        )}
                        {showOpDate && (
                          <span className="shrink-0 tabular-nums">
                            Op. {formatShortDate(item.date, today)}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </article>
              )
            })}
          </div>
        </section>
      ))}
      {showTotalsFooter && totals && (
        <div
          aria-label="Total de movimientos filtrados"
          className="flex items-center justify-between gap-3 rounded-xl border border-foreground/[0.08] bg-muted/50 px-3.5 py-2.5 text-sm font-medium"
        >
          <span className="text-xs font-medium text-muted-foreground">Total</span>
          <span className="tabular-nums font-semibold text-foreground">
            {formatCurrencyBucket(sumFilterTotals(totals))}
          </span>
        </div>
      )}
    </div>
  )
}

function MovementCards({
  dayGroups,
  categoryLabel,
  categoryById,
  today,
  onSelect,
  totals,
  showTotalsFooter,
}: {
  dayGroups: DayMovementGroup<MovementInstallmentItem>[]
  categoryLabel: Map<string, CategoryLabel>
  categoryById: Map<string, Category>
  today: IsoDate
  onSelect: (item: MovementInstallmentItem) => void
  totals?: FilterTotals
  showTotalsFooter: boolean
}) {
  return (
    <div className="space-y-4 lg:hidden">
      {dayGroups.map((group) => (
        <section key={group.key} aria-label={group.label} className="space-y-2">
          <header className="flex items-baseline justify-between gap-2 px-1">
            <h2 className="text-xs font-medium text-muted-foreground">{group.label}</h2>
            <div className="flex flex-col items-end text-xs font-medium tabular-nums">
              {(group.hasArs || !group.hasUsd) && (
                <span className={group.arsCents > 0 ? "text-pulse-green" : "text-muted-foreground"}>
                  {formatSignedMoney(group.arsCents, "ARS")}
                </span>
              )}
              {group.hasUsd && (
                <span className={group.usdCents > 0 ? "text-pulse-green/90" : "text-muted-foreground"}>
                  {formatSignedMoney(group.usdCents, "USD")}
                </span>
              )}
            </div>
          </header>

          <div className="space-y-2">
            {group.items.map((item) => {
              const currency = assertCurrency(item.currency)
              const kind = assertInstallmentMovementKind(item.kind)
              const status = installmentStatus(item, today)
              const categoria = item.categoryId ? categoryLabel.get(item.categoryId) : undefined
              const cat = item.categoryId ? categoryById.get(item.categoryId) : undefined
              const parentCat = cat?.parentId ? categoryById.get(cat.parentId) : undefined
              const categoryText = categoria
                ? categoria.parentName
                  ? `${categoria.parentName} › ${categoria.name}`
                  : categoria.name
                : "Sin categoría"
              const showOpDate = item.date !== group.key
              const StatusIcon = STATUS_ICONS[status]
              const statusLabel =
                status === "overdue"
                  ? "Vencida"
                  : status === "pending"
                    ? "Pendiente"
                    : kind === "income"
                      ? "Cobrada"
                      : "Pagada"

              return (
                <article
                  key={item.installmentId}
                  aria-label={item.description}
                  className="overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:bg-foreground/[0.02]"
                >
                  <button
                    type="button"
                    onClick={() => onSelect(item)}
                    aria-label={`Ver detalle de ${item.description}`}
                    className="flex min-h-[64px] w-full cursor-pointer items-start gap-2.5 px-3 py-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <CategoryIconTile
                      icon={cat?.icon ?? parentCat?.icon}
                      hue={categoria?.hue}
                      kind={kind}
                      className="mt-0.5"
                    />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="line-clamp-2 min-w-0 text-sm leading-snug font-medium text-foreground">
                          {item.description}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 text-sm leading-snug font-semibold tabular-nums",
                            kind === "income" ? "text-pulse-green" : "text-foreground",
                          )}
                        >
                          {formatSignedMoney(
                            item.amountCents,
                            currency,
                            kind === "income" ? "+" : "-",
                          )}
                        </span>
                      </div>

                      <p className="truncate text-xs text-muted-foreground">{categoryText}</p>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-[11px] text-muted-foreground">
                        <span
                          role="img"
                          aria-label={statusLabel}
                          title={statusLabel}
                          className={cn(
                            "inline-flex shrink-0 items-center",
                            status === "overdue" && "text-coral-red",
                            status === "pending" && "text-ember-orange",
                            status === "paid" && "text-pulse-green",
                          )}
                        >
                          <StatusIcon className="size-3.5" aria-hidden />
                        </span>
                        {item.totalInstallments > 1 && (
                          <Badge
                            variant="secondary"
                            className="h-5 shrink-0 rounded-full px-2 text-[11px] tabular-nums"
                          >
                            {item.number}/{item.totalInstallments}
                          </Badge>
                        )}
                        {showOpDate && (
                          <span className="shrink-0 tabular-nums">
                            Op. {formatShortDate(item.date, today)}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </article>
              )
            })}
          </div>
        </section>
      ))}
      {showTotalsFooter && totals && (
        <div
          aria-label="Total de movimientos filtrados"
          className="flex items-center justify-between gap-3 rounded-xl border border-foreground/[0.08] bg-muted/50 px-3.5 py-2.5 text-sm font-medium"
        >
          <span className="text-xs font-medium text-muted-foreground">Total</span>
          <span className="tabular-nums font-semibold text-foreground">
            {formatCurrencyBucket(sumFilterTotals(totals))}
          </span>
        </div>
      )}
    </div>
  )
}

function GroupedMovementList({
  movements,
  categories,
  cards = [],
  cardOptions: cardOptionsProp,
  tags,
  today,
  emptyMessage,
  hasActiveFilters = false,
  basePath,
  kind,
  extraParams,
  query,
  defaultSort,
  page = 1,
  totalPages = 1,
  totalCount,
  totals,
  summaryTotals,
}: CommonProps & { movements: MovementListItem[] }) {
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const showDesktop = isDesktop !== false
  const showMobile = isDesktop !== true
  const contextCardOptions = useNewMovementCardOptions()
  const [fetchedCardOptions, setFetchedCardOptions] = useState<CardOption[] | null>(null)

  const resolvedCardOptions = useMemo<CardOption[] | null>(() => {
    if (cards.length === 0) return []
    if (cardOptionsProp) return cardOptionsProp
    if (contextCardOptions) return contextCardOptions
    if (isCardOptionList(cards)) return cards
    return fetchedCardOptions
  }, [cards, cardOptionsProp, contextCardOptions, fetchedCardOptions])

  const categoryLabel = useMemo(() => categoryLabels(categories), [categories])
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const cardNameById = useMemo(() => new Map(cards.map((c) => [c.id, c.name])), [cards])

  const [extraMovements, setExtraMovements] = useState<MovementListItem[]>([])
  const [loadedPage, setLoadedPage] = useState(page)
  const [lastInitialMovements, setLastInitialMovements] = useState(movements)
  const [lastPage, setLastPage] = useState(page)
  const [loadingMore, startLoadMore] = useTransition()

  const [selectedMovementId, setSelectedMovementId] = useState<string | null>(null)
  const [editing, setEditing] = useState<{
    movement: MovementListItem
    kind: "income" | "expense"
  } | null>(null)
  const [deleting, setDeleting] = useState<MovementListItem | null>(null)
  const [deletingMovementId, setDeletingMovementId] = useState<string | null>(null)
  const [optimisticDeletedIds, markOptimisticDeleted] = useOptimistic<string[], string>(
    EMPTY_DELETED_IDS,
    (prev, id) => (prev.includes(id) ? prev : [...prev, id]),
  )
  const [, startDeleteTransition] = useTransition()

  if (movements !== lastInitialMovements || page !== lastPage) {
    setLastInitialMovements(movements)
    setLastPage(page)
    setExtraMovements([])
    setLoadedPage(page)
  }

  const visibleItems = useMemo(
    () =>
      optimisticDeletedIds.length === 0
        ? movements
        : movements.filter((m) => !optimisticDeletedIds.includes(m.id)),
    [movements, optimisticDeletedIds],
  )

  const mobileItems = useMemo(() => {
    if (!showMobile) return EMPTY_MOVEMENT_ITEMS
    if (extraMovements.length === 0) return visibleItems
    const filteredExtra =
      optimisticDeletedIds.length === 0
        ? extraMovements
        : extraMovements.filter((m) => !optimisticDeletedIds.includes(m.id))
    return [...visibleItems, ...filteredExtra]
  }, [showMobile, visibleItems, extraMovements, optimisticDeletedIds])

  const selectedMovement =
    selectedMovementId !== null
      ? (showMobile ? mobileItems : visibleItems).find((m) => m.id === selectedMovementId) ?? null
      : null

  const handleSelect = useCallback((item: MovementListItem) => {
    setSelectedMovementId(item.id)
  }, [])

  const handleEdit = useCallback(
    (item: MovementListItem, itemKind: "income" | "expense") => {
      setEditing({ movement: item, kind: itemKind })
      if (itemKind === "expense" && resolvedCardOptions === null) {
        void fetchCardOptions()
          .then((loaded) => setFetchedCardOptions(loaded))
          .catch(() => {
            toast.error("No pudimos cargar las tarjetas. Probá de nuevo.")
            setEditing((curr) => (curr?.movement.id === item.id ? null : curr))
          })
      }
    },
    [resolvedCardOptions],
  )

  const handleDelete = useCallback((item: MovementListItem) => {
    setDeleting(item)
  }, [])

  function confirmDelete(target: MovementListItem) {
    setDeleting(null)
    if (selectedMovement?.id === target.id) setSelectedMovementId(null)
    startDeleteTransition(async () => {
      markOptimisticDeleted(target.id)
      setDeletingMovementId(target.id)
      const result = await deleteMovement(target.id)
      setDeletingMovementId((curr) => (curr === target.id ? null : curr))
      if (result.ok) {
        playSound("cancel")
        toast.success("Borrado", { description: target.description })
      } else toast.error(result.message)
    })
  }

  function handleLoadMore() {
    if (!kind || !query || loadedPage >= totalPages) return
    const nextPage = loadedPage + 1
    startLoadMore(async () => {
      const res = await fetchMovementListPage(kind, query, nextPage)
      if (res.view !== "movements") return
      setExtraMovements((prev) => {
        const seen = new Set([...movements, ...prev].map((m) => m.id))
        return [...prev, ...res.items.filter((m) => !seen.has(m.id))]
      })
      setLoadedPage(res.page)
    })
  }

  const groupByOperationDate =
    query?.sort === "date" ||
    Boolean((query?.from || query?.to) && query?.dateField === "date")

  const mobileDayGroups = useMemo(
    () =>
      showMobile
        ? groupMovementsByDay(
            mobileItems,
            today,
            groupByOperationDate ? (m) => m.date : effectiveMovementDate,
          )
        : EMPTY_MOVEMENT_GROUPS,
    [showMobile, mobileItems, today, groupByOperationDate],
  )

  if (visibleItems.length === 0) {
    return (
      <MovementListEmptyState
        emptyMessage={emptyMessage}
        hasActiveFilters={hasActiveFilters}
        basePath={basePath}
        query={query}
        defaultSort={defaultSort}
        extraParams={extraParams}
        kind={kind}
        categories={categories}
        resolvedCardOptions={resolvedCardOptions}
        tags={tags}
        today={today}
      />
    )
  }

  const tableKind = kind ?? assertInstallmentMovementKind(visibleItems[0].kind)
  const canLoadMore = Boolean(kind && query && loadedPage < totalPages)

  return (
    <>
      {showDesktop && (
        <div className="hidden lg:block">
          <MovementTable
            view="movements"
            kind={tableKind}
            items={visibleItems}
            categories={categories}
            categoryLabel={categoryLabel}
            cardNameById={cardNameById}
            today={today}
            onSelect={handleSelect}
            onEdit={handleEdit}
            onDelete={handleDelete}
            deletingMovementId={deletingMovementId}
            basePath={basePath}
            query={query}
            defaultSort={defaultSort}
            extraParams={extraParams}
            availableTags={tags}
            totals={totals}
            summaryTotals={summaryTotals}
          />
        </div>
      )}

      {showMobile && (
        <GroupedMovementCards
          dayGroups={mobileDayGroups}
          categoryLabel={categoryLabel}
          categoryById={categoryById}
          today={today}
          onSelect={handleSelect}
          totals={totals}
          showTotalsFooter={kind !== "all"}
        />
      )}

      {showMobile && canLoadMore && (
        <div className="flex flex-col items-center gap-2 lg:hidden">
          {totalCount !== undefined && (
            <p className="text-muted-foreground text-xs tabular-nums">
              Mostrando {mobileItems.length} de {totalCount}
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full"
            disabled={loadingMore}
            onClick={handleLoadMore}
          >
            {loadingMore ? "Cargando..." : "Cargar más"}
          </Button>
        </div>
      )}

      <MovementDetailSheet
        movement={selectedMovement}
        detail={selectedMovement}
        detailLoading={false}
        open={selectedMovement !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedMovementId(null)
        }}
        categoryLabel={categoryLabel}
        categoryById={categoryById}
        cardNameById={cardNameById}
        today={today}
        onEdit={(k) => {
          if (selectedMovement) handleEdit(selectedMovement, k)
        }}
        onDelete={() => {
          if (selectedMovement) handleDelete(selectedMovement)
        }}
        deleting={selectedMovement !== null && deletingMovementId === selectedMovement.id}
      />

      {editing && (
        <MovementFormDialog
          kind={editing.kind}
          categories={categories.filter((c) => c.kind === editing.kind)}
          today={today}
          movement={editing.movement}
          cards={editing.kind === "expense" ? (resolvedCardOptions ?? []) : []}
          loading={editing.kind === "expense" && resolvedCardOptions === null}
          availableTags={tags}
          open={true}
          onOpenChange={(open) => {
            if (!open) setEditing(null)
          }}
        />
      )}

      {deleting && (
        <DeleteMovementDialog
          id={deleting.id}
          description={deleting.description}
          totalInstallments={deleting.installments.length}
          open={true}
          onOpenChange={(open) => {
            if (!open) setDeleting(null)
          }}
          onConfirm={() => confirmDelete(deleting)}
        />
      )}
    </>
  )
}

function InstallmentMovementList({
  movements,
  categories,
  cards = [],
  cardOptions: cardOptionsProp,
  tags,
  today,
  emptyMessage,
  hasActiveFilters = false,
  basePath,
  kind,
  extraParams,
  query,
  defaultSort,
  page = 1,
  totalPages = 1,
  totalCount,
  totals,
  summaryTotals,
}: CommonProps & { movements: MovementInstallmentItem[] }) {
  const isDesktop = useMediaQuery("(min-width: 1024px)")
  const showDesktop = isDesktop !== false
  const showMobile = isDesktop !== true
  const contextCardOptions = useNewMovementCardOptions()
  const [fetchedCardOptions, setFetchedCardOptions] = useState<CardOption[] | null>(null)

  const resolvedCardOptions = useMemo<CardOption[] | null>(() => {
    if (cards.length === 0) return []
    if (cardOptionsProp) return cardOptionsProp
    if (contextCardOptions) return contextCardOptions
    if (isCardOptionList(cards)) return cards
    return fetchedCardOptions
  }, [cards, cardOptionsProp, contextCardOptions, fetchedCardOptions])

  const categoryLabel = useMemo(() => categoryLabels(categories), [categories])
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])
  const cardNameById = useMemo(() => new Map(cards.map((c) => [c.id, c.name])), [cards])

  const [extraMovements, setExtraMovements] = useState<MovementInstallmentItem[]>([])
  const [loadedPage, setLoadedPage] = useState(page)
  const [lastInitialMovements, setLastInitialMovements] = useState(movements)
  const [lastPage, setLastPage] = useState(page)
  const [loadingMore, startLoadMore] = useTransition()

  const [selectedInstallmentId, setSelectedInstallmentId] = useState<string | null>(null)
  const [detailCache, setDetailCache] = useState<Record<string, MovementListItem | null>>({})

  const [editing, setEditing] = useState<{
    movementId: string
    kind: "income" | "expense"
    movement: MovementListItem | null
  } | null>(null)
  const [deleting, setDeleting] = useState<MovementInstallmentItem | null>(null)
  const [deletingMovementId, setDeletingMovementId] = useState<string | null>(null)
  const [optimisticDeletedMovementIds, markOptimisticDeleted] = useOptimistic<string[], string>(
    EMPTY_DELETED_IDS,
    (prev, id) => (prev.includes(id) ? prev : [...prev, id]),
  )
  const [, startDeleteTransition] = useTransition()

  if (movements !== lastInitialMovements || page !== lastPage) {
    setLastInitialMovements(movements)
    setLastPage(page)
    setExtraMovements([])
    setLoadedPage(page)
    setDetailCache({})
  }

  const visibleItems = useMemo(
    () =>
      optimisticDeletedMovementIds.length === 0
        ? movements
        : movements.filter((m) => !optimisticDeletedMovementIds.includes(m.movementId)),
    [movements, optimisticDeletedMovementIds],
  )

  const mobileItems = useMemo(() => {
    if (!showMobile) return EMPTY_INSTALLMENT_ITEMS
    if (extraMovements.length === 0) return visibleItems
    const filteredExtra =
      optimisticDeletedMovementIds.length === 0
        ? extraMovements
        : extraMovements.filter((m) => !optimisticDeletedMovementIds.includes(m.movementId))
    return [...visibleItems, ...filteredExtra]
  }, [showMobile, visibleItems, extraMovements, optimisticDeletedMovementIds])

  const selectedItem =
    selectedInstallmentId !== null
      ? (showMobile ? mobileItems : visibleItems).find(
          (m) => m.installmentId === selectedInstallmentId,
        ) ?? null
      : null

  const selectedDetail =
    selectedItem === null
      ? null
      : selectedItem.totalInstallments === 1
        ? singleItemToMovementDetail(selectedItem)
        : (detailCache[selectedItem.movementId] ?? null)

  const loadDetailFor = useCallback((movementId: string) => {
    return fetchMovementDetail(movementId)
      .then((loaded) => {
        setDetailCache((prev) => ({ ...prev, [movementId]: loaded }))
        return loaded
      })
      .catch(() => {
        setDetailCache((prev) => ({ ...prev, [movementId]: null }))
        toast.error("No pudimos cargar el detalle de la operación.")
        return null
      })
  }, [])

  const handleSelect = useCallback((item: MovementInstallmentItem) => {
    setSelectedInstallmentId(item.installmentId)
  }, [])

  const handleEdit = useCallback(
    (item: MovementInstallmentItem, itemKind: "income" | "expense") => {
      const immediate =
        item.totalInstallments === 1
          ? singleItemToMovementDetail(item)
          : (detailCache[item.movementId] ?? null)

      setEditing({ movementId: item.movementId, kind: itemKind, movement: immediate })

      if (!immediate) {
        void loadDetailFor(item.movementId).then((loaded) => {
          if (loaded) {
            setEditing((curr) =>
              curr?.movementId === item.movementId ? { ...curr, movement: loaded } : curr,
            )
          } else {
            setEditing((curr) => (curr?.movementId === item.movementId ? null : curr))
          }
        })
      }

      if (itemKind === "expense" && resolvedCardOptions === null) {
        void fetchCardOptions()
          .then((loaded) => setFetchedCardOptions(loaded))
          .catch(() => {
            toast.error("No pudimos cargar las tarjetas. Probá de nuevo.")
            setEditing((curr) => (curr?.movementId === item.movementId ? null : curr))
          })
      }
    },
    [detailCache, loadDetailFor, resolvedCardOptions],
  )

  const handleDelete = useCallback((item: MovementInstallmentItem) => {
    setDeleting(item)
  }, [])

  function confirmDelete(target: MovementInstallmentItem) {
    setDeleting(null)
    if (selectedItem?.movementId === target.movementId) setSelectedInstallmentId(null)
    startDeleteTransition(async () => {
      markOptimisticDeleted(target.movementId)
      setDeletingMovementId(target.movementId)
      const result = await deleteMovement(target.movementId)
      setDeletingMovementId((curr) => (curr === target.movementId ? null : curr))
      if (result.ok) {
        playSound("cancel")
        toast.success("Borrado", { description: target.description })
      } else toast.error(result.message)
    })
  }

  function handleLoadMore() {
    if (!kind || !query || loadedPage >= totalPages) return
    const nextPage = loadedPage + 1
    startLoadMore(async () => {
      const res = await fetchMovementListPage(kind, query, nextPage)
      if (res.view !== "installments") return
      setExtraMovements((prev) => {
        const seen = new Set([...movements, ...prev].map((m) => m.installmentId))
        return [...prev, ...res.items.filter((m) => !seen.has(m.installmentId))]
      })
      setLoadedPage(res.page)
    })
  }

  const groupByOperationDate =
    query?.sort === "date" ||
    Boolean((query?.from || query?.to) && query?.dateField === "date")

  const mobileDayGroups = useMemo(
    () =>
      showMobile
        ? groupMovementsByDay(
            mobileItems,
            today,
            groupByOperationDate ? (m) => m.date : effectiveInstallmentDate,
          )
        : EMPTY_INSTALLMENT_GROUPS,
    [showMobile, mobileItems, today, groupByOperationDate],
  )

  const selectedMovementIdToRefresh =
    selectedItem && selectedItem.totalInstallments > 1 && !(selectedItem.movementId in detailCache)
      ? selectedItem.movementId
      : null

  useEffect(() => {
    if (!selectedMovementIdToRefresh) return
    let active = true
    void fetchMovementDetail(selectedMovementIdToRefresh)
      .then((loaded) => {
        if (active) {
          setDetailCache((prev) => ({ ...prev, [selectedMovementIdToRefresh]: loaded }))
        }
      })
      .catch(() => {
        if (active) {
          setDetailCache((prev) => ({ ...prev, [selectedMovementIdToRefresh]: null }))
        }
      })
    return () => {
      active = false
    }
  }, [selectedMovementIdToRefresh])

  if (visibleItems.length === 0) {
    return (
      <MovementListEmptyState
        emptyMessage={emptyMessage}
        hasActiveFilters={hasActiveFilters}
        basePath={basePath}
        query={query}
        defaultSort={defaultSort}
        extraParams={extraParams}
        kind={kind}
        categories={categories}
        resolvedCardOptions={resolvedCardOptions}
        tags={tags}
        today={today}
      />
    )
  }

  const tableKind = kind ?? assertInstallmentMovementKind(visibleItems[0].kind)
  const canLoadMore = Boolean(kind && query && loadedPage < totalPages)

  return (
    <>
      {showDesktop && (
        <div className="hidden lg:block">
          <MovementTable
            view="installments"
            kind={tableKind}
            items={visibleItems}
            categories={categories}
            categoryLabel={categoryLabel}
            cardNameById={cardNameById}
            today={today}
            onSelect={handleSelect}
            onEdit={handleEdit}
            onDelete={handleDelete}
            deletingMovementId={deletingMovementId}
            basePath={basePath}
            query={query}
            defaultSort={defaultSort}
            extraParams={extraParams}
            availableTags={tags}
            totals={totals}
            summaryTotals={summaryTotals}
          />
        </div>
      )}

      {showMobile && (
        <MovementCards
          dayGroups={mobileDayGroups}
          categoryLabel={categoryLabel}
          categoryById={categoryById}
          today={today}
          onSelect={handleSelect}
          totals={totals}
          showTotalsFooter={kind !== "all"}
        />
      )}

      {showMobile && canLoadMore && (
        <div className="flex flex-col items-center gap-2 lg:hidden">
          {totalCount !== undefined && (
            <p className="text-muted-foreground text-xs tabular-nums">
              Mostrando {mobileItems.length} de {totalCount}
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            className="h-10 w-full"
            disabled={loadingMore}
            onClick={handleLoadMore}
          >
            {loadingMore ? "Cargando..." : "Cargar más"}
          </Button>
        </div>
      )}

      <MovementDetailSheet
        item={selectedItem}
        detail={selectedDetail}
        detailLoading={
          selectedItem !== null &&
          selectedItem.totalInstallments > 1 &&
          !(selectedItem.movementId in detailCache)
        }
        open={selectedItem !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedInstallmentId(null)
        }}
        categoryLabel={categoryLabel}
        categoryById={categoryById}
        cardNameById={cardNameById}
        today={today}
        onEdit={(k) => {
          if (selectedItem) handleEdit(selectedItem, k)
        }}
        onDelete={() => {
          if (selectedItem) handleDelete(selectedItem)
        }}
        deleting={selectedItem !== null && deletingMovementId === selectedItem.movementId}
      />

      {editing && (
        <MovementFormDialog
          kind={editing.kind}
          categories={categories.filter((c) => c.kind === editing.kind)}
          today={today}
          movement={editing.movement ?? undefined}
          cards={editing.kind === "expense" ? (resolvedCardOptions ?? []) : []}
          loading={
            editing.movement === null ||
            (editing.kind === "expense" && resolvedCardOptions === null)
          }
          availableTags={tags}
          open={true}
          onOpenChange={(open) => {
            if (!open) setEditing(null)
          }}
        />
      )}

      {deleting && (
        <DeleteMovementDialog
          id={deleting.movementId}
          description={deleting.description}
          totalInstallments={deleting.totalInstallments}
          open={true}
          onOpenChange={(open) => {
            if (!open) setDeleting(null)
          }}
          onConfirm={() => confirmDelete(deleting)}
        />
      )}
    </>
  )
}

export function MovementList(props: MovementListProps) {
  if (props.view === "movements") {
    return <GroupedMovementList {...props} />
  }
  return <InstallmentMovementList {...props} />
}

export function MovementListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border border-border/80 bg-card lg:block">
        <Table>
          <colgroup>
            <col style={{ width: EXPAND_COL_WIDTH }} />
            {SKELETON_COLUMNS.map((c) => (
              <col key={c} />
            ))}
            <col style={{ width: ACTIONS_MIN_WIDTH }} />
          </colgroup>
          <SkeletonTableHeader />
          <TableBody>
            {Array.from({ length: rows }, (_, i) => (
              <TableRow key={i} className="border-b border-border/50 hover:bg-transparent">
                <TableCell className="px-1.5 py-3" />
                {SKELETON_COLUMNS.map((c) => (
                  <TableCell key={c} className="px-3 py-3">
                    <Skeleton className="h-4 rounded" />
                  </TableCell>
                ))}
                <TableCell className="px-3 py-3" />
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="space-y-3 lg:hidden" aria-hidden>
        <div className="flex items-center justify-between px-1">
          <Skeleton className="h-3.5 w-12 rounded" />
          <Skeleton className="h-3.5 w-16 rounded" />
        </div>
        {Array.from({ length: 3 }, (_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5"
          >
            <Skeleton className="size-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-40 rounded" />
              <Skeleton className="h-3 w-24 rounded" />
            </div>
            <Skeleton className="h-4 w-20 shrink-0 rounded" />
          </div>
        ))}
      </div>
    </>
  )
}
