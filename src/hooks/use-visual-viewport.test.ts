// @vitest-environment jsdom

import { act, cleanup, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { useVisualViewport } from "@/hooks/use-visual-viewport"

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
