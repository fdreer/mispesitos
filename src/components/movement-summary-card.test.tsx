// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"

import { MovementSummaryCard } from "@/components/movement-summary-card"

afterEach(cleanup)

function normalizedText() {
  return (screen.getByRole("region", { name: "Resumen de movimientos" }).textContent ?? "").replace(
    /\u00a0/g,
    " ",
  )
}

describe("MovementSummaryCard", () => {
  it("calcula Ingresos, Gastos y Balance en ARS sin línea USD cuando no hay dólares", () => {
    render(
      <MovementSummaryCard
        summary={{
          income: { arsCents: 150_000_00, usdCents: 0 },
          expense: { arsCents: 85_000_00, usdCents: 0 },
        }}
      />,
    )

    const text = normalizedText()
    expect(text).toContain("Ingresos")
    expect(text).toContain("+$ 150.000")
    expect(text).toContain("Gastos")
    expect(text).toContain("-$ 85.000")
    expect(text).toContain("Balance")
    expect(text).toContain("+$ 65.000")
    expect(text).not.toContain("US$")
  })

  it("muestra balance negativo cuando los gastos superan a los ingresos", () => {
    render(
      <MovementSummaryCard
        summary={{
          income: { arsCents: 0, usdCents: 0 },
          expense: { arsCents: 850_000, usdCents: 0 },
        }}
      />,
    )

    const text = normalizedText()
    expect(text).toContain("+$ 0")
    expect(text).toContain("-$ 8.500")
  })

  it("apila la línea USD en cada columna cuando hay montos en dólares distintos de cero", () => {
    render(
      <MovementSummaryCard
        summary={{
          income: { arsCents: 100_000_00, usdCents: 500_00 },
          expense: { arsCents: 40_000_00, usdCents: 120_50 },
        }}
      />,
    )

    const text = normalizedText()
    expect(text).toContain("+$ 100.000")
    expect(text).toContain("+US$ 500")
    expect(text).toContain("-$ 40.000")
    expect(text).toContain("-US$ 120,50")
    expect(text).toContain("+$ 60.000")
    expect(text).toContain("+US$ 379,50")
  })
})
