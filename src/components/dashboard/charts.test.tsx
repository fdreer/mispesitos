// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"

import { CategoryPie, formatMonthTick } from "@/components/dashboard/charts"

global.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

afterEach(cleanup)

const DATOS = {
  ars: [
    {
      id: "h",
      name: "Hogar",
      hue: 250,
      arsCents: 75_000_00,
      children: [
        { id: "a", name: "Alquiler", hue: 250, arsCents: 50_000_00 },
        { id: "e", name: "Expensas", hue: 250, arsCents: 25_000_00 },
      ],
    },
    { id: "o", name: "Ocio", hue: 300, arsCents: 25_000_00, children: [] },
  ],
  usd: [
    { id: "s", name: "Suscripciones", hue: 200, arsCents: 30_00, children: [] },
  ],
}

describe("CategoryPie", () => {
  it("sin gastos lo dice, en vez de una torta vacía", () => {
    render(<CategoryPie data={{ ars: [], usd: [] }} />)
    expect(screen.getByText("Todavía no pagaste nada este mes.")).toBeTruthy()
  })

  it("lista cada categoría padre con su importe y permite cambiar a US$", () => {
    render(<CategoryPie data={DATOS} />)
    const lista = screen.getByRole("list", { name: "Gastos por categoría" })
    expect(lista.textContent).toContain("Hogar")
    expect(lista.textContent).toContain("75%")
    expect(lista.textContent).toContain("Ocio")
    expect(lista.textContent).toContain("25%")

    fireEvent.click(screen.getByRole("radio", { name: "US$" }))
    expect(screen.getByRole("list", { name: "Gastos por categoría" }).textContent).toContain(
      "Suscripciones",
    )
  })

  it("el desglose por subcategoría se despliega desde el padre", () => {
    render(<CategoryPie data={DATOS} />)
    expect(screen.queryByText("Alquiler")).toBeNull()

    const hogar = screen.getByRole("button", { name: /Hogar/ })
    expect(hogar.getAttribute("aria-expanded")).toBe("false")
    fireEvent.click(hogar)

    const desglose = document.getElementById(hogar.getAttribute("aria-controls")!)!
    expect(within(desglose).getByText("Alquiler")).toBeTruthy()
    expect(within(desglose).getByText("Expensas")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /Ocio/ })).toBeNull()
  })

  it("agrupa categorías más allá del top 5 en Otros y muestra el total en el centro", () => {
    const seis = {
      ars: [
        { id: "1", name: "Hogar", hue: 190, arsCents: 40_000_00, children: [] },
        { id: "2", name: "Comida", hue: 225, arsCents: 20_000_00, children: [] },
        { id: "3", name: "Transporte", hue: 90, arsCents: 15_000_00, children: [] },
        { id: "4", name: "Salud", hue: 45, arsCents: 10_000_00, children: [] },
        { id: "5", name: "Ocio", hue: 155, arsCents: 5_000_00, children: [] },
        { id: "6", name: "Educación", hue: 200, arsCents: 6_000_00, children: [] },
        { id: "7", name: "Regalos", hue: 240, arsCents: 4_000_00, children: [] },
      ],
      usd: [],
    }

    render(<CategoryPie data={seis} />)
    expect(screen.getByText(/\$\s*100\.000/)).toBeTruthy()

    const otros = screen.getByRole("button", { name: /Otros/ })
    expect(otros.textContent).toContain("10%")
    fireEvent.click(otros)

    const desglose = document.getElementById(otros.getAttribute("aria-controls")!)!
    expect(within(desglose).getByText("Educación")).toBeTruthy()
    expect(within(desglose).getByText("Regalos")).toBeTruthy()
  })

  it("no duplica filas de Otros al alternar entre pesos y dólares cuando existe una categoría Otros", () => {
    const conOtros = {
      ars: [
        { id: "1", name: "Hogar", hue: 190, arsCents: 40_000_00, children: [] },
        { id: "2", name: "Comida", hue: 225, arsCents: 20_000_00, children: [] },
        { id: "3", name: "Otros", hue: 90, arsCents: 15_000_00, children: [] },
        { id: "4", name: "Salud", hue: 45, arsCents: 10_000_00, children: [] },
        { id: "5", name: "Ocio", hue: 155, arsCents: 5_000_00, children: [] },
        { id: "6", name: "Educación", hue: 200, arsCents: 6_000_00, children: [] },
        { id: "7", name: "Regalos", hue: 240, arsCents: 4_000_00, children: [] },
      ],
      usd: [
        { id: "s", name: "Suscripciones", hue: 200, arsCents: 30_00, children: [] },
      ],
    }

    render(<CategoryPie data={conOtros} />)
    const usd = screen.getByRole("radio", { name: "US$" })
    const ars = screen.getByRole("radio", { name: "$" })

    expect(screen.getByRole("button", { name: /Otras categorías/ })).toBeTruthy()

    fireEvent.click(usd)
    const listaUsd = screen.getByRole("list", { name: "Gastos por categoría" })
    expect(within(listaUsd).getAllByRole("listitem")).toHaveLength(1)
    expect(listaUsd.textContent).not.toContain("Otros")

    fireEvent.click(ars)
    expect(within(screen.getByRole("list", { name: "Gastos por categoría" })).getAllByRole("listitem")).toHaveLength(6)

    fireEvent.click(usd)
    expect(within(screen.getByRole("list", { name: "Gastos por categoría" })).getAllByRole("listitem")).toHaveLength(1)
  })
})

describe("formatMonthTick", () => {
  it("convierte YYYY-MM a mes corto en español y agrega año corto en enero", () => {
    expect(formatMonthTick("2026-01")).toBe("Ene 26")
    expect(formatMonthTick("2026-02")).toBe("Feb")
    expect(formatMonthTick("2026-05")).toBe("May")
    expect(formatMonthTick("2026-12")).toBe("Dic")
  })

  it("devuelve el valor original si no tiene formato YYYY-MM", () => {
    expect(formatMonthTick("otro")).toBe("otro")
  })
})
