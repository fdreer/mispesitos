"use client"

import { useSyncExternalStore } from "react"
import { flushSync } from "react-dom"

export type Theme = "light" | "dark" | "system"
export type ResolvedTheme = "light" | "dark"

export type ThemeTransitionOrigin = {
  x?: number
  y?: number
  element?: HTMLElement | null
}

const THEME_TRANSITION_STYLE_ID = "mispesitos-theme-transition-style"
const THEME_TRANSITION_CLASS = "theme-transitioning"
const THEME_TRANSITION_DURATION_MS = 820
const THEME_TRANSITION_EASING = "cubic-bezier(0.16, 1, 0.3, 1)"
const THEME_REVEAL_MASK_SVG = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><filter id="b"><feGaussianBlur stdDeviation="2"/></filter></defs><circle cx="50" cy="50" r="42" fill="white" filter="url(#b)"/></svg>',
)}`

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

let activeTransitionId = 0

function resolveOrigin(origin?: ThemeTransitionOrigin): { x: number; y: number } {
  const vw = window.innerWidth
  const vh = window.innerHeight

  if (origin && typeof origin.x === "number" && typeof origin.y === "number") {
    const isKeyboard = origin.x === 0 && origin.y === 0
    if (!isKeyboard) {
      return {
        x: Math.min(Math.max(origin.x, 0), vw),
        y: Math.min(Math.max(origin.y, 0), vh),
      }
    }
  }

  if (origin?.element) {
    const rect = origin.element.getBoundingClientRect()
    return {
      x: Math.min(Math.max(rect.left + rect.width / 2, 0), vw),
      y: Math.min(Math.max(rect.top + rect.height / 2, 0), vh),
    }
  }

  return { x: vw / 2, y: vh / 2 }
}

function buildTransitionStyle(x: number, y: number, finalSize: number): string {
  const half = finalSize / 2
  const maskUrl = `url("${THEME_REVEAL_MASK_SVG}")`
  return `
@keyframes mispesitos-theme-mask-reveal {
  from {
    -webkit-mask-position: ${x}px ${y}px;
    mask-position: ${x}px ${y}px;
    -webkit-mask-size: 0px 0px;
    mask-size: 0px 0px;
  }
  to {
    -webkit-mask-position: ${x - half}px ${y - half}px;
    mask-position: ${x - half}px ${y - half}px;
    -webkit-mask-size: ${finalSize}px ${finalSize}px;
    mask-size: ${finalSize}px ${finalSize}px;
  }
}

::view-transition-new(root) {
  -webkit-mask-image: ${maskUrl};
  mask-image: ${maskUrl};
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
  animation: mispesitos-theme-mask-reveal ${THEME_TRANSITION_DURATION_MS}ms ${THEME_TRANSITION_EASING} both;
  transform-origin: ${x}px ${y}px;
  will-change: -webkit-mask-size, -webkit-mask-position, mask-size, mask-position;
}
`
}

export function setThemeWithTransition(next: Theme, origin?: ThemeTransitionOrigin) {
  if (typeof window === "undefined" || typeof document === "undefined") return

  const currentResolved = document.documentElement.classList.contains("dark") ? "dark" : "light"
  const nextResolved = resolveTheme(next)
  const prefersReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  const startViewTransition = (
    document as Document & {
      startViewTransition?: (callback: () => void) => { finished: Promise<void> }
    }
  ).startViewTransition

  if (
    currentResolved === nextResolved ||
    prefersReducedMotion ||
    typeof startViewTransition !== "function"
  ) {
    setTheme(next)
    return
  }

  const transitionId = ++activeTransitionId
  const { x, y } = resolveOrigin(origin)
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  )
  const finalSize = radius * 2.5

  document.getElementById(THEME_TRANSITION_STYLE_ID)?.remove()
  const style = document.createElement("style")
  style.id = THEME_TRANSITION_STYLE_ID
  style.textContent = buildTransitionStyle(x, y, finalSize)
  document.head.appendChild(style)

  const root = document.documentElement
  root.classList.add(THEME_TRANSITION_CLASS)

  const transition = startViewTransition.call(document, () => {
    flushSync(() => {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // Ignorar errores de acceso al storage
      }
      applyThemeToDocument(next)
      window.dispatchEvent(new Event(THEME_EVENT))
    })
  })

  transition.finished.finally(() => {
    if (transitionId !== activeTransitionId) return
    root.classList.remove(THEME_TRANSITION_CLASS)
    style.remove()
  })
}

export function toggleTheme() {
  const current = resolveTheme(getStoredTheme())
  setTheme(current === "dark" ? "light" : "dark")
}
