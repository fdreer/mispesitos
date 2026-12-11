"use client"

import { useCallback, useSyncExternalStore } from "react"

const getServerSnapshot = () => null

/**
 * Evalúa una media query en el cliente sin provocar mismatch de hidratación.
 * Devuelve `null` en SSR y cuando `matchMedia` no está disponible (p. ej. jsdom),
 * para que los fallbacks CSS (`hidden lg:block` / `lg:hidden`) decidan.
 */
export function useMediaQuery(query: string): boolean | null {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return () => {}
      }
      const mql = window.matchMedia(query)
      mql.addEventListener("change", onChange)
      return () => mql.removeEventListener("change", onChange)
    },
    [query],
  )

  const getSnapshot = useCallback(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return null
    }
    return window.matchMedia(query).matches
  }, [query])

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
