export default function TarjetaDetailLoading() {
  return (
    <div className="space-y-5" aria-hidden>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="h-5 w-64 animate-pulse rounded bg-foreground/[0.04]" />
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 animate-pulse rounded-md bg-foreground/[0.04]" />
          <div className="h-8 w-24 animate-pulse rounded-md bg-foreground/[0.04]" />
        </div>
      </div>
      <div className="h-9 w-full max-w-md animate-pulse rounded-lg bg-foreground/[0.03]" />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="h-[340px] animate-pulse rounded-xl bg-foreground/[0.03]" />
          <div className="h-[92px] animate-pulse rounded-xl bg-foreground/[0.03]" />
        </div>
        <div className="h-[360px] animate-pulse rounded-xl bg-foreground/[0.03]" />
      </div>
    </div>
  )
}
