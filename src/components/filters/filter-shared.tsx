"use client"

import { useMemo } from "react"
import { CategoryBadge } from "@/components/category-badge"
import { TagBadge } from "@/components/tag-badges"
import { Checkbox } from "@/components/ui/checkbox"
import {
  buildCategoryTree,
  categoryLabels,
  normalizeSearch,
  type CategoryCheckState,
} from "@/lib/category-tree"
import { centsToAmountInput, formatMoney } from "@/lib/money"
import { CARD_FILTER_CASH, CURRENCY_VALUES, type QueryCurrency } from "@/lib/movement-query"
import type { CardSummary } from "@/server/card-queries"
import type { Category, TagSummary } from "@/server/queries"

/** Piezas compartidas entre la barra clásica, el panel de reglas y los chips. */

export const CURRENCY_OPTIONS: (QueryCurrency | "all")[] = ["all", ...CURRENCY_VALUES]

export const TODAS = <span className="text-muted-foreground">Todas</span>
export const TODOS = <span className="text-muted-foreground">Todos</span>

export const centsToInputValue = centsToAmountInput

export function formatAmountRangeLabel(minCents: number | null, maxCents: number | null): string {
  if (minCents !== null && maxCents !== null) {
    return `${formatMoney(minCents, "ARS", minCents % 100 === 0 ? 0 : 2)} – ${formatMoney(maxCents, "ARS", maxCents % 100 === 0 ? 0 : 2)}`
  }
  if (minCents !== null) {
    return `Desde ${formatMoney(minCents, "ARS", minCents % 100 === 0 ? 0 : 2)}`
  }
  if (maxCents !== null) {
    return `Hasta ${formatMoney(maxCents, "ARS", maxCents % 100 === 0 ? 0 : 2)}`
  }
  return "Importe"
}

export function cardLabel(cardId: string, cards: CardSummary[]): string {
  if (cardId === CARD_FILTER_CASH) return "Efectivo / débito"
  const found = cards.find((c) => c.id === cardId)
  if (!found) return cardId
  return found.archived ? `${found.name} (archivada)` : found.name
}

export function categorySummaryText(categoryIds: string[], categories: Category[]): string {
  if (categoryIds.length === 0) return "Todas"
  if (categoryIds.length === 1) {
    const label = categoryLabels(categories).get(categoryIds[0])
    if (!label) return "1 categoría"
    return label.parentName ? `${label.parentName} › ${label.name}` : label.name
  }
  return `${categoryIds.length} categorías`
}

/** Árbol de categorías con checkboxes para multiselección (§4). */
export function CategoryChecklist({
  categories,
  selectedIds,
  onToggle,
  searchTerm,
}: {
  categories: Category[]
  selectedIds: string[]
  onToggle: (id: string) => void
  searchTerm: string
}) {
  const labels = useMemo(() => categoryLabels(categories), [categories])
  const tree = useMemo(() => buildCategoryTree(categories), [categories])
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const fullChildrenById = useMemo(
    () => new Map(tree.map((node) => [node.id, node.children])),
    [tree],
  )

  const filteredTree = useMemo(() => {
    const q = normalizeSearch(searchTerm)
    if (!q) return tree
    return tree
      .map((node) => {
        const parentMatches = normalizeSearch(node.name).includes(q)
        if (parentMatches) return node
        const matchingChildren = node.children.filter((c) => normalizeSearch(c.name).includes(q))
        if (matchingChildren.length === 0) return null
        return { ...node, children: matchingChildren }
      })
      .filter((n): n is NonNullable<typeof n> => n !== null)
  }, [tree, searchTerm])

  if (filteredTree.length === 0) {
    return <p className="text-muted-foreground py-4 text-center text-xs">Sin categorías.</p>
  }

  return (
    <div className="space-y-1">
      {filteredTree.map((node) => {
        const allChildren = fullChildrenById.get(node.id) ?? []
        let nodeState: CategoryCheckState
        if (allChildren.length === 0) {
          nodeState = selectedSet.has(node.id)
        } else if (selectedSet.has(node.id)) {
          nodeState = true
        } else {
          let checkedCount = 0
          for (const c of allChildren) {
            if (selectedSet.has(c.id)) checkedCount += 1
          }
          nodeState =
            checkedCount === 0
              ? false
              : checkedCount === allChildren.length
                ? true
                : "indeterminate"
        }
        const parentSelected = selectedSet.has(node.id)
        const nodeLabel = labels.get(node.id)
        return (
          <div key={node.id} className="space-y-0.5">
            <label className="hover:bg-accent/50 flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-sm">
              <Checkbox
                checked={nodeState === true}
                indeterminate={nodeState === "indeterminate"}
                onCheckedChange={() => onToggle(node.id)}
                aria-label={node.name}
              />
              <CategoryBadge name={node.name} hue={nodeLabel?.hue} />
              {node.archived && (
                <span className="text-muted-foreground text-xs">(archivada)</span>
              )}
            </label>
            {node.children.map((child) => {
              const childChecked = selectedSet.has(child.id) || parentSelected
              const childLabel = labels.get(child.id)
              return (
                <label
                  key={child.id}
                  className="hover:bg-accent/50 flex cursor-pointer items-center gap-2 rounded-md py-1.5 pr-1.5 pl-7 text-sm"
                >
                  <Checkbox
                    checked={childChecked}
                    onCheckedChange={() => onToggle(child.id)}
                    aria-label={`${node.name} › ${child.name}`}
                  />
                  <CategoryBadge name={child.name} hue={childLabel?.hue} />
                  {child.archived && (
                    <span className="text-muted-foreground text-xs">(archivada)</span>
                  )}
                </label>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}


/** "Comida", "Comida +2" o "Hogar › Alquiler": el texto corto de un chip. */
export function categoryChipText(categoryIds: string[], categories: Category[]): string {
  if (categoryIds.length === 0) return "Todas"
  const label = categoryLabels(categories).get(categoryIds[0])
  const first = label ? (label.parentName ? `${label.parentName} › ${label.name}` : label.name) : "1 categoría"
  return categoryIds.length > 1 ? `${first} +${categoryIds.length - 1}` : first
}

/** Checklist de etiquetas con búsqueda para multiselección (lógica AND). */
export function TagChecklist({
  tags,
  selectedIds,
  onToggle,
  searchTerm,
}: {
  tags: TagSummary[]
  selectedIds: string[]
  onToggle: (id: string) => void
  searchTerm: string
}) {
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const filtered = useMemo(() => {
    const q = normalizeSearch(searchTerm)
    return q ? tags.filter((t) => normalizeSearch(t.name).includes(q)) : tags
  }, [tags, searchTerm])

  if (filtered.length === 0) {
    return <p className="text-muted-foreground py-4 text-center text-xs">Sin etiquetas.</p>
  }

  return (
    <div className="space-y-0.5">
      {filtered.map((t) => (
        <label
          key={t.id}
          className="hover:bg-accent/50 flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1.5 text-sm"
        >
          <Checkbox
            checked={selectedSet.has(t.id)}
            onCheckedChange={() => onToggle(t.id)}
            aria-label={t.name}
          />
          <TagBadge name={t.name} color={t.color} className="h-6" />
        </label>
      ))}
    </div>
  )
}

/** "viaje", "viaje +2": el texto corto de un chip de etiquetas. */
export function tagChipText(tagIds: string[], tags: TagSummary[]): string {
  if (tagIds.length === 0) return "Todas"
  const first = tags.find((t) => t.id === tagIds[0])?.name ?? "1 etiqueta"
  return tagIds.length > 1 ? `${first} +${tagIds.length - 1}` : first
}
