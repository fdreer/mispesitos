"use client"

import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { categoryHue, hueColor, hueTint, paletteHue } from "@/lib/category-color"
import { cn } from "@/lib/utils"
import type { TagSummary } from "@/server/queries"

export function TagBadge({
  name,
  color,
  className,
  children,
}: {
  name: string
  color?: string | null
  className?: string
  children?: ReactNode
}) {
  const hue = paletteHue(color) ?? categoryHue(name)
  return (
    <Badge
      variant="outline"
      className={cn("max-w-44 rounded-full px-2.5", className)}
      style={{
        color: hueColor(hue),
        backgroundColor: hueTint(hue),
        borderColor: "transparent",
      }}
    >
      <span className="truncate">{name}</span>
      {children}
    </Badge>
  )
}

type Props = {
  tags: TagSummary[]
  activeTagIds?: string[]
  onTagClick?: (tagId: string) => void
  className?: string
}

/**
 * Badges sutiles para mostrar las etiquetas debajo de la descripción de un
 * movimiento. Cada etiqueta usa su color guardado (de la paleta compartida).
 * Si recibe `onTagClick`, cada badge funciona como botón que agrega esa
 * etiqueta al filtro activo sin propagar el clic a la fila.
 */
export function TagBadges({ tags, activeTagIds, onTagClick, className }: Props) {
  if (tags.length === 0) return null

  return (
    <div className={cn("flex flex-wrap items-center gap-1 whitespace-normal", className)}>
      {tags.map((t) => {
        const active = activeTagIds?.includes(t.id) ?? false
        const hue = paletteHue(t.color) ?? categoryHue(t.name)
        const style = {
          color: hueColor(hue),
          backgroundColor: hueTint(hue),
          borderColor: active ? hueColor(hue) : "transparent",
        }
        const badgeClass = "h-5 max-w-40 rounded-full px-2 text-[11px] font-medium transition-all"

        if (!onTagClick) {
          return (
            <Badge key={t.id} variant="outline" style={style} className={badgeClass}>
              <span className="truncate">{t.name}</span>
            </Badge>
          )
        }

        return (
          <button
            key={t.id}
            type="button"
            aria-label={`Filtrar por etiqueta ${t.name}`}
            aria-pressed={active}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onTagClick(t.id)
            }}
            className="inline-flex cursor-pointer rounded-full outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Badge variant="outline" style={style} className={badgeClass}>
              <span className="truncate">{t.name}</span>
            </Badge>
          </button>
        )
      })}
    </div>
  )
}
