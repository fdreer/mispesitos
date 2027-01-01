"use client"

import { useEffect, useState, useSyncExternalStore } from "react"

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

function attachKeyboardSheetAdjust(sheetEl: HTMLElement): () => void {
  const vv = window.visualViewport
  if (!vv) return () => {}

  let rafId: number | null = null
  let lastInset = -1
  let lastMaxHeight = -1
  let lastOpen = false

  function clearStyles() {
    if (!lastOpen && lastInset === -1 && lastMaxHeight === -1) return
    sheetEl.style.translate = ""
    sheetEl.style.maxHeight = ""
    sheetEl.removeAttribute("data-keyboard-open")
    lastInset = -1
    lastMaxHeight = -1
    lastOpen = false
  }

  function apply() {
    rafId = null
    if (!isNarrowViewport()) {
      clearStyles()
      return
    }
    const metrics = readVisualViewport()
    if (!metrics) {
      clearStyles()
      return
    }
    const maxHeight = Math.max(220, metrics.height - 12)
    if (!lastOpen) {
      sheetEl.setAttribute("data-keyboard-open", "")
      lastOpen = true
    }
    if (metrics.keyboardInset !== lastInset) {
      sheetEl.style.translate = `0 -${metrics.keyboardInset}px`
      lastInset = metrics.keyboardInset
    }
    if (maxHeight !== lastMaxHeight) {
      sheetEl.style.maxHeight = `${maxHeight}px`
      lastMaxHeight = maxHeight
    }
  }

  function schedule() {
    if (rafId !== null) return
    rafId = window.requestAnimationFrame(apply)
  }

  apply()
  vv.addEventListener("resize", schedule, { passive: true })
  vv.addEventListener("scroll", schedule, { passive: true })
  window.addEventListener("resize", schedule, { passive: true })

  return () => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId)
      rafId = null
    }
    vv.removeEventListener("resize", schedule)
    vv.removeEventListener("scroll", schedule)
    window.removeEventListener("resize", schedule)
    clearStyles()
  }
}

/**
 * Ajusta una hoja inferior (`bottom sheet`) al teclado virtual en móvil
 * escribiendo `translate` y `maxHeight` directamente sobre el DOM dentro de
 * `requestAnimationFrame`. Evita re-renders de React y recálculos de `bottom`
 * en cada frame mientras el teclado se desplaza.
 *
 * Usa la propiedad CSS individual `translate` para no pisar el `transform`
 * que maneja `useSheetSwipeDismiss`.
 */
export function useKeyboardSheetAdjust(enabled = true): (node: HTMLElement | null) => void {
  const [element, setElement] = useState<HTMLElement | null>(null)

  useEffect(() => {
    if (!enabled || !element || typeof window === "undefined") return
    return attachKeyboardSheetAdjust(element)
  }, [element, enabled])

  return setElement
}
