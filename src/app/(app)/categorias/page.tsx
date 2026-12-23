import { Suspense } from "react"

import { CategoryManager } from "@/components/category-manager"
import { CategoriasSkeleton } from "@/components/page-skeletons"
import { getCategoriesPageData } from "@/server/page-data"
import { requireSettings } from "@/server/session"

async function CategoriasBody() {
  const { user } = await requireSettings()
  const { categories, movementCounts } = await getCategoriesPageData(user.id)

  return <CategoryManager categories={categories} movementCounts={movementCounts} />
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
