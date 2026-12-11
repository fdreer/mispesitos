"use client"

import { useCallback, useRef, useState, type ComponentProps } from "react"
import { Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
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
import type { Category, MovementWithInstallments, TagSummary } from "@/server/queries"

/**
 * El contenedor de los formularios de movimiento: hoja desde abajo en el
 * teléfono, ventana centrada en escritorio. Compartido con `QuickAddSheet`.
 *
 * Sin `overflow-hidden`: el panel del selector de categoría se cuelga de este
 * contenedor y tiene que poder asomar por debajo del modal. El que
 * scrollea es el cuerpo del formulario, no esta caja.
 */
export const MOVEMENT_SHEET_CLASS =
  "group/sheet top-auto bottom-0 left-0 flex max-h-[92dvh] w-full max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-t-2xl rounded-b-none border-t border-foreground/[0.08] p-0 shadow-2xl shadow-black/60 ring-0 sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-h-[calc(100dvh-2rem)] sm:max-w-[480px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border sm:border-foreground/[0.08]"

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
  movement?: MovementWithInstallments
  cards?: CardOption[]
  suggestions?: DescriptionSuggestion[]
  availableTags?: TagSummary[]
  open?: boolean
  onOpenChange?: (open: boolean) => void
  triggerLabel?: string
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
}: Props) {
  const [ownOpen, setOwnOpen] = useState(false)
  const controlled = controlledOpen !== undefined
  const open = controlled ? controlledOpen : ownOpen
  const setOpen = controlled ? (onOpenChange ?? (() => {})) : setOwnOpen

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!controlled && (
        <DialogTrigger render={<Button type="button" />}>
          <Plus />
          {triggerLabel}
        </DialogTrigger>
      )}
      {open && (
        <MovementSheetContent>
          <div data-sheet-handle="" className="shrink-0 touch-none select-none px-5 pt-3 sm:px-6 sm:pt-5">
            <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-foreground/15 sm:hidden" />
            <DialogHeader>
              <DialogTitle className="text-[15px] font-medium text-paper">
                {(movement ? EDIT_TITLES : TITLES)[kind]}
              </DialogTitle>
            </DialogHeader>
          </div>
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
        </MovementSheetContent>
      )}
    </Dialog>
  )
}
