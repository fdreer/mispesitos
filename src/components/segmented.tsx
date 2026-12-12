"use client"

import { useId } from "react"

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
        "relative border border-foreground/[0.06] bg-foreground/[0.04] p-1",
        wrap ? "inline-flex w-full flex-wrap gap-1 rounded-2xl" : "grid w-full rounded-full",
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
          className="pointer-events-none absolute inset-y-1 left-1 rounded-full bg-card shadow-xs transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none dark:bg-foreground/[0.12]"
          style={{
            width: `calc((100% - 0.5rem) / ${options.length})`,
            transform: `translateX(${activeIndex * 100}%)`,
          }}
        />
      )}
      {options.map((o) => (
        <label
          key={o.value}
          className={cn("relative z-10 cursor-pointer", wrap ? "flex-auto" : "min-w-0")}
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
              "flex items-center justify-center rounded-full px-2 text-center font-medium whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
              size === "sm" ? "h-7 px-2 text-xs sm:px-2.5 sm:text-sm" : "h-9 px-3 text-sm",
              "peer-checked:text-paper",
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
