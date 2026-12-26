"use client"

import { useMemo, useState } from "react"
import { ChevronDown, CreditCard, SearchIcon, XIcon } from "lucide-react"

import { CategoryBadge } from "@/components/category-badge"
import { AmountFilterPopover } from "@/components/filters/amount-filter-popover"
import { FilterChips } from "@/components/filters/filter-chips"
import { FilterPanel } from "@/components/filters/filter-panel"
import { RULE_FIELDS } from "@/components/filters/filter-rules"
import {
  cardLabel,
  CategoryChecklist,
  categorySummaryText,
  CURRENCY_OPTIONS,
  formatAmountRangeLabel,
  TODAS,
  TODOS,
} from "@/components/filters/filter-shared"
import { MobileFiltersSheet } from "@/components/filters/mobile-filters-sheet"
import { PeriodFilterPopover } from "@/components/filters/period-filter-popover"
import { useMovementFiltersNavigation } from "@/components/filters/use-movement-filters-navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { categoryLabels, toggleCategorySelection } from "@/lib/category-tree"
import { formatPeriodLabel } from "@/lib/date-presets"
import type { IsoDate } from "@/lib/dates"
import type { MovementSort } from "@/lib/movement-list-view"
import {
  CARD_FILTER_CASH,
  hayFiltrosActivos,
  SEARCH_MAX,
  type MovementQuery,
  type MovementStatusFilter,
  type QueryCurrency,
} from "@/lib/movement-query"
import { cn } from "@/lib/utils"
import type { CardSummary } from "@/server/card-queries"
import type { Category, TagSummary } from "@/server/queries"

const STATUS_LABELS: Record<MovementStatusFilter, string> = {
  pending: "Pendientes",
  unpaid: "Pendientes y vencidos",
  paid: "Pagados",
  overdue: "Vencidos",
}

const SORT_LABELS: Record<MovementSort, string> = {
  effectiveDate: "Pago / Vto.",
  due: "Vencimiento",
  date: "Operación",
  description: "Descripción",
  category: "Categoría",
  amount: "Importe",
}

const LABEL_CLASS = "text-xs font-normal text-muted-foreground"
const BAR_CLASS = "flex flex-wrap items-end gap-x-2 gap-y-3"
const CALENDAR_YEARS_MARGIN = 10

type Props = {
  /** Ruta de la pantalla actual ("/ingresos", "/egresos" o "/informes"), sin query. */
  basePath: string
  query: MovementQuery
  /** Orden por defecto de esta pantalla ("due" en egresos, "date" en ingresos). */
  defaultSort?: MovementSort
  /** Hoy según el reloj de Buenos Aires, calculado en el servidor. */
  today: IsoDate
  categories: Category[]
  cards?: CardSummary[]
  tags?: TagSummary[]
  /** Si mostrar el filtro de etiquetas. Por defecto true cuando se pasan `tags`. */
  showTags?: boolean
  /** Si mostrar el filtro de medio de pago / tarjeta. Por defecto true si hay tarjetas. */
  showPaymentMethod?: boolean
  /** Si mostrar el selector de orden. Por defecto true (false en Informes). */
  showSort?: boolean
  /** Si mostrar el estado en la hoja móvil. Por defecto true (false en Informes). */
  showStatus?: boolean
  /** Si mostrar el selector de moneda. Por defecto true (Informes tiene el propio). */
  showCurrency?: boolean
  /** Si mostrar el buscador. Por defecto true. */
  showSearch?: boolean
  /** Si mostrar el filtro de categoría. Por defecto true (false en Flujo de caja). */
  showCategory?: boolean
  /** Si mostrar el rango de importe. Por defecto true (false en Flujo de caja). */
  showAmount?: boolean
  /** Si mostrar el selector de período. Por defecto true (false en Flujo semanal). */
  showPeriod?: boolean
  /** Etiqueta del botón de período cuando no hay rango explícito en la URL. */
  periodPlaceholder?: string
  /** Parámetros extra de la URL (p. ej. tab y moneda en /informes) a conservar al filtrar. */
  extraParams?: Record<string, string | undefined>
  /**
   * "classic": un control por filtro (Informes). "toolbar": estilo ClickUp, con
   * Buscar y Período a la vista y el resto en el panel "Filtrar" y sus chips.
   */
  layout?: "classic" | "toolbar"
  /** Lo que va a la derecha de la barra "toolbar" en escritorio (Columnas, Nuevo). */
  trailing?: React.ReactNode
  /** Acción principal junto al buscador en móvil (p. ej. botón Nuevo). */
  mobileAction?: React.ReactNode
  /** Placeholder personalizado para el input de búsqueda. */
  searchPlaceholder?: string
  /** Título izquierdo del encabezado (para componer desde Server Components). */
  headerTitle?: React.ReactNode
  /** Acción derecha del encabezado móvil junto al trigger circular de filtros. */
  headerAction?: React.ReactNode
  /** Contenido intercalado entre el buscador/barra y los chips (tabs, tarjeta resumen). */
  middleSlot?: React.ReactNode
}

/**
 * Barra de filtros unificada (§4 del plan v2): comparte el mismo modelo URL
 * para /ingresos, /egresos y /informes.
 */
export function MovementFilters({
  basePath,
  query,
  defaultSort = "date",
  today,
  categories,
  cards = [],
  tags,
  showTags = tags !== undefined,
  showPaymentMethod = cards.length > 0,
  showSort = true,
  showStatus = true,
  showCurrency = true,
  showSearch = true,
  showCategory = true,
  showAmount = true,
  showPeriod = true,
  periodPlaceholder = "Elegir un período",
  extraParams,
  layout = "classic",
  trailing,
  mobileAction,
  searchPlaceholder = "Texto, categoría o $",
  headerTitle,
  headerAction,
  middleSlot,
}: Props) {
  const isToolbar = layout === "toolbar"
  const {
    search,
    setSearch,
    pending,
    optimisticQuery: activeQuery,
    go,
    handleSearchChange,
    limpiar,
  } = useMovementFiltersNavigation({ basePath, query, defaultSort, extraParams })
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [categorySearch, setCategorySearch] = useState("")

  // El rango del calendario sale de `today` (lo manda el servidor) y no del
  // reloj al cargar el módulo: un proceso que pasa de un año al otro sin
  // reiniciar dejaba el rango congelado y distinto del que calcula el cliente.
  const calendarYear = Number(today.slice(0, 4))
  const calendarStartMonth = useMemo(
    () => new Date(calendarYear - CALENDAR_YEARS_MARGIN, 0, 1),
    [calendarYear],
  )
  const calendarEndMonth = useMemo(
    () => new Date(calendarYear + CALENDAR_YEARS_MARGIN, 11, 1),
    [calendarYear],
  )

  const periodLabel =
    !activeQuery.from && !activeQuery.to
      ? periodPlaceholder
      : formatPeriodLabel(activeQuery.from, activeQuery.to, today)
  const labels = useMemo(() => categoryLabels(categories), [categories])
  const catSummary = categorySummaryText(activeQuery.categoryIds, categories)
  const amountLabel = formatAmountRangeLabel(activeQuery.minCents, activeQuery.maxCents)
  const cardOptions = useMemo(
    () => cards.filter((c) => !c.archived || c.id === activeQuery.cardId),
    [cards, activeQuery.cardId],
  )

  const chips: {
    key: string
    label: string
    patch: Partial<MovementQuery>
    clearSearch?: boolean
  }[] = []
  if (showSearch && activeQuery.search) {
    chips.push({
      key: "search",
      label: `Buscar: "${activeQuery.search}"`,
      patch: { search: "" },
      clearSearch: true,
    })
  }
  if (showCategory) {
    for (const catId of activeQuery.categoryIds) {
      const cat = labels.get(catId)
      const name = cat ? (cat.parentName ? `${cat.parentName} › ${cat.name}` : cat.name) : catId
      chips.push({
        key: `cat-${catId}`,
        label: `Categoría: ${name}`,
        patch: { categoryIds: activeQuery.categoryIds.filter((id) => id !== catId) },
      })
    }
  }
  if (showTags) {
    for (const tagId of activeQuery.tagIds) {
      const tagName = tags?.find((t) => t.id === tagId)?.name ?? tagId
      chips.push({
        key: `tag-${tagId}`,
        label: `Etiqueta: ${tagName}`,
        patch: { tagIds: activeQuery.tagIds.filter((id) => id !== tagId) },
      })
    }
  }
  if (showPaymentMethod && activeQuery.cardId !== "all") {
    chips.push({
      key: "card",
      label:
        activeQuery.cardId === CARD_FILTER_CASH
          ? "Medio: Efectivo / débito"
          : `Tarjeta: ${cardLabel(activeQuery.cardId, cards)}`,
      patch: { cardId: "all" },
    })
  }
  if (showCurrency && activeQuery.currency !== "all") {
    chips.push({
      key: "currency",
      label: `Moneda: ${activeQuery.currency}`,
      patch: { currency: "all" },
    })
  }
  if (showAmount && (activeQuery.minCents !== null || activeQuery.maxCents !== null)) {
    chips.push({
      key: "amount",
      label: `Importe: ${amountLabel}`,
      patch: { minCents: null, maxCents: null },
    })
  }
  if (showPeriod && (activeQuery.from || activeQuery.to)) {
    chips.push({
      key: "period",
      label:
        activeQuery.dateField === "paid"
          ? `Pagado: ${periodLabel}`
          : isToolbar && activeQuery.dateField === "date"
            ? `Operación: ${periodLabel}`
            : `Período: ${periodLabel}`,
      patch: { from: "", to: "", dateField: "effective" },
    })
  }
  if (showStatus && activeQuery.status !== "all") {
    chips.push({
      key: "status",
      label: `Estado: ${STATUS_LABELS[activeQuery.status]}`,
      patch: { status: "all" },
    })
  }

  const ruleFields = RULE_FIELDS.filter((f) =>
    f === "category"
      ? showCategory
      : f === "tags"
        ? showTags
        : f === "paymentMethod"
          ? showPaymentMethod && cards.length > 0
          : f === "currency"
            ? showCurrency
            : showAmount,
  )

  const showMobileRow =
    showPeriod ||
    showCategory ||
    showTags ||
    showAmount ||
    (showPaymentMethod && cards.length > 0) ||
    showCurrency ||
    showSort ||
    showStatus

  const mobileFilterTrigger = showMobileRow ? (
    <MobileFiltersSheet
      query={activeQuery}
      today={today}
      periodLabel={periodLabel}
      calendarStartMonth={calendarStartMonth}
      calendarEndMonth={calendarEndMonth}
      categories={categories}
      cards={cards}
      tags={tags}
      showPeriod={showPeriod}
      showStatus={showStatus}
      showCategory={showCategory}
      showTags={showTags}
      showPaymentMethod={showPaymentMethod}
      showCurrency={showCurrency}
      showSort={showSort}
      showAmount={showAmount}
      onChange={go}
      onClearAll={limpiar}
      variant={isToolbar ? "icon" : "inline"}
      breakpoint={isToolbar ? "lg" : "md"}
    />
  ) : null

  const periodChipLabel =
    isToolbar && showPeriod && (activeQuery.from || activeQuery.to)
      ? activeQuery.dateField === "paid"
        ? `Pagado: ${periodLabel}`
        : activeQuery.dateField === "date"
          ? `Operación: ${periodLabel}`
          : `Pago / Vto.: ${periodLabel}`
      : undefined
  const statusChipLabel =
    isToolbar && showStatus && activeQuery.status !== "all"
      ? `Estado: ${STATUS_LABELS[activeQuery.status]}`
      : undefined

  const hasHeader = Boolean(headerTitle || headerAction)

  return (
    <div className={cn(isToolbar ? "space-y-4" : "space-y-2.5")}>
      {isToolbar && hasHeader && (
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">{headerTitle}</div>
          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            {mobileFilterTrigger}
            {headerAction && <div className="contents">{headerAction}</div>}
          </div>
        </header>
      )}
      <div
        className={cn(
          isToolbar ? "flex flex-wrap items-center gap-2" : BAR_CLASS,
          "transition-opacity",
          pending && "opacity-60",
        )}
        aria-busy={pending}
      >
        {showSearch && (
          <div
            className={cn(
              "flex w-full items-center gap-2",
              isToolbar ? "lg:w-72" : "sm:w-52 md:w-52",
            )}
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <Label htmlFor="filtro-buscar" className={cn(LABEL_CLASS, isToolbar && "sr-only")}>
                Buscar
              </Label>
              <div className="relative">
                <SearchIcon
                  className={cn(
                    "pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground",
                    isToolbar ? "left-3.5 size-4" : "left-2.5 size-3.5",
                  )}
                />
                <Input
                  id="filtro-buscar"
                  value={search}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  maxLength={SEARCH_MAX}
                  className={cn(
                    isToolbar
                      ? "h-11 rounded-full border border-border bg-card pr-9 pl-10 shadow-2xs lg:h-9"
                      : "h-10 pl-8 md:h-8",
                  )}
                />
                {isToolbar && search.length > 0 && (
                  <button
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onClick={() => {
                      setSearch("")
                      go({ search: "" })
                    }}
                    className="absolute top-1/2 right-2.5 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                )}
              </div>
            </div>
            {isToolbar && !hasHeader && mobileFilterTrigger}
            {isToolbar && mobileAction && (
              <div className="shrink-0 lg:hidden">{mobileAction}</div>
            )}
          </div>
        )}

        {!isToolbar && mobileFilterTrigger}

        {/* Barra clásica (Informes): un control por filtro. La barra "toolbar"
            de Ingresos/Egresos los agrupa en el panel "Filtrar". */}
        {!isToolbar && (
          <>
            {showCategory && (
              <div className="hidden w-40 space-y-1.5 md:block">
                <Label
                  id="filtro-categoria-label"
                  htmlFor="filtro-categoria"
                  className={LABEL_CLASS}
                >
                  Categoría
                </Label>
                <Popover
                  open={categoryOpen}
                  onOpenChange={(open) => {
                    setCategoryOpen(open)
                    if (!open) setCategorySearch("")
                  }}
                >
                  <PopoverTrigger
                    render={
                      <Button
                        id="filtro-categoria"
                        type="button"
                        variant="outline"
                        aria-label={`Categoría: ${catSummary}`}
                        className="w-full justify-between font-normal"
                      />
                    }
                  >
                    <span className="truncate">
                      {activeQuery.categoryIds.length === 0 ? (
                        TODAS
                      ) : activeQuery.categoryIds.length === 1 && labels.get(activeQuery.categoryIds[0]) ? (
                        <CategoryBadge {...labels.get(activeQuery.categoryIds[0])!} />
                      ) : (
                        catSummary
                      )}
                    </span>
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                  </PopoverTrigger>
                  <PopoverContent
                    className={cn("w-72 p-2.5", pending && "opacity-60")}
                    aria-labelledby="filtro-categoria-label"
                    align="start"
                  >
                    {categoryOpen && (
                      <>
                        <Input
                          value={categorySearch}
                          onChange={(e) => setCategorySearch(e.target.value)}
                          placeholder="Buscar categoría..."
                          aria-label="Buscar categoría"
                          className="mb-2 h-8"
                        />
                        <div className="max-h-64 overflow-y-auto">
                          <CategoryChecklist
                            categories={categories}
                            selectedIds={activeQuery.categoryIds}
                            searchTerm={categorySearch}
                            onToggle={(id) =>
                              go({
                                categoryIds: toggleCategorySelection(
                                  activeQuery.categoryIds,
                                  id,
                                  categories,
                                ),
                              })
                            }
                          />
                        </div>
                        {activeQuery.categoryIds.length > 0 && (
                          <div className="mt-2 flex justify-end border-t pt-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => go({ categoryIds: [] })}
                            >
                              Limpiar selección
                            </Button>
                          </div>
                        )}
                      </>
                    )}
                  </PopoverContent>
                </Popover>
              </div>
            )}

            {showPaymentMethod && cards.length > 0 && (
              <div className="hidden w-36 space-y-1.5 md:block">
                <Label htmlFor="filtro-tarjeta" className={LABEL_CLASS}>
                  Medio de pago
                </Label>
                <div>
                  <Select value={activeQuery.cardId} onValueChange={(v) => v && go({ cardId: v })}>
                    <SelectTrigger id="filtro-tarjeta" className="w-full">
                      <SelectValue>
                        {activeQuery.cardId === "all" ? (
                          TODOS
                        ) : (
                          <span className="inline-flex items-center gap-1.5 truncate">
                            {activeQuery.cardId !== CARD_FILTER_CASH && (
                              <CreditCard className="size-3.5 shrink-0" aria-hidden />
                            )}
                            <span className="truncate">{cardLabel(activeQuery.cardId, cards)}</span>
                          </span>
                        )}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{TODOS}</SelectItem>
                      <SelectItem value={CARD_FILTER_CASH}>Efectivo / débito</SelectItem>
                      {cardOptions.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.archived ? `${c.name} (archivada)` : c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {showCurrency && (
              <div className="hidden w-24 space-y-1.5 md:block">
                <Label htmlFor="filtro-moneda" className={LABEL_CLASS}>
                  Moneda
                </Label>
                <div>
                  <Select
                    value={activeQuery.currency}
                    onValueChange={(v) => v && go({ currency: v as QueryCurrency | "all" })}
                  >
                    <SelectTrigger id="filtro-moneda" className="w-full">
                      <SelectValue>
                        {activeQuery.currency === "all" ? TODAS : activeQuery.currency}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {CURRENCY_OPTIONS.map((o) => (
                        <SelectItem key={o} value={o}>
                          {o === "all" ? TODAS : o}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {showAmount && (
              <AmountFilterPopover
                minCents={activeQuery.minCents}
                maxCents={activeQuery.maxCents}
                onChange={go}
              />
            )}
          </>
        )}

        {showPeriod && (
          <PeriodFilterPopover
            from={activeQuery.from}
            to={activeQuery.to}
            dateField={activeQuery.dateField}
            showDateField={isToolbar}
            today={today}
            periodLabel={periodLabel}
            calendarStartMonth={calendarStartMonth}
            calendarEndMonth={calendarEndMonth}
            isToolbar={isToolbar}
            pending={pending}
            onChange={go}
          />
        )}

        {isToolbar && ruleFields.length > 0 && (
          <div className="hidden lg:block">
            <FilterPanel
              fields={ruleFields}
              query={activeQuery}
              categories={categories}
              cards={cards}
              tags={tags}
              onChange={go}
              pending={pending}
            />
          </div>
        )}

        {isToolbar && trailing && (
          <div className="hidden items-center gap-1.5 lg:ml-auto lg:flex">{trailing}</div>
        )}

        {showSort && !isToolbar && (
          <div className="hidden w-32 space-y-1.5 md:block">
            <Label htmlFor="filtro-orden" className={LABEL_CLASS}>
              Orden
            </Label>
            <div>
              <Select
                value={activeQuery.sort}
                onValueChange={(v) => v && go({ sort: v as MovementSort })}
              >
                <SelectTrigger id="filtro-orden" className="w-full">
                  <SelectValue>{SORT_LABELS[activeQuery.sort]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(["due", "date", "amount"] as const).map((s) => (
                    <SelectItem key={s} value={s}>
                      {SORT_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
      </div>

      {isToolbar && middleSlot && <div>{middleSlot}</div>}

      {isToolbar ? (
        <FilterChips
          fields={ruleFields}
          query={activeQuery}
          categories={categories}
          cards={cards}
          tags={tags}
          onChange={go}
          onClearAll={limpiar}
          showClearAll={hayFiltrosActivos(activeQuery)}
          periodChipLabel={periodChipLabel}
          statusChipLabel={statusChipLabel}
        />
      ) : (
        chips.length > 0 && (
          <div aria-label="Filtros activos" className="flex flex-wrap items-center gap-1.5">
            {chips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex h-7 items-center gap-1 rounded-full bg-foreground/[0.06] pr-1.5 pl-2.5 text-xs text-foreground"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  aria-label={`Quitar filtro ${chip.label}`}
                  onClick={() => {
                    if (chip.clearSearch) setSearch("")
                    go(chip.patch)
                  }}
                  className="inline-flex size-4 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-paper"
                >
                  <XIcon className="size-3" />
                </button>
              </span>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={limpiar}
              className="text-muted-foreground"
            >
              Limpiar todo
            </Button>
          </div>
        )
      )}
    </div>
  )
}

export function MovementFiltersSkeleton({
  showPaymentMethod = false,
  showSort = true,
  showCurrency = true,
  showSearch = true,
  showCategory = true,
  showAmount = true,
  showPeriod = true,
  layout = "classic",
}: {
  showPaymentMethod?: boolean
  showSort?: boolean
  showCurrency?: boolean
  showSearch?: boolean
  showCategory?: boolean
  showAmount?: boolean
  showPeriod?: boolean
  layout?: "classic" | "toolbar"
}) {
  if (layout === "toolbar") {
    return (
      <div className="flex flex-wrap items-center gap-2" aria-hidden>
        <div className="flex w-full items-center gap-2 lg:w-auto">
          <Skeleton className="h-11 min-w-0 flex-1 rounded-full lg:h-9 lg:w-72 lg:flex-none" />
          <Skeleton className="size-11 shrink-0 rounded-full lg:hidden" />
        </div>
        <Skeleton className="hidden h-9 w-[248px] rounded-lg lg:block" />
        <Skeleton className="hidden h-9 w-20 rounded-lg lg:block" />
        <Skeleton className="hidden h-9 w-48 rounded-lg lg:ml-auto lg:block" />
      </div>
    )
  }
  const fields: { label: string; width: string }[] = []
  if (showSearch) fields.push({ label: "Buscar", width: "w-full sm:w-52" })
  if (showCategory) fields.push({ label: "Categoría", width: "hidden w-40 md:block" })
  if (showPaymentMethod) fields.push({ label: "Medio de pago", width: "hidden w-36 md:block" })
  if (showCurrency) fields.push({ label: "Moneda", width: "hidden w-24 md:block" })
  if (showAmount) fields.push({ label: "Importe", width: "hidden w-32 md:block" })
  if (showPeriod) fields.push({ label: "Período", width: "hidden w-[248px] md:block" })
  if (showSort) fields.push({ label: "Orden", width: "hidden w-32 md:block" })

  return (
    <div className={BAR_CLASS} aria-hidden>
      {fields.map((f) => (
        <div key={f.label} className={cn(f.width, "space-y-1.5")}>
          <Label className={LABEL_CLASS}>{f.label}</Label>
          <Skeleton className="h-8 w-full rounded-lg" />
        </div>
      ))}
    </div>
  )
}
