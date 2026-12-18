"use client"

import { useOptimistic, useState, useTransition } from "react"
import { toast } from "sonner"
import { Archive, ArchiveRestore } from "lucide-react"

import { Button } from "@/components/ui/button"
import { playSound } from "@/lib/click-sound"
import { setCardArchived } from "@/server/actions/cards"

export function CardArchiveButton({
  id,
  name,
  archived,
}: {
  id: string
  name: string
  archived: boolean
}) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [optimisticArchived, setOptimisticArchived] = useOptimistic(archived)

  function toggle() {
    setError(null)
    const nextArchived = !archived
    startTransition(async () => {
      setOptimisticArchived(nextArchived)
      const result = await setCardArchived(id, nextArchived)
      if (!result.ok) {
        setError(result.message)
        return
      }
      playSound(archived ? "success" : "cancel")
      toast.success(archived ? `${name} volvió a estar activa` : `${name} archivada`)
    })
  }

  return (
    <span className="flex flex-col items-start gap-1">
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={toggle}>
        {optimisticArchived ? <ArchiveRestore /> : <Archive />}
        {optimisticArchived ? "Desarchivar" : "Archivar"}
      </Button>
      {error && <p className="text-destructive text-xs">{error}</p>}
    </span>
  )
}
