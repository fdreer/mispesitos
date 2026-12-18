"use client"

import type { MouseEvent } from "react"
import { Moon, Sun } from "lucide-react"

import { playSound } from "@/lib/click-sound"
import { setThemeWithTransition, useResolvedTheme, type ResolvedTheme } from "@/lib/theme"
import { cn } from "@/lib/utils"

type Props = {
  className?: string
}

export function ThemeToggle({ className }: Props) {
  const resolvedTheme = useResolvedTheme()

  function handleSelect(next: ResolvedTheme, event: MouseEvent<HTMLButtonElement>) {
    if (next === resolvedTheme) return
    playSound("click")
    setThemeWithTransition(next, {
      x: event.clientX,
      y: event.clientY,
      element: event.currentTarget,
    })
  }

  return (
    <div
      role="group"
      aria-label="Tema"
      className={cn(
        "relative inline-flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-muted/80 p-0.5 backdrop-blur-sm",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0.5 left-0.5 size-6 translate-x-0 rounded-full bg-card shadow-xs ring-1 ring-border/70 transition-transform duration-200 ease-out sm:size-7 dark:translate-x-[26px] dark:bg-graphite dark:ring-smoke/70 sm:dark:translate-x-[30px]"
      />
      <button
        type="button"
        aria-label="Usar modo claro"
        title="Modo claro"
        aria-pressed={resolvedTheme === "light"}
        onClick={(e) => handleSelect("light", e)}
        className="relative z-10 flex size-6 cursor-pointer items-center justify-center rounded-full text-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-7 dark:text-fog dark:hover:text-mist"
      >
        <Sun className="size-3.5 sm:size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label="Usar modo oscuro"
        title="Modo oscuro"
        aria-pressed={resolvedTheme === "dark"}
        onClick={(e) => handleSelect("dark", e)}
        className="relative z-10 flex size-6 cursor-pointer items-center justify-center rounded-full text-fog transition-colors duration-150 hover:text-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-7 dark:text-foreground dark:hover:text-foreground"
      >
        <Moon className="size-3.5 sm:size-4" aria-hidden="true" />
      </button>
    </div>
  )
}
