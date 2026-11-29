// @vitest-environment jsdom

import { useRef } from "react"
import { cleanup, fireEvent, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { useSheetSwipeDismiss } from "@/hooks/use-sheet-swipe-dismiss"

function SheetHarness({
  onDismiss,
  scrollTop = 0,
  nested = false,
}: {
  onDismiss: () => void
  scrollTop?: number
  nested?: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useSheetSwipeDismiss({ ref, enabled: true, onDismiss })

  return (
    <div ref={ref} data-sheet-root="" data-testid="sheet">
      <div data-sheet-handle="" data-testid="handle">
        Cabecera
      </div>
      <div
        data-testid="scrollable"
        style={{ overflowY: "auto" }}
        ref={(node) => {
          if (node) node.scrollTop = scrollTop
        }}
      >
        Contenido
        {nested && (
          <div data-sheet-root="" data-testid="nested-sheet">
            Hoja hija
          </div>
        )}
      </div>
    </div>
  )
}

function touch(clientY: number, clientX = 100) {
  return { clientX, clientY }
}

afterEach(cleanup)

describe("useSheetSwipeDismiss", () => {
  it("cierra la hoja al arrastrarla hacia abajo más allá del umbral", () => {
    const onDismiss = vi.fn()
    const { getByTestId } = render(<SheetHarness onDismiss={onDismiss} />)
    const sheet = getByTestId("sheet")

    fireEvent.touchStart(sheet, { touches: [touch(100)] })
    fireEvent.touchMove(sheet, { touches: [touch(115)] })
    fireEvent.touchMove(sheet, { touches: [touch(220)] })
    expect(sheet.style.transform).toBe("translateY(105px)")

    fireEvent.touchEnd(sheet)
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it("no cierra la hoja si el arrastre es corto y la devuelve a su lugar", () => {
    const onDismiss = vi.fn()
    const { getByTestId } = render(<SheetHarness onDismiss={onDismiss} />)
    const sheet = getByTestId("sheet")

    fireEvent.touchStart(sheet, { touches: [touch(100)] })
    fireEvent.touchMove(sheet, { touches: [touch(112)] })
    fireEvent.touchMove(sheet, { touches: [touch(130)] })
    fireEvent.touchEnd(sheet)

    expect(onDismiss).not.toHaveBeenCalled()
    expect(sheet.style.transform).toBe("translateY(0px)")
  })

  it("no arrastra la hoja cuando el contenido scrolleable está scrolleado hacia abajo", () => {
    const onDismiss = vi.fn()
    const { getByTestId } = render(<SheetHarness onDismiss={onDismiss} scrollTop={80} />)
    const scrollable = getByTestId("scrollable")

    fireEvent.touchStart(scrollable, { touches: [touch(100)] })
    fireEvent.touchMove(scrollable, { touches: [touch(240)] })
    fireEvent.touchEnd(scrollable)

    expect(onDismiss).not.toHaveBeenCalled()
  })

  it("ignora gestos que nacen dentro de una hoja hija anidada", () => {
    const onDismiss = vi.fn()
    const { getByTestId } = render(<SheetHarness onDismiss={onDismiss} nested />)
    const nested = getByTestId("nested-sheet")

    fireEvent.touchStart(nested, { touches: [touch(100)] })
    fireEvent.touchMove(nested, { touches: [touch(250)] })
    fireEvent.touchEnd(nested)

    expect(onDismiss).not.toHaveBeenCalled()
  })
})
