"use client"

import { useOptimistic, useState, useTransition } from "react"
import { Check, Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react"

import { markInstallmentPaid } from "@/components/installment-toasts"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { MovementInstallmentItem } from "@/server/queries"

type Kind = "income" | "expense"

export function MovementRowActions({
  item,
  kind,
  onSelect,
  onEdit,
  onDelete,
  deleting = false,
}: {
  item: MovementInstallmentItem
  kind: Kind
  onSelect: (item: MovementInstallmentItem) => void
  onEdit: (item: MovementInstallmentItem, kind: Kind) => void
  onDelete: (item: MovementInstallmentItem) => void
  deleting?: boolean
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={deleting}
            aria-label={`Acciones de ${item.description}`}
          />
        }
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => onSelect(item)}>
          <Eye />
          Ver detalle
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onEdit(item, kind)}>
          <Pencil />
          Editar operación
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => onDelete(item)}>
          <Trash2 />
          Eliminar operación
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/**
 * "Pagar" / "Cobrar" en un toque actuando directamente sobre **esa cuota**.
 * No se dibuja si ya está pagada o si pertenece a una compra con tarjeta
 * (las cuotas de tarjeta se pagan con el resumen desde /tarjetas).
 */
export function PayInstallmentButton({
  installmentId,
  number,
  totalInstallments,
  paid,
  creditCardId,
  description,
  kind,
  label,
}: {
  installmentId: string
  number: number
  totalInstallments: number
  paid: boolean
  creditCardId: string | null
  description: string
  kind: Kind
  label?: string
}) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [optimisticPaid, setOptimisticPaid] = useOptimistic(paid)
  if (paid || creditCardId) return null

  const verb = kind === "income" ? "Cobrar" : "Pagar"
  const which = totalInstallments > 1 ? ` cuota ${number}/${totalInstallments}` : ""

  function handleClick(e: React.MouseEvent) {
    e.stopPropagation()
    setError(null)
    startTransition(async () => {
      setOptimisticPaid(true)
      const result = await markInstallmentPaid({
        id: installmentId,
        kind,
        description: `${description}${which ? ` ·${which}` : ""}`,
      })
      if (!result.ok) setError(result.message)
    })
  }

  return (
    <span className="flex flex-col items-end gap-1">
      <Button
        type="button"
        size="sm"
        variant={optimisticPaid ? "secondary" : "outline"}
        disabled={pending}
        aria-label={`${verb}${which} de ${description}`}
        onClick={handleClick}
        onKeyDown={(e) => e.stopPropagation()}
        className={
          optimisticPaid
            ? "border border-pulse-green/20 bg-pulse-green/10 text-pulse-green"
            : undefined
        }
      >
        {optimisticPaid ? (
          <>
            <Check />
            {kind === "income" ? "Cobrada" : "Pagada"}
          </>
        ) : (
          (label ?? verb)
        )}
      </Button>
      {error && <p className="text-destructive text-xs">{error}</p>}
    </span>
  )
}
