"use client"

import { ArrowDownLeft, ArrowUpRight } from "lucide-react"

import { MovementForm } from "@/components/movement-form"
import { MovementSheetContent } from "@/components/movement-form-dialog"
import type { QuickAddData } from "@/components/quick-add-sheet"
import { Segmented } from "@/components/segmented"
import { Button } from "@/components/ui/button"
import { Dialog, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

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
        <div
          data-sheet-handle=""
          className="shrink-0 touch-none select-none border-b border-foreground/[0.06] px-5 pt-3 pb-3.5 sm:px-6 sm:pt-4.5 sm:pb-4"
        >
          <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-foreground/15 sm:hidden" />
          <DialogHeader className="gap-3">
            <DialogTitle className="flex items-center gap-2 text-[15px] font-semibold tracking-tight text-paper">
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
