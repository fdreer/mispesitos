// @vitest-environment jsdom

import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { useKeyboardSheetAdjust, useVisualViewport } from "@/hooks/use-visual-viewport"

describe("useVisualViewport", () => {
  const originalVisualViewport = window.visualViewport
  const originalInnerHeight = window.innerHeight

  afterEach(() => {
    cleanup()
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: originalVisualViewport,
    })
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: originalInnerHeight,
    })
  })

  it("devuelve null con el teclado cerrado y las medidas al abrirse", () => {
    const listeners = new Map<string, Set<EventListener>>()
    const vv = {
      height: 844,
      offsetTop: 0,
      scale: 1,
      addEventListener: (type: string, fn: EventListener) => {
        if (!listeners.has(type)) listeners.set(type, new Set())
        listeners.get(type)!.add(fn)
      },
      removeEventListener: (type: string, fn: EventListener) => {
        listeners.get(type)?.delete(fn)
      },
      dispatch: (type: string) => {
        listeners.get(type)?.forEach((fn) => fn(new Event(type)))
      },
    }

    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 })
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv })

    const { result } = renderHook(() => useVisualViewport(true))
    expect(result.current).toBeNull()

    act(() => {
      vv.height = 500
      vv.dispatch("resize")
    })

    expect(result.current).toEqual({
      height: 500,
      offsetTop: 0,
      keyboardInset: 344,
    })

    act(() => {
      vv.scale = 1.5
      vv.dispatch("resize")
    })
    expect(result.current).toBeNull()

    act(() => {
      vv.scale = 1
      vv.height = 844
      vv.dispatch("resize")
    })
    expect(result.current).toBeNull()
  })
})

describe("useKeyboardSheetAdjust", () => {
  const originalVisualViewport = window.visualViewport
  const originalInnerHeight = window.innerHeight
  const originalInnerWidth = window.innerWidth
  const originalRaf = window.requestAnimationFrame
  const originalCancelRaf = window.cancelAnimationFrame

  afterEach(() => {
    cleanup()
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: originalVisualViewport,
    })
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: originalInnerHeight,
    })
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: originalInnerWidth,
    })
    window.requestAnimationFrame = originalRaf
    window.cancelAnimationFrame = originalCancelRaf
  })

  it("actualiza translate, maxHeight y data-keyboard-open por rAF y limpia al cerrar", () => {
    const listeners = new Map<string, Set<EventListener>>()
    const rafQueue: FrameRequestCallback[] = []
    window.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    window.cancelAnimationFrame = vi.fn()

    const vv = {
      height: 844,
      offsetTop: 0,
      scale: 1,
      addEventListener: (type: string, fn: EventListener) => {
        if (!listeners.has(type)) listeners.set(type, new Set())
        listeners.get(type)!.add(fn)
      },
      removeEventListener: (type: string, fn: EventListener) => {
        listeners.get(type)?.delete(fn)
      },
      dispatch: (type: string) => {
        listeners.get(type)?.forEach((fn) => fn(new Event(type)))
      },
    }

    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 })
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 })
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv })

    const node = document.createElement("div")
    const { result, unmount } = renderHook(() => useKeyboardSheetAdjust(true))

    act(() => {
      result.current(node)
    })

    expect(node.hasAttribute("data-keyboard-open")).toBe(false)
    expect(node.style.translate).toBe("")

    act(() => {
      vv.height = 500
      vv.dispatch("resize")
      vv.dispatch("scroll")
    })

    // Múltiples eventos antes del frame se agrupan en un solo rAF.
    expect(rafQueue).toHaveLength(1)

    act(() => {
      rafQueue.shift()?.(0)
    })

    expect(node.hasAttribute("data-keyboard-open")).toBe(true)
    expect(node.style.translate).toBe("0px -344px")
    expect(node.style.maxHeight).toBe("488px")

    act(() => {
      vv.height = 844
      vv.dispatch("resize")
      rafQueue.shift()?.(16)
    })

    expect(node.hasAttribute("data-keyboard-open")).toBe(false)
    expect(node.style.translate).toBe("")
    expect(node.style.maxHeight).toBe("")

    unmount()
  })

  it("no aplica estilos en viewport de escritorio", () => {
    const vv = {
      height: 500,
      offsetTop: 0,
      scale: 1,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }

    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1280 })
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 844 })
    Object.defineProperty(window, "visualViewport", { configurable: true, value: vv })

    const node = document.createElement("div")
    const { result } = renderHook(() => useKeyboardSheetAdjust(true))

    act(() => {
      result.current(node)
    })

    expect(node.hasAttribute("data-keyboard-open")).toBe(false)
    expect(node.style.translate).toBe("")
    expect(node.style.maxHeight).toBe("")
  })
})
