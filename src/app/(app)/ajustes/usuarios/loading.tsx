import { Skeleton } from "@/components/ui/skeleton"

export default function UsuariosLoading() {
  return (
    <div className="mx-auto max-w-2xl space-y-6" aria-hidden>
      <Skeleton className="h-4 w-3/4 rounded" />
      <Skeleton className="h-[136px] rounded-xl" />
      <Skeleton className="h-[200px] rounded-xl" />
      <Skeleton className="h-[180px] rounded-xl" />
    </div>
  )
}
