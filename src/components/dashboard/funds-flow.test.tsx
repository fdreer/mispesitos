// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"

import { FundsFlow } from "@/components/dashboard/funds-flow"
import type { CashflowChartProps } from "@/components/reports/report-charts"
import type { CashflowReportView } from "@/lib/reports-cashflow"

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock("@/components/charts/dynamic-charts", () => ({
  DynamicCashflowChart: ({ rows, activeKey, onSelectKey }: CashflowChartProps) => (
    <div data-testid="cashflow-chart" data-active-key={activeKey ?? ""}>
      {rows.map((r) => (
        <button key={r.key} type="button" onClick={() => onSelectKey?.(r.key)}>
          rail-{r.key}
        </button>
      ))}
    </div>
  ),
}))

afterEach(cleanup)

const BASE_VIEW: CashflowReportView = {
  granularity: "mensual",
  balances: { arsCents: 1_000_000_00, usdCents: 0 },
  currentBalanceCents: 1_000_000_00,
  projectedEndBalanceCents: 1_300_000_00,
  usdBalanceInArsCents: null,
  officialRate: null,
  missingRateForUsd: false,
  negativeAlert: null,
  upcomingCards: [],
  overdue: {
    incomeCents: 0,
    expenseCents: 0,
    netCents: 0,
    incomeCount: 0,
    expenseCount: 0,
    unconvertedUsdIncomeCents: 0,
    unconvertedUsdExpenseCents: 0,
  },
  rows: [
    {
      key: "2026-12",
      label: "dic 26",
      from: "2026-12-01",
      to: "2026-12-31",
      initialCents: 1_000_000_00,
      inflowsCents: 500_000_00,
      outflowsCents: 200_000_00,
      closingCents: 1_300_000_00,
      netCents: 300_000_00,
    },
    {
      key: "2027-01",
      label: "ene 27",
      from: "2027-01-01",
      to: "2027-01-31",
      initialCents: 1_300_000_00,
      inflowsCents: 0,
      outflowsCents: 0,
      closingCents: 1_300_000_00,
      netCents: 0,
    },
  ],
}

describe("FundsFlow", () => {
  it("muestra el inspector en reposo (Hoy -> cierre) y muta al seleccionar un mes", () => {
    render(<FundsFlow view={BASE_VIEW} />)

    const inspector = screen.getByTestId("cashflow-inspector")
    expect(inspector.textContent).toContain("Hoy")
    expect(inspector.textContent).toMatch(/1\.000\.000/)
    expect(inspector.textContent).toMatch(/1\.300\.000/)
    expect(inspector.textContent).toMatch(/\+\$\s*300\.000/)

    // Tocar un mes desde el gráfico/riel fija la selección en el inspector
    fireEvent.click(screen.getByRole("button", { name: "rail-2026-12" }))
    expect(inspector.textContent).toContain("dic 26")
    expect(inspector.textContent).toMatch(/Entra.*\$\s*500\.000/)
    expect(inspector.textContent).toMatch(/Sale.*\$\s*200\.000/)
    expect(screen.getByTestId("cashflow-chart").getAttribute("data-active-key")).toBe("2026-12")

    // Botón limpiar vuelve al estado de reposo
    fireEvent.click(screen.getByRole("button", { name: "Limpiar selección de mes" }))
    expect(inspector.textContent).toContain("Hoy")
    expect(screen.getByTestId("cashflow-chart").getAttribute("data-active-key")).toBe("")
  })

  it("colapsa la lista móvil por defecto y la expande al tocar 'Ver detalle por mes'", () => {
    render(<FundsFlow view={BASE_VIEW} />)

    expect(screen.queryByRole("list", { name: "Flujo de fondos" })).toBeNull()

    const toggle = screen.getByRole("button", { name: /Ver detalle por mes \(2\)/ })
    expect(toggle.getAttribute("aria-expanded")).toBe("false")

    fireEvent.click(toggle)
    expect(toggle.getAttribute("aria-expanded")).toBe("true")

    const list = screen.getByRole("list", { name: "Flujo de fondos" })
    expect(within(list).getByText("dic 26")).toBeTruthy()
    expect(within(list).getByText(/Entra \$\s*500\.000/)).toBeTruthy()
    expect(within(list).getByText(/Sale \$\s*200\.000/)).toBeTruthy()
    expect(within(list).getByText("Sin movimientos")).toBeTruthy()
  })

  it("sincroniza hover y click de la tabla desktop con el gráfico y el inspector", () => {
    const { container } = render(<FundsFlow view={BASE_VIEW} />)

    const table = container.querySelector("table")!
    const decRow = within(table).getByText("dic 26").closest("tr")!

    fireEvent.mouseEnter(decRow)
    expect(decRow.getAttribute("data-active")).toBe("true")
    expect(screen.getByTestId("cashflow-chart").getAttribute("data-active-key")).toBe("2026-12")

    fireEvent.click(decRow)
    expect(decRow.getAttribute("aria-selected")).toBe("true")

    // Segundo click suelta la selección
    fireEvent.click(decRow)
    expect(decRow.getAttribute("aria-selected")).toBe("false")
  })

  it("saca Vencido de la tabla y lo muestra como strip accionable apuntando a /egresos o /ingresos", () => {
    // Sólo ingresos vencidos -> /ingresos?status=overdue
    const { container, rerender } = render(
      <FundsFlow
        view={{
          ...BASE_VIEW,
          overdue: {
            incomeCents: 100_000_00,
            expenseCents: 0,
            netCents: 100_000_00,
            incomeCount: 1,
            expenseCount: 0,
            unconvertedUsdIncomeCents: 0,
            unconvertedUsdExpenseCents: 0,
          },
        }}
      />,
    )

    const table = container.querySelector("table")!
    expect(within(table).queryByText("Vencido")).toBeNull()

    const incomeLink = screen.getByRole("link", { name: /Vencido:.*Entra/ })
    expect(incomeLink.getAttribute("href")).toBe("/ingresos?status=overdue")

    // Egresos + ingresos vencidos -> /egresos?status=overdue
    rerender(
      <FundsFlow
        view={{
          ...BASE_VIEW,
          overdue: {
            incomeCents: 12_000_00,
            expenseCents: 45_000_00,
            netCents: -33_000_00,
            incomeCount: 1,
            expenseCount: 2,
            unconvertedUsdIncomeCents: 0,
            unconvertedUsdExpenseCents: 0,
          },
        }}
      />,
    )

    const mixedLink = screen.getByRole("link", { name: /Vencido:.*Sale.*Entra/ })
    expect(mixedLink.getAttribute("href")).toBe("/egresos?status=overdue")
    expect(mixedLink.textContent).toMatch(/45\.000/)
    expect(mixedLink.textContent).toMatch(/12\.000/)
  })

  it("preserva las alertas de saldo negativo y falta de cotización USD", () => {
    render(
      <FundsFlow
        view={{
          ...BASE_VIEW,
          missingRateForUsd: true,
          negativeAlert: {
            periodKey: "2027-01",
            periodLabel: "enero 2027",
            shortageCents: 142_000_00,
            includesOverdue: true,
          },
        }}
      />,
    )

    const alert = screen.getByRole("alert")
    expect(alert.textContent).toContain("En enero 2027 te faltarían")
    expect(alert.textContent).toMatch(/142\.000/)
    expect(alert.textContent).toContain("(contando lo vencido)")

    expect(screen.getByRole("status").textContent).toContain("Sin cotización oficial del dólar")
  })
})
