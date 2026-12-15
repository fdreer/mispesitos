"use client"

import { Fragment, memo, useCallback, useMemo, useRef, useTransition, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ChevronRight } from "lucide-react"

import { ColumnHeader } from "@/components/data-table/column-header"
import { useColumnReorder } from "@/components/data-table/use-column-reorder"
import { InstallmentTableRows } from "@/components/installment-rows"
import { MovementCell } from "@/components/movement-cells"
import { MovementRowActions, nextInstallmentText, PayNextButton } from "@/components/movement-row-actions"
import { Table, TableBody, TableCell, TableFooter, TableRow } from "@/components/ui/table"
import { useTablePrefs } from "@/hooks/use-table-prefs"
import type { CategoryLabel } from "@/lib/category-tree"
import type { IsoDate } from "@/lib/dates"
import { assertCurrency, assertInstallmentMovementKind } from "@/lib/movement-asserts"
import {
  ACTIONS_MIN_WIDTH,
  CHEVRON_WIDTH,
  clampWidth,
  type ColumnDef,
  type ColumnId,
  type MovementKind,
} from "@/lib/movement-columns"
import {
  formatCurrencyBucket,
  sumFilterTotals,
  type FilterTotals,
  type MovementGroup,
  type MovementSort,
  type SummaryTotals,
} from "@/lib/movement-list-view"
import { formatMoney, formatSignedMoney } from "@/lib/money"
import { buildMovementHref, nextHeaderSort, type MovementQuery } from "@/lib/movement-query"
import { cn } from "@/lib/utils"
import type { Category, MovementListItem, TagSummary } from "@/server/queries"

/** Padding horizontal de una celda (`px-3`) más un respiro, para autoajustar. */
const CELL_CHROME = 28

export type MovementTableProps = {
  kind: MovementKind
  groups: MovementGroup<MovementListItem>[]
  categories: Category[]
  categoryLabel: Map<string, CategoryLabel>
  cardNameById: Map<string, string>
  today: IsoDate
  expanded: Set<string>
  toggle: (id: string) => void
  onEdit: (movement: MovementListItem, kind: "income" | "expense") => void
  onDelete: (movement: MovementListItem) => void
  deletingId: string | null
  basePath?: string
  query?: MovementQuery
  defaultSort?: MovementSort
  extraParams?: Record<string, string | undefined>
  availableTags?: TagSummary[]
  onTagClick?: (tagId: string) => void
  totals?: FilterTotals
  summaryTotals?: SummaryTotals
}

/** Envuelve el contenido de una celda para poder medir su ancho natural. */
function CellContent({ align, children }: { align: "left" | "right"; children: ReactNode }) {
  return (
    <div
      data-cell-content
      className={cn("w-max max-w-full min-w-0 truncate", align === "right" && "ml-auto")}
    >
      {children}
    </div>
  )
}

type MovementTableRowProps = {
  movement: MovementListItem
  kind: "income" | "expense"
  showSign: boolean
  today: IsoDate
  categories: Category[]
  categoryLabel: Map<string, CategoryLabel>
  cardName: string | undefined
  availableTags?: TagSummary[]
  activeTagIds?: string[]
  onTagClick?: (tagId: string) => void
  visibleColumns: ColumnDef[]
  visibleIds: ColumnId[]
  showNextDue: boolean
  isOpen: boolean
  deleting: boolean
  toggle: (id: string) => void
  onEdit: (movement: MovementListItem, kind: "income" | "expense") => void
  onDelete: (movement: MovementListItem) => void
}

const MovementTableRow = memo(function MovementTableRow({
  movement: m,
  kind,
  showSign,
  today,
  categories,
  categoryLabel,
  cardName,
  availableTags,
  activeTagIds,
  onTagClick,
  visibleColumns,
  visibleIds,
  showNextDue,
  isOpen,
  deleting,
  toggle,
  onEdit,
  onDelete,
}: MovementTableRowProps) {
  const currency = assertCurrency(m.currency)
  const nextText = showNextDue ? nextInstallmentText(m, today) : null

  return (
    <Fragment>
      <TableRow
        className={cn(
          "group/row cursor-pointer border-b border-border/50 transition-colors hover:bg-foreground/[0.025] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
          isOpen && "bg-foreground/[0.03] shadow-[inset_2px_0_0_var(--color-primary)]",
        )}
        tabIndex={0}
        aria-expanded={isOpen}
        onClick={() => toggle(m.id)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault()
            toggle(m.id)
          }
        }}
      >
        <TableCell className="px-2 py-2.5 text-center">
          <ChevronRight
            className={cn(
              "mx-auto size-3.5 text-muted-foreground/60 transition-all duration-150 group-hover/row:text-foreground",
              isOpen && "rotate-90 text-foreground",
            )}
            aria-hidden
          />
          <span className="sr-only">
            {isOpen ? "Ocultar cuotas de" : "Ver cuotas de"} {m.description}
          </span>
        </TableCell>
        {visibleColumns.map((c) => (
          <TableCell
            key={c.id}
            data-col={c.id}
            className={cn(
              "overflow-hidden px-3 py-2.5",
              c.align === "right" && "text-right",
              c.id === "date" && "text-xs text-muted-foreground tabular-nums",
              c.id === "amount" && "font-semibold tracking-tight tabular-nums",
            )}
          >
            <CellContent align={c.align}>
              <MovementCell
                column={c.id}
                movement={m}
                kind={kind}
                showSign={showSign}
                today={today}
                categories={categories}
                categoryLabel={categoryLabel}
                cardName={cardName}
                nextText={nextText}
                availableTags={availableTags}
                activeTagIds={activeTagIds}
                onTagClick={onTagClick}
              />
            </CellContent>
          </TableCell>
        ))}
        <TableCell
          className="px-3 py-2"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-end gap-1">
            <PayNextButton movement={m} kind={kind} />
            <div className="opacity-60 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100">
              <MovementRowActions
                movement={m}
                kind={kind}
                onEdit={onEdit}
                onDelete={onDelete}
                deleting={deleting}
              />
            </div>
          </div>
        </TableCell>
      </TableRow>
      <InstallmentTableRows
        open={isOpen}
        rows={m.installments}
        currency={currency}
        today={today}
        description={m.description}
        kind={kind}
        cardId={m.creditCardId}
        columns={visibleIds}
      />
    </Fragment>
  )
})

/**
 * Tabla de escritorio de movimientos estilo ClickUp: columnas que se
 * redimensionan, se reordenan arrastrando el encabezado, se ocultan desde el
 * menú "Columnas" y ordenan la lista al clickear el encabezado.
 */
export function MovementTable({
  kind,
  groups,
  categories,
  categoryLabel,
  cardNameById,
  today,
  expanded,
  toggle,
  onEdit,
  onDelete,
  deletingId,
  basePath,
  query,
  defaultSort = "date",
  extraParams,
  availableTags,
  onTagClick,
  totals,
  summaryTotals,
}: MovementTableProps) {
  const { push } = useRouter()
  const [sorting, startSorting] = useTransition()
  const { visibleColumns, widthOf, setWidth, moveColumn } = useTablePrefs(kind)
  const tableRef = useRef<HTMLTableElement>(null)

  const visibleIds = useMemo(() => visibleColumns.map((c) => c.id), [visibleColumns])
  const showNextDue = visibleIds.includes("nextDue")
  const reorder = useColumnReorder<ColumnId>({ ids: visibleIds, onMove: moveColumn })

  const totalWidth =
    CHEVRON_WIDTH + ACTIONS_MIN_WIDTH + visibleColumns.reduce((acc, c) => acc + widthOf(c), 0)

  const canSort = Boolean(basePath && query)

  function handleSort(column: MovementSort) {
    if (!basePath || !query) return
    const patch = nextHeaderSort(query, column, defaultSort)
    startSorting(() => push(buildMovementHref(basePath, query, patch, defaultSort, extraParams)))
  }

  /**
   * Actualiza el ancho de `<col>` y `minWidth` de la tabla directo en el DOM
   * durante el arrastre para mantener 60fps sin re-renderizar las filas.
   */
  const handleResize = useCallback(
    (c: ColumnDef, rawWidth: number) => {
      const table = tableRef.current
      if (!table) return
      const clamped = clampWidth(c, rawWidth)
      const col = table.querySelector<HTMLTableColElement>(`col[data-col="${c.id}"]`)
      if (col) col.style.width = `${clamped}px`
      table.style.minWidth = `${totalWidth - widthOf(c) + clamped}px`
    },
    [totalWidth, widthOf],
  )

  const autoFit = useCallback(
    (c: ColumnDef) => {
      const table = tableRef.current
      if (!table) return
      let max = 0
      for (const el of table.querySelectorAll<HTMLElement>(
        `td[data-col="${c.id}"] [data-cell-content]`,
      )) {
        max = Math.max(max, el.scrollWidth)
      }
      const head = table.querySelector<HTMLElement>(`th[data-col="${c.id}"] button, th[data-col="${c.id}"] > div > span`)
      if (head) max = Math.max(max, head.scrollWidth + 16)
      setWidth(c.id, clampWidth(c, max + CELL_CHROME))
    },
    [setWidth],
  )

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border/80 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-opacity dark:shadow-none",
        sorting && "opacity-60",
      )}
      aria-busy={sorting}
    >
      <Table ref={tableRef} className="table-fixed" style={{ minWidth: totalWidth }}>
        <colgroup>
          <col style={{ width: CHEVRON_WIDTH }} />
          {visibleColumns.map((c) => (
            <col key={c.id} data-col={c.id} style={{ width: widthOf(c) }} />
          ))}
          <col />
        </colgroup>
        <thead
          data-slot="table-header"
          className="bg-muted/40 [&_tr]:border-b [&_tr]:border-border/80"
        >
          <tr data-slot="table-row" className="border-b border-border/80">
            <th aria-hidden className="h-10" />
            {visibleColumns.map((c, i) => (
              <ColumnHeader
                key={c.id}
                id={c.id}
                label={c.label}
                width={widthOf(c)}
                minWidth={c.minWidth}
                align={c.align}
                sorted={canSort && c.sortKey && query?.sort === c.sortKey ? query.dir : null}
                onSort={canSort && c.sortKey ? () => handleSort(c.sortKey!) : undefined}
                onResize={(w) => handleResize(c, w)}
                onResizeEnd={(w) => setWidth(c.id, w)}
                onAutoFit={() => autoFit(c)}
                onDragStart={(e) => reorder.start(e, c.id)}
                onMoveBy={(delta) => {
                  const target = i + delta
                  if (target < 0 || target >= visibleIds.length) return
                  moveColumn(c.id, delta < 0 ? visibleIds[target] : (visibleIds[target + 1] ?? null))
                }}
                shouldIgnoreClick={reorder.shouldIgnoreClick}
                dragging={reorder.draggingId === c.id}
                dropIndicator={reorder.indicatorFor(c.id)}
              />
            ))}
            <th className="h-10">
              <span className="sr-only">Acciones</span>
            </th>
          </tr>
        </thead>
        <TableBody>
          {groups.map((group) => (
            <Fragment key={group.key}>
              {group.items.map((m) => (
                <MovementTableRow
                  key={m.id}
                  movement={m}
                  kind={assertInstallmentMovementKind(m.kind)}
                  showSign={kind === "all"}
                  today={today}
                  categories={categories}
                  categoryLabel={categoryLabel}
                  cardName={m.creditCardId ? cardNameById.get(m.creditCardId) : undefined}
                  availableTags={availableTags}
                  activeTagIds={query?.tagIds}
                  onTagClick={onTagClick}
                  visibleColumns={visibleColumns}
                  visibleIds={visibleIds}
                  showNextDue={showNextDue}
                  isOpen={expanded.has(m.id)}
                  deleting={deletingId === m.id}
                  toggle={toggle}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </Fragment>
          ))}
        </TableBody>
        {(totals || (kind === "all" && summaryTotals)) && visibleIds.includes("amount") && (
          <TableFooter className="border-t border-border/80 bg-muted/35">
            <TableRow className="hover:bg-transparent">
              <TableCell className="px-2 py-2.5 text-xs font-medium text-muted-foreground">
                {visibleIds[0] === "amount" ? (kind === "all" ? "Balance" : "Total") : null}
              </TableCell>
              {visibleColumns.map((c, i) => (
                <TableCell
                  key={c.id}
                  data-col={c.id}
                  className={cn(
                    "overflow-hidden px-3 py-2.5",
                    c.align === "right" && "text-right",
                    c.id === "amount" && "font-semibold tracking-tight text-paper tabular-nums",
                  )}
                >
                  {c.id === "amount" ? (
                    <CellContent align="right">
                      {kind === "all" && summaryTotals
                        ? (() => {
                            const netArs = summaryTotals.income.arsCents - summaryTotals.expense.arsCents
                            const netUsd = summaryTotals.income.usdCents - summaryTotals.expense.usdCents
                            if (netArs === 0 && netUsd === 0) return formatMoney(0, "ARS")
                            return [
                              netArs !== 0 ? formatSignedMoney(netArs, "ARS", undefined, 2) : null,
                              netUsd !== 0 ? formatSignedMoney(netUsd, "USD", undefined, 2) : null,
                            ]
                              .filter(Boolean)
                              .join(" + ")
                          })()
                        : formatCurrencyBucket(sumFilterTotals(totals!))}
                    </CellContent>
                  ) : i === 0 ? (
                    <span className="text-xs font-medium text-muted-foreground">
                      {kind === "all" ? "Balance" : "Total"}
                    </span>
                  ) : null}
                </TableCell>
              ))}
              <TableCell className="px-3 py-2.5" />
            </TableRow>
          </TableFooter>
        )}
      </Table>
    </div>
  )
}
