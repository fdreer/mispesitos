"use client"

import { Check, Monitor, Moon, Sun } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { playSound } from "@/lib/click-sound"
import { setTheme, useTheme, type Theme } from "@/lib/theme"
import { cn } from "@/lib/utils"

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Claro", icon: Sun },
  { value: "dark", label: "Oscuro", icon: Moon },
  { value: "system", label: "Sistema", icon: Monitor },
]

type Props = {
  className?: string
}

export function ThemeToggle({ className }: Props) {
  const theme = useTheme()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Cambiar tema"
        title="Cambiar tema"
        className={cn(
          "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-fog transition-colors hover:bg-primary/20 hover:text-acid-lime dark:hover:bg-primary/12 dark:hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        <Sun className="hidden size-4 dark:block" aria-hidden="true" />
        <Moon className="block size-4 dark:hidden" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-36">
        {OPTIONS.map((option) => {
          const Icon = option.icon
          const active = theme === option.value
          return (
            <DropdownMenuItem
              key={option.value}
              onClick={() => {
                if (option.value !== theme) playSound("click")
                setTheme(option.value)
              }}
              className="flex cursor-pointer items-center justify-between gap-2 px-2 py-1.5 text-[13px]"
            >
              <span className="flex items-center gap-2">
                <Icon className="size-3.5 text-fog" aria-hidden="true" />
                <span>{option.label}</span>
              </span>
              {active ? <Check className="size-3.5 text-paper" aria-hidden="true" /> : null}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
