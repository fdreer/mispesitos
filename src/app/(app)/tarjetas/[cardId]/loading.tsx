import { Skeleton } from "@/components/ui/skeleton"

export default function TarjetaDetailLoading() {
  return (
    <div className="space-y-5" aria-hidden>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-5 w-64 rounded" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-8 w-20 rounded-md" />
          <Skeleton className="h-8 w-24 rounded-md" />
        </div>
      </div>
      <Skeleton className="h-9 w-full max-w-md rounded-lg" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Skeleton className="h-[340px] rounded-xl" />
          <Skeleton className="h-[92px] rounded-xl" />
        </div>
        <Skeleton className="h-[360px] rounded-xl" />
      </div>
    </div>
  )
}
