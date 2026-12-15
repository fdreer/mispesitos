"use client"

import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { Check, ChevronDown, Search, X } from "lucide-react"

import { CategoryBadge } from "@/components/category-badge"
import { Input } from "@/components/ui/input"
import { useSheetSwipeDismiss } from "@/hooks/use-sheet-swipe-dismiss"
import { isCoarsePointer, isNarrowViewport, useVisualViewport } from "@/hooks/use-visual-viewport"
import { categoryHue, hueColor, hueTint } from "@/lib/category-color"
import { categoryIcon } from "@/lib/category-icons"
import {
  categoryLabels,
  flattenSelectorGroups,
  selectorGroups,
  type TreeCategory,
} from "@/lib/category-tree"
import { cn } from "@/lib/utils"

type PickerCategory = TreeCategory & { icon: string | null }

const lastKey = (kind: "income" | "expense") => `mis-pesitos:ultima-categoria:${kind}`

/** Alto de la lista: el cómodo, y el mínimo antes de preferir scrollear. */
const LIST_MAX = 240
const LIST_MIN = 140
/** Lo que ocupa el panel además de la lista: el buscador y los márgenes. */
const PANEL_CHROME = 60
const PANEL_GAP = 6
/** Con este lugar abajo no se considera abrir hacia arriba. */
const PANEL_COMFORT = LIST_MAX + PANEL_CHROME
/** Margen contra los bordes de la ventana cuando el panel desborda el modal. */
const VIEWPORT_MARGIN = 8
/** Ancho mínimo del panel: la columna de Categoría es angosta. */
const PANEL_MIN_WIDTH = 288

type Placement = {
  up: boolean
  listMax: number
  /** Sólo dentro de un diálogo: la posición relativa a su contenedor. */
  style?: CSSProperties
}

function placementEqual(a: Placement, b: Placement): boolean {
  if (a.up !== b.up || a.listMax !== b.listMax) return false
  if (a.style === b.style) return true
  if (!a.style || !b.style) return false
  return (
    a.style.left === b.style.left &&
    a.style.width === b.style.width &&
    a.style.top === b.style.top &&
    a.style.bottom === b.style.bottom
  )
}

/**
 * Lo visible alrededor del selector: el primer ancestro que scrollea (el
 * cuerpo del modal), o la ventana si no hay ninguno.
 */
function visibleBox(el: HTMLElement): { top: number; bottom: number } {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node)
    if (overflowY === "auto" || overflowY === "scroll") {
      const r = node.getBoundingClientRect()
      return { top: r.top, bottom: r.bottom }
    }
  }
  return { top: 0, bottom: window.visualViewport?.height ?? window.innerHeight }
}

/**
 * "Recuerda la última usada" (§2.3 del plan v2). En el navegador y no en la
 * base: es una comodidad de este dispositivo, no un dato de la persona, y no
 * vale una columna ni una escritura más por cada movimiento.
 *
 * Todo envuelto en try/catch: en una ventana privada, o con el almacenamiento
 * bloqueado, `localStorage` tira al leerlo. Sin recordar, el formulario
 * arranca en la primera opción, que es lo que hacía antes.
 */
export function readLastCategory(kind: "income" | "expense"): string | null {
  try {
    return window.localStorage.getItem(lastKey(kind))
  } catch {
    return null
  }
}

export function rememberCategory(kind: "income" | "expense", id: string): void {
  try {
    window.localStorage.setItem(lastKey(kind), id)
  } catch {
    // Sin almacenamiento no hay nada que recordar; no es un error para nadie.
  }
}

/**
 * La categoría con la que arranca el formulario de alta: la última usada si
 * todavía se puede elegir (puede haberse archivado, o haber recibido
 * subcategorías y dejado de ser hoja), si no la primera opción.
 */
export function initialCategoryId(
  categories: PickerCategory[],
  last: string | null,
): string {
  const options = flattenSelectorGroups(selectorGroups(categories))
  if (last && options.some((c) => c.id === last)) return last
  return options[0]?.id ?? ""
}

/**
 * El selector de categoría del formulario de movimientos (§2.3 del plan v2):
 * un combobox con búsqueda, agrupado por padre, donde los padres con hijas son
 * encabezados y no opciones (decisión 7.4: un movimiento va siempre a una
 * hoja).
 *
 * El panel vive EN EL ÁRBOL del formulario, debajo del botón, y no en un
 * Popover. El formulario vive adentro de un Dialog de Radix, que bloquea el
 * scroll de todo lo que esté fuera de su contenido: un Popover se portea al
 * `body`, o sea afuera, y su lista no se podía scrollear con la rueda. Flota
 * (`absolute`) sobre los campos de abajo en vez de empujarlos: abrirlo no
 * estira el modal ni corre el resto del formulario. Además, React propaga
 * los eventos a través de los portales (ver `movement-list.tsx`): con el panel
 * adentro del árbol del formulario no hay nada nuevo que cuide la fila de la
 * tabla de la que cuelga el diálogo de edición.
 *
 * Accesibilidad: el patrón combobox de ARIA 1.2. El campo de búsqueda es el
 * `combobox`, la lista es un `listbox` con `group`s, y la opción activa se
 * anuncia con `aria-activedescendant`: el foco se queda en el campo mientras
 * las flechas recorren la lista.
 */
export function CategoryPicker({
  id,
  name,
  categories,
  value,
  onChange,
  invalid,
  label = "Categoría",
}: {
  id: string
  name: string
  categories: PickerCategory[]
  value: string
  onChange: (id: string) => void
  invalid?: boolean
  /**
   * El nombre del campo, para armar el `aria-label` del botón CON el valor
   * adentro. Mismo hallazgo que `DateField` en movement-form.tsx: un
   * `<label htmlFor>` que apunta al botón le gana al contenido en el nombre
   * accesible, y el lector de pantalla decía "Categoría" sin decir cuál.
   */
  label?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const [mobileSheet, setMobileSheet] = useState(false)
  const [shouldAutoFocus, setShouldAutoFocus] = useState(false)
  const listId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  // Dónde abre el panel y cuánto alto le queda a la lista: se mide al abrir.
  const [placement, setPlacement] = useState<Placement>({ up: false, listMax: LIST_MAX })
  // Dentro de un diálogo, el panel se cuelga de su contenedor y no del cuerpo
  // que scrollea: así puede asomar por debajo del modal en vez de quedar
  // recortado por él. Sigue siendo un descendiente del diálogo en el DOM, así
  // que el bloqueo de scroll de Radix deja usar la rueda sobre la lista.
  const [host, setHost] = useState<HTMLElement | null>(null)
  const vv = useVisualViewport(open && mobileSheet)

  const swipeRef = useSheetSwipeDismiss({
    enabled: open && mobileSheet,
    onDismiss: () => {
      setOpen(false)
      triggerRef.current?.focus()
    },
  })

  const setMobilePanelRef = useCallback(
    (node: HTMLDivElement | null) => {
      panelRef.current = node
      swipeRef(node)
    },
    [swipeRef],
  )

  const labels = useMemo(() => categoryLabels(categories), [categories])
  // `keepId`: editando, la categoría del movimiento puede estar archivada y
  // tiene que seguir apareciendo, o guardar lo movería de categoría.
  const groups = useMemo(
    () => (open ? selectorGroups(categories, { keepId: value, query }) : []),
    [open, categories, value, query],
  )
  const options = useMemo(
    () => (open ? flattenSelectorGroups(groups) : []),
    [open, groups],
  )
  const optionIndexById = useMemo(
    () => new Map(options.map((c, i) => [c.id, i])),
    [options],
  )
  const selected = labels.get(value)

  function openPanel() {
    setHost(triggerRef.current?.closest<HTMLElement>('[data-slot="dialog-content"]') ?? null)
    const narrow = isNarrowViewport()
    setMobileSheet(narrow)
    // En pantallas táctiles o angostas no abrimos el teclado automáticamente al
    // tocar el selector: la persona primero quiere ver y elegir la categoría.
    setShouldAutoFocus(!narrow && !isCoarsePointer())
    setQuery("")
    // Arranca parado en la elegida, para que Enter sin moverse no la cambie.
    const all = flattenSelectorGroups(selectorGroups(categories, { keepId: value }))
    setActive(Math.max(0, all.findIndex((c) => c.id === value)))
    setOpen(true)
  }

  function close() {
    setOpen(false)
    triggerRef.current?.focus()
  }

  function choose(categoryId: string) {
    onChange(categoryId)
    close()
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActive((i) => Math.min(i + 1, options.length - 1))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (event.key === "Enter") {
      // Sin esto, Enter en el buscador mandaba el formulario entero.
      event.preventDefault()
      const option = options[active]
      if (option) choose(option.id)
    } else if (event.key === "Escape") {
      close()
    }
  }

  useEffect(() => {
    if (!open) return
    function handleDocumentKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return
      // Intercepta Escape antes que Radix Dialog para cerrar sólo el selector
      // de categorías sin descartar el formulario entero.
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    }
    window.addEventListener("keydown", handleDocumentKeyDown, true)
    return () => window.removeEventListener("keydown", handleDocumentKeyDown, true)
  }, [open])

  const optionId = (categoryId: string) => `${listId}-${categoryId}`
  const activeOption = options[active]

  // La opción activa siempre a la vista: al abrir (la elegida puede estar
  // abajo de todo, fuera de los 256px del panel) y al recorrer con las
  // flechas. `?.` porque jsdom no implementa scrollIntoView.
  const activeId = open && activeOption ? optionId(activeOption.id) : null
  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView?.({ block: "nearest" })
  }, [activeId])

  /*
   * Al abrir (y mientras esté abierto, si algo scrollea o cambia el tamaño):
   * hacia abajo, o hacia arriba si abajo no entra y arriba hay más lugar, con
   * la lista achicada para entrar. Abrirlo no corre nada.
   *
   * Dentro de un diálogo el límite es la ventana: el panel puede pasarse del
   * borde del modal. Fuera de uno, el límite es lo visible del primer
   * ancestro que scrollea; ahí hacia arriba sólo si entra entero (lo que
   * asoma por encima de un área que scrollea queda cortado sin forma de
   * llegar), y si ni achicado entra el área scrollea lo justo.
   */
  useLayoutEffect(() => {
    if (!open || mobileSheet) return
    function measure() {
      const el = triggerRef.current
      if (!el) return
      const trigger = el.getBoundingClientRect()
      const vh = window.visualViewport?.height ?? window.innerHeight
      const vw = window.visualViewport?.width ?? window.innerWidth
      const box = host
        ? { top: VIEWPORT_MARGIN, bottom: vh - VIEWPORT_MARGIN }
        : visibleBox(el)
      const below = box.bottom - trigger.bottom - PANEL_GAP
      const above = trigger.top - box.top - PANEL_GAP
      const up =
        below < PANEL_COMFORT && above > below && (host !== null || above - PANEL_CHROME >= LIST_MIN)
      const room = (up ? above : below) - PANEL_CHROME
      const listMax = Math.max(LIST_MIN, Math.min(LIST_MAX, room))
      if (!host) {
        const next: Placement = { up, listMax }
        setPlacement((prev) => (placementEqual(prev, next) ? prev : next))
        return
      }
      const frame = host.getBoundingClientRect()
      const maxWidth = Math.max(0, vw - VIEWPORT_MARGIN * 2)
      const width = Math.min(Math.max(trigger.width, PANEL_MIN_WIDTH), maxWidth)
      const minLeft = VIEWPORT_MARGIN - frame.left
      const maxLeft = vw - VIEWPORT_MARGIN - width - frame.left
      const left = Math.max(minLeft, Math.min(trigger.left - frame.left, maxLeft))
      const next: Placement = {
        up,
        listMax,
        style: {
          left,
          width,
          ...(up
            ? { bottom: frame.bottom - trigger.top + PANEL_GAP }
            : { top: trigger.bottom - frame.top + PANEL_GAP }),
        },
      }
      setPlacement((prev) => (placementEqual(prev, next) ? prev : next))
    }
    measure()
    if (!host) return
    let rafId: number | null = null
    const scheduleMeasure = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        measure()
      })
    }
    // Captura: el scroll del cuerpo del modal no burbujea hasta `window`.
    window.addEventListener("scroll", scheduleMeasure, true)
    window.addEventListener("resize", scheduleMeasure)
    const visualVp = window.visualViewport
    visualVp?.addEventListener("resize", scheduleMeasure)
    visualVp?.addEventListener("scroll", scheduleMeasure)
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      window.removeEventListener("scroll", scheduleMeasure, true)
      window.removeEventListener("resize", scheduleMeasure)
      visualVp?.removeEventListener("resize", scheduleMeasure)
      visualVp?.removeEventListener("scroll", scheduleMeasure)
    }
  }, [open, host, mobileSheet])

  useEffect(() => {
    if (open && !host && !mobileSheet) panelRef.current?.scrollIntoView?.({ block: "nearest" })
  }, [open, host, mobileSheet, placement])

  function renderOption(category: PickerCategory, indented: boolean) {
    const index = optionIndexById.get(category.id) ?? -1
    const isSelected = category.id === value
    const Icon = categoryIcon(category.icon)
    const hue = labels.get(category.id)?.hue ?? categoryHue(category.name)
    return (
      <li
        key={category.id}
        id={optionId(category.id)}
        role="option"
        aria-selected={isSelected}
        className={cn(
          "flex cursor-pointer items-center gap-2 rounded-lg text-sm transition-colors",
          mobileSheet ? "min-h-10 px-2.5" : "min-h-8 px-2",
          indented && (mobileSheet ? "pl-5" : "pl-4"),
          (mobileSheet ? isSelected : index === active) && "bg-foreground/[0.07]",
          isSelected ? "font-medium text-paper" : "text-foreground/90",
        )}
        // En escritorio usamos mousedown: con click, el blur del buscador llega
        // antes y cierra el panel. En la hoja móvil no cerramos por blur, así
        // que click evita disparos accidentales al hacer scroll táctil.
        onMouseDown={
          mobileSheet
            ? undefined
            : (e) => {
                e.preventDefault()
                choose(category.id)
              }
        }
        onClick={mobileSheet ? () => choose(category.id) : undefined}
        onMouseMove={mobileSheet ? undefined : () => setActive(index)}
      >
        <span
          aria-hidden
          className="flex size-5 shrink-0 items-center justify-center rounded-md"
          style={{
            color: hueColor(hue),
            backgroundColor: hueTint(hue),
          }}
        >
          {Icon ? (
            <Icon className="size-3" />
          ) : (
            <span className="size-1.5 rounded-full bg-current" />
          )}
        </span>
        <span className="min-w-0 flex-1 truncate">{category.name}</span>
        {isSelected && <Check aria-hidden className="size-3.5 shrink-0 text-paper" />}
      </li>
    )
  }

  function renderGroups() {
    return (
      <>
        {groups.map((group, groupIdx) =>
          group.type === "leaf" ? (
            renderOption(group.category, false)
          ) : (
            <li
              key={group.parent.id}
              role="presentation"
              className={cn(groupIdx > 0 && "mt-1.5 border-t border-foreground/[0.06] pt-1")}
            >
              <ul role="group" aria-labelledby={`${listId}-g-${group.parent.id}`} className="space-y-0.5">
                <li
                  id={`${listId}-g-${group.parent.id}`}
                  role="presentation"
                  className={cn(
                    "text-[11px] font-medium tracking-wide text-muted-foreground/80",
                    mobileSheet ? "px-2.5 pt-1.5 pb-1" : "px-2 pt-1 pb-0.5",
                  )}
                >
                  {group.parent.name}
                </li>
                {group.options.map((c) => renderOption(c, true))}
              </ul>
            </li>
          ),
        )}
        {options.length === 0 && (
          <li role="presentation" className="px-2.5 py-3 text-center text-xs text-muted-foreground">
            Ninguna categoría coincide.
          </li>
        )}
      </>
    )
  }

  const portal = (node: ReactNode) => (host ? createPortal(node, host) : node)
  const mobileSheetHeight = vv ? Math.max(220, vv.height - 12) : undefined

  return (
    <div className="relative">
      {/* Lo que viaja en el FormData: el botón y el buscador son sólo la cara. */}
      <input type="hidden" name={name} value={value} />

      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-label={
          selected
            ? `${label}: ${selected.parentName ? `${selected.parentName} › ` : ""}${selected.name}`
            : `${label}: sin elegir`
        }
        aria-expanded={open}
        // `data-` y no `aria-invalid`: no es un atributo válido en un botón. El
        // error se lee igual, en el párrafo que el formulario pone debajo.
        data-invalid={invalid || undefined}
        onClick={() => (open ? close() : openPanel())}
        className={cn(
          "flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-foreground/[0.08] bg-foreground/[0.025] px-2.5 text-left text-sm outline-none transition-colors",
          "hover:border-foreground/[0.14] hover:bg-foreground/[0.04] aria-expanded:border-foreground/20 aria-expanded:bg-foreground/[0.04]",
          "focus-visible:border-foreground/25 focus-visible:bg-foreground/[0.04]",
          "data-invalid:border-destructive/60",
        )}
      >
        {selected ? (
          <CategoryBadge {...selected} />
        ) : (
          <span className="text-muted-foreground">Elegí una categoría</span>
        )}
        <ChevronDown
          aria-hidden
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform duration-150",
            open && "rotate-180",
          )}
        />
      </button>

      {open &&
        portal(
          mobileSheet ? (
            <>
              <div
                aria-hidden
                onClick={close}
                className={cn(
                  "inset-x-0 bottom-0 z-40 bg-black/55 animate-in fade-in-0 duration-100",
                  host ? "absolute -top-[100dvh]" : "fixed top-0",
                )}
              />
              <div
                ref={setMobilePanelRef}
                data-sheet-root=""
                data-mobile-sheet="true"
                style={
                  mobileSheetHeight
                    ? {
                        height: mobileSheetHeight,
                        maxHeight: mobileSheetHeight,
                        ...(host ? {} : { bottom: vv?.keyboardInset ?? 0 }),
                      }
                    : undefined
                }
                className={cn(
                  "inset-x-0 bottom-0 z-50 flex flex-col rounded-t-2xl border-t border-foreground/[0.08] bg-obsidian shadow-2xl shadow-black/60 animate-in fade-in-0 slide-in-from-bottom-4 duration-150",
                  host ? "absolute" : "fixed",
                  !mobileSheetHeight && "h-[min(78dvh,560px)] max-h-[92dvh]",
                )}
              >
                <div data-sheet-handle="" className="shrink-0 touch-none select-none border-b border-foreground/[0.06] px-4 pt-3 pb-2.5">
                  <div aria-hidden className="mx-auto mb-2.5 h-1 w-9 rounded-full bg-foreground/15" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-medium text-paper">{label}</span>
                    <button
                      type="button"
                      aria-label="Cerrar"
                      onClick={close}
                      className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-paper"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </div>

                <div className="shrink-0 px-3 pt-2.5 pb-1.5">
                  <div className="relative">
                    <Search
                      aria-hidden
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      ref={searchInputRef}
                      role="combobox"
                      aria-label="Buscar categoría"
                      aria-expanded
                      aria-controls={listId}
                      aria-autocomplete="list"
                      aria-activedescendant={activeOption ? optionId(activeOption.id) : undefined}
                      placeholder="Buscar…"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value)
                        setActive(0)
                      }}
                      onKeyDown={onKeyDown}
                      className={cn(
                        "h-10 border-transparent bg-foreground/[0.04] pl-9 focus-visible:border-foreground/15",
                        query && "pr-9",
                      )}
                    />
                    {query && (
                      <button
                        type="button"
                        aria-label="Limpiar búsqueda"
                        onClick={() => {
                          setQuery("")
                          setActive(0)
                          searchInputRef.current?.focus()
                        }}
                        className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-paper"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <ul
                  id={listId}
                  role="listbox"
                  aria-label="Categorías"
                  className={cn(
                    "min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-2 pt-1",
                    vv ? "pb-2" : "pb-[max(0.75rem,env(safe-area-inset-bottom))]",
                  )}
                >
                  {renderGroups()}
                </ul>
              </div>
            </>
          ) : (
            <div
              ref={panelRef}
              data-placement={placement.up ? "top" : "bottom"}
              style={placement.style}
              className={cn(
                "absolute z-50 rounded-xl border border-foreground/[0.08] bg-obsidian p-1.5 shadow-2xl shadow-black/60 animate-in fade-in-0 zoom-in-95 duration-100",
                !placement.style &&
                  (placement.up
                    ? "bottom-full left-0 mb-1.5 w-full min-w-72"
                    : "top-full left-0 mt-1.5 w-full min-w-72"),
              )}
            >
              <div className="relative">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  ref={searchInputRef}
                  autoFocus={shouldAutoFocus}
                  role="combobox"
                  aria-label="Buscar categoría"
                  aria-expanded
                  aria-controls={listId}
                  aria-autocomplete="list"
                  aria-activedescendant={activeOption ? optionId(activeOption.id) : undefined}
                  placeholder="Buscar…"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setActive(0)
                  }}
                  onKeyDown={onKeyDown}
                  // Salir del panel lo cierra, salvo que el foco vaya al propio
                  // botón: ahí es su clic el que lo cierra, y si lo cerrara también
                  // el blur, el clic lo volvería a abrir.
                  onBlur={(e) => {
                    if (e.relatedTarget !== triggerRef.current) setOpen(false)
                  }}
                  className={cn(
                    "h-8 border-transparent bg-foreground/[0.04] pl-8 text-xs focus-visible:border-foreground/15",
                    query && "pr-7",
                  )}
                />
                {query && (
                  <button
                    type="button"
                    aria-label="Limpiar búsqueda"
                    onMouseDown={(e) => {
                      e.preventDefault()
                      setQuery("")
                      setActive(0)
                      searchInputRef.current?.focus()
                    }}
                    className="absolute top-1/2 right-1.5 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-foreground/[0.06] hover:text-paper"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>

              <ul
                id={listId}
                role="listbox"
                aria-label="Categorías"
                style={{ maxHeight: placement.listMax }}
                className="mt-1.5 space-y-0.5 overflow-y-auto overscroll-contain"
              >
                {renderGroups()}
              </ul>
            </div>
          ),
        )}
    </div>
  )
}
