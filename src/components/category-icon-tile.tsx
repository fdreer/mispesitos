import { Receipt, TrendingUp } from "lucide-react"

import { hueColor, hueTint } from "@/lib/category-color"
import { categoryIcon, CategoryIcon } from "@/lib/category-icons"
import { cn } from "@/lib/utils"

type Props = {
  icon?: string | null
  hue?: number
  kind: "income" | "expense"
  className?: string
}

/**
 * Contenedor redondeado con el icono de la categoría y fondo suave teñido con
 * su tono. Si la categoría no tiene icono configurado, usa un fallback acorde
 * al tipo de movimiento.
 */
export function CategoryIconTile({ icon, hue, kind, className }: Props) {
  const hasCategoryIcon = categoryIcon(icon) !== null

  return (
    <span
      aria-hidden
      style={
        hue !== undefined
          ? { color: hueColor(hue), backgroundColor: hueTint(hue) }
          : undefined
      }
      className={cn(
        "flex size-10 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5",
        hue === undefined &&
          (kind === "income"
            ? "bg-pulse-green/15 text-pulse-green"
            : "bg-foreground/[0.06] text-muted-foreground"),
        className,
      )}
    >
      {hasCategoryIcon ? (
        <CategoryIcon icon={icon} />
      ) : kind === "income" ? (
        <TrendingUp />
      ) : (
        <Receipt />
      )}
    </span>
  )
}
