// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"

import { MovementKindTabs } from "@/components/movement-kind-tabs"
import { parseMovementQuery } from "@/lib/movement-query"

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  useLinkStatus: () => ({ pending: false }),
}))

afterEach(cleanup)

const CATEGORIES = [
  { id: "exp-1", kind: "expense" },
  { id: "inc-1", kind: "income" },
]

describe("MovementKindTabs", () => {
  it("renderiza Todos, Gastos e Ingresos y limpia filtros incompatibles al cambiar a Ingresos", () => {
    const query = parseMovementQuery(
      {
        search: "café",
        cardId: "card-1",
        categoryId: "exp-1,inc-1",
        page: "3",
      },
      "due",
    )

    render(<MovementKindTabs kind="expense" query={query} categories={CATEGORIES} />)

    const todos = screen.getByRole("link", { name: "Todos" })
    const gastos = screen.getByRole("link", { name: "Gastos" })
    const ingresos = screen.getByRole("link", { name: "Ingresos" })

    expect(gastos.getAttribute("aria-current")).toBe("page")
    expect(todos.getAttribute("href")).toBe(
      "/movimientos?search=caf%C3%A9&categoryId=exp-1%2Cinc-1&cardId=card-1",
    )
    expect(ingresos.getAttribute("href")).toBe(
      "/movimientos?tipo=income&search=caf%C3%A9&categoryId=inc-1",
    )
  })

  it("conserva un orden personalizado elegido por el usuario al cambiar de tab", () => {
    const query = parseMovementQuery({ sort: "amount", dir: "asc" }, "date")
    render(<MovementKindTabs kind="all" query={query} categories={CATEGORIES} />)

    expect(screen.getByRole("link", { name: "Gastos" }).getAttribute("href")).toBe(
      "/movimientos?tipo=expense&sort=amount&dir=asc",
    )
  })
})
