"use client"

import Link from "next/link"
import { CreditCard, Pencil, Trash2 } from "lucide-react"

import { CategoryIconTile } from "@/components/category-icon-tile"
import { InstallmentPaidButton } from "@/components/installment-paid-button"
import { InstallmentRows } from "@/components/installment-rows"
import { MovementStatusBadge } from "@/components/movement-cells"
import { PayNextButton } from "@/components/movement-row-actions"
import { TagBadges } from "@/components/tag-badges"
import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { formatPeriod } from "@/lib/cards"
import type { CategoryLabel } from "@/lib/category-tree"
import { formatIsoForDisplay, type IsoDate } from "@/lib/dates"
import { nextUnpaidInstallment } from "@/lib/installments"
import { formatSignedMoney } from "@/lib/money"
import { assertCurrency, assertInstallmentMovementKind } from "@/lib/movement-asserts"
import { summarizeMovementStatus } from "@/lib/movement-status"
import { cn } from "@/lib/utils"
import type { Category, MovementWithInstallments } from "@/server/queries"

type Props = {
  movement: MovementWithInstallments | null
  open: boolean
  onOpenChange: (open: boolean) => void
  categoryLabel: Map<string, CategoryLabel>
  categoryById: Map<string, Category>
  cardNameById: Map<string, string>
  today: IsoDate
  onEdit: (movement: MovementWithInstallments, kind: "income" | "expense") => void
  onDelete: (movement: MovementWithInstallments) => void
  deleting?: boolean
}

export function MovementDetailSheet({
  movement,
  open,
  onOpenChange,
  categoryLabel,
  categoryById,
  cardNameById,
  today,
  onEdit,
  onDelete,
  deleting = false,
}: Props) {
  if (!movement) return null

  const kind = assertInstallmentMovementKind(movement.kind)
  const currency = assertCurrency(movement.currency)
  const summary = summarizeMovementStatus(movement.installments, today)
  const catLabel = movement.categoryId ? categoryLabel.get(movement.categoryId) : undefined
  const cat = movement.categoryId ? categoryById.get(movement.categoryId) : undefined
  const parentCat = cat?.parentId ? categoryById.get(cat.parentId) : undefined
  const cardName = movement.creditCardId ? cardNameById.get(movement.creditCardId) : undefined
  const categoryText = catLabel
    ? catLabel.parentName
      ? `${catLabel.parentName} › ${catLabel.name}`
      : catLabel.name
    : "Sin categoría"

  const nextUnpaid = nextUnpaidInstallment(movement.installments)
  const single = movement.installments.length === 1 ? movement.installments[0] : null
  const periods = [
    ...new Set(
      movement.installments
        .filter((i) => i.statementPeriod)
        .map((i) => i.statementPeriod as string),
    ),
  ]
  const payNextLabel =
    kind === "income"
      ? movement.installments.length > 1
        ? "Cobrar próxima cuota"
        : "Cobrar"
      : movement.installments.length > 1
        ? "Pagar próxima cuota"
        : "Pagar"

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      {open && (
        <SheetContent
          side="bottom"
          className="group/sheet flex max-h-[88dvh] flex-col gap-0 rounded-t-2xl border-t border-foreground/[0.08] p-0 sm:inset-x-auto sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2"
        >
          <div data-sheet-handle="" className="shrink-0 touch-none select-none px-4 pt-3 pb-3">
            <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-foreground/15" />
            <SheetHeader className="p-0 pr-8">
              <div className="flex items-start gap-3">
                <CategoryIconTile
                  icon={cat?.icon ?? parentCat?.icon}
                  hue={catLabel?.hue}
                  kind={kind}
                />
                <div className="min-w-0 flex-1">
                  <SheetTitle className="truncate text-base font-semibold text-paper">
                    {movement.description}
                  </SheetTitle>
                  <SheetDescription className="truncate text-xs">
                    {categoryText}
                  </SheetDescription>
                </div>
              </div>
              <p
                className={cn(
                  "pt-2 text-2xl font-semibold tracking-tight tabular-nums",
                  kind === "income" ? "text-pulse-green" : "text-paper",
                )}
              >
                {formatSignedMoney(movement.amountCents, currency, kind === "income" ? "+" : "-")}
              </p>
            </SheetHeader>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-4">
            <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-foreground/[0.02] text-sm">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Fecha</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {formatIsoForDisplay(movement.date)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Estado</dt>
                <dd>
                  <MovementStatusBadge {...summary} />
                </dd>
              </div>
              {(kind === "expense" || cardName) && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-muted-foreground">Medio de pago</dt>
                  <dd className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    {cardName ? (
                      <>
                        <CreditCard className="size-3.5 text-muted-foreground" aria-hidden />
                        <span>{cardName}</span>
                      </>
                    ) : (
                      "Efectivo / débito"
                    )}
                  </dd>
                </div>
              )}
              {movement.tags.length > 0 && (
                <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                  <dt className="shrink-0 pt-0.5 text-muted-foreground">Etiquetas</dt>
                  <dd className="flex justify-end">
                    <TagBadges tags={movement.tags} className="justify-end" />
                  </dd>
                </div>
              )}
            </dl>

            {movement.installments.length > 1 ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-medium text-muted-foreground">
                    Cuotas ({movement.installments.filter((i) => i.paid).length}/
                    {movement.installments.length})
                  </h3>
                  {nextUnpaid && !movement.creditCardId && (
                    <PayNextButton movement={movement} kind={kind} label={payNextLabel} />
                  )}
                </div>
                <InstallmentRows
                  rows={movement.installments}
                  currency={currency}
                  today={today}
                  description={movement.description}
                  kind={kind}
                  cardId={movement.creditCardId}
                />
              </div>
            ) : single ? (
              !movement.creditCardId ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-foreground/[0.02] px-3.5 py-2.5">
                  <span className="text-sm text-muted-foreground">
                    {single.paid
                      ? `${kind === "income" ? "Cobrado" : "Pagado"}${single.paidDate ? ` el ${formatIsoForDisplay(single.paidDate)}` : ""}`
                      : `Vence ${formatIsoForDisplay(single.dueDate)}`}
                  </span>
                  {nextUnpaid ? (
                    <PayNextButton movement={movement} kind={kind} label={payNextLabel} />
                  ) : (
                    <InstallmentPaidButton
                      id={single.id}
                      paid={single.paid}
                      paidDate={single.paidDate}
                      today={today}
                      number={single.number}
                      description={movement.description}
                      kind={kind}
                    />
                  )}
                </div>
              ) : (
                periods.length > 0 && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-foreground/[0.02] px-3.5 py-2.5 text-sm">
                    <span className="text-muted-foreground">Se paga con el resumen</span>
                    <Link
                      href={`/tarjetas/${movement.creditCardId}?periodo=${periods[0]}`}
                      onClick={() => onOpenChange(false)}
                      className="font-medium underline underline-offset-2 hover:text-foreground"
                    >
                      Resumen {formatPeriod(periods[0])}
                    </Link>
                  </div>
                )
              )
            ) : null}
          </div>

          <SheetFooter className="mt-0 shrink-0 flex-row gap-2 border-t border-foreground/[0.06] px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <Button
              type="button"
              variant="outline"
              className="h-10 flex-1 gap-1.5"
              onClick={() => {
                onOpenChange(false)
                onEdit(movement, kind)
              }}
            >
              <Pencil className="size-4" />
              Editar
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-10 flex-1 gap-1.5"
              disabled={deleting}
              onClick={() => {
                onOpenChange(false)
                onDelete(movement)
              }}
            >
              <Trash2 className="size-4" />
              Eliminar
            </Button>
          </SheetFooter>
        </SheetContent>
      )}
    </Sheet>
  )
}
