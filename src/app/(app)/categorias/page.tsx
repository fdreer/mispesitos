import { Suspense } from "react"

import { CategoryManager } from "@/components/category-manager"
import { Skeleton } from "@/components/ui/skeleton"
import { getCategoriesPageData } from "@/server/page-data"
import { requireSettings } from "@/server/session"

async function CategoriasBody() {
  const { user } = await requireSettings()
  const { categories, movementCounts } = await getCategoriesPageData(user.id)

  return <CategoryManager categories={categories} movementCounts={movementCounts} />
}

function CategoriasSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton className="h-9 rounded-lg" />
      <Skeleton className="h-[420px] rounded-xl" />
    </div>
  )
}

export default function CategoriasPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <Suspense fallback={<CategoriasSkeleton />}>
        <CategoriasBody />
      </Suspense>
    </div>
  )
}
