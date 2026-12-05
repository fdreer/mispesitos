"use client"

import { useEffect } from "react"

import { applyThemeToDocument, useTheme } from "@/lib/theme"

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useTheme()

  useEffect(() => {
    applyThemeToDocument(theme)
  }, [theme])

  useEffect(() => {
    if (theme !== "system" || typeof window.matchMedia !== "function") return
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const onChange = () => applyThemeToDocument("system")
    media.addEventListener("change", onChange)
    return () => media.removeEventListener("change", onChange)
  }, [theme])

  return <>{children}</>
}
