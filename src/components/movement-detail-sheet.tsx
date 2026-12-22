"use client"

import Link from "next/link"
import { CreditCard, Pencil, Trash2 } from "lucide-react"

import { CategoryIconTile } from "@/components/category-icon-tile"
import { InstallmentPaidButton } from "@/components/installment-paid-button"
import { InstallmentRows } from "@/components/installment-rows"
import { InstallmentStatusBadge, MovementStatusBadge } from "@/components/movement-cells"
import { MovementSheetContent } from "@/components/movement-form-dialog"
import { PayInstallmentButton } from "@/components/movement-row-actions"
import { TagBadges } from "@/components/tag-badges"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { formatPeriod } from "@/lib/cards"
import type { CategoryLabel } from "@/lib/category-tree"
import { formatIsoForDisplay, type IsoDate } from "@/lib/dates"
import { formatMoney, formatSignedMoney } from "@/lib/money"
import { assertCurrency, assertInstallmentMovementKind } from "@/lib/movement-asserts"
import { installmentStatus } from "@/lib/movement-list-view"
import { summarizeMovementStatus } from "@/lib/movement-status"
import { cn } from "@/lib/utils"
import type {
  Category,
  MovementInstallmentItem,
  MovementListItem,
} from "@/server/queries"

type Props = {
  item: MovementInstallmentItem | null
  detail: MovementListItem | null
  detailLoading?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  categoryLabel: Map<string, CategoryLabel>
  categoryById: Map<string, Category>
  cardNameById: Map<string, string>
  today: IsoDate
  onEdit: (item: MovementInstallmentItem, kind: "income" | "expense") => void
  onDelete: (item: MovementInstallmentItem) => void
  deleting?: boolean
}

export function MovementDetailSheet({
  item,
  detail,
  detailLoading = false,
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
  if (!item) return null

  const kind = assertInstallmentMovementKind(item.kind)
  const currency = assertCurrency(item.currency)
  const catLabel = item.categoryId ? categoryLabel.get(item.categoryId) : undefined
  const cat = item.categoryId ? categoryById.get(item.categoryId) : undefined
  const parentCat = cat?.parentId ? categoryById.get(cat.parentId) : undefined
  const cardName = item.creditCardId ? cardNameById.get(item.creditCardId) : undefined
  const categoryText = catLabel
    ? catLabel.parentName
      ? `${catLabel.parentName} › ${catLabel.name}`
      : catLabel.name
    : "Sin categoría"

  const installments = detail?.installments ?? null
  const activeInstallment =
    installments?.find((i) => i.id === item.installmentId) ?? {
      id: item.installmentId,
      movementId: item.movementId,
      number: item.number,
      amountCents: item.amountCents,
      dueDate: item.dueDate,
      paid: item.paid,
      paidDate: item.paidDate,
      statementId: item.statementId,
      statementPeriod: item.statementPeriod,
    }

  const totalInstallments = installments?.length ?? item.totalInstallments
  const paidCount = installments
    ? installments.filter((i) => i.paid).length
    : item.paidInstallmentsCount
  const progressPct = totalInstallments > 0 ? Math.round((paidCount / totalInstallments) * 100) : 0
  const selectedStatus = installmentStatus(activeInstallment, today)
  const movementSummary = installments
    ? summarizeMovementStatus(installments, today)
    : null

  const paidWordPlural = kind === "income" ? "cobradas" : "pagadas"
  const paidWordSingular = kind === "income" ? "Cobrada" : "Pagada"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <MovementSheetContent className="sm:max-w-lg">
          {/* Bloque 1: Encabezado (operación completa) */}
          <div data-sheet-handle="" className="shrink-0 touch-none select-none px-5 pt-3 pb-3 sm:pt-5">
            <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-foreground/15 sm:hidden" />
            <DialogHeader className="p-0 pr-8 text-left">
              <div className="flex items-start gap-3">
                <CategoryIconTile
                  icon={cat?.icon ?? parentCat?.icon}
                  hue={catLabel?.hue}
                  kind={kind}
                />
                <div className="min-w-0 flex-1">
                  <DialogTitle className="truncate text-base font-semibold text-paper">
                    {item.description}
                  </DialogTitle>
                  <DialogDescription className="truncate text-xs">
                    {categoryText}
                  </DialogDescription>
                </div>
              </div>

              <div className="pt-2.5">
                <p
                  className={cn(
                    "text-2xl font-semibold tracking-tight tabular-nums",
                    kind === "income" ? "text-pulse-green" : "text-paper",
                  )}
                >
                  {formatSignedMoney(
                    item.movementAmountCents,
                    currency,
                    kind === "income" ? "+" : "-",
                  )}
                </p>
                {totalInstallments > 1 && (
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {totalInstallments} cuotas · {paidCount}/{totalInstallments} {paidWordPlural}
                    </span>
                    <span
                      aria-hidden
                      className="h-1.5 w-20 overflow-hidden rounded-full bg-foreground/10"
                    >
                      <span
                        className={cn(
                          "block h-full rounded-full transition-all",
                          paidCount === totalInstallments ? "bg-pulse-green" : "bg-primary",
                        )}
                        style={{ width: `${progressPct}%` }}
                      />
                    </span>
                  </div>
                )}
              </div>
            </DialogHeader>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-4">
            {/* Metadatos de la operación */}
            <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-foreground/[0.02] text-sm">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Fecha de operación</dt>
                <dd className="font-medium text-foreground tabular-nums">
                  {formatIsoForDisplay(item.date)}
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
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="text-muted-foreground">Estado general</dt>
                <dd>
                  {movementSummary ? (
                    <MovementStatusBadge {...movementSummary} />
                  ) : (
                    <InstallmentStatusBadge status={selectedStatus} kind={kind} />
                  )}
                </dd>
              </div>
              {item.tags.length > 0 && (
                <div className="flex items-start justify-between gap-3 px-3.5 py-2.5">
                  <dt className="shrink-0 pt-0.5 text-muted-foreground">Etiquetas</dt>
                  <dd className="flex justify-end">
                    <TagBadges tags={item.tags} className="justify-end" />
                  </dd>
                </div>
              )}
            </dl>

            {/* Bloque 2: Cuota seleccionada */}
            {totalInstallments > 1 ? (
              <section
                aria-label={`Cuota ${activeInstallment.number} de ${totalInstallments}`}
                className="space-y-2.5 rounded-xl border border-primary/25 bg-primary/[0.04] p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-paper tabular-nums">
                      Cuota {activeInstallment.number}/{totalInstallments}
                    </span>
                    <InstallmentStatusBadge status={selectedStatus} kind={kind} />
                  </div>
                  <span className="text-base font-semibold text-paper tabular-nums">
                    {formatMoney(activeInstallment.amountCents, currency)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5 tabular-nums">
                    <p
                      className={cn(
                        selectedStatus === "overdue"
                          ? "font-medium text-coral-red"
                          : "text-muted-foreground",
                      )}
                    >
                      {selectedStatus === "overdue" ? "Venció" : "Vence"}{" "}
                      {formatIsoForDisplay(activeInstallment.dueDate)}
                    </p>
                    {activeInstallment.paid && activeInstallment.paidDate && (
                      <p className="text-foreground">
                        {paidWordSingular} el {formatIsoForDisplay(activeInstallment.paidDate)}
                      </p>
                    )}
                  </div>

                  {item.creditCardId ? (
                    activeInstallment.statementPeriod && (
                      <Link
                        href={`/tarjetas/${item.creditCardId}?periodo=${activeInstallment.statementPeriod}`}
                        onClick={() => onOpenChange(false)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground underline underline-offset-2 hover:text-primary"
                      >
                        <CreditCard className="size-3.5" aria-hidden />
                        Resumen {formatPeriod(activeInstallment.statementPeriod)}
                      </Link>
                    )
                  ) : !activeInstallment.paid ? (
                    <PayInstallmentButton
                      installmentId={activeInstallment.id}
                      number={activeInstallment.number}
                      totalInstallments={totalInstallments}
                      paid={activeInstallment.paid}
                      creditCardId={item.creditCardId}
                      description={item.description}
                      kind={kind}
                    />
                  ) : (
                    <InstallmentPaidButton
                      id={activeInstallment.id}
                      paid={activeInstallment.paid}
                      paidDate={activeInstallment.paidDate}
                      today={today}
                      number={activeInstallment.number}
                      description={item.description}
                      kind={kind}
                    />
                  )}
                </div>
              </section>
            ) : !item.creditCardId ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-foreground/[0.02] px-3.5 py-2.5">
                <span
                  className={cn(
                    "text-sm tabular-nums",
                    selectedStatus === "overdue" ? "font-medium text-coral-red" : "text-muted-foreground",
                  )}
                >
                  {activeInstallment.paid
                    ? `${paidWordSingular}${activeInstallment.paidDate ? ` el ${formatIsoForDisplay(activeInstallment.paidDate)}` : ""}`
                    : `${selectedStatus === "overdue" ? "Venció" : "Vence"} ${formatIsoForDisplay(activeInstallment.dueDate)}`}
                </span>
                {!activeInstallment.paid ? (
                  <PayInstallmentButton
                    installmentId={activeInstallment.id}
                    number={activeInstallment.number}
                    totalInstallments={1}
                    paid={activeInstallment.paid}
                    creditCardId={item.creditCardId}
                    description={item.description}
                    kind={kind}
                  />
                ) : (
                  <InstallmentPaidButton
                    id={activeInstallment.id}
                    paid={activeInstallment.paid}
                    paidDate={activeInstallment.paidDate}
                    today={today}
                    number={activeInstallment.number}
                    description={item.description}
                    kind={kind}
                  />
                )}
              </div>
            ) : (
              activeInstallment.statementPeriod && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-foreground/[0.02] px-3.5 py-2.5 text-sm">
                  <span className="text-muted-foreground">Se paga con el resumen</span>
                  <Link
                    href={`/tarjetas/${item.creditCardId}?periodo=${activeInstallment.statementPeriod}`}
                    onClick={() => onOpenChange(false)}
                    className="font-medium underline underline-offset-2 hover:text-foreground"
                  >
                    Resumen {formatPeriod(activeInstallment.statementPeriod)}
                  </Link>
                </div>
              )
            )}

            {/* Bloque 3: Plan de cuotas (solo si totalInstallments > 1) */}
            {totalInstallments > 1 && (
              <div className="space-y-2">
                <h3 className="text-xs font-medium text-muted-foreground">
                  Plan de cuotas ({paidCount}/{totalInstallments})
                </h3>
                {detailLoading || !installments ? (
                  <div
                    aria-busy
                    aria-label="Cargando plan de cuotas"
                    className="space-y-2 rounded-lg border border-foreground/[0.06] bg-foreground/[0.02] p-3"
                  >
                    {Array.from({ length: Math.min(totalInstallments, 4) }, (_, i) => (
                      <div key={i} className="flex items-center justify-between gap-3">
                        <Skeleton className="h-4 w-28 rounded" />
                        <Skeleton className="h-4 w-20 rounded" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="max-h-60 overflow-y-auto">
                    <InstallmentRows
                      rows={installments}
                      currency={currency}
                      today={today}
                      description={item.description}
                      kind={kind}
                      cardId={item.creditCardId}
                      selectedInstallmentId={item.installmentId}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter className="mt-0 shrink-0 flex-row gap-2 border-t border-foreground/[0.06] px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3">
            <Button
              type="button"
              variant="outline"
              className="h-10 flex-1 gap-1.5"
              onClick={() => {
                onOpenChange(false)
                onEdit(item, kind)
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
                onDelete(item)
              }}
            >
              <Trash2 className="size-4" />
              Eliminar
            </Button>
          </DialogFooter>
        </MovementSheetContent>
      )}
    </Dialog>
  )
}
