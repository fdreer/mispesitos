"use client"

import Link from "next/link"

import { LinkPending } from "@/components/link-pending"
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
    query.sort === defaultSortForKind(kind) && query.dir === naturalDir(query.sort)

  return (
    <nav
      aria-label="Tipo de movimiento"
      className={cn(
        "grid w-full grid-cols-3 rounded-full border border-foreground/[0.06] bg-foreground/[0.04] p-1 md:max-w-md",
        className,
      )}
    >
      {TABS.map((tab) => {
        const active = kind === tab.value
        const sanitized = sanitizeQueryForKind(query, tab.value, categories)
        const targetDefaultSort = defaultSortForKind(tab.value)
        const targetSort = usingCurrentDefaultSort ? targetDefaultSort : sanitized.sort
        const targetDir = usingCurrentDefaultSort
          ? naturalDir(targetDefaultSort)
          : sanitized.dir

        const href = buildMovementHref(
          MOVEMENTS_PATH,
          sanitized,
          { page: 1, sort: targetSort, dir: targetDir },
          targetDefaultSort,
          tab.value === "all" ? undefined : { tipo: tab.value },
        )

        return (
          <Link
            key={tab.value}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-9 items-center justify-center rounded-full px-3 text-sm transition-all",
              active
                ? "bg-card font-medium text-paper shadow-xs dark:bg-foreground/[0.12]"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <LinkPending>{tab.label}</LinkPending>
          </Link>
        )
      })}
    </nav>
  )
}
