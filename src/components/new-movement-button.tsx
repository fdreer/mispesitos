"use client"

import { createContext, Suspense, use, useCallback, useState } from "react"
import { Plus } from "lucide-react"

import { MovementFormDialog } from "@/components/movement-form-dialog"
import { Button } from "@/components/ui/button"
import type { IsoDate } from "@/lib/dates"
import { openQuickAddSheet } from "@/lib/mobile-nav"
import type { MovementKindFilter } from "@/lib/movement-query"
import type { CardOption, DescriptionSuggestion } from "@/server/card-queries"
import type { Category, TagSummary } from "@/server/queries"

const OpenNewMovement = createContext<(() => void) | null>(null)
const NewMovementCardOptions = createContext<CardOption[] | null>(null)

export function useNewMovementCardOptions(): CardOption[] | null {
  return use(NewMovementCardOptions)
}

type Props = {
  kind: MovementKindFilter
  categories: Category[]
  cards: CardOption[]
  tags?: TagSummary[]
  today: IsoDate
  suggestions?: DescriptionSuggestion[] | Promise<DescriptionSuggestion[]> | null
  children: React.ReactNode
}

/**
 * Un único diálogo de alta por pantalla. La barra de filtros muestra el botón
 * "Nuevo" en dos lugares (móvil y escritorio); antes cada uno traía y
 * serializaba sus propias categorías, tarjetas y sugerencias, y montaba su
 * propio diálogo. Ahora los dos botones abren este.
 */
export function NewMovementProvider({
  kind,
  categories,
  cards,
  tags,
  today,
  suggestions,
  children,
}: Props) {
  const [open, setOpen] = useState(false)
  const openNewMovement = useCallback(() => setOpen(true), [])

  return (
    <NewMovementCardOptions value={kind === "expense" ? cards : null}>
      <OpenNewMovement value={kind === "all" ? null : openNewMovement}>
        {children}
        {kind !== "all" && suggestions && (
          <Suspense fallback={null}>
            <SharedDialog
              kind={kind}
              categories={categories}
              cards={cards}
              availableTags={tags}
              today={today}
              suggestions={suggestions}
              open={open}
              onOpenChange={setOpen}
            />
          </Suspense>
        )}
      </OpenNewMovement>
    </NewMovementCardOptions>
  )
}

function SharedDialog({
  suggestions,
  availableTags,
  ...props
}: Omit<Props, "children" | "tags" | "kind" | "suggestions"> & {
  kind: "income" | "expense"
  suggestions: DescriptionSuggestion[] | Promise<DescriptionSuggestion[]>
  availableTags?: TagSummary[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const resolvedSuggestions = Array.isArray(suggestions) ? suggestions : use(suggestions)
  return (
    <MovementFormDialog
      {...props}
      availableTags={availableTags}
      suggestions={resolvedSuggestions}
    />
  )
}

export function NewMovementButton({
  label = "Nuevo",
  circle = false,
  ariaLabel,
}: {
  label?: string
  circle?: boolean
  ariaLabel?: string
}) {
  const openDialog = use(OpenNewMovement)
  if (circle) {
    return (
      <Button
        sound
        type="button"
        size="icon-lg"
        onClick={() => openDialog?.()}
        disabled={openDialog === null}
        aria-label={ariaLabel ?? label}
        className="size-10 rounded-full shadow-xs"
      >
        <Plus className="size-5" />
      </Button>
    )
  }
  return (
    <Button sound type="button" onClick={() => openDialog?.()} disabled={openDialog === null}>
      <Plus />
      {label}
    </Button>
  )
}

export function QuickAddButton({
  label = "Nuevo",
  circle = false,
  ariaLabel = "Nuevo movimiento",
}: {
  label?: string
  circle?: boolean
  ariaLabel?: string
}) {
  if (circle) {
    return (
      <Button
        sound
        type="button"
        size="icon-lg"
        onClick={() => openQuickAddSheet()}
        aria-label={ariaLabel}
        className="size-10 rounded-full shadow-xs"
      >
        <Plus className="size-5" />
      </Button>
    )
  }
  return (
    <Button sound type="button" onClick={() => openQuickAddSheet()}>
      <Plus />
      {label}
    </Button>
  )
}
