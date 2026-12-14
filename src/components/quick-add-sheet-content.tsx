"use client"

import { MovementForm } from "@/components/movement-form"
import { MovementSheetContent } from "@/components/movement-form-dialog"
import type { QuickAddData } from "@/components/quick-add-sheet"
import { Segmented } from "@/components/segmented"
import { Button } from "@/components/ui/button"
import { Dialog, DialogHeader, DialogTitle } from "@/components/ui/dialog"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: "income" | "expense"
  onKindChange: (kind: "income" | "expense") => void
  data: QuickAddData | null
  failed: boolean
  onRetry: () => void
}

export function QuickAddSheetContent({
  open,
  onOpenChange,
  kind,
  onKindChange,
  data,
  failed,
  onRetry,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <MovementSheetContent>
        <div data-sheet-handle="" className="shrink-0 touch-none select-none px-5 pt-3 sm:px-6 sm:pt-5">
          <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-foreground/15 sm:hidden" />
          <DialogHeader className="gap-3">
            <DialogTitle className="text-[15px] font-medium text-paper">
              {kind === "income" ? "Nuevo ingreso" : "Nuevo egreso"}
            </DialogTitle>
            <Segmented
              label="Tipo de movimiento"
              value={kind}
              onChange={onKindChange}
              size="sm"
              options={[
                { value: "expense", label: "Egreso" },
                { value: "income", label: "Ingreso" },
              ]}
            />
          </DialogHeader>
        </div>
        {data ? (
          <MovementForm
            key={kind}
            kind={kind}
            categories={kind === "income" ? data.incomeCategories : data.expenseCategories}
            cards={kind === "expense" ? data.cards : []}
            suggestions={kind === "income" ? data.incomeSuggestions : data.expenseSuggestions}
            availableTags={data.tags}
            today={data.today}
            onSaved={() => onOpenChange(false)}
          />
        ) : failed ? (
          <div className="space-y-3 px-5 py-6 text-center sm:px-6">
            <p className="text-muted-foreground text-sm">No pudimos cargar el formulario.</p>
            <Button variant="outline" size="sm" onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        ) : (
          <QuickAddSkeleton />
        )}
      </MovementSheetContent>
    </Dialog>
  )
}

function QuickAddSkeleton() {
  return (
    <div className="space-y-4 px-5 py-5 sm:px-6" aria-busy aria-label="Cargando formulario">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="space-y-1.5">
          <div className="h-4 w-1/3 animate-pulse rounded bg-graphite" />
          <div className="h-9 w-full animate-pulse rounded-lg bg-foreground/[0.03]" />
        </div>
      ))}
    </div>
  )
}
