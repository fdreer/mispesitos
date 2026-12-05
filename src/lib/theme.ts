"use client"

import { useSyncExternalStore } from "react"

export type Theme = "light" | "dark" | "system"
export type ResolvedTheme = "light" | "dark"

export const THEME_STORAGE_KEY = "mispesitos:theme"
const THEME_EVENT = "mispesitos:theme-change"

export const THEME_COLORS: Record<ResolvedTheme, string> = {
  light: "#f8f9fa",
  dark: "#08090a",
}

/**
 * Script inline que se ejecuta antes de la hidratación para evitar destellos
 * de tema incorrecto (FOUC) al recargar la página.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var k="${THEME_STORAGE_KEY}";var s=localStorage.getItem(k);var t=(s==="light"||s==="dark"||s==="system")?s:"dark";var r=t==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):t;var d=document.documentElement;d.classList.toggle("dark",r==="dark");d.style.colorScheme=r;}catch(e){document.documentElement.classList.add("dark");}})();`

function isValidTheme(value: string | null): value is Theme {
  return value === "light" || value === "dark" || value === "system"
}

export function getStoredTheme(): Theme {
  if (typeof window === "undefined") return "dark"
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isValidTheme(stored) ? stored : "dark"
  } catch {
    return "dark"
  }
}

export function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return "dark"
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export function resolveTheme(theme: Theme): ResolvedTheme {
  return theme === "system" ? getSystemTheme() : theme
}

export function applyThemeToDocument(theme: Theme): ResolvedTheme {
  const resolved = resolveTheme(theme)
  if (typeof document === "undefined") return resolved

  const root = document.documentElement
  root.classList.toggle("dark", resolved === "dark")
  root.style.colorScheme = resolved

  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute("content", THEME_COLORS[resolved])
  }

  return resolved
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback)
  window.addEventListener(THEME_EVENT, callback)
  const media =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null
  media?.addEventListener("change", callback)
  return () => {
    window.removeEventListener("storage", callback)
    window.removeEventListener(THEME_EVENT, callback)
    media?.removeEventListener("change", callback)
  }
}

function getServerTheme(): Theme {
  return "dark"
}

function getServerResolvedTheme(): ResolvedTheme {
  return "dark"
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getStoredTheme, getServerTheme)
}

export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(
    subscribe,
    () => resolveTheme(getStoredTheme()),
    getServerResolvedTheme,
  )
}

export function setTheme(next: Theme) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next)
  } catch {
    // Ignorar errores de acceso al storage
  }
  applyThemeToDocument(next)
  window.dispatchEvent(new Event(THEME_EVENT))
}

export function toggleTheme() {
  const current = resolveTheme(getStoredTheme())
  setTheme(current === "dark" ? "light" : "dark")
}
