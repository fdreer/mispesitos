"use client"

import { memo, useCallback, useMemo, useRef, useTransition, type ReactNode } from "react"
import { useRouter } from "next/navigation"

import { ColumnHeader } from "@/components/data-table/column-header"
import { useColumnReorder } from "@/components/data-table/use-column-reorder"
import { MovementCell } from "@/components/movement-cells"
import { MovementRowActions, PayInstallmentButton } from "@/components/movement-row-actions"
import { Table, TableBody, TableCell, TableFooter, TableRow } from "@/components/ui/table"
import { useTablePrefs } from "@/hooks/use-table-prefs"
import type { CategoryLabel } from "@/lib/category-tree"
import type { IsoDate } from "@/lib/dates"
import { formatMoney, formatSignedMoney } from "@/lib/money"
import { assertInstallmentMovementKind } from "@/lib/movement-asserts"
import {
  ACTIONS_MIN_WIDTH,
  clampWidth,
  type ColumnDef,
  type ColumnId,
  type MovementKind,
} from "@/lib/movement-columns"
import {
  formatCurrencyBucket,
  sumFilterTotals,
  type FilterTotals,
  type MovementSort,
  type SummaryTotals,
} from "@/lib/movement-list-view"
import { buildMovementHref, nextHeaderSort, type MovementQuery } from "@/lib/movement-query"
import { cn } from "@/lib/utils"
import type { Category, MovementInstallmentItem, TagSummary } from "@/server/queries"

/** Padding horizontal de una celda (`px-3`) más un respiro, para autoajustar. */
const CELL_CHROME = 28

export type MovementTableProps = {
  kind: MovementKind
  items: MovementInstallmentItem[]
  categories: Category[]
  categoryLabel: Map<string, CategoryLabel>
  cardNameById: Map<string, string>
  today: IsoDate
  onSelect: (item: MovementInstallmentItem) => void
  onEdit: (item: MovementInstallmentItem, kind: "income" | "expense") => void
  onDelete: (item: MovementInstallmentItem) => void
  deletingMovementId: string | null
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
  item: MovementInstallmentItem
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
  deleting: boolean
  onSelect: (item: MovementInstallmentItem) => void
  onEdit: (item: MovementInstallmentItem, kind: "income" | "expense") => void
  onDelete: (item: MovementInstallmentItem) => void
}

const MovementTableRow = memo(function MovementTableRow({
  item,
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
  deleting,
  onSelect,
  onEdit,
  onDelete,
}: MovementTableRowProps) {
  return (
    <TableRow
      className="group/row cursor-pointer border-b border-border/50 transition-colors hover:bg-foreground/[0.025] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      tabIndex={0}
      onClick={() => onSelect(item)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onSelect(item)
        }
      }}
    >
      {visibleColumns.map((c) => (
        <TableCell
          key={c.id}
          data-col={c.id}
          className={cn(
            "overflow-hidden px-3 py-2 align-middle",
            c.align === "right" && "text-right",
            c.id === "date" && "text-xs tabular-nums",
            c.id === "amount" && "font-semibold tracking-tight tabular-nums",
          )}
        >
          <CellContent align={c.align}>
            <MovementCell
              column={c.id}
              item={item}
              kind={kind}
              showSign={showSign}
              today={today}
              categories={categories}
              categoryLabel={categoryLabel}
              cardName={cardName}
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
          <PayInstallmentButton
            installmentId={item.installmentId}
            number={item.number}
            totalInstallments={item.totalInstallments}
            paid={item.paid}
            creditCardId={item.creditCardId}
            description={item.description}
            kind={kind}
          />
          <div className="opacity-60 transition-opacity group-hover/row:opacity-100 focus-within:opacity-100">
            <MovementRowActions
              item={item}
              kind={kind}
              onSelect={onSelect}
              onEdit={onEdit}
              onDelete={onDelete}
              deleting={deleting}
            />
          </div>
        </div>
      </TableCell>
    </TableRow>
  )
})

/**
 * Tabla de escritorio de movimientos (1 cuota = 1 fila): columnas que se
 * redimensionan, se reordenan arrastrando el encabezado, se ocultan desde el
 * menú "Columnas" y ordenan la lista al clickear el encabezado. Clickear una
 * fila abre el modal de detalle de la operación completa.
 */
export function MovementTable({
  kind,
  items,
  categories,
  categoryLabel,
  cardNameById,
  today,
  onSelect,
  onEdit,
  onDelete,
  deletingMovementId,
  basePath,
  query,
  defaultSort = "effectiveDate",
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
  const reorder = useColumnReorder<ColumnId>({ ids: visibleIds, onMove: moveColumn })

  const totalWidth =
    ACTIONS_MIN_WIDTH + visibleColumns.reduce((acc, c) => acc + widthOf(c), 0)

  const canSort = Boolean(basePath && query)

  function handleSort(column: MovementSort) {
    if (!basePath || !query) return
    const patch = nextHeaderSort(query, column, defaultSort)
    startSorting(() => push(buildMovementHref(basePath, query, patch, defaultSort, extraParams)))
  }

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
      const head = table.querySelector<HTMLElement>(
        `th[data-col="${c.id}"] button, th[data-col="${c.id}"] > div > span`,
      )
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
          {visibleColumns.map((c) => (
            <col key={c.id} data-col={c.id} style={{ width: widthOf(c) }} />
          ))}
          <col style={{ width: ACTIONS_MIN_WIDTH }} />
        </colgroup>
        <thead
          data-slot="table-header"
          className="bg-muted/40 [&_tr]:border-b [&_tr]:border-border/80"
        >
          <tr data-slot="table-row" className="border-b border-border/80">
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
                  moveColumn(
                    c.id,
                    delta < 0 ? visibleIds[target] : (visibleIds[target + 1] ?? null),
                  )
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
          {items.map((item) => (
            <MovementTableRow
              key={item.installmentId}
              item={item}
              kind={assertInstallmentMovementKind(item.kind)}
              showSign={kind === "all"}
              today={today}
              categories={categories}
              categoryLabel={categoryLabel}
              cardName={item.creditCardId ? cardNameById.get(item.creditCardId) : undefined}
              availableTags={availableTags}
              activeTagIds={query?.tagIds}
              onTagClick={onTagClick}
              visibleColumns={visibleColumns}
              deleting={deletingMovementId === item.movementId}
              onSelect={onSelect}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </TableBody>
        {(totals || (kind === "all" && summaryTotals)) && visibleIds.includes("amount") && (
          <TableFooter className="border-t border-border/80 bg-muted/35">
            <TableRow className="hover:bg-transparent">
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
                            const netArs =
                              summaryTotals.income.arsCents - summaryTotals.expense.arsCents
                            const netUsd =
                              summaryTotals.income.usdCents - summaryTotals.expense.usdCents
                            if (netArs === 0 && netUsd === 0) return formatMoney(0, "ARS")
                            return [
                              netArs !== 0 ? formatSignedMoney(netArs, "ARS", undefined, 2) : null,
                              netUsd !== 0 ? formatSignedMoney(netUsd, "USD", undefined, 2) : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")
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
