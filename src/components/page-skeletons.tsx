import { MovementFiltersSkeleton } from "@/components/movement-filters"
import { MovementListSkeleton } from "@/components/movement-list"
import { Skeleton } from "@/components/ui/skeleton"

export function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[84px] w-full min-w-0 rounded-lg" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="space-y-4 rounded-xl border border-border/60 bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-36 rounded" />
                <Skeleton className="h-3.5 w-28 rounded" />
              </div>
              <Skeleton className="h-3.5 w-20 rounded" />
            </div>
            <Skeleton className="h-[360px] w-full rounded-lg" />
          </div>
          <div className="space-y-4 rounded-xl border border-border/60 bg-card p-4">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-40 rounded" />
              <Skeleton className="h-3.5 w-32 rounded" />
            </div>
            <Skeleton className="h-[220px] w-full rounded-lg" />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="space-y-4 rounded-xl border border-border/60 bg-card p-4">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-28 rounded" />
              <Skeleton className="h-3.5 w-36 rounded" />
            </div>
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-3/4 rounded" />
                    <Skeleton className="h-3 w-1/2 rounded" />
                  </div>
                  <Skeleton className="h-5 w-20 shrink-0 rounded" />
                </div>
              ))}
            </div>
          </div>
          <div className="space-y-4 rounded-xl border border-border/60 bg-card p-4">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-40 rounded" />
              <Skeleton className="h-3.5 w-28 rounded" />
            </div>
            <div className="flex items-center justify-center py-2">
              <Skeleton className="size-44 rounded-full" />
            </div>
            <div className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center justify-between gap-2">
                  <Skeleton className="h-3.5 w-28 rounded" />
                  <Skeleton className="h-3.5 w-16 rounded" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function MovimientosSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <MovementFiltersSkeleton layout="toolbar" />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Skeleton className="h-11 w-full rounded-full md:max-w-sm lg:h-9" />
        <Skeleton className="h-11 w-48 rounded-full lg:h-9" />
      </div>

      <div className="hidden items-center lg:flex">
        <div className="flex items-center gap-2">
          <Skeleton className="h-7 w-20 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-20 rounded-full" />
        </div>
      </div>

      <Skeleton className="h-[74px] w-full rounded-2xl lg:hidden" />

      <MovementListSkeleton />
    </div>
  )
}

export function TarjetasSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="order-first flex justify-end lg:order-last lg:shrink-0">
          <Skeleton className="h-9 w-36 rounded-lg" />
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2.5 sm:grid-cols-3 lg:max-w-4xl">
          <Skeleton className="h-[84px] rounded-md" />
          <Skeleton className="order-last col-span-2 h-[84px] rounded-md sm:order-none sm:col-span-1" />
          <Skeleton className="h-[84px] rounded-md" />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="flex h-10 items-center gap-3 border-b border-border/80 bg-muted/40 px-3">
          <Skeleton className="h-3.5 w-20 rounded" />
          <Skeleton className="h-3.5 w-16 rounded" />
          <Skeleton className="h-3.5 w-12 rounded" />
          <Skeleton className="h-3.5 w-20 rounded" />
          <Skeleton className="ml-auto h-3.5 w-16 rounded" />
          <Skeleton className="h-3.5 w-16 rounded" />
          <Skeleton className="h-3.5 w-20 rounded" />
          <Skeleton className="size-4 rounded" />
        </div>
        <div className="divide-y divide-border/50">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <Skeleton className="h-3.5 w-5 shrink-0 rounded-[3px]" />
                <Skeleton className="h-4 w-28 rounded" />
              </div>
              <div className="shrink-0 space-y-1">
                <Skeleton className="h-4 w-16 rounded" />
                <Skeleton className="h-3 w-12 rounded" />
              </div>
              <Skeleton className="h-4 w-12 shrink-0 rounded" />
              <div className="shrink-0 space-y-1">
                <Skeleton className="h-4 w-12 rounded" />
                <Skeleton className="h-3 w-16 rounded" />
              </div>
              <Skeleton className="ml-auto h-4 w-20 shrink-0 rounded" />
              <Skeleton className="h-4 w-20 shrink-0 rounded" />
              <Skeleton className="h-4 w-20 shrink-0 rounded" />
              <Skeleton className="size-4 shrink-0 rounded" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function CambiosSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <Skeleton className="h-[84px] rounded-lg" />
        <Skeleton className="h-[84px] rounded-lg" />
        <Skeleton className="order-last col-span-2 h-[84px] rounded-lg sm:order-none sm:col-span-1" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className="space-y-4 rounded-xl border border-border/60 bg-card p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-32 rounded" />
              <Skeleton className="h-3.5 w-48 rounded" />
            </div>
            <Skeleton className="h-5 w-14 rounded-md" />
          </div>
          <Skeleton className="h-9 w-full rounded-full" />
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-16 rounded" />
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-1">
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-20 rounded" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-28 rounded" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
            </div>
          </div>
          <Skeleton className="h-[58px] w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>

        <div className="space-y-4 rounded-xl border border-border/60 bg-card p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-28 rounded" />
              <Skeleton className="h-5 w-8 rounded-md" />
            </div>
            <Skeleton className="h-8 w-full rounded-full sm:w-56" />
          </div>

          <div className="hidden overflow-hidden rounded-lg border border-border/80 sm:block">
            <div className="flex h-9 items-center gap-3 border-b border-border/80 bg-muted/40 px-3">
              <Skeleton className="h-3.5 w-20 rounded" />
              <Skeleton className="h-3.5 w-16 rounded" />
              <Skeleton className="ml-auto h-3.5 w-16 rounded" />
              <Skeleton className="h-3.5 w-24 rounded" />
              <Skeleton className="h-3.5 w-14 rounded" />
              <Skeleton className="size-4 rounded" />
            </div>
            <div className="divide-y divide-border/50">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                  <Skeleton className="h-5 w-20 rounded-md" />
                  <Skeleton className="h-4 w-20 rounded" />
                  <Skeleton className="ml-auto h-4 w-20 rounded" />
                  <Skeleton className="h-4 w-20 rounded" />
                  <Skeleton className="h-4 w-20 rounded" />
                  <Skeleton className="size-7 rounded-md" />
                </div>
              ))}
            </div>
          </div>

          <div className="divide-y divide-border/60 sm:hidden">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center justify-between gap-3 py-3">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-5 w-16 rounded-md" />
                    <Skeleton className="h-3.5 w-16 rounded" />
                  </div>
                  <Skeleton className="h-3.5 w-24 rounded" />
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="space-y-1 text-right">
                    <Skeleton className="ml-auto h-4 w-20 rounded" />
                    <Skeleton className="ml-auto h-3.5 w-16 rounded" />
                  </div>
                  <Skeleton className="size-7 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function CategoriasSkeleton() {
  return (
    <div className="mx-auto max-w-3xl space-y-4" aria-busy="true" aria-live="polite">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Skeleton className="h-9 w-full rounded-lg sm:w-56 sm:shrink-0" />
        <Skeleton className="h-9 w-full flex-1 rounded-lg" />
        <Skeleton className="h-9 w-full rounded-lg sm:w-40 sm:shrink-0" />
      </div>

      <div className="divide-y divide-foreground/[0.05] overflow-hidden rounded-xl bg-foreground/[0.02]">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex items-center gap-3 py-2.5 pr-2 pl-3.5">
            <Skeleton className="size-9 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-4 w-32 rounded" />
              <Skeleton className="h-3 w-44 max-w-full rounded" />
            </div>
            <Skeleton className="size-8 shrink-0 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  )
}

export function InformeBodySkeleton({ isFlow }: { isFlow: boolean }) {
  return (
    <div className="space-y-6" aria-hidden>
      <div
        className={
          isFlow
            ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
            : "grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        }
      >
        {(isFlow ? [0, 1, 2] : [0, 1, 2, 3]).map((i) => (
          <Skeleton key={i} className="h-[92px] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-[310px] rounded-xl" />
      <Skeleton className="h-[280px] rounded-xl" />
    </div>
  )
}

export function InformesSkeleton({ isFlow = true }: { isFlow?: boolean }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Skeleton className="h-9 w-full rounded-full sm:max-w-sm" />
        {isFlow && <Skeleton className="h-9 w-44 rounded-lg" />}
      </div>

      <MovementFiltersSkeleton
        showPaymentMethod={!isFlow}
        showSort={false}
        showCurrency={false}
        showSearch={!isFlow}
        showCategory={!isFlow}
        showAmount={!isFlow}
        showPeriod
      />

      <InformeBodySkeleton isFlow={isFlow} />
    </div>
  )
}

export function AjustesFormSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="space-y-1.5">
          <Skeleton className="h-4 w-2/3 rounded" />
          <Skeleton className="h-8 w-full rounded-lg" />
        </div>
      ))}
      <Skeleton className="h-8 w-full rounded-lg" />
    </div>
  )
}

export function AjustesSaldoSkeleton() {
  return (
    <div className="max-w-lg space-y-5" aria-busy="true" aria-live="polite">
      <div className="space-y-1.5">
        <Skeleton className="h-7 w-24 rounded" />
        <Skeleton className="h-4 w-80 max-w-full rounded" />
      </div>
      <div className="space-y-3.5 rounded-xl border border-border/60 bg-card p-4">
        <div className="grid gap-3.5 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-4 w-3/4 rounded" />
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
          ))}
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-4 w-2/3 rounded" />
              <Skeleton className="h-9 w-full rounded-lg" />
              <Skeleton className="h-3 w-full rounded" />
            </div>
          ))}
        </div>
        <Skeleton className="h-9 w-full rounded-lg sm:w-36" />
      </div>
    </div>
  )
}

export function AjustesIaSkeleton() {
  return (
    <div className="max-w-xl space-y-5" aria-busy="true" aria-live="polite">
      <div className="space-y-1.5">
        <Skeleton className="h-7 w-16 rounded" />
        <Skeleton className="h-4 w-96 max-w-full rounded" />
      </div>
      <div className="space-y-3 rounded-xl border border-border/60 bg-card p-4">
        <div className="space-y-1.5">
          <Skeleton className="h-5 w-44 rounded" />
          <Skeleton className="h-3.5 w-full rounded" />
          <Skeleton className="h-3.5 w-4/5 rounded" />
        </div>
        <Skeleton className="h-9 w-full rounded-lg" />
        <div className="grid grid-cols-2 gap-2.5">
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-9 w-full rounded-lg" />
        </div>
      </div>
    </div>
  )
}

export function AjustesSkeleton() {
  return <AjustesSaldoSkeleton />
}

export function LoginSkeleton() {
  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-[420px] items-center justify-center px-4 py-8"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="w-full rounded-xl border border-border/80 bg-card shadow-hairline">
        <div className="flex flex-col items-center gap-3.5 px-6 pt-7 pb-5 text-center sm:px-8">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex w-full flex-col items-center gap-1.5">
            <Skeleton className="h-6 w-48 rounded" />
            <Skeleton className="h-4 w-36 rounded" />
          </div>
        </div>
        <div className="space-y-4 px-6 pb-7 sm:px-8">
          {[0, 1].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3.5 w-20 rounded" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ))}
          <Skeleton className="mt-1 h-10 w-full rounded-full" />
        </div>
      </div>
    </main>
  )
}

export function RegistroSkeleton() {
  return (
    <main
      className="mx-auto flex min-h-dvh w-full max-w-[420px] items-center justify-center px-4 py-8"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="w-full rounded-xl border border-border/80 bg-card shadow-hairline">
        <div className="flex flex-col items-center gap-3.5 px-6 pt-7 pb-5 text-center sm:px-8">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex w-full flex-col items-center gap-1.5">
            <Skeleton className="h-6 w-44 rounded" />
            <Skeleton className="h-4 w-60 max-w-full rounded" />
          </div>
        </div>
        <div className="space-y-4 px-6 pb-7 sm:px-8">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-3.5 w-24 rounded" />
              <Skeleton className="h-10 w-full rounded-lg" />
            </div>
          ))}
          <Skeleton className="mt-1 h-10 w-full rounded-full" />
          <div className="flex justify-center pt-1">
            <Skeleton className="h-4 w-40 rounded" />
          </div>
        </div>
      </div>
    </main>
  )
}

export function OnboardingSkeleton() {
  return (
    <main
      className="mx-auto flex min-h-dvh max-w-sm items-center px-4"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="w-full space-y-5 rounded-xl border border-border/80 bg-card p-6">
        <div className="space-y-1.5">
          <Skeleton className="h-6 w-28 rounded" />
          <Skeleton className="h-4 w-full rounded" />
        </div>
        <AjustesFormSkeleton />
      </div>
    </main>
  )
}

export function PrivacidadSkeleton() {
  return (
    <main
      className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-4 py-8 sm:py-12"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="mb-4">
        <Skeleton className="h-5 w-44 rounded" />
      </div>
      <div className="w-full rounded-xl border border-border/80 bg-card shadow-hairline">
        <div className="flex items-center gap-3 px-6 pt-8 pb-2 sm:px-8">
          <Skeleton className="size-9 shrink-0 rounded-lg" />
          <div className="space-y-1.5">
            <Skeleton className="h-7 w-52 rounded" />
            <Skeleton className="h-4 w-72 max-w-full rounded" />
          </div>
        </div>
        <div className="space-y-6 px-6 pt-4 pb-8 sm:px-8">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2">
              <Skeleton className="h-5 w-48 rounded" />
              <Skeleton className="h-4 w-full rounded" />
              <Skeleton className="h-4 w-5/6 rounded" />
            </div>
          ))}
        </div>
      </div>
    </main>
  )
}
