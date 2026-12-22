"use client"

import { useCallback, useRef, useState, type ComponentProps } from "react"
import { ArrowDownLeft, ArrowUpRight, Plus, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  useDialogDismiss,
} from "@/components/ui/dialog"
import { MovementForm } from "@/components/movement-form"
import { useSheetSwipeDismiss } from "@/hooks/use-sheet-swipe-dismiss"
import { isNarrowViewport, useVisualViewport } from "@/hooks/use-visual-viewport"
import type { IsoDate } from "@/lib/dates"
import { cn } from "@/lib/utils"
import type { CardOption, DescriptionSuggestion } from "@/server/card-queries"
import type { Category, MovementListItem, TagSummary } from "@/server/queries"

/**
 * El contenedor de los formularios de movimiento: hoja desde abajo en el
 * teléfono, ventana centrada en escritorio. Compartido con `QuickAddSheet`.
 *
 * Sin `overflow-hidden`: el panel del selector de categoría se cuelga de este
 * contenedor y tiene que poder asomar por debajo del modal. El que
 * scrollea es el cuerpo del formulario, no esta caja.
 */
export const MOVEMENT_SHEET_CLASS =
  "group/sheet top-auto bottom-0 left-0 flex max-h-[92dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-t-2xl rounded-b-none border-t border-foreground/[0.09] bg-card p-0 shadow-2xl shadow-black/50 ring-0 sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[calc(100dvh-2rem)] sm:max-w-[540px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:border-foreground/[0.09]"

/**
 * Hoja de formulario adaptable al teclado virtual en móvil (`visualViewport`),
 * compartida por `MovementFormDialog` y `QuickAddSheet`.
 */
export function MovementSheetContent({
  className,
  style,
  ref,
  ...props
}: ComponentProps<typeof DialogContent>) {
  const localRef = useRef<HTMLDivElement>(null)
  const dismiss = useDialogDismiss()
  const vv = useVisualViewport()
  const mobileKeyboard = vv !== null && isNarrowViewport()

  const swipeRef = useSheetSwipeDismiss({
    enabled: isNarrowViewport,
    onDismiss: () => {
      if (dismiss) {
        dismiss()
      } else {
        localRef.current?.querySelector<HTMLElement>('[data-slot="dialog-close"]')?.click()
      }
    },
  })

  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      localRef.current = node
      swipeRef(node)
      if (typeof ref === "function") ref(node)
      else if (ref) ref.current = node
    },
    [ref, swipeRef],
  )

  return (
    <DialogContent
      ref={setRef}
      data-sheet-root=""
      data-keyboard-open={mobileKeyboard ? "" : undefined}
      style={
        mobileKeyboard
          ? {
              bottom: vv.keyboardInset,
              maxHeight: Math.max(220, vv.height - 12),
              ...style,
            }
          : style
      }
      className={cn(MOVEMENT_SHEET_CLASS, className)}
      {...props}
    />
  )
}

const TITLES: Record<"income" | "expense", string> = {
  income: "Nuevo ingreso",
  expense: "Nuevo egreso",
}

const EDIT_TITLES: Record<"income" | "expense", string> = {
  income: "Editar ingreso",
  expense: "Editar egreso",
}

type Props = {
  kind: "income" | "expense"
  categories: Category[]
  today: IsoDate
  movement?: MovementListItem
  cards?: CardOption[]
  suggestions?: DescriptionSuggestion[]
  availableTags?: TagSummary[]
  open?: boolean
  onOpenChange?: (open: boolean) => void
  triggerLabel?: string
  loading?: boolean
}

function MovementFormSkeleton() {
  return (
    <div className="space-y-5 px-5 py-5 sm:px-6" aria-busy aria-label="Cargando formulario">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-foreground/[0.06] bg-foreground/[0.02] px-4 py-3.5">
        <div className="h-9 w-2/5 animate-pulse rounded-md bg-graphite" />
        <div className="h-7 w-24 animate-pulse rounded-full bg-graphite" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <div className="h-3.5 w-20 animate-pulse rounded bg-graphite" />
          <div className="h-10 w-full animate-pulse rounded-lg bg-foreground/[0.03]" />
        </div>
        {[0, 1].map((i) => (
          <div key={i} className="space-y-1.5">
            <div className="h-3.5 w-16 animate-pulse rounded bg-graphite" />
            <div className="h-10 w-full animate-pulse rounded-lg bg-foreground/[0.03]" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function MovementFormDialog({
  kind,
  categories,
  today,
  movement,
  cards,
  suggestions,
  availableTags,
  open: controlledOpen,
  onOpenChange,
  triggerLabel = "Nuevo",
  loading = false,
}: Props) {
  const [ownOpen, setOwnOpen] = useState(false)
  const controlled = controlledOpen !== undefined
  const open = controlled ? controlledOpen : ownOpen
  const setOpen = controlled ? (onOpenChange ?? (() => {})) : setOwnOpen

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!controlled && (
        <DialogTrigger render={<Button sound type="button" />}>
          <Plus />
          {triggerLabel}
        </DialogTrigger>
      )}
      {open && (
        <MovementSheetContent showCloseButton={false}>
          <div
            data-sheet-handle=""
            className="shrink-0 touch-none select-none border-b border-foreground/[0.06] px-5 pt-3 pb-3 sm:px-6 sm:py-3.5"
          >
            <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-foreground/15 sm:hidden" />
            <div className="flex items-center justify-between gap-3">
              <DialogHeader className="min-w-0">
                <DialogTitle className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-paper">
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-md",
                      kind === "income"
                        ? "bg-pulse-green/12 text-pulse-green"
                        : "bg-coral-red/12 text-coral-red",
                    )}
                  >
                    {kind === "income" ? (
                      <ArrowDownLeft className="size-3.5" />
                    ) : (
                      <ArrowUpRight className="size-3.5" />
                    )}
                  </span>
                  {(movement ? EDIT_TITLES : TITLES)[kind]}
                </DialogTitle>
              </DialogHeader>
              <DialogClose
                data-slot="dialog-close"
                render={
                  <Button
                    variant="ghost"
                    sound="cancel"
                    className="size-9 shrink-0 text-muted-foreground hover:text-foreground sm:size-7"
                    size="icon-sm"
                  />
                }
              >
                <XIcon />
                <span className="sr-only">Close</span>
              </DialogClose>
            </div>
          </div>
          {loading ? (
            <MovementFormSkeleton />
          ) : (
            <MovementForm
              kind={kind}
              categories={categories}
              today={today}
              movement={movement}
              cards={cards}
              suggestions={suggestions}
              availableTags={availableTags}
              onSaved={() => setOpen(false)}
            />
          )}
        </MovementSheetContent>
      )}
    </Dialog>
  )
}
