import { Skeleton } from "@/components/ui/skeleton"

export default function UsuariosLoading() {
  return (
    <div className="max-w-xl space-y-5" aria-busy="true" aria-live="polite">
      <div className="space-y-1.5">
        <Skeleton className="h-7 w-28 rounded" />
        <Skeleton className="h-4 w-72 max-w-full rounded" />
      </div>
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-[124px] rounded-xl" />
      <Skeleton className="h-[180px] rounded-xl" />
      <Skeleton className="h-[160px] rounded-xl" />
    </div>
  )
}
