// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen } from "@testing-library/react"

import { CashflowReport } from "@/components/reports/cashflow-report"
import { CashflowChart } from "@/components/reports/report-charts"
import { buildCashflowReport } from "@/lib/reports-cashflow"

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

global.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

afterEach(cleanup)

describe("CashflowReport", () => {
  it("muestra aviso de saldo proyectado negativo, panel lateral con saldos, cotización y atrasado", () => {
    const view = buildCashflowReport({
      today: "2026-11-15",
      from: "2026-11-15",
      to: "2026-12-31",
      granularity: "mensual",
      balances: { arsCents: 100_000_00, usdCents: 50_00 },
      officialRate: {
        compra: 1000,
        venta: 1100,
        fetchedAt: new Date("2026-11-15T17:30:00Z"),
        stale: false,
      },
      pending: [
        { id: "p-atrasado", dueDate: "2026-11-01", amountCents: 40_000_00, currency: "ARS", kind: "expense" },
        { id: "p-dic", dueDate: "2026-12-10", amountCents: 200_000_00, currency: "ARS", kind: "expense" },
      ],
    })

    render(<CashflowReport view={view} />)

    const alerta = screen.getByRole("alert")
    expect(alerta.textContent).toContain("En diciembre te faltarían")
    expect(alerta.textContent).toContain("90.000")

    expect(screen.getByText("Atrasado")).toBeTruthy()
    expect(screen.getByRole("link", { name: "Ver egresos vencidos" }).getAttribute("href")).toBe(
      "/egresos?status=overdue",
    )
    expect(screen.getByText("Saldos de hoy")).toBeTruthy()
    expect(screen.getByText(/Compra/)).toBeTruthy()
  })

  it("renderiza evolución semanal sin riel táctil móvil", () => {
    const weekly = buildCashflowReport({
      today: "2026-11-15",
      from: "2026-11-15",
      to: "2027-02-15",
      granularity: "semanal",
      balances: { arsCents: 500_000_00, usdCents: 0 },
      officialRate: null,
      pending: [
        { id: "p-1", dueDate: "2026-11-20", amountCents: 50_000_00, currency: "ARS", kind: "expense" },
      ],
    })

    render(<CashflowReport view={weekly} />)
    expect(screen.getByText("Evolución semanal")).toBeTruthy()
    expect(screen.queryByRole("group", { name: "Seleccionar mes" })).toBeNull()
  })

  it("adapta la banda de flujo de CashflowChart entre modo solo-salidas y modo divergente", () => {
    const weekly = buildCashflowReport({
      today: "2026-11-15",
      from: "2026-11-15",
      to: "2027-02-15",
      granularity: "semanal",
      balances: { arsCents: 500_000_00, usdCents: 0 },
      officialRate: null,
      pending: [
        { id: "p-1", dueDate: "2026-11-20", amountCents: 50_000_00, currency: "ARS", kind: "expense" },
      ],
    })

    const { rerender } = render(
      <CashflowChart rows={weekly.rows} granularity="semanal" interactiveMode="tooltip" />,
    )
    expect(screen.getByText("Saldo proyectado")).toBeTruthy()
    expect(screen.getByText(/Salidas comprometidas/)).toBeTruthy()

    const mixedWeekly = buildCashflowReport({
      today: "2026-11-15",
      from: "2026-11-15",
      to: "2027-02-15",
      granularity: "semanal",
      balances: { arsCents: 500_000_00, usdCents: 0 },
      officialRate: null,
      pending: [
        { id: "p-in", dueDate: "2026-11-18", amountCents: 120_000_00, currency: "ARS", kind: "income" },
        { id: "p-out", dueDate: "2026-11-20", amountCents: 50_000_00, currency: "ARS", kind: "expense" },
      ],
    })
    rerender(
      <CashflowChart rows={mixedWeekly.rows} granularity="semanal" interactiveMode="tooltip" />,
    )
    expect(screen.getByText("Flujo semanal")).toBeTruthy()
  })
})
