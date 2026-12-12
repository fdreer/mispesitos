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
        "relative border border-foreground/[0.06] bg-foreground/[0.04] p-1",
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
          data-testid="pill-tabs-indicator"
          data-active-index={activeIndex}
          className="pointer-events-none absolute inset-y-1 left-1 rounded-full bg-card shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none dark:bg-foreground/[0.12]"
          style={{
            width: `calc((100% - 0.5rem) / ${items.length})`,
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />
      )}

      {layout === "auto" && rect !== null && (
        <div
          aria-hidden="true"
          data-testid="pill-tabs-indicator"
          className={cn(
            "pointer-events-none absolute inset-y-1 left-0 rounded-full bg-card shadow-xs will-change-transform motion-reduce:transition-none dark:bg-foreground/[0.12]",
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
              "relative z-10 inline-flex shrink-0 items-center justify-center rounded-full whitespace-nowrap transition-colors",
              size === "sm" ? "h-7 px-3 text-xs" : "h-9 px-3.5 text-sm",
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
