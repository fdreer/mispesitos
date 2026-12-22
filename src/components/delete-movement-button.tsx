"use client"

import { useState, useTransition } from "react"
import { toast } from "sonner"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { playSound } from "@/lib/click-sound"
import { deleteMovement } from "@/server/actions/movements"

type DialogProps = {
  id: string
  description: string
  totalInstallments?: number
  open: boolean
  onOpenChange: (open: boolean) => void
  onPendingChange?: (pending: boolean) => void
  onConfirm?: () => void
}

export function DeleteMovementDialog({
  id,
  description,
  totalInstallments,
  open,
  onOpenChange,
  onPendingChange,
  onConfirm,
}: DialogProps) {
  const [, startTransition] = useTransition()

  function handleConfirm() {
    onOpenChange(false)
    if (onConfirm) {
      onConfirm()
      return
    }
    onPendingChange?.(true)
    startTransition(async () => {
      const result = await deleteMovement(id)
      onPendingChange?.(false)
      if (result.ok) {
        playSound("cancel")
        toast.success("Borrado", { description })
      } else toast.error(result.message)
    })
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Borrar &ldquo;{description}&rdquo;?</AlertDialogTitle>
          <AlertDialogDescription>
            {totalInstallments && totalInstallments > 1
              ? `Se eliminará la operación completa junto con sus ${totalInstallments} cuotas. Esta acción no se puede deshacer.`
              : "Se borran también sus cuotas y no se puede deshacer."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={handleConfirm}>
            Borrar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function DeleteMovementButton({ id, description }: { id: string; description: string }) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() => setOpen(true)}
      >
        {pending ? "Borrando…" : "Borrar"}
      </Button>
      <DeleteMovementDialog
        id={id}
        description={description}
        open={open}
        onOpenChange={setOpen}
        onPendingChange={setPending}
      />
    </>
  )
}
