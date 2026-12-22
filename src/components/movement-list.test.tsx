// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"

import { MovementList } from "@/components/movement-list"
import { parseMovementQuery } from "@/lib/movement-query"
import type { CardOption } from "@/server/card-queries"
import type { MovementInstallmentItem, MovementListItem } from "@/server/queries"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  patchMovement: vi.fn(async () => ({ ok: true })),
  setInstallmentPaid: vi.fn(async () => ({ ok: true })),
  fetchCardOptions: vi.fn(async (): Promise<CardOption[]> => []),
  fetchMovementDetail: vi.fn(async (): Promise<MovementListItem | null> => null),
  fetchMovementListPage: vi.fn(async () => ({
    items: [] as MovementInstallmentItem[],
    page: 2,
    totalPages: 2,
    totalCount: 2,
  })),
}))

vi.mock("@/server/actions/movements", () => ({
  setInstallmentPaid: mocks.setInstallmentPaid,
  fetchCardOptions: mocks.fetchCardOptions,
  fetchMovementDetail: mocks.fetchMovementDetail,
  fetchMovementListPage: mocks.fetchMovementListPage,
  deleteMovement: async () => ({ ok: true }),
  createMovement: async () => ({ ok: true }),
  updateMovement: async () => ({ ok: true }),
  patchMovement: mocks.patchMovement,
}))

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {}, push: mocks.push }),
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.scrollIntoView ??= () => {}

afterEach(() => {
  cleanup()
  mocks.patchMovement.mockClear()
  window.localStorage.clear()
  mocks.push.mockClear()
  mocks.setInstallmentPaid.mockClear()
  mocks.fetchCardOptions.mockClear()
  mocks.fetchMovementDetail.mockReset()
  mocks.fetchMovementDetail.mockResolvedValue(null)
  mocks.fetchMovementListPage.mockClear()
})

const CATEGORIAS = [
  {
    id: "cat-1",
    name: "Freelance",
    kind: "income" as const,
    archived: false,
    parentId: null,
    color: null,
    icon: null,
  },
  {
    id: "cat-2",
    name: "Comida",
    kind: "expense" as const,
    archived: false,
    parentId: null,
    color: null,
    icon: null,
  },
]

const CUOTA_1: MovementInstallmentItem = {
  installmentId: "cuo-1",
  number: 1,
  totalInstallments: 2,
  paidInstallmentsCount: 1,
  amountCents: 100_000,
  dueDate: "2026-08-11",
  paid: false,
  paidDate: null,
  statementId: null,
  statementPeriod: null,
  movementId: "mov-1",
  kind: "income",
  description: "Proyecto",
  categoryId: "cat-1",
  date: "2026-08-01",
  currency: "ARS",
  movementAmountCents: 200_000,
  creditCardId: null,
  tags: [],
}

const CUOTA_2: MovementInstallmentItem = {
  ...CUOTA_1,
  installmentId: "cuo-2",
  number: 2,
  dueDate: "2026-09-11",
  paid: true,
  paidDate: "2026-09-11",
}

const DETALLE_PROYECTO: MovementListItem = {
  id: "mov-1",
  kind: "income",
  description: "Proyecto",
  categoryId: "cat-1",
  date: "2026-08-01",
  currency: "ARS",
  amountCents: 200_000,
  creditCardId: null,
  tags: [],
  installments: [
    {
      id: "cuo-1",
      movementId: "mov-1",
      number: 1,
      dueDate: "2026-08-11",
      amountCents: 100_000,
      paid: false,
      paidDate: null,
      statementId: null,
      statementPeriod: null,
    },
    {
      id: "cuo-2",
      movementId: "mov-1",
      number: 2,
      dueDate: "2026-09-11",
      amountCents: 100_000,
      paid: true,
      paidDate: "2026-09-11",
      statementId: null,
      statementPeriod: null,
    },
  ],
}

const CUOTA_UNICA: MovementInstallmentItem = {
  installmentId: "cuo-gasto",
  number: 1,
  totalInstallments: 1,
  paidInstallmentsCount: 1,
  amountCents: 850_000,
  dueDate: "2026-08-11",
  paid: true,
  paidDate: "2026-08-11",
  statementId: null,
  statementPeriod: null,
  movementId: "mov-gasto",
  kind: "expense",
  description: "Almuerzo en la U",
  categoryId: "cat-2",
  date: "2026-08-11",
  currency: "ARS",
  movementAmountCents: 850_000,
  creditCardId: null,
  tags: [{ id: "tag-1", name: "Hormiga", color: "amarillo" }],
}

function celdas(fila: Element): string[] {
  return [...fila.children].map((c) => (c.textContent ?? "").replace(/\u00a0/g, " ").trim())
}

describe("MovementList (1 cuota = 1 fila)", () => {
  it("renderiza cada cuota como fila independiente con doble fecha, badge N/Total y sin acordeón", () => {
    const { container } = render(
      <MovementList
        movements={[CUOTA_1, CUOTA_2]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="income"
      />,
    )

    const filas = [...container.querySelectorAll("tbody tr")]
    expect(filas).toHaveLength(2)

    const f1 = celdas(filas[0])
    expect(f1[0]).toBe("01/08/2026") // Operación
    expect(f1[1]).toBe("Vence 11/08/2026") // Pago / Vto.
    expect(f1[2]).toContain("Proyecto")
    expect(f1[2]).toContain("1/2")
    expect(f1[3]).toBe("Freelance")
    expect(f1[4]).toBe("$ 1.000,00")
    expect(f1[5]).toBe("Pendiente")

    const f2 = celdas(filas[1])
    expect(f2[0]).toBe("01/08/2026")
    expect(f2[1]).toBe("11/09/2026")
    expect(f2[2]).toContain("2/2")
    expect(f2[5]).toBe("Cobrada")
  })

  it("marca cuota vencida en rojo con 'Venció' y badge 'Vencida'", () => {
    const { container } = render(
      <MovementList
        movements={[CUOTA_1]}
        categories={CATEGORIAS}
        today="2026-12-01"
        emptyMessage="vacío"
        kind="income"
      />,
    )

    const f1 = celdas(container.querySelectorAll("tbody tr")[0])
    expect(f1[1]).toBe("Venció 11/08/2026")
    expect(f1[5]).toBe("Vencida")
  })

  it("clickear una fila abre el modal de detalle con el total, la cuota destacada y el plan de cuotas", async () => {
    mocks.fetchMovementDetail.mockResolvedValue(DETALLE_PROYECTO)

    const { container } = render(
      <MovementList
        movements={[CUOTA_1, CUOTA_2]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="income"
      />,
    )

    fireEvent.click(within(container.querySelector("table")!).getAllByText("Proyecto")[0])

    const dialog = screen.getByRole("dialog")
    const text = (dialog.textContent ?? "").replace(/\u00a0/g, " ")
    expect(text).toContain("+$ 2.000")
    expect(text).toContain("1/2 cobradas")
    expect(text).toContain("Cuota 1/2")

    await waitFor(() => {
      expect(dialog.querySelector('li[data-selected="true"]')).toBeTruthy()
    })
    expect(mocks.fetchMovementDetail).toHaveBeenCalledWith("mov-1")
  })

  it("cobrar desde la fila actúa directamente sobre esa cuota", async () => {
    const { container } = render(
      <MovementList
        movements={[CUOTA_1, CUOTA_2]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="income"
      />,
    )

    const tabla = within(container.querySelector("table")!)
    const cobrar = tabla.getByRole("button", { name: "Cobrar cuota 1/2 de Proyecto" })
    expect(cobrar.textContent).toBe("Cobrar")

    await act(async () => {
      fireEvent.click(cobrar)
    })

    expect(mocks.setInstallmentPaid).toHaveBeenCalledWith("cuo-1", true, undefined)
  })

  it("eliminar una operación en cuotas deja explícito en la confirmación que borra las N cuotas", () => {
    const { container } = render(
      <MovementList
        movements={[CUOTA_1]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="income"
      />,
    )

    const tabla = within(container.querySelector("table")!)
    fireEvent.click(tabla.getByRole("button", { name: "Acciones de Proyecto" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Eliminar operación" }))

    const alert = screen.getByRole("alertdialog")
    expect(alert.textContent).toContain("¿Borrar “Proyecto”?")
    expect(alert.textContent).toContain("sus 2 cuotas")
  })

  it("en móvil agrupa cuotas por fecha efectiva con subtotales diarios y muestra Op. si difiere", () => {
    render(
      <MovementList
        movements={[CUOTA_UNICA, CUOTA_1]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="all"
      />,
    )

    const hoyGroup = screen.getByRole("region", { name: "Hoy" })
    const hoyText = (hoyGroup.textContent ?? "").replace(/\u00a0/g, " ")
    // -$8.500 + $1.000 = -$7.500
    expect(hoyText).toContain("-$ 7.500")

    const tarjetaProyecto = screen.getByRole("article", { name: "Proyecto" })
    expect(tarjetaProyecto.textContent).toContain("1/2")
    expect(tarjetaProyecto.textContent).toContain("Op. 01/08")
  })

  it("muestra enlace directo al resumen en el popover de estado para cuotas de tarjeta", () => {
    const cuotaTarjeta: MovementInstallmentItem = {
      ...CUOTA_UNICA,
      installmentId: "cuo-tc",
      movementId: "mov-tc",
      description: "Notebook",
      creditCardId: "card-1",
      statementId: "stmt-1",
      statementPeriod: "2026-10",
      paid: false,
      paidDate: null,
    }

    const { container } = render(
      <MovementList
        movements={[cuotaTarjeta]}
        categories={CATEGORIAS}
        cards={[{ id: "card-1", name: "Visa", archived: false }]}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="expense"
      />,
    )

    const tabla = within(container.querySelector("table")!)
    fireEvent.click(tabla.getByRole("button", { name: "Estado de Notebook" }))
    const link = screen.getByRole("link", { name: /Resumen/ })
    expect(link.getAttribute("href")).toBe("/tarjetas/card-1?periodo=2026-10")
  })

  it("soporta 'Cargar más' en móvil deduplicando por installmentId", async () => {
    mocks.fetchMovementListPage.mockResolvedValueOnce({
      items: [CUOTA_2],
      page: 2,
      totalPages: 2,
      totalCount: 2,
    })

    render(
      <MovementList
        movements={[CUOTA_1]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="income"
        query={parseMovementQuery({}, "effectiveDate")}
        page={1}
        totalPages={2}
        totalCount={2}
      />,
    )

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Cargar más" }))
    })

    expect(mocks.fetchMovementListPage).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole("article", { name: "Proyecto" })).toHaveLength(2)
  })
})
