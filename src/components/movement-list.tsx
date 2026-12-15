"use client"

import { useCallback, useMemo, useOptimistic, useState, useTransition } from "react"
import Link from "next/link"
import { ChevronRight, CreditCard, Plus } from "lucide-react"
import { toast } from "sonner"

import { CategoryIconTile } from "@/components/category-icon-tile"
import { DeleteMovementDialog } from "@/components/delete-movement-button"
import { MovementDetailSheet } from "@/components/movement-detail-sheet"
import { MovementFormDialog } from "@/components/movement-form-dialog"
import { MovementTable } from "@/components/movement-table"
import { useNewMovementCardOptions } from "@/components/new-movement-button"
import { TagBadge } from "@/components/tag-badges"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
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
import { type IsoDate } from "@/lib/dates"
import { nextUnpaidInstallment } from "@/lib/installments"
import { openQuickAddSheet } from "@/lib/mobile-nav"
import { formatSignedMoney } from "@/lib/money"
import { assertCurrency, assertInstallmentMovementKind } from "@/lib/movement-asserts"
import {
  formatCurrencyBucket,
  groupMovements,
  groupMovementsByDay,
  sumFilterTotals,
  type DayMovementGroup,
  type FilterTotals,
  type MovementGroup,
  type MovementGroupMode,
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
import { deleteMovement, fetchCardOptions, fetchMovementListPage } from "@/server/actions/movements"
import type { CardOption, CardSummary } from "@/server/card-queries"
import type { Category, MovementListItem, TagSummary } from "@/server/queries"

type Props = {
  movements: MovementListItem[]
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
  groupBy?: MovementGroupMode
  query?: MovementQuery
  /** Orden por defecto de la pantalla: el tercer click en un encabezado vuelve acá. */
  defaultSort?: MovementSort
  page?: number
  totalPages?: number
  totalCount?: number
  totals?: FilterTotals
  summaryTotals?: SummaryTotals
}

const EMPTY_DELETED_IDS: string[] = []
const EMPTY_MOVEMENTS: MovementListItem[] = []
const EMPTY_DESKTOP_GROUPS: MovementGroup<MovementListItem>[] = []
const EMPTY_DAY_GROUPS: DayMovementGroup<MovementListItem>[] = []

function isCardOptionList(cards: readonly (CardSummary | CardOption)[]): cards is CardOption[] {
  return cards.length > 0 && "statements" in cards[0]
}

const SKELETON_COLUMNS = ["Fecha", "Descripción", "Categoría", "Importe", "Estado"] as const

function SkeletonTableHeader() {
  return (
    <TableHeader className="bg-muted/40 [&_tr]:border-b [&_tr]:border-border/80">
      <TableRow className="border-b border-border/80 hover:bg-transparent">
        <TableHead className="h-10 w-8 px-2" />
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

function CardPrimaryBadge({
  movement,
  today,
}: {
  movement: MovementListItem
  today: IsoDate
}) {
  if (movement.tags.length > 0) {
    const tag = movement.tags[0]
    return <TagBadge name={tag.name} color={tag.color} className="h-5 shrink-0 px-2 text-[11px]" />
  }

  const summary = summarizeMovementStatus(movement.installments, today)
  if (summary.status === "overdue") {
    return (
      <Badge variant="destructive" className="h-5 shrink-0 rounded-full px-2 text-[11px]">
        Vencido
      </Badge>
    )
  }

  if (movement.installments.length > 1) {
    const next = nextUnpaidInstallment(movement.installments)
    const label = next
      ? `Cuota ${next.number}/${movement.installments.length}`
      : `${movement.installments.length} cuotas`
    return (
      <Badge variant="secondary" className="h-5 shrink-0 rounded-full px-2 text-[11px] tabular-nums">
        {label}
      </Badge>
    )
  }

  return null
}

function MovementCards({
  dayGroups,
  cardNameById,
  categoryLabel,
  categoryById,
  today,
  onSelect,
  totals,
  showTotalsFooter,
}: {
  dayGroups: DayMovementGroup<MovementListItem>[]
  cardNameById: Map<string, string>
  categoryLabel: Map<string, CategoryLabel>
  categoryById: Map<string, Category>
  today: IsoDate
  onSelect: (id: string) => void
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
            {group.items.map((m) => {
              const currency = assertCurrency(m.currency)
              const kind = assertInstallmentMovementKind(m.kind)
              const categoria = m.categoryId ? categoryLabel.get(m.categoryId) : undefined
              const cat = m.categoryId ? categoryById.get(m.categoryId) : undefined
              const parentCat = cat?.parentId ? categoryById.get(cat.parentId) : undefined
              const cardName = m.creditCardId ? cardNameById.get(m.creditCardId) : undefined
              const categoryText = categoria
                ? categoria.parentName
                  ? `${categoria.parentName} › ${categoria.name}`
                  : categoria.name
                : "Sin categoría"

              return (
                <article
                  key={m.id}
                  aria-label={m.description}
                  className="overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:bg-foreground/[0.02]"
                >
                  <button
                    type="button"
                    onClick={() => onSelect(m.id)}
                    aria-label={`Ver detalle de ${m.description}`}
                    className="flex min-h-[64px] w-full cursor-pointer items-center gap-3 p-3.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <CategoryIconTile
                      icon={cat?.icon ?? parentCat?.icon}
                      hue={categoria?.hue}
                      kind={kind}
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium text-foreground">
                          {m.description}
                        </span>
                        <CardPrimaryBadge movement={m} today={today} />
                      </div>
                      <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                        <span className="truncate">{categoryText}</span>
                        {cardName && (
                          <>
                            <span aria-hidden className="shrink-0">
                              ·
                            </span>
                            <span className="inline-flex min-w-0 items-center gap-1 truncate">
                              <CreditCard className="size-3 shrink-0" aria-hidden />
                              <span className="truncate">{cardName}</span>
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={cn(
                          "text-sm font-semibold tabular-nums",
                          kind === "income" ? "text-pulse-green" : "text-foreground",
                        )}
                      >
                        {formatSignedMoney(
                          m.amountCents,
                          currency,
                          kind === "income" ? "+" : "-",
                        )}
                      </span>
                      <ChevronRight className="size-4 text-muted-foreground/70" aria-hidden />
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

export function MovementList({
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
  groupBy = "none",
  query,
  defaultSort,
  page = 1,
  totalPages = 1,
  totalCount,
  totals,
  summaryTotals,
}: Props) {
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
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [extraMovements, setExtraMovements] = useState<MovementListItem[]>([])
  const [loadedPage, setLoadedPage] = useState(page)
  const [lastInitialMovements, setLastInitialMovements] = useState(movements)
  const [lastPage, setLastPage] = useState(page)
  const [loadingMore, startLoadMore] = useTransition()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<{
    movement: MovementListItem
    kind: "income" | "expense"
  } | null>(null)
  const [deleting, setDeleting] = useState<MovementListItem | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [optimisticDeletedIds, markOptimisticDeleted] = useOptimistic<string[], string>(
    EMPTY_DELETED_IDS,
    (prev, id) => (prev.includes(id) ? prev : [...prev, id]),
  )
  const [, startDeleteTransition] = useTransition()

  // Si llegan movimientos nuevos del servidor (cambio de filtro, recarga o
  // acción), reinicia el acumulado de "Cargar más" en móvil.
  if (movements !== lastInitialMovements || page !== lastPage) {
    setLastInitialMovements(movements)
    setLastPage(page)
    setExtraMovements([])
    setLoadedPage(page)
  }

  const toggle = useCallback((id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const handleEdit = useCallback(
    (movement: MovementListItem, itemKind: "income" | "expense") => {
      setEditing({ movement, kind: itemKind })
      if (itemKind === "expense" && resolvedCardOptions === null) {
        void fetchCardOptions()
          .then((loaded) => setFetchedCardOptions(loaded))
          .catch(() => {
            toast.error("No pudimos cargar las tarjetas. Probá de nuevo.")
            setEditing((curr) => (curr?.movement.id === movement.id ? null : curr))
          })
      }
    },
    [resolvedCardOptions],
  )

  const handleDelete = useCallback((movement: MovementListItem) => {
    setDeleting(movement)
  }, [])

  function confirmDelete(target: MovementListItem) {
    setDeleting(null)
    if (selectedId === target.id) setSelectedId(null)
    startDeleteTransition(async () => {
      markOptimisticDeleted(target.id)
      setDeletingId(target.id)
      const result = await deleteMovement(target.id)
      setDeletingId((curr) => (curr === target.id ? null : curr))
      if (result.ok) toast.success("Borrado", { description: target.description })
      else toast.error(result.message)
    })
  }

  function handleLoadMore() {
    if (!kind || !query || loadedPage >= totalPages) return
    const nextPage = loadedPage + 1
    startLoadMore(async () => {
      const res = await fetchMovementListPage(kind, query, nextPage)
      setExtraMovements((prev) => {
        const seen = new Set([...movements, ...prev].map((m) => m.id))
        return [...prev, ...res.items.filter((m) => !seen.has(m.id))]
      })
      setLoadedPage(res.page)
    })
  }

  const visibleMovements = useMemo(
    () =>
      optimisticDeletedIds.length === 0
        ? movements
        : movements.filter((m) => !optimisticDeletedIds.includes(m.id)),
    [movements, optimisticDeletedIds],
  )

  const paidGroupLabel = kind === "income" ? "Cobrados" : "Pagados"
  const desktopGroups = useMemo(
    () =>
      showDesktop
        ? groupMovements(visibleMovements, groupBy, today, paidGroupLabel)
        : EMPTY_DESKTOP_GROUPS,
    [showDesktop, visibleMovements, groupBy, today, paidGroupLabel],
  )
  const mobileMovements = useMemo(() => {
    if (!showMobile) return EMPTY_MOVEMENTS
    if (extraMovements.length === 0) return visibleMovements
    const filteredExtra =
      optimisticDeletedIds.length === 0
        ? extraMovements
        : extraMovements.filter((m) => !optimisticDeletedIds.includes(m.id))
    return [...visibleMovements, ...filteredExtra]
  }, [showMobile, visibleMovements, extraMovements, optimisticDeletedIds])
  const mobileDayGroups = useMemo(
    () => (showMobile ? groupMovementsByDay(mobileMovements, today) : EMPTY_DAY_GROUPS),
    [showMobile, mobileMovements, today],
  )
  const selectedMovement = useMemo(
    () =>
      selectedId
        ? (showMobile ? mobileMovements : visibleMovements).find((m) => m.id === selectedId) ?? null
        : null,
    [showMobile, mobileMovements, visibleMovements, selectedId],
  )

  if (visibleMovements.length === 0) {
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
          <Button type="button" onClick={() => openQuickAddSheet()}>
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

  const tableKind = kind ?? assertInstallmentMovementKind(visibleMovements[0].kind)
  const canLoadMore = Boolean(kind && query && loadedPage < totalPages)

  return (
    <>
      {showDesktop && (
        <div className="hidden lg:block">
          <MovementTable
            kind={tableKind}
            groups={desktopGroups}
            categories={categories}
            categoryLabel={categoryLabel}
            cardNameById={cardNameById}
            today={today}
            expanded={expanded}
            toggle={toggle}
            onEdit={handleEdit}
            onDelete={handleDelete}
            deletingId={deletingId}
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
          cardNameById={cardNameById}
          categoryLabel={categoryLabel}
          categoryById={categoryById}
          today={today}
          onSelect={setSelectedId}
          totals={totals}
          showTotalsFooter={kind !== "all"}
        />
      )}

      {showMobile && canLoadMore && (
        <div className="flex flex-col items-center gap-2 lg:hidden">
          {totalCount !== undefined && (
            <p className="text-muted-foreground text-xs tabular-nums">
              Mostrando {mobileMovements.length} de {totalCount}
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
        open={selectedMovement !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null)
        }}
        categoryLabel={categoryLabel}
        categoryById={categoryById}
        cardNameById={cardNameById}
        today={today}
        onEdit={handleEdit}
        onDelete={handleDelete}
        deleting={selectedMovement !== null && deletingId === selectedMovement.id}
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

export function MovementListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-xl border border-border/80 bg-card lg:block">
        <Table>
          <SkeletonTableHeader />
          <TableBody>
            {Array.from({ length: rows }, (_, i) => (
              <TableRow key={i} className="border-b border-border/50 hover:bg-transparent">
                <TableCell className="px-2 py-3" />
                {SKELETON_COLUMNS.map((c) => (
                  <TableCell key={c} className="px-3 py-3">
                    <div className="h-4 animate-pulse rounded bg-graphite" />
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
          <div className="h-3.5 w-12 animate-pulse rounded bg-graphite" />
          <div className="h-3.5 w-16 animate-pulse rounded bg-graphite" />
        </div>
        {Array.from({ length: 3 }, (_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 rounded-2xl border border-border bg-card p-3.5"
          >
            <div className="size-10 shrink-0 animate-pulse rounded-xl bg-graphite" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-4 w-40 animate-pulse rounded bg-graphite" />
              <div className="h-3 w-24 animate-pulse rounded bg-graphite" />
            </div>
            <div className="h-4 w-20 shrink-0 animate-pulse rounded bg-graphite" />
          </div>
        ))}
      </div>
    </>
  )
}
