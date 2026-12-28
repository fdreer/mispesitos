// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { MovementList } from "@/components/movement-list"
import { parseMovementQuery } from "@/lib/movement-query"
import type { Category, MovementInstallmentItem, MovementListItem } from "@/server/queries"

const mockPush = vi.fn()
const mockFetchMovementDetail = vi.fn()
const mockFetchMovementListPage = vi.fn()
const mockFetchCardOptions = vi.fn()
const mockDeleteMovement = vi.fn()
const mockPatchMovement = vi.fn()
const mockSetInstallmentPaid = vi.fn()
let isDesktopMock = true

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: vi.fn() }),
}))

vi.mock("@/hooks/use-media-query", () => ({
  useMediaQuery: () => isDesktopMock,
}))

vi.mock("@/components/new-movement-button", () => ({
  useNewMovementCardOptions: () => [],
}))

vi.mock("@/server/actions/movements", () => ({
  fetchMovementDetail: (...args: unknown[]) => mockFetchMovementDetail(...args),
  fetchMovementListPage: (...args: unknown[]) => mockFetchMovementListPage(...args),
  fetchCardOptions: (...args: unknown[]) => mockFetchCardOptions(...args),
  deleteMovement: (...args: unknown[]) => mockDeleteMovement(...args),
  patchMovement: (...args: unknown[]) => mockPatchMovement(...args),
  setInstallmentPaid: (...args: unknown[]) => mockSetInstallmentPaid(...args),
}))

const TODAY = "2026-04-20"

const CATEGORIES: Category[] = [
  {
    id: "cat-1",
    name: "Hogar",
    kind: "expense",
    archived: false,
    parentId: null,
    color: null,
    icon: null,
  },
  {
    id: "cat-inc",
    name: "Sueldo",
    kind: "income",
    archived: false,
    parentId: null,
    color: null,
    icon: null,
  },
]

const GROUPED_MULTI: MovementListItem = {
  id: "mov-multi",
  kind: "expense",
  description: "Heladera",
  categoryId: "cat-1",
  date: "2026-03-01",
  currency: "ARS",
  amountCents: 300_000_00,
  creditCardId: null,
  tags: [],
  installments: [
    {
      id: "ins-1",
      movementId: "mov-multi",
      number: 1,
      amountCents: 100_000_00,
      dueDate: "2026-03-10",
      paid: true,
      paidDate: "2026-03-10",
      statementId: null,
      statementPeriod: null,
    },
    {
      id: "ins-2",
      movementId: "mov-multi",
      number: 2,
      amountCents: 100_000_00,
      dueDate: "2026-04-10",
      paid: false,
      paidDate: null,
      statementId: null,
      statementPeriod: null,
    },
    {
      id: "ins-3",
      movementId: "mov-multi",
      number: 3,
      amountCents: 100_000_00,
      dueDate: "2026-05-10",
      paid: false,
      paidDate: null,
      statementId: null,
      statementPeriod: null,
    },
  ],
}

const GROUPED_SINGLE: MovementListItem = {
  id: "mov-single",
  kind: "expense",
  description: "Café",
  categoryId: "cat-1",
  date: "2026-04-18",
  currency: "ARS",
  amountCents: 4_500_00,
  creditCardId: null,
  tags: [],
  installments: [
    {
      id: "ins-s1",
      movementId: "mov-single",
      number: 1,
      amountCents: 4_500_00,
      dueDate: "2026-04-18",
      paid: true,
      paidDate: "2026-04-18",
      statementId: null,
      statementPeriod: null,
    },
  ],
}

const GROUPED_CARD: MovementListItem = {
  id: "mov-card",
  kind: "expense",
  description: "Notebook",
  categoryId: "cat-1",
  date: "2026-04-05",
  currency: "ARS",
  amountCents: 500_000_00,
  creditCardId: "card-visa",
  tags: [],
  installments: [
    {
      id: "ins-c1",
      movementId: "mov-card",
      number: 1,
      amountCents: 250_000_00,
      dueDate: "2026-05-05",
      paid: false,
      paidDate: null,
      statementId: "st-1",
      statementPeriod: "2026-05",
    },
    {
      id: "ins-c2",
      movementId: "mov-card",
      number: 2,
      amountCents: 250_000_00,
      dueDate: "2026-06-05",
      paid: false,
      paidDate: null,
      statementId: "st-2",
      statementPeriod: "2026-06",
    },
  ],
}

const GROUPED_ZERO_INST: MovementListItem = {
  id: "mov-zero",
  kind: "income",
  description: "Ajuste",
  categoryId: "cat-inc",
  date: "2026-04-12",
  currency: "ARS",
  amountCents: 10_000_00,
  creditCardId: null,
  tags: [],
  installments: [],
}

const INSTALLMENT_ITEM: MovementInstallmentItem = {
  installmentId: "ins-2",
  number: 2,
  totalInstallments: 3,
  paidInstallmentsCount: 1,
  amountCents: 100_000_00,
  dueDate: "2026-04-10",
  paid: false,
  paidDate: null,
  statementId: null,
  statementPeriod: null,
  movementId: "mov-multi",
  kind: "expense",
  description: "Heladera",
  categoryId: "cat-1",
  date: "2026-03-01",
  currency: "ARS",
  movementAmountCents: 300_000_00,
  creditCardId: null,
  tags: [],
}

afterEach(() => {
  isDesktopMock = true
  cleanup()
  vi.clearAllMocks()
})

describe("MovementList", () => {
  it("en vista movimientos muestra chevron sólo con >1 cuota, despliega inline y abre el detalle sin 'Cuota seleccionada'", () => {
    render(
      <MovementList
        view="movements"
        movements={[GROUPED_MULTI, GROUPED_SINGLE]}
        categories={CATEGORIES}
        today={TODAY}
        kind="expense"
        emptyMessage="Sin movimientos"
      />,
    )

    const expandBtn = screen.getByRole("button", { name: "Ver cuotas de Heladera" })
    expect(expandBtn.getAttribute("aria-expanded")).toBe("false")
    expect(screen.queryByRole("button", { name: /cuotas de Café/i })).toBeNull()

    fireEvent.click(expandBtn)
    expect(expandBtn.getAttribute("aria-expanded")).toBe("true")
    expect(screen.getByText("Cuota 1")).toBeTruthy()
    expect(screen.getByText("Cuota 2")).toBeTruthy()
    expect(screen.getByText("Cuota 3")).toBeTruthy()
    expect(mockFetchMovementDetail).not.toHaveBeenCalled()

    const quickPayBtn = screen.getByRole("button", { name: "Pagar cuota 2/3 de Heladera" })
    expect(quickPayBtn.getAttribute("title")).toBe("Pagar cuota 2/3")

    fireEvent.click(screen.getByText("Heladera"))
    expect(screen.getByRole("heading", { name: "Plan de cuotas" })).toBeTruthy()
    expect(screen.queryByRole("region", { name: "Cuota 2 de 3" })).toBeNull()
    expect(mockFetchMovementDetail).not.toHaveBeenCalled()
  })

  it("en vista movimientos no muestra pago rápido en compras con tarjeta, muestra 'Cobrado' en ingresos y omite tooltip de varias cuotas con 0 cuotas", () => {
    render(
      <MovementList
        view="movements"
        movements={[GROUPED_CARD, GROUPED_ZERO_INST]}
        categories={CATEGORIES}
        cards={[{ id: "card-visa", name: "Visa", archived: false }]}
        today={TODAY}
        kind="all"
        emptyMessage="Sin movimientos"
      />,
    )

    // Compra con tarjeta no tiene botón de pago rápido.
    expect(screen.queryByRole("button", { name: /Pagar.*Notebook/i })).toBeNull()

    // Movimiento de ingreso con 0 cuotas muestra "Cobrado" y no muestra tooltip de varias cuotas.
    expect(screen.getByText("Cobrado")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /cuotas de Ajuste/i })).toBeNull()
    const dates = screen.getAllByText("12/04/2026")
    expect(dates.length).toBeGreaterThanOrEqual(1)
    expect(dates.every((el) => el.getAttribute("title") === null)).toBe(true)
  })

  it("en móvil renderiza cards agrupadas y soporta 'Cargar más' en vista movimientos", async () => {
    isDesktopMock = false
    mockFetchMovementListPage.mockResolvedValueOnce({
      view: "movements",
      items: [GROUPED_SINGLE],
      page: 2,
      totalPages: 2,
      totalCount: 2,
    })

    render(
      <MovementList
        view="movements"
        movements={[GROUPED_MULTI]}
        categories={CATEGORIES}
        today={TODAY}
        kind="expense"
        query={parseMovementQuery({}, "due")}
        page={1}
        totalPages={2}
        totalCount={2}
        emptyMessage="Sin movimientos"
      />,
    )

    expect(screen.getByText("1/3")).toBeTruthy()
    expect(screen.getByText("Op. 01/03")).toBeTruthy()

    const loadMoreBtn = screen.getByRole("button", { name: "Cargar más" })
    fireEvent.click(loadMoreBtn)

    expect(await screen.findByText("Café")).toBeTruthy()
    expect(mockFetchMovementListPage).toHaveBeenCalledTimes(1)
  })

  it("en móvil agrupando por operación muestra la próxima cuota vencida si difiere del día", () => {
    isDesktopMock = false
    render(
      <MovementList
        view="movements"
        movements={[GROUPED_MULTI]}
        categories={CATEGORIES}
        today={TODAY}
        kind="expense"
        query={parseMovementQuery({ sort: "date" }, "due")}
        emptyMessage="Sin movimientos"
      />,
    )

    expect(screen.getByText("Venció 10/04")).toBeTruthy()
  })

  it("en vista cuotas no renderiza columna de chevron y al abrir el detalle resalta la cuota seleccionada", async () => {
    mockFetchMovementDetail.mockResolvedValueOnce(GROUPED_MULTI)

    render(
      <MovementList
        view="installments"
        movements={[INSTALLMENT_ITEM]}
        categories={CATEGORIES}
        today={TODAY}
        kind="expense"
        emptyMessage="Sin cuotas"
      />,
    )

    expect(screen.queryByRole("button", { name: /Ver cuotas de/i })).toBeNull()

    fireEvent.click(screen.getByText("Heladera"))
    const selectedSection = await screen.findByRole("region", { name: "Cuota 2 de 3" })
    expect(selectedSection).toBeTruthy()
    expect(mockFetchMovementDetail).toHaveBeenCalledTimes(1)
    expect(mockFetchMovementDetail).toHaveBeenCalledWith("mov-multi")
  })
})
