"use client"

import { useEffect, useRef, useState } from "react"

const AXIS_LOCK_PX = 5
const UPWARD_CANCEL_PX = -6
const FAST_FLICK_MIN_PX = 36
const FAST_FLICK_VELOCITY = 0.45

function hasScrolledAncestor(target: Element, root: HTMLElement): boolean {
  for (let node: Element | null = target; node; node = node.parentElement) {
    if (node.scrollTop > 0) {
      if (node === root) return true
      const { overflowY } = getComputedStyle(node)
      if (overflowY === "auto" || overflowY === "scroll") return true
    }
    if (node === root) break
  }
  return false
}

function isInteractiveInput(target: Element): boolean {
  return Boolean(target.closest("input, textarea, select, [data-no-sheet-drag]"))
}

/**
 * Permite cerrar una hoja inferior (`bottom sheet`) arrastrándola hacia abajo,
 * respetando el scroll interno de listas y formularios (sólo arrastra si el
 * gesto arranca en `scrollTop === 0` o desde el encabezado/manija).
 *
 * Devuelve un callback ref (`setElement`) para reaccionar aunque el nodo viva
 * adentro de un Portal de Radix que se monta de forma diferida al abrirse.
 *
 * Aislamiento entre hojas apiladas: cada hoja marca `data-sheet-root=""`, y el
 * hook ignora gestos originados dentro de otra hoja hija más interna.
 */
export function useSheetSwipeDismiss({
  enabled,
  onDismiss,
}: {
  enabled: boolean | (() => boolean)
  onDismiss: () => void
}): (node: HTMLElement | null) => void {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const onDismissRef = useRef(onDismiss)
  const enabledRef = useRef(enabled)

  useEffect(() => {
    onDismissRef.current = onDismiss
  }, [onDismiss])

  useEffect(() => {
    enabledRef.current = enabled
  }, [enabled])

  const disabled = enabled === false

  useEffect(() => {
    if (disabled || !element) return
    const sheetEl = element
    const isCurrentlyEnabled = () =>
      typeof enabledRef.current === "function" ? enabledRef.current() : enabledRef.current

    let active = false
    let dragging = false
    let aborted = false
    let startX = 0
    let startY = 0
    let dragStartY = 0
    let dragStartTime = 0
    let lastOffset = 0
    let snapTimer: number | undefined

    function clearSnapTimer() {
      if (snapTimer !== undefined) {
        window.clearTimeout(snapTimer)
        snapTimer = undefined
      }
    }

    function resetInlineTransform() {
      sheetEl.style.transform = ""
      sheetEl.style.transition = ""
    }

    function snapBack() {
      sheetEl.style.transition = "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)"
      sheetEl.style.transform = "translateY(0px)"
      clearSnapTimer()
      snapTimer = window.setTimeout(() => {
        resetInlineTransform()
      }, 210)
    }

    function finishGesture(shouldTryDismiss: boolean) {
      if (!active) return
      const wasDragging = dragging
      const offset = lastOffset
      const elapsed = Math.max(1, Date.now() - dragStartTime)
      const velocity = offset / elapsed

      active = false
      dragging = false
      aborted = false
      lastOffset = 0

      if (!wasDragging) return

      const threshold = Math.min(120, Math.max(72, sheetEl.offsetHeight * 0.25))
      const shouldDismiss =
        shouldTryDismiss &&
        (offset >= threshold || (offset > FAST_FLICK_MIN_PX && velocity > FAST_FLICK_VELOCITY))

      if (shouldDismiss) {
        resetInlineTransform()
        onDismissRef.current()
      } else {
        snapBack()
      }
    }

    function beginDragIfReady(clientX: number, clientY: number, preventDefault?: () => void) {
      if (!active || aborted) return
      const dx = clientX - startX
      const dy = clientY - startY

      if (!dragging) {
        if (Math.abs(dx) > AXIS_LOCK_PX && Math.abs(dx) > Math.abs(dy)) {
          aborted = true
          return
        }
        if (dy < UPWARD_CANCEL_PX) {
          aborted = true
          return
        }
        if (dy > AXIS_LOCK_PX && dy > Math.abs(dx)) {
          clearSnapTimer()
          dragging = true
          dragStartY = clientY
          dragStartTime = Date.now()
          sheetEl.style.transition = "none"
        } else {
          return
        }
      }

      lastOffset = Math.max(0, clientY - dragStartY)
      sheetEl.style.transform = `translateY(${lastOffset}px)`
      preventDefault?.()
    }

    function onTouchStart(e: TouchEvent) {
      if (!isCurrentlyEnabled()) return
      if (e.touches.length !== 1) {
        active = false
        return
      }
      if (!(e.target instanceof Element)) return
      if (e.target.closest("[data-sheet-root]") !== sheetEl) return
      if (isInteractiveInput(e.target)) return
      if (hasScrolledAncestor(e.target, sheetEl)) return

      const touch = e.touches[0]
      active = true
      dragging = false
      aborted = false
      startX = touch.clientX
      startY = touch.clientY
      lastOffset = 0
    }

    function onTouchMove(e: TouchEvent) {
      if (!active || aborted || e.touches.length !== 1) return
      const touch = e.touches[0]
      beginDragIfReady(touch.clientX, touch.clientY, () => {
        if (e.cancelable) e.preventDefault()
      })
    }

    function onTouchEnd() {
      finishGesture(true)
    }

    function onTouchCancel() {
      finishGesture(false)
    }

    // Soporte de mouse sobre la manija/cabecera (`data-sheet-handle`) para
    // pruebas en escritorio o navegadores en modo responsive.
    let mousePointerId: number | null = null

    function onPointerDown(e: PointerEvent) {
      if (!isCurrentlyEnabled()) return
      if (e.pointerType !== "mouse" || e.button !== 0) return
      if (!(e.target instanceof Element)) return
      if (e.target.closest("[data-sheet-root]") !== sheetEl) return
      if (!e.target.closest("[data-sheet-handle]")) return
      if (e.target.closest("button, a, input, textarea, select")) return

      mousePointerId = e.pointerId
      active = true
      dragging = false
      aborted = false
      startX = e.clientX
      startY = e.clientY
      lastOffset = 0
    }

    function onWindowPointerMove(e: PointerEvent) {
      if (mousePointerId === null || e.pointerId !== mousePointerId) return
      beginDragIfReady(e.clientX, e.clientY)
    }

    function onWindowPointerUp(e: PointerEvent) {
      if (mousePointerId === null || e.pointerId !== mousePointerId) return
      mousePointerId = null
      finishGesture(e.type === "pointerup")
    }

    sheetEl.addEventListener("touchstart", onTouchStart, { passive: true })
    sheetEl.addEventListener("touchmove", onTouchMove, { passive: false })
    sheetEl.addEventListener("touchend", onTouchEnd)
    sheetEl.addEventListener("touchcancel", onTouchCancel)
    sheetEl.addEventListener("pointerdown", onPointerDown)
    window.addEventListener("pointermove", onWindowPointerMove)
    window.addEventListener("pointerup", onWindowPointerUp)
    window.addEventListener("pointercancel", onWindowPointerUp)

    return () => {
      clearSnapTimer()
      resetInlineTransform()
      sheetEl.removeEventListener("touchstart", onTouchStart)
      sheetEl.removeEventListener("touchmove", onTouchMove)
      sheetEl.removeEventListener("touchend", onTouchEnd)
      sheetEl.removeEventListener("touchcancel", onTouchCancel)
      sheetEl.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("pointermove", onWindowPointerMove)
      window.removeEventListener("pointerup", onWindowPointerUp)
      window.removeEventListener("pointercancel", onWindowPointerUp)
    }
  }, [element, disabled])

  return setElement
}
