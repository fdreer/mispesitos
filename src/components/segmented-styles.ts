/**
 * Estilos compartidos para los controles segmentados estilo pill
 * (`Segmented`, `PillLinkTabs`, `MovementKindTabs`) para garantizar el mismo
 * tamaño, tipografía, bordes, colores y animación en toda la app.
 */
export const SEGMENTED_TRACK_CLASS =
  "relative border border-foreground/[0.06] bg-foreground/[0.04] p-1"

export const SEGMENTED_INDICATOR_CLASS =
  "pointer-events-none absolute inset-y-1 rounded-full bg-card shadow-xs will-change-transform motion-reduce:transition-none dark:bg-foreground/[0.12]"

export const SEGMENTED_INDICATOR_SLIDE_CLASS =
  "transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"

export const SEGMENTED_TRACK_SIZE_CLASS = {
  default: "h-11",
  sm: "h-9",
} as const

export const SEGMENTED_ITEM_SIZE_CLASS = {
  default: "h-full px-3 text-sm",
  sm: "h-full px-2.5 text-xs",
} as const

export const SEGMENTED_ITEM_BASE_CLASS =
  "relative z-10 inline-flex items-center justify-center rounded-full whitespace-nowrap transition-colors"
