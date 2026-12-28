"use client"

import Link from "next/link"
import { CreditCard, Pencil, Trash2, XIcon } from "lucide-react"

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
  DialogClose,
  DialogDescription,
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
  item?: MovementInstallmentItem | null
  movement?: MovementListItem | null
  detail: MovementListItem | null
  detailLoading?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  categoryLabel: Map<string, CategoryLabel>
  categoryById: Map<string, Category>
  cardNameById: Map<string, string>
  today: IsoDate
  onEdit: (kind: "income" | "expense") => void
  onDelete: () => void
  deleting?: boolean
}

export function MovementDetailSheet({
  item = null,
  movement = null,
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
  const resolvedMovement = movement ?? detail
  if (!item && !resolvedMovement) return null

  const description = item ? item.description : resolvedMovement!.description
  const kind = assertInstallmentMovementKind(item ? item.kind : resolvedMovement!.kind)
  const currency = assertCurrency(item ? item.currency : resolvedMovement!.currency)
  const categoryId = item ? item.categoryId : resolvedMovement!.categoryId
  const creditCardId = item ? item.creditCardId : resolvedMovement!.creditCardId
  const date = item ? item.date : resolvedMovement!.date
  const tags = item ? item.tags : resolvedMovement!.tags
  const movementAmountCents = item ? item.movementAmountCents : resolvedMovement!.amountCents

  const catLabel = categoryId ? categoryLabel.get(categoryId) : undefined
  const cat = categoryId ? categoryById.get(categoryId) : undefined
  const parentCat = cat?.parentId ? categoryById.get(cat.parentId) : undefined
  const cardName = creditCardId ? cardNameById.get(creditCardId) : undefined
  const categoryText = catLabel
    ? catLabel.parentName
      ? `${catLabel.parentName} › ${catLabel.name}`
      : catLabel.name
    : "Sin categoría"

  const installments = resolvedMovement?.installments ?? null
  const activeInstallment = item
    ? (installments?.find((i) => i.id === item.installmentId) ?? {
        id: item.installmentId,
        movementId: item.movementId,
        number: item.number,
        amountCents: item.amountCents,
        dueDate: item.dueDate,
        paid: item.paid,
        paidDate: item.paidDate,
        statementId: item.statementId,
        statementPeriod: item.statementPeriod,
      })
    : installments?.length === 1
      ? installments[0]
      : null

  const totalInstallments = installments?.length ?? item?.totalInstallments ?? 1
  const paidCount = installments
    ? installments.filter((i) => i.paid).length
    : (item?.paidInstallmentsCount ?? 0)
  const progressPct = totalInstallments > 0 ? Math.round((paidCount / totalInstallments) * 100) : 0
  const selectedStatus = activeInstallment ? installmentStatus(activeInstallment, today) : null
  const movementSummary = installments
    ? summarizeMovementStatus(installments, today)
    : null
  const showSelectedInstallmentBox = item !== null && totalInstallments > 1 && activeInstallment !== null

  const paidWordPlural = kind === "income" ? "cobradas" : "pagadas"
  const paidWordSingular = kind === "income" ? "Cobrada" : "Pagada"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <MovementSheetContent showCloseButton={false} className="sm:max-w-[540px]">
          {/* Encabezado compacto: icono, título, categoría y botón de cierre alineado */}
          <div
            data-sheet-handle=""
            className="shrink-0 touch-none select-none border-b border-foreground/[0.06] px-5 pt-3 pb-3.5 sm:px-6 sm:pt-4 sm:pb-4"
          >
            <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-foreground/15 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <DialogHeader className="min-w-0 flex-1 gap-0 p-0 text-left">
                <div className="flex items-center gap-3">
                  <CategoryIconTile
                    icon={cat?.icon ?? parentCat?.icon}
                    hue={catLabel?.hue}
                    kind={kind}
                  />
                  <div className="min-w-0 flex-1">
                    <DialogTitle className="truncate text-[15px] leading-snug font-semibold text-paper">
                      {description}
                    </DialogTitle>
                    <DialogDescription className="truncate text-xs">
                      {categoryText}
                    </DialogDescription>
                  </div>
                </div>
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

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2.5">
              <p
                className={cn(
                  "text-[1.75rem] leading-none font-semibold tracking-tight tabular-nums",
                  kind === "income" ? "text-pulse-green" : "text-paper",
                )}
              >
                {formatSignedMoney(
                  movementAmountCents,
                  currency,
                  kind === "income" ? "+" : "-",
                )}
              </p>
              {movementSummary ? (
                <MovementStatusBadge {...movementSummary} kind={kind} />
              ) : selectedStatus ? (
                <InstallmentStatusBadge status={selectedStatus} kind={kind} />
              ) : null}
            </div>
          </div>

          {/* Cuerpo único scrolleable (sin scroll anidado) */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
            {/* Metadatos compactos en grilla de 2 columnas */}
            <div className="rounded-xl border border-foreground/[0.07] bg-foreground/[0.02] px-4 py-3">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                <div className="min-w-0 space-y-0.5">
                  <dt className="text-[11px] font-medium text-muted-foreground">
                    Fecha de operación
                  </dt>
                  <dd className="text-sm font-medium text-foreground tabular-nums">
                    {formatIsoForDisplay(date)}
                  </dd>
                </div>
                {(kind === "expense" || cardName) && (
                  <div className="min-w-0 space-y-0.5">
                    <dt className="text-[11px] font-medium text-muted-foreground">
                      Medio de pago
                    </dt>
                    <dd className="inline-flex max-w-full items-center gap-1.5 text-sm font-medium text-foreground">
                      {cardName ? (
                        <>
                          <CreditCard className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                          <span className="truncate">{cardName}</span>
                        </>
                      ) : (
                        <span className="truncate">Efectivo / débito</span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
              {tags.length > 0 && (
                <div className="mt-3 space-y-1.5 border-t border-foreground/[0.06] pt-2.5">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Etiquetas
                  </span>
                  <TagBadges tags={tags} />
                </div>
              )}
            </div>

            {/* Cuota seleccionada (solo al abrir desde una cuota con más de 1 cuota) */}
            {showSelectedInstallmentBox && selectedStatus ? (
              <section
                aria-label={`Cuota ${activeInstallment.number} de ${totalInstallments}`}
                className="space-y-2 rounded-xl border border-primary/25 bg-primary/[0.05] px-4 py-3"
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

                  {creditCardId ? (
                    activeInstallment.statementPeriod && (
                      <Link
                        href={`/tarjetas/${creditCardId}?periodo=${activeInstallment.statementPeriod}`}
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
                      creditCardId={creditCardId}
                      description={description}
                      kind={kind}
                    />
                  ) : (
                    <InstallmentPaidButton
                      id={activeInstallment.id}
                      paid={activeInstallment.paid}
                      paidDate={activeInstallment.paidDate}
                      today={today}
                      number={activeInstallment.number}
                      description={description}
                      kind={kind}
                    />
                  )}
                </div>
              </section>
            ) : totalInstallments === 1 && activeInstallment && selectedStatus ? (
              !creditCardId ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-foreground/[0.07] bg-foreground/[0.02] px-4 py-3">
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
                      creditCardId={creditCardId}
                      description={description}
                      kind={kind}
                    />
                  ) : (
                    <InstallmentPaidButton
                      id={activeInstallment.id}
                      paid={activeInstallment.paid}
                      paidDate={activeInstallment.paidDate}
                      today={today}
                      number={activeInstallment.number}
                      description={description}
                      kind={kind}
                    />
                  )}
                </div>
              ) : (
                activeInstallment.statementPeriod && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-foreground/[0.07] bg-foreground/[0.02] px-4 py-3 text-sm">
                    <span className="text-muted-foreground">Se paga con el resumen</span>
                    <Link
                      href={`/tarjetas/${creditCardId}?periodo=${activeInstallment.statementPeriod}`}
                      onClick={() => onOpenChange(false)}
                      className="font-medium underline underline-offset-2 hover:text-foreground"
                    >
                      Resumen {formatPeriod(activeInstallment.statementPeriod)}
                    </Link>
                  </div>
                )
              )
            ) : null}

            {/* Plan de cuotas completo */}
            {totalInstallments > 1 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-xs font-medium text-muted-foreground">Plan de cuotas</h3>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {paidCount}/{totalInstallments} {paidWordPlural}
                    </span>
                    <span
                      aria-hidden
                      className="h-1.5 w-16 overflow-hidden rounded-full bg-foreground/10"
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
                </div>
                {detailLoading || !installments ? (
                  <div
                    aria-busy
                    aria-label="Cargando plan de cuotas"
                    className="space-y-2 rounded-xl border border-foreground/[0.06] bg-foreground/[0.02] p-3.5"
                  >
                    {Array.from({ length: Math.min(totalInstallments, 4) }, (_, i) => (
                      <div key={i} className="flex items-center justify-between gap-3">
                        <Skeleton className="h-4 w-28 rounded" />
                        <Skeleton className="h-4 w-20 rounded" />
                      </div>
                    ))}
                  </div>
                ) : (
                  <InstallmentRows
                    rows={installments}
                    currency={currency}
                    today={today}
                    description={description}
                    kind={kind}
                    cardId={creditCardId}
                    selectedInstallmentId={item?.installmentId}
                  />
                )}
              </div>
            )}
          </div>

          {/* Footer sin los márgenes negativos de DialogFooter para que los botones queden perfectamente adentro */}
          <div className="flex shrink-0 items-center gap-2.5 border-t border-foreground/[0.06] bg-card/95 px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-sm sm:px-6 sm:py-3.5">
            <Button
              type="button"
              variant="outline"
              className="h-10 flex-1 gap-1.5"
              onClick={() => {
                onOpenChange(false)
                onEdit(kind)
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
                onDelete()
              }}
            >
              <Trash2 className="size-4" />
              Eliminar
            </Button>
          </div>
        </MovementSheetContent>
      )}
    </Dialog>
  )
}
