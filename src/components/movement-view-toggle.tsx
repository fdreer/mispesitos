"use client"

import { PillLinkTabs } from "@/components/pill-link-tabs"
import { naturalDir } from "@/lib/movement-list-view"
import {
  buildMovementHref,
  defaultSortForKind,
  type MovementKindFilter,
  type MovementQuery,
  type MovementViewMode,
} from "@/lib/movement-query"
import { MOVEMENTS_PATH } from "@/lib/movement-routes"
import { cn } from "@/lib/utils"

const VIEWS: readonly { value: MovementViewMode; label: string }[] = [
  { value: "movements", label: "Movimientos" },
  { value: "installments", label: "Cuotas" },
]

type Props = {
  kind: MovementKindFilter
  query: MovementQuery
  className?: string
}

/**
 * Toggle de vista estilo pill (`Movimientos | Cuotas`). Preserva `tipo` y los
 * filtros activos, resetea `page=1` y adapta el orden cuando se está usando el
 * default de la vista actual.
 */
export function MovementViewToggle({ kind, query, className }: Props) {
  const extraParams = kind === "all" ? undefined : { tipo: kind }
  const usingCurrentDefaultSort =
    query.sort === defaultSortForKind(kind, query.view) && query.dir === naturalDir(query.sort)

  return (
    <PillLinkTabs
      label="Vista de movimientos"
      value={query.view}
      size="sm"
      layout="auto"
      indicatorTestId="movement-view-indicator"
      className={cn("h-11 lg:h-9", className)}
      items={VIEWS.map((tab) => {
        const targetDefaultSort = defaultSortForKind(kind, tab.value)
        const targetSort = usingCurrentDefaultSort ? targetDefaultSort : query.sort
        const targetDir = usingCurrentDefaultSort
          ? naturalDir(targetDefaultSort)
          : query.dir

        return {
          value: tab.value,
          label: tab.label,
          href: buildMovementHref(
            MOVEMENTS_PATH,
            query,
            { view: tab.value, page: 1, sort: targetSort, dir: targetDir },
            targetDefaultSort,
            extraParams,
          ),
        }
      })}
    />
  )
}
