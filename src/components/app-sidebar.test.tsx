// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"

import { AppSidebar } from "@/components/app-sidebar"

let mockPathname = "/dashboard"

vi.mock("@/auth-client", () => ({ signOut: vi.fn().mockResolvedValue({}) }))

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  mockPathname = "/dashboard"
})

describe("AppSidebar", () => {
  it("muestra la marca antes de Dashboard en el riel de escritorio", () => {
    const { container } = render(<AppSidebar />)
    const rail = container.querySelector("aside")!
    const railLogo = within(rail).getByRole("img", { name: "Mis Pesitos" })
    const dashboard = within(rail).getByRole("link", { name: "Dashboard" })

    expect(railLogo.getAttribute("src")).toBe("/brand/mark.svg")
    expect(railLogo.compareDocumentPosition(dashboard) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it("se expande y contrae con Ctrl+B y persiste el estado", () => {
    const { container } = render(<AppSidebar />)
    const rail = container.querySelector("aside")!

    expect(rail.getAttribute("data-expanded")).toBe("false")
    expect(rail.className).toContain("w-14")

    fireEvent.keyDown(window, { key: "b", ctrlKey: true })

    expect(rail.getAttribute("data-expanded")).toBe("true")
    expect(rail.className).toContain("w-56")
    expect(window.localStorage.getItem("mispesitos:sidebar-expanded")).toBe("true")
    expect(within(rail).getByRole("group", { name: "Principal" })).toBeTruthy()
    expect(within(rail).getByRole("group", { name: "Finanzas" })).toBeTruthy()
    expect(within(rail).getByRole("group", { name: "Configuración" })).toBeTruthy()

    fireEvent.keyDown(window, { key: "b", ctrlKey: true })

    expect(rail.getAttribute("data-expanded")).toBe("false")
    expect(window.localStorage.getItem("mispesitos:sidebar-expanded")).toBe("false")
  })

  it("muestra el ítem unificado Movimientos en el riel de escritorio", () => {
    const { container } = render(<AppSidebar />)
    const rail = container.querySelector("aside")!
    expect(within(rail).getByRole("link", { name: "Movimientos" }).getAttribute("href")).toBe(
      "/movimientos",
    )
    expect(within(rail).queryByRole("link", { name: "Ingresos" })).toBeNull()
    expect(within(rail).queryByRole("link", { name: "Egresos" })).toBeNull()
  })

  it("renderiza la barra inferior móvil con Inicio, Movs, +, Informes y Más", () => {
    const onQuickAdd = vi.fn()
    render(<AppSidebar onQuickAdd={onQuickAdd} />)

    const mobileNav = screen.getByRole("navigation", { name: "Navegación móvil" })
    expect(within(mobileNav).getByRole("link", { name: "Inicio" }).getAttribute("href")).toBe(
      "/dashboard",
    )
    expect(within(mobileNav).getByRole("link", { name: "Movs" }).getAttribute("href")).toBe(
      "/movimientos",
    )
    expect(within(mobileNav).getByRole("link", { name: "Informes" }).getAttribute("href")).toBe(
      "/informes",
    )
    expect(within(mobileNav).getByRole("button", { name: "Más" })).toBeTruthy()

    const addBtn = within(mobileNav).getByRole("button", { name: "Cargar movimiento" })
    fireEvent.click(addBtn)
    expect(onQuickAdd).toHaveBeenCalledTimes(1)
  })

  it("abre el menú Más con las rutas restantes y el botón Salir", () => {
    mockPathname = "/tarjetas/card-1"
    render(<AppSidebar />)

    const mobileNav = screen.getByRole("navigation", { name: "Navegación móvil" })
    fireEvent.click(within(mobileNav).getByRole("button", { name: "Más" }))

    const dialog = screen.getByRole("dialog")
    expect(within(dialog).getByRole("link", { name: "Tarjetas" }).getAttribute("aria-current")).toBe(
      "page",
    )
    expect(within(dialog).getByRole("link", { name: "Cambios" }).getAttribute("href")).toBe(
      "/cambios",
    )
    expect(within(dialog).getByRole("link", { name: "Categorías" }).getAttribute("href")).toBe(
      "/categorias",
    )
    expect(within(dialog).getByRole("link", { name: "Ajustes" }).getAttribute("href")).toBe(
      "/ajustes",
    )
    expect(within(dialog).getByRole("button", { name: "Salir" })).toBeTruthy()
  })

  it("desliza el indicador activo horizontalmente según la ruta y el menú Más", () => {
    const { rerender } = render(<AppSidebar />)

    const indicator = screen.getByTestId("mobile-nav-indicator")
    expect(indicator.getAttribute("data-active-index")).toBe("0")
    expect(indicator.style.transform).toBe("translateX(0%)")

    mockPathname = "/movimientos"
    rerender(<AppSidebar />)
    expect(indicator.getAttribute("data-active-index")).toBe("1")
    expect(indicator.style.transform).toBe("translateX(100%)")

    mockPathname = "/informes"
    rerender(<AppSidebar />)
    expect(indicator.getAttribute("data-active-index")).toBe("3")
    expect(indicator.style.transform).toBe("translateX(300%)")

    const mobileNav = screen.getByRole("navigation", { name: "Navegación móvil" })
    fireEvent.click(within(mobileNav).getByRole("button", { name: "Más" }))
    expect(indicator.getAttribute("data-active-index")).toBe("4")
    expect(indicator.style.transform).toBe("translateX(400%)")
  })

  it("desliza inmediatamente de forma optimista al tocar un ítem de la barra inferior", () => {
    const { rerender } = render(<AppSidebar />)

    const mobileNav = screen.getByRole("navigation", { name: "Navegación móvil" })
    const indicator = screen.getByTestId("mobile-nav-indicator")
    expect(indicator.style.transform).toBe("translateX(0%)")

    // Ctrl+click no debe mover el indicador
    fireEvent.click(within(mobileNav).getByRole("link", { name: "Informes" }), { ctrlKey: true })
    expect(indicator.style.transform).toBe("translateX(0%)")

    // Click normal mueve el indicador inmediatamente antes de que cambie pathname
    fireEvent.click(within(mobileNav).getByRole("link", { name: "Informes" }))
    expect(indicator.getAttribute("data-active-index")).toBe("3")
    expect(indicator.style.transform).toBe("translateX(300%)")

    // Al completar la navegación, permanece sincronizado
    mockPathname = "/informes"
    rerender(<AppSidebar />)
    expect(indicator.getAttribute("data-active-index")).toBe("3")
    expect(indicator.style.transform).toBe("translateX(300%)")
  })
})
