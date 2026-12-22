"use client"

import { useState } from "react"
import { XIcon } from "lucide-react"

import {
  clearRulePatch,
  isRuleActive,
  RULE_LABELS,
  RuleValueEditor,
  ruleValueText,
  type RuleField,
} from "@/components/filters/filter-rules"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import type { MovementQuery } from "@/lib/movement-query"
import type { CardSummary } from "@/server/card-queries"
import type { Category, TagSummary } from "@/server/queries"

function FilterChip({
  field,
  query,
  categories,
  cards,
  tags,
  onChange,
}: {
  field: RuleField
  query: MovementQuery
  categories: Category[]
  cards: CardSummary[]
  tags: TagSummary[]
  onChange: (patch: Partial<MovementQuery>) => void
}) {
  const [open, setOpen] = useState(false)
  const value = ruleValueText(field, query, categories, cards, tags)
  const label = `${RULE_LABELS[field]}: ${value}`

  return (
    <span className="inline-flex h-7 items-center rounded-full bg-foreground/[0.06] text-xs text-foreground transition-colors hover:bg-foreground/[0.09]">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <button
              type="button"
              aria-label={`Editar filtro ${label}`}
              className="inline-flex h-full cursor-pointer items-center gap-1 rounded-l-full pr-1 pl-2.5 focus-visible:outline-2 focus-visible:outline-ring"
            />
          }
        >
          <span className="text-muted-foreground">{RULE_LABELS[field]}:</span>
          <span className="max-w-48 truncate">{value}</span>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-2">
          {open && (
            <RuleValueEditor
              field={field}
              query={query}
              categories={categories}
              cards={cards}
              tags={tags}
              onChange={onChange}
            />
          )}
        </PopoverContent>
      </Popover>
      <button
        type="button"
        aria-label={`Quitar filtro ${label}`}
        onClick={() => onChange(clearRulePatch(field))}
        className="mr-1.5 inline-flex size-4 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-paper"
      >
        <XIcon className="size-3" />
      </button>
    </span>
  )
}

/**
 * Chips de las reglas activas debajo de la barra: "Categoría: Comida +2".
 * Click en el chip abre el editor de esa regla anclado a él; × la quita.
 */
export function FilterChips({
  fields,
  query,
  categories,
  cards,
  tags = [],
  onChange,
  onClearAll,
  showClearAll,
  periodChipLabel,
  statusChipLabel,
}: {
  fields: readonly RuleField[]
  query: MovementQuery
  categories: Category[]
  cards: CardSummary[]
  tags?: TagSummary[]
  onChange: (patch: Partial<MovementQuery>) => void
  onClearAll: () => void
  showClearAll: boolean
  periodChipLabel?: string
  statusChipLabel?: string
}) {
  const active = fields.filter((f) => isRuleActive(f, query))
  if (active.length === 0 && !periodChipLabel && !statusChipLabel && !showClearAll) return null

  return (
    <div aria-label="Filtros activos" className="flex flex-wrap items-center gap-1.5">
      {periodChipLabel && (
        <span className="inline-flex h-7 items-center gap-1 rounded-full bg-foreground/[0.06] pr-1.5 pl-2.5 text-xs text-foreground lg:hidden">
          <span>{periodChipLabel}</span>
          <button
            type="button"
            aria-label={`Quitar filtro ${periodChipLabel}`}
            onClick={() => onChange({ from: "", to: "", dateField: "effective" })}
            className="inline-flex size-4 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-paper"
          >
            <XIcon className="size-3" />
          </button>
        </span>
      )}
      {statusChipLabel && (
        <span className="inline-flex h-7 items-center gap-1 rounded-full bg-foreground/[0.06] pr-1.5 pl-2.5 text-xs text-foreground lg:hidden">
          <span>{statusChipLabel}</span>
          <button
            type="button"
            aria-label={`Quitar filtro ${statusChipLabel}`}
            onClick={() => onChange({ status: "all" })}
            className="inline-flex size-4 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-paper"
          >
            <XIcon className="size-3" />
          </button>
        </span>
      )}
      {active.map((field) => (
        <FilterChip
          key={field}
          field={field}
          query={query}
          categories={categories}
          cards={cards}
          tags={tags}
          onChange={onChange}
        />
      ))}
      {showClearAll && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={onClearAll}
          className="text-muted-foreground"
        >
          Limpiar todo
        </Button>
      )}
    </div>
  )
}
