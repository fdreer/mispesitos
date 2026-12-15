"use client"

import { useId } from "react"

import {
  SEGMENTED_INDICATOR_CLASS,
  SEGMENTED_INDICATOR_SLIDE_CLASS,
  SEGMENTED_ITEM_BASE_CLASS,
  SEGMENTED_ITEM_SIZE_CLASS,
  SEGMENTED_TRACK_CLASS,
  SEGMENTED_TRACK_SIZE_CLASS,
} from "@/components/segmented-styles"
import { cn } from "@/lib/utils"

export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  name,
  className,
  size = "default",
  wrap = false,
}: {
  label: string
  value: T
  onChange: (next: T) => void
  options: readonly { value: T; label: React.ReactNode; ariaLabel?: string }[]
  name?: string
  className?: string
  size?: "default" | "sm"
  wrap?: boolean
}) {
  const groupName = useId()
  const activeIndex = options.findIndex((o) => o.value === value)

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        SEGMENTED_TRACK_CLASS,
        wrap
          ? "inline-flex w-full flex-wrap gap-1 rounded-2xl"
          : cn("grid w-full rounded-full", SEGMENTED_TRACK_SIZE_CLASS[size]),
        className,
      )}
      style={
        wrap
          ? undefined
          : { gridTemplateColumns: `repeat(${Math.max(options.length, 1)}, minmax(0, 1fr))` }
      }
    >
      {!wrap && activeIndex >= 0 && (
        <div
          aria-hidden="true"
          data-testid="segmented-indicator"
          data-active-index={activeIndex}
          className={cn(
            SEGMENTED_INDICATOR_CLASS,
            SEGMENTED_INDICATOR_SLIDE_CLASS,
            "left-1",
          )}
          style={{
            width: `calc((100% - 0.5rem) / ${options.length})`,
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />
      )}
      {options.map((o) => (
        <label
          key={o.value}
          className={cn("relative z-10 cursor-pointer", wrap ? "flex-auto" : "h-full min-w-0")}
        >
          <input
            type="radio"
            name={name ?? groupName}
            value={o.value}
            checked={value === o.value}
            onChange={() => onChange(o.value)}
            aria-label={o.ariaLabel}
            className="peer sr-only"
          />
          <span
            className={cn(
              SEGMENTED_ITEM_BASE_CLASS,
              "w-full text-center text-muted-foreground hover:text-foreground",
              wrap ? (size === "sm" ? "h-7 px-2.5 text-xs" : "h-9 px-3 text-sm") : SEGMENTED_ITEM_SIZE_CLASS[size],
              "peer-checked:font-medium peer-checked:text-paper",
              wrap && "peer-checked:bg-card peer-checked:shadow-xs dark:peer-checked:bg-foreground/[0.12]",
              "peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50",
            )}
          >
            {o.label}
          </span>
        </label>
      ))}
    </div>
  )
}
