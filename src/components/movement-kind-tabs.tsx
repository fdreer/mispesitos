"use client"

import { useState, type MouseEvent } from "react"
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
  const [optimistic, setOptimistic] = useState<{
    from: MovementKindFilter
    to: MovementKindFilter
  } | null>(null)

  const displayKind = optimistic && optimistic.from === kind ? optimistic.to : kind

  const usingCurrentDefaultSort =
    query.sort === defaultSortForKind(kind) && query.dir === naturalDir(query.sort)

  const activeIndex = Math.max(
    TABS.findIndex((tab) => tab.value === displayKind),
    0,
  )

  function handleTabClick(e: MouseEvent<HTMLAnchorElement>, target: MovementKindFilter) {
    if (
      target === displayKind ||
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return
    }
    setOptimistic({ from: kind, to: target })
  }

  return (
    <nav
      aria-label="Tipo de movimiento"
      className={cn(
        "relative grid w-full grid-cols-3 rounded-full border border-foreground/[0.06] bg-foreground/[0.04] p-1 md:max-w-md",
        className,
      )}
    >
      <div
        aria-hidden="true"
        data-testid="movement-kind-indicator"
        data-active-index={activeIndex}
        className="pointer-events-none absolute inset-y-1 left-1 w-[calc((100%-0.5rem)/3)] rounded-full bg-card shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none dark:bg-foreground/[0.12]"
        style={{
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />
      {TABS.map((tab) => {
        const active = displayKind === tab.value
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
            onClick={(e) => handleTabClick(e, tab.value)}
            className={cn(
              "relative z-10 flex h-9 items-center justify-center rounded-full px-3 text-sm transition-colors",
              active
                ? "font-medium text-paper"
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
