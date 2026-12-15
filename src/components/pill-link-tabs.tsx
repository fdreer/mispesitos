"use client"

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react"
import Link from "next/link"

import { LinkPending } from "@/components/link-pending"
import {
  SEGMENTED_INDICATOR_CLASS,
  SEGMENTED_INDICATOR_SLIDE_CLASS,
  SEGMENTED_ITEM_BASE_CLASS,
  SEGMENTED_ITEM_SIZE_CLASS,
  SEGMENTED_TRACK_CLASS,
  SEGMENTED_TRACK_SIZE_CLASS,
} from "@/components/segmented-styles"
import { cn } from "@/lib/utils"

export type PillLinkTabItem<T extends string = string> = {
  value: T
  href: string
  label: ReactNode
}

type Props<T extends string> = {
  label?: string
  as?: "nav" | "div"
  value: T
  items: readonly PillLinkTabItem<T>[]
  size?: "default" | "sm"
  layout?: "equal" | "auto"
  indicatorTestId?: string
  className?: string
}

type IndicatorRect = {
  left: number
  width: number
  animate: boolean
}

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect

/**
 * Navegación con estilo pill y fondo deslizante (mismo look & feel que `MovementKindTabs`).
 * - `layout="equal"`: columnas iguales con `translateX`, sin medición DOM.
 * - `layout="auto"`: ancho natural por opción (con scroll horizontal si no entra) midiendo
 *   `offsetLeft`/`offsetWidth` del tab activo.
 */
export function PillLinkTabs<T extends string>({
  label,
  as = "nav",
  value,
  items,
  size = "default",
  layout = "auto",
  indicatorTestId = "pill-tabs-indicator",
  className,
}: Props<T>) {
  const [optimistic, setOptimistic] = useState<{ from: T; to: T } | null>(null)
  const displayValue = optimistic && optimistic.from === value ? optimistic.to : value

  const containerRef = useRef<HTMLDivElement | null>(null)
  const itemRefs = useRef<Map<T, HTMLAnchorElement>>(new Map())
  const hasMeasuredRef = useRef(false)
  const [rect, setRect] = useState<IndicatorRect | null>(null)

  const activeIndex = Math.max(
    items.findIndex((item) => item.value === displayValue),
    0,
  )

  const measure = useCallback(
    (animate: boolean) => {
      if (layout !== "auto") return
      const activeEl = itemRefs.current.get(displayValue)
      if (!activeEl) {
        setRect(null)
        return
      }
      const width = activeEl.offsetWidth
      if (width === 0) return
      const left = activeEl.offsetLeft
      setRect({ left, width, animate })
      hasMeasuredRef.current = true
    },
    [displayValue, layout],
  )

  useIsomorphicLayoutEffect(() => {
    measure(hasMeasuredRef.current)
  }, [measure, items])

  useEffect(() => {
    if (layout !== "auto") return
    const container = containerRef.current
    if (!container || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => measure(false))
    observer.observe(container)
    return () => observer.disconnect()
  }, [layout, measure])

  function handleClick(e: MouseEvent<HTMLAnchorElement>, target: T) {
    if (
      target === displayValue ||
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return
    }
    setOptimistic({ from: value, to: target })
  }

  const Tag = as
  const indicatorReady = layout === "equal" || rect !== null

  return (
    <Tag
      ref={containerRef as React.Ref<never>}
      aria-label={label}
      className={cn(
        SEGMENTED_TRACK_CLASS,
        SEGMENTED_TRACK_SIZE_CLASS[size],
        layout === "equal"
          ? "grid w-full rounded-full"
          : "inline-flex max-w-full flex-nowrap items-center overflow-x-auto rounded-full [scrollbar-width:none]",
        className,
      )}
      style={
        layout === "equal"
          ? { gridTemplateColumns: `repeat(${Math.max(items.length, 1)}, minmax(0, 1fr))` }
          : undefined
      }
    >
      {layout === "equal" && items.length > 0 && (
        <div
          aria-hidden="true"
          data-testid={indicatorTestId}
          data-active-index={activeIndex}
          className={cn(
            SEGMENTED_INDICATOR_CLASS,
            SEGMENTED_INDICATOR_SLIDE_CLASS,
            "left-1",
          )}
          style={{
            width: `calc((100% - 0.5rem) / ${items.length})`,
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />
      )}

      {layout === "auto" && rect !== null && (
        <div
          aria-hidden="true"
          data-testid={indicatorTestId}
          className={cn(
            SEGMENTED_INDICATOR_CLASS,
            "left-0",
            rect.animate &&
              "transition-[transform,width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
          )}
          style={{
            width: `${rect.width}px`,
            transform: `translateX(${rect.left}px)`,
          }}
        />
      )}

      {items.map((item) => {
        const active = displayValue === item.value
        return (
          <Link
            key={item.value}
            ref={(el) => {
              if (el) itemRefs.current.set(item.value, el)
              else itemRefs.current.delete(item.value)
            }}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={(e) => handleClick(e, item.value)}
            className={cn(
              SEGMENTED_ITEM_BASE_CLASS,
              "shrink-0",
              SEGMENTED_ITEM_SIZE_CLASS[size],
              active
                ? "font-medium text-paper"
                : "text-muted-foreground hover:text-foreground",
              !indicatorReady && active && "bg-card shadow-xs dark:bg-foreground/[0.12]",
            )}
          >
            <LinkPending className="inline-flex items-center gap-1.5">{item.label}</LinkPending>
          </Link>
        )
      })}
    </Tag>
  )
}
