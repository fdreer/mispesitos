"use client"

import { PillLinkTabs } from "@/components/pill-link-tabs"
import { naturalDir } from "@/lib/movement-list-view"
import {
  buildMovementHref,
  defaultSortForKind,
  sanitizeQueryForKind,
  type MovementKindFilter,
  type MovementQuery,
} from "@/lib/movement-query"
import { MOVEMENTS_PATH } from "@/lib/movement-routes"
import { cn } from "@/lib/utils"

const TABS: readonly { value: MovementKindFilter; label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "expense", label: "Gastos" },
  { value: "income", label: "Ingresos" },
]

type Props = {
  kind: MovementKindFilter
  query: MovementQuery
  categories: readonly { id: string; kind: string }[]
  className?: string
}

/**
 * Control segmentado estilo pill (`Todos | Gastos | Ingresos`). Navega a
 * `/movimientos` actualizando `tipo`, reseteando `page` a 1 y limpiando filtros
 * incompatibles con el tipo destino.
 */
export function MovementKindTabs({ kind, query, categories, className }: Props) {
  const usingCurrentDefaultSort =
    query.sort === defaultSortForKind(kind, query.view) && query.dir === naturalDir(query.sort)

  return (
    <PillLinkTabs
      label="Tipo de movimiento"
      value={kind}
      size="sm"
      layout="equal"
      indicatorTestId="movement-kind-indicator"
      className={cn("h-11 md:max-w-sm lg:h-9", className)}
      items={TABS.map((tab) => {
        const sanitized = sanitizeQueryForKind(query, tab.value, categories)
        const targetDefaultSort = defaultSortForKind(tab.value, sanitized.view)
        const targetSort = usingCurrentDefaultSort ? targetDefaultSort : sanitized.sort
        const targetDir = usingCurrentDefaultSort
          ? naturalDir(targetDefaultSort)
          : sanitized.dir

        return {
          value: tab.value,
          label: tab.label,
          href: buildMovementHref(
            MOVEMENTS_PATH,
            sanitized,
            { page: 1, sort: targetSort, dir: targetDir },
            targetDefaultSort,
            tab.value === "all" ? undefined : { tipo: tab.value },
          ),
        }
      })}
    />
  )
}
