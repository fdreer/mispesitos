// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"

import { QuickAddSheet } from "@/components/quick-add-sheet"
import { openQuickAddSheet } from "@/lib/mobile-nav"
import type { Category } from "@/server/queries"

let mockPathname = "/dashboard"
let mockSearch = ""

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(mockSearch),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

vi.mock("@/server/actions/movements", () => ({
  createMovement: vi.fn().mockResolvedValue({ ok: true }),
  updateMovement: vi.fn().mockResolvedValue({ ok: true }),
}))

const loadQuickAddData = vi.fn()
vi.mock("@/server/actions/quick-add", () => ({
  loadQuickAddData: () => loadQuickAddData(),
}))

global.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const expenseCategories: Category[] = [
  {
    id: "cat-exp-1",
    name: "Supermercado",
    kind: "expense",
    parentId: null,
    color: null,
    icon: null,
    archived: false,
  },
]

const incomeCategories: Category[] = [
  {
    id: "cat-inc-1",
    name: "Sueldo",
    kind: "income",
    parentId: null,
    color: null,
    icon: null,
    archived: false,
  },
]

const data = {
  expenseCategories,
  incomeCategories,
  tags: [{ id: "t1", name: "auto" }],
  cards: [],
  expenseSuggestions: [],
  incomeSuggestions: [],
  today: "2026-11-26",
}

afterEach(() => {
  cleanup()
  mockPathname = "/dashboard"
  mockSearch = ""
  loadQuickAddData.mockReset()
})

describe("QuickAddSheet", () => {
  it("se abre con el evento global en modo Egreso y permite alternar a Ingreso", async () => {
    loadQuickAddData.mockResolvedValue(data)
    render(<QuickAddSheet />)

    expect(screen.queryByRole("dialog")).toBeNull()

    fireEvent(window, new CustomEvent("mis-pesitos:quick-add"))
    expect(
      await screen.findByRole("heading", { name: "Nuevo egreso" }, { timeout: 3000 }),
    ).toBeTruthy()

    fireEvent.click(screen.getByRole("radio", { name: "Ingreso" }))
    expect(screen.getByRole("heading", { name: "Nuevo ingreso" })).toBeTruthy()
  })

  it("muestra el campo de etiquetas y sugiere las existentes en Egreso e Ingreso", async () => {
    loadQuickAddData.mockResolvedValue(data)
    render(<QuickAddSheet />)

    act(() => {
      openQuickAddSheet()
    })
    const expenseTags = await screen.findByLabelText(/Etiquetas/)
    fireEvent.focus(expenseTags)
    expect(screen.getByRole("option", { name: "auto" })).toBeTruthy()

    fireEvent.click(screen.getByRole("radio", { name: "Ingreso" }))
    const incomeTags = screen.getByLabelText(/Etiquetas/)
    fireEvent.focus(incomeTags)
    expect(screen.getByRole("option", { name: "auto" })).toBeTruthy()
  })

  it("arranca en modo Ingreso cuando se dispara desde /movimientos?tipo=income", async () => {
    loadQuickAddData.mockResolvedValue(data)
    mockPathname = "/movimientos"
    mockSearch = "tipo=income"
    render(<QuickAddSheet />)

    act(() => {
      openQuickAddSheet()
    })
    expect(await screen.findByRole("heading", { name: "Nuevo ingreso" })).toBeTruthy()
  })

  it("arranca en modo Egreso cuando se dispara desde /movimientos sin tipo=income", async () => {
    loadQuickAddData.mockResolvedValue(data)
    mockPathname = "/movimientos"
    mockSearch = ""
    render(<QuickAddSheet />)

    act(() => {
      openQuickAddSheet()
    })
    expect(await screen.findByRole("heading", { name: "Nuevo egreso" })).toBeTruthy()
  })

  it("no pide los catálogos hasta abrirse, y los vuelve a pedir en cada apertura", async () => {
    let resolveFirst!: (value: typeof data) => void
    loadQuickAddData
      .mockImplementationOnce(
        () =>
          new Promise<typeof data>((resolve) => {
            resolveFirst = resolve
          }),
      )
      .mockResolvedValue(data)
    render(<QuickAddSheet />)
    expect(loadQuickAddData).not.toHaveBeenCalled()

    act(() => {
      openQuickAddSheet()
    })
    expect(await screen.findByLabelText("Cargando formulario")).toBeTruthy()
    resolveFirst(data)
    await waitFor(() => expect(screen.getByLabelText(/Descripción/i)).toBeTruthy())
    expect(loadQuickAddData).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    act(() => {
      openQuickAddSheet()
    })
    // La segunda vez muestra lo que ya tenía mientras refresca.
    expect(screen.queryByLabelText("Cargando formulario")).toBeNull()
    await waitFor(() => expect(loadQuickAddData).toHaveBeenCalledTimes(2))
  })

  it("si la carga falla ofrece reintentar", async () => {
    loadQuickAddData.mockRejectedValueOnce(new Error("red")).mockResolvedValue(data)
    render(<QuickAddSheet />)

    act(() => {
      openQuickAddSheet()
    })
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }))
    await waitFor(() => expect(screen.getByLabelText(/Descripción/i)).toBeTruthy())
  })

  it("en móvil se cierra al deslizar hacia abajo incluso tras abrirse desde un portal diferido", async () => {
    const originalMatchMedia = window.matchMedia
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: (query: string) => ({
        matches: query === "(max-width: 639px)",
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    })

    try {
      loadQuickAddData.mockResolvedValue(data)
      render(<QuickAddSheet />)

      act(() => {
        openQuickAddSheet()
      })
      await waitFor(() => expect(screen.getByLabelText(/Descripción/i)).toBeTruthy())

      const dialog = screen.getByRole("dialog")
      const t1 = { clientX: 100, clientY: 100 }
      const t2 = { clientX: 100, clientY: 112 }
      const t3 = { clientX: 100, clientY: 230 }
      fireEvent.touchStart(dialog, { touches: [t1], changedTouches: [t1] })
      fireEvent.touchMove(dialog, { touches: [t2], changedTouches: [t2] })
      fireEvent.touchMove(dialog, { touches: [t3], changedTouches: [t3] })
      fireEvent.touchEnd(dialog, { changedTouches: [t3] })

      expect(screen.queryByRole("dialog")).toBeNull()
    } finally {
      Object.defineProperty(window, "matchMedia", {
        configurable: true,
        value: originalMatchMedia,
      })
    }
  })
})
