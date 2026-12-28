// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { MovementKindTabs } from "@/components/movement-kind-tabs"
import { MovementViewToggle } from "@/components/movement-view-toggle"
import { defaultSortForKind, parseMovementQuery } from "@/lib/movement-query"

const CATEGORIES = [
  { id: "cat-exp", kind: "expense" },
  { id: "cat-inc", kind: "income" },
]

afterEach(cleanup)

describe("MovementViewToggle", () => {
  it("preserva tipo y filtros, resetea page=1 y adapta el orden default al alternar vista", () => {
    const query = parseMovementQuery(
      { search: "super", status: "pending", page: "3" },
      defaultSortForKind("all", "movements"),
    )
    render(<MovementViewToggle kind="all" query={query} />)

    const cuotasLink = screen.getByRole("link", { name: "Cuotas" })
    expect(cuotasLink.getAttribute("href")).toBe(
      "/movimientos?vista=cuotas&search=super&status=pending",
    )
    expect(screen.getByRole("link", { name: "Movimientos" }).getAttribute("aria-current")).toBe(
      "page",
    )
  })

  it("conserva el orden custom cuando el usuario no está en el default de la vista", () => {
    const query = parseMovementQuery(
      { sort: "amount", dir: "asc", status: "overdue" },
      defaultSortForKind("income", "movements"),
    )
    render(<MovementViewToggle kind="income" query={query} />)

    const cuotasLink = screen.getByRole("link", { name: "Cuotas" })
    expect(cuotasLink.getAttribute("href")).toBe(
      "/movimientos?tipo=income&vista=cuotas&status=overdue&sort=amount&dir=asc",
    )
  })
})

describe("MovementKindTabs", () => {
  it("conserva vista=cuotas al cambiar de tipo y limpia filtros incompatibles", () => {
    const query = parseMovementQuery(
      { vista: "cuotas", cardId: "visa", categoryId: "cat-exp,cat-inc" },
      defaultSortForKind("all", "installments"),
    )
    render(<MovementKindTabs kind="all" query={query} categories={CATEGORIES} />)

    const ingresosLink = screen.getByRole("link", { name: "Ingresos" })
    expect(ingresosLink.getAttribute("href")).toBe(
      "/movimientos?tipo=income&vista=cuotas&categoryId=cat-inc",
    )
    const gastosLink = screen.getByRole("link", { name: "Gastos" })
    expect(gastosLink.getAttribute("href")).toBe(
      "/movimientos?tipo=expense&vista=cuotas&categoryId=cat-exp&cardId=visa",
    )
  })

  it("mantiene sort custom al cambiar de tipo", () => {
    const query = parseMovementQuery(
      { sort: "description", dir: "desc" },
      defaultSortForKind("expense", "movements"),
    )
    render(<MovementKindTabs kind="expense" query={query} categories={CATEGORIES} />)

    expect(screen.getByRole("link", { name: "Todos" }).getAttribute("href")).toBe(
      "/movimientos?sort=description&dir=desc",
    )
  })
})
