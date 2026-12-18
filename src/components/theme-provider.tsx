"use client"

import { useEffect } from "react"

import { installSoundUnlock } from "@/lib/click-sound"
import { applyThemeToDocument, useTheme } from "@/lib/theme"

export function ThemeSync() {
  const theme = useTheme()

  useEffect(() => {
    installSoundUnlock()
  }, [])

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

  return null
}
