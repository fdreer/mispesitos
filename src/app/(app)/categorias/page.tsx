import { Suspense } from "react"

import { CategoryManager } from "@/components/category-manager"
import { countMovementsByCategory, listCategories } from "@/server/queries"
import { requireSettings } from "@/server/session"

async function CategoriasBody() {
  const { user } = await requireSettings()
  const [categories, counts] = await Promise.all([
    listCategories(user.id, undefined, true),
    countMovementsByCategory(user.id),
  ])

  return <CategoryManager categories={categories} movementCounts={Object.fromEntries(counts)} />
}

function CategoriasSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <div className="h-9 animate-pulse rounded-lg bg-foreground/[0.03]" />
      <div className="h-[420px] animate-pulse rounded-xl bg-foreground/[0.03]" />
    </div>
  )
}

export default function CategoriasPage() {
  return (
    <div className="max-w-3xl">
      <Suspense fallback={<CategoriasSkeleton />}>
        <CategoriasBody />
      </Suspense>
    </div>
  )
}
