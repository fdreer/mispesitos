"use client"

import { useSyncExternalStore } from "react"

export type VisualViewportMetrics = {
  height: number
  offsetTop: number
  keyboardInset: number
}

/**
 * Umbral mínimo (px) para distinguir la apertura del teclado virtual de los
 * pequeños cambios de la barra de direcciones en navegadores móviles.
 */
const KEYBOARD_MIN_INSET = 80
const MOBILE_BREAKPOINT = 640

let cachedSnapshot: VisualViewportMetrics | null = null

function readVisualViewport(): VisualViewportMetrics | null {
  if (typeof window === "undefined" || !window.visualViewport) return null
  const vv = window.visualViewport
  if ((vv.scale ?? 1) > 1.05) return null

  const height = Math.round(vv.height)
  const offsetTop = Math.round(vv.offsetTop)
  const keyboardInset = Math.max(0, Math.round(window.innerHeight - (vv.offsetTop + vv.height)))
  if (keyboardInset <= KEYBOARD_MIN_INSET) return null

  if (
    cachedSnapshot &&
    cachedSnapshot.height === height &&
    cachedSnapshot.offsetTop === offsetTop &&
    cachedSnapshot.keyboardInset === keyboardInset
  ) {
    return cachedSnapshot
  }

  cachedSnapshot = { height, offsetTop, keyboardInset }
  return cachedSnapshot
}

function subscribeVisualViewport(callback: () => void): () => void {
  if (typeof window === "undefined" || !window.visualViewport) return () => {}
  const vv = window.visualViewport
  vv.addEventListener("resize", callback)
  vv.addEventListener("scroll", callback)
  window.addEventListener("resize", callback)
  return () => {
    vv.removeEventListener("resize", callback)
    vv.removeEventListener("scroll", callback)
    window.removeEventListener("resize", callback)
  }
}

function noopSubscribe(): () => void {
  return () => {}
}

function nullSnapshot(): VisualViewportMetrics | null {
  return null
}

/**
 * Devuelve las medidas del `visualViewport` únicamente cuando el teclado
 * virtual está abierto sobre un viewport que no achica `window.innerHeight`
 * (iOS Safari y Chrome Android moderno). Cuando no hay teclado abierto o en
 * SSR, devuelve `null` para dejar intacto el layout CSS normal.
 */
export function useVisualViewport(enabled = true): VisualViewportMetrics | null {
  return useSyncExternalStore(
    enabled ? subscribeVisualViewport : noopSubscribe,
    enabled ? readVisualViewport : nullSnapshot,
    nullSnapshot,
  )
}

/**
 * Indica si el dispositivo principal usa puntero grueso (pantalla táctil),
 * para evitar abrir el teclado automáticamente al desplegar selectores.
 */
export function isCoarsePointer(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
  return window.matchMedia("(pointer: coarse)").matches
}

/**
 * Indica si el ancho actual está por debajo del breakpoint móvil (`sm`, 640px).
 */
export function isNarrowViewport(breakpoint = MOBILE_BREAKPOINT): boolean {
  if (typeof window === "undefined") return false
  if (typeof window.matchMedia === "function") {
    return window.matchMedia(`(max-width: ${breakpoint - 1}px)`).matches
  }
  return window.innerWidth < breakpoint
}
