// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"

import { MovementKindTabs } from "@/components/movement-kind-tabs"
import { FILTER_DEFAULTS, type MovementQuery } from "@/lib/movement-query"

const baseQuery: MovementQuery = {
  ...FILTER_DEFAULTS,
  categoryIds: [],
  tagIds: [],
  sort: "date",
  dir: "desc",
  page: 1,
}

afterEach(() => {
  cleanup()
})

describe("MovementKindTabs", () => {
  it("desliza el indicador pill horizontalmente entre all, expense e income", () => {
    const { rerender } = render(
      <MovementKindTabs kind="all" query={baseQuery} categories={[]} />,
    )

    const indicator = screen.getByTestId("movement-kind-indicator")
    expect(indicator.className).toContain("duration-300")
    expect(indicator.className).toContain("ease-[cubic-bezier(0.22,1,0.36,1)]")
    expect(indicator.className).toContain("will-change-transform")
    expect(indicator.className).toContain("motion-reduce:transition-none")

    expect(indicator.getAttribute("data-active-index")).toBe("0")
    expect(indicator.style.transform).toBe("translateX(0%)")
    expect(screen.getByRole("link", { name: "Todos" }).getAttribute("aria-current")).toBe("page")

    rerender(<MovementKindTabs kind="expense" query={baseQuery} categories={[]} />)
    expect(indicator.getAttribute("data-active-index")).toBe("1")
    expect(indicator.style.transform).toBe("translateX(100%)")
    expect(screen.getByRole("link", { name: "Gastos" }).getAttribute("aria-current")).toBe("page")

    rerender(<MovementKindTabs kind="income" query={baseQuery} categories={[]} />)
    expect(indicator.getAttribute("data-active-index")).toBe("2")
    expect(indicator.style.transform).toBe("translateX(200%)")
    expect(screen.getByRole("link", { name: "Ingresos" }).getAttribute("aria-current")).toBe("page")
  })
})
