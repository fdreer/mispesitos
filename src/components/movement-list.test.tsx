// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"

import { MovementList } from "@/components/movement-list"
import { parseMovementQuery } from "@/lib/movement-query"
import type { CardOption } from "@/server/card-queries"
import type { MovementWithInstallments } from "@/server/queries"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  patchMovement: vi.fn(async () => ({ ok: true })),
  setInstallmentPaid: vi.fn(async () => ({ ok: true })),
  fetchCardOptions: vi.fn(async (): Promise<CardOption[]> => []),
  fetchMovementListPage: vi.fn(async () => ({
    items: [] as MovementWithInstallments[],
    page: 2,
    totalPages: 2,
    totalCount: 2,
  })),
}))

vi.mock("@/server/actions/movements", () => ({
  setInstallmentPaid: mocks.setInstallmentPaid,
  fetchCardOptions: mocks.fetchCardOptions,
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
  mocks.fetchMovementListPage.mockClear()
})

const CATEGORIAS = [
  { id: "cat-1", name: "Freelance", kind: "income" as const, archived: false, parentId: null, color: null, icon: null },
]

const SELLOS = { createdAt: new Date(0), updatedAt: new Date(0) }

const MOVIMIENTO: MovementWithInstallments = {
  id: "mov-1",
  userId: "u",
  kind: "income",
  description: "Proyecto",
  categoryId: "cat-1",
  date: "2026-08-11",
  currency: "ARS",
  amountCents: 200000,
  rate: "1",
  direction: null,
  creditCardId: null,
  apiTokenId: null,
  ...SELLOS,
  tags: [],
  installments: [
    {
      id: "cuo-1",
      movementId: "mov-1",
      userId: "u",
      number: 1,
      dueDate: "2026-08-11",
      amountCents: 100000,
      paid: false,
      paidDate: null,
      statementId: null,
      statementPeriod: null,
      ...SELLOS,
    },
    {
      id: "cuo-2",
      movementId: "mov-1",
      userId: "u",
      number: 2,
      dueDate: "2026-09-11",
      amountCents: 100000,
      paid: true,
      paidDate: "2026-09-11",
      statementId: null,
      statementPeriod: null,
    },
  ],
}

function celdas(fila: Element): string[] {
  return [...fila.children].map((c) => (c.textContent ?? "").replace(/ /g, " ").trim())
}

describe("MovementList", () => {
  it("las cuotas caen en las mismas columnas que el movimiento", () => {
    const { container } = render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
      />,
    )

    fireEvent.click(within(container.querySelector("table")!).getByText("Proyecto"))

    const filas = [...container.querySelectorAll("tbody tr")]
    expect(filas).toHaveLength(3)

    for (const fila of filas) {
      const ancho = [...fila.children].reduce(
        (acc, c) => acc + Number((c as HTMLTableCellElement).colSpan || 1),
        0,
      )
      expect(ancho).toBe(7)
    }

    const movimiento = celdas(filas[0])
    expect(movimiento[1]).toBe("11/08/2026")
    expect(movimiento[2]).toBe("Proyecto")
    expect(movimiento[3]).toBe("Freelance")
    expect(movimiento[4]).toBe("$ 2.000,00")

    const cuota1 = celdas(filas[1])
    expect(cuota1[1]).toBe("11/08/2026")
    expect(cuota1[2]).toBe("Cuota 1")
    expect(cuota1[4]).toBe("$ 1.000,00")
    expect(cuota1[5]).toBe("Marcar cobrada")

    const cuota2 = celdas(filas[2])
    expect(cuota2[1]).toBe("11/09/2026")
    expect(cuota2[2]).toBe("Cuota 2")
    expect(cuota2[4]).toBe("$ 1.000,00")
    expect(cuota2[5]).toBe("Cobrada · 11/09")
  })

  it("una cuota impaga con vencimiento pasado se marca como vencida", () => {
    const { container } = render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-12-01"
        emptyMessage="vacío"
      />,
    )

    fireEvent.click(within(container.querySelector("table")!).getByText("Proyecto"))

    const filas = [...container.querySelectorAll("tbody tr")]
    expect(celdas(filas[1])[2]).toBe("Cuota 1 vencida")
    expect(celdas(filas[2])[2]).toBe("Cuota 2")
  })

  it("editar, desde el menú ⋯, abre el formulario con el movimiento ya cargado", () => {
    const { container } = render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
      />,
    )

    const tabla = within(container.querySelector("table")!)
    fireEvent.click(tabla.getByRole("button", { name: "Acciones de Proyecto" }))

    const borrar = screen.getByRole("menuitem", { name: "Borrar" })
    expect(borrar.getAttribute("data-variant")).toBe("destructive")

    fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }))

    expect(screen.getByRole("dialog").textContent).toContain("Editar ingreso")
    expect(screen.getByLabelText<HTMLInputElement>("Descripción").value).toBe("Proyecto")
    expect(screen.getByLabelText<HTMLInputElement>("Importe").value).toBe("2.000")
    expect(tabla.getByText("Proyecto").closest("tr")?.getAttribute("aria-expanded")).toBe("false")
  })

  it("borrar, desde el menú ⋯, pide confirmación", () => {
    const { container } = render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
      />,
    )

    const tabla = within(container.querySelector("table")!)
    fireEvent.click(tabla.getByRole("button", { name: "Acciones de Proyecto" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Borrar" }))

    expect(screen.getByRole("alertdialog").textContent).toContain("¿Borrar “Proyecto”?")
  })

  it("cobrar desde la fila marca la próxima cuota impaga y no despliega nada", async () => {
    const { container } = render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
      />,
    )

    const tabla = within(container.querySelector("table")!)
    const cobrar = tabla.getByRole("button", { name: "Cobrar cuota 1/2 de Proyecto" })
    expect(cobrar.textContent).toBe("Cobrar")

    await act(async () => {
      fireEvent.click(cobrar)
    })

    expect(mocks.setInstallmentPaid).toHaveBeenCalledWith("cuo-1", true, undefined)
    expect(container.querySelectorAll("tbody tr")).toHaveLength(1)
  })

  it("un movimiento todo pago no ofrece pagar", () => {
    const pagado = {
      ...MOVIMIENTO,
      installments: MOVIMIENTO.installments.map((i) => ({ ...i, paid: true, paidDate: "2026-08-11" })),
    }
    render(
      <MovementList movements={[pagado]} categories={CATEGORIAS} today="2026-08-11" emptyMessage="vacío" />,
    )

    expect(screen.queryByRole("button", { name: /^Cobrar/ })).toBeNull()
  })

  it("en móvil agrupa por día con total neto, muestra badge principal y abre el detalle al tocar", async () => {
    const gastosHoy: MovementWithInstallments = {
      ...MOVIMIENTO,
      id: "mov-gasto",
      kind: "expense",
      description: "Almuerzo en la U",
      date: "2026-08-11",
      amountCents: 850_000,
      tags: [{ id: "tag-1", name: "Hormiga", color: "amarillo" }],
      installments: [
        {
          id: "cuo-gasto",
          movementId: "mov-gasto",
          userId: "u",
          number: 1,
          dueDate: "2026-08-11",
          amountCents: 850_000,
          paid: true,
          paidDate: "2026-08-11",
          statementId: null,
          statementPeriod: null,
        },
      ],
    }
    const ingresoAyer: MovementWithInstallments = {
      ...MOVIMIENTO,
      id: "mov-ayer",
      kind: "income",
      description: "Proyecto",
      date: "2026-08-10",
      amountCents: 200_000,
    }

    render(
      <MovementList
        movements={[gastosHoy, ingresoAyer]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="all"
      />,
    )

    const hoyGroup = screen.getByRole("region", { name: "Hoy" })
    expect((hoyGroup.textContent ?? "").replace(/\u00a0/g, " ")).toContain("-$ 8.500")
    const ayerGroup = screen.getByRole("region", { name: "Ayer" })
    expect((ayerGroup.textContent ?? "").replace(/\u00a0/g, " ")).toContain("+$ 2.000")

    const tarjetaAlmuerzo = screen.getByRole("article", { name: "Almuerzo en la U" })
    expect(tarjetaAlmuerzo.textContent).toContain("Hormiga")
    expect((tarjetaAlmuerzo.textContent ?? "").replace(/\u00a0/g, " ")).toContain("-$ 8.500")

    const tarjetaProyecto = screen.getByRole("article", { name: "Proyecto" })
    expect(tarjetaProyecto.textContent).toContain("Cuota 1/2")
    expect(tarjetaProyecto.textContent).toContain("Freelance")
    expect((tarjetaProyecto.textContent ?? "").replace(/\u00a0/g, " ")).toContain("+$ 2.000")

    fireEvent.click(screen.getByRole("button", { name: "Ver detalle de Proyecto" }))

    const dialog = screen.getByRole("dialog")
    expect(dialog.textContent).toContain("Proyecto")
    expect(dialog.textContent).toContain("10/08/2026")
    expect(within(dialog).getByText(/Cuota\s+1/)).toBeTruthy()
    expect(within(dialog).getByRole("button", { name: "Cobrar cuota 1/2 de Proyecto" })).toBeTruthy()
    expect(within(dialog).getByRole("button", { name: "Editar" })).toBeTruthy()
    expect(within(dialog).getByRole("button", { name: "Eliminar" })).toBeTruthy()

    fireEvent.click(within(dialog).getByRole("button", { name: "Editar" }))
    expect(screen.getByRole("dialog").textContent).toContain("Editar ingreso")
  })

  it("en móvil muestra tarjeta de crédito, badge Vencido, apilado USD en el día y confirma Eliminar desde el detalle", () => {
    const vencidoUsd: MovementWithInstallments = {
      ...MOVIMIENTO,
      id: "mov-usd",
      kind: "expense",
      description: "Vuelo",
      date: "2026-08-11",
      currency: "USD",
      amountCents: 120_00,
      creditCardId: "card-1",
      tags: [],
      installments: [
        {
          id: "cuo-usd",
          movementId: "mov-usd",
          userId: "u",
          number: 1,
          dueDate: "2026-08-01",
          amountCents: 120_00,
          paid: false,
          paidDate: null,
          statementId: null,
          statementPeriod: null,
        },
      ],
    }
    const compraArs: MovementWithInstallments = {
      ...MOVIMIENTO,
      id: "mov-ars",
      kind: "expense",
      description: "Café",
      date: "2026-08-11",
      currency: "ARS",
      amountCents: 500_00,
      tags: [],
      installments: [
        {
          id: "cuo-ars",
          movementId: "mov-ars",
          userId: "u",
          number: 1,
          dueDate: "2026-08-11",
          amountCents: 500_00,
          paid: true,
          paidDate: "2026-08-11",
          statementId: null,
          statementPeriod: null,
        },
      ],
    }

    render(
      <MovementList
        movements={[vencidoUsd, compraArs]}
        categories={[
          ...CATEGORIAS,
          { id: "cat-1", name: "Viajes", kind: "expense", archived: false, parentId: null, color: null, icon: null },
        ]}
        cards={[
          { id: "card-1", name: "Visa Galicia", archived: false },
        ]}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="all"
      />,
    )

    const hoyGroup = screen.getByRole("region", { name: "Hoy" })
    const hoyText = (hoyGroup.textContent ?? "").replace(/\u00a0/g, " ")
    expect(hoyText).toContain("-$ 500")
    expect(hoyText).toContain("-US$ 120")

    const vueloCard = screen.getByRole("article", { name: "Vuelo" })
    expect(vueloCard.textContent).toContain("Vencido")
    expect(vueloCard.textContent).toContain("Visa Galicia")

    fireEvent.click(screen.getByRole("button", { name: "Ver detalle de Vuelo" }))
    const detail = screen.getByRole("dialog")
    expect(detail.textContent).toContain("Visa Galicia")

    fireEvent.click(within(detail).getByRole("button", { name: "Eliminar" }))
    expect(screen.getByRole("alertdialog").textContent).toContain("¿Borrar “Vuelo”?")
  })

  it("en la tabla de escritorio con kind='all' muestra importes con signo + y -", () => {
    const gasto: MovementWithInstallments = {
      ...MOVIMIENTO,
      id: "mov-exp",
      kind: "expense",
      description: "Café",
      amountCents: 350_000,
    }
    const { container } = render(
      <MovementList
        movements={[MOVIMIENTO, gasto]}
        categories={[
          ...CATEGORIAS,
          { id: "cat-exp", name: "Comida", kind: "expense", archived: false, parentId: null, color: null, icon: null },
        ]}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="all"
      />,
    )

    const filas = [...container.querySelectorAll("tbody tr")]
    expect(filas[0].querySelector('[data-col="paymentMethod"]')?.textContent).toBe("—")
    expect(
      (filas[0].querySelector('[data-col="amount"]')?.textContent ?? "").replace(/\u00a0/g, " "),
    ).toBe("+$ 2.000,00")
    expect(filas[1].querySelector('[data-col="paymentMethod"]')?.textContent).toBe(
      "Efectivo / débito",
    )
    expect(
      (filas[1].querySelector('[data-col="amount"]')?.textContent ?? "").replace(/\u00a0/g, " "),
    ).toBe("-$ 3.500,00")
  })

  it("usa plurales correctos en los badges de estado e incluye un icono", () => {
    const { container } = render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
      />,
    )
    const tabla = within(container.querySelector("table")!)
    const badge = tabla.getByText("1 pendiente").closest("[data-slot='badge']")!
    expect(badge.querySelector("svg")).toBeTruthy()

    cleanup()

    const dosVencidas: MovementWithInstallments = {
      ...MOVIMIENTO,
      installments: MOVIMIENTO.installments.map((i) => ({ ...i, paid: false, paidDate: null })),
    }
    const { container: c2 } = render(
      <MovementList
        movements={[dosVencidas]}
        categories={CATEGORIAS}
        today="2026-12-01"
        emptyMessage="vacío"
      />,
    )
    expect(within(c2.querySelector("table")!).getByText("2 vencidas")).toBeTruthy()
  })

  it("no muestra filas de período ni agrupación, solo filas de movimientos", () => {
    const vencido: MovementWithInstallments = {
      ...MOVIMIENTO,
      id: "m-v",
      kind: "expense",
      description: "Luz",
      installments: [
        { ...MOVIMIENTO.installments[0], id: "i-v", movementId: "m-v", dueDate: "2026-08-01", paid: false },
      ],
    }
    const semana: MovementWithInstallments = {
      ...MOVIMIENTO,
      id: "m-s",
      kind: "expense",
      description: "Gas",
      installments: [
        { ...MOVIMIENTO.installments[0], id: "i-s", movementId: "m-s", dueDate: "2026-08-14", paid: false },
      ],
    }

    const { container } = render(
      <MovementList
        movements={[vencido, semana]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="expense"
        groupBy="due"
      />,
    )

    const tabla = within(container.querySelector("table")!)
    expect(tabla.queryByText("Vencidos · 1")).toBeNull()
    expect(tabla.queryByText("Esta semana · 1")).toBeNull()
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2)

    cleanup()

    const { container: cIng } = render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="income"
        groupBy="month"
      />,
    )
    expect(within(cIng.querySelector("table")!).queryByText("Agosto 2026 · 1")).toBeNull()
    expect(cIng.querySelectorAll("tbody tr")).toHaveLength(1)
  })

  it("en estado vacío ofrece 'Limpiar filtros' o 'Cargar primer egreso'", () => {
    render(
      <MovementList
        movements={[]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="Ningún movimiento entra en el filtro."
        hasActiveFilters
        basePath="/egresos"
      />,
    )
    expect(screen.getByRole("link", { name: "Limpiar filtros" }).getAttribute("href")).toBe(
      "/egresos",
    )

    cleanup()

    render(
      <MovementList
        movements={[]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="Todavía no cargaste ningún egreso."
        hasActiveFilters={false}
        kind="expense"
      />,
    )
    expect(screen.getByRole("button", { name: "Cargar primer egreso" })).toBeTruthy()
  })

  it("en móvil 'Cargar más' trae la página siguiente y la agrega a la lista", async () => {
    const segundo: MovementWithInstallments = {
      ...MOVIMIENTO,
      id: "mov-2",
      description: "Segundo cobro",
    }
    mocks.fetchMovementListPage.mockResolvedValueOnce({
      items: [segundo],
      page: 2,
      totalPages: 2,
      totalCount: 2,
    })

    render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="income"
        query={parseMovementQuery({})}
        page={1}
        totalPages={2}
        totalCount={2}
      />,
    )

    expect(screen.getByText("Mostrando 1 de 2")).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Cargar más" }))
    })

    expect(mocks.fetchMovementListPage).toHaveBeenCalledWith("income", parseMovementQuery({}), 2)
    expect(screen.getByRole("article", { name: "Segundo cobro" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Cargar más" })).toBeNull()
  })

  it("las columnas ocultas en las preferencias no se dibujan y las filas ajustan su ancho", () => {
    window.localStorage.setItem(
      "mispesitos.table.income.v1",
      JSON.stringify({ hidden: ["category", "installments", "nextDue"] }),
    )
    const { container } = render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="income"
        groupBy="month"
      />,
    )
    const tabla = container.querySelector("table")!
    expect(within(tabla).queryByRole("columnheader", { name: /Categoría/ })).toBeNull()

    fireEvent.click(within(tabla).getByText("Proyecto"))
    for (const fila of tabla.querySelectorAll("tbody tr")) {
      const ancho = [...fila.children].reduce(
        (acc, c) => acc + Number((c as HTMLTableCellElement).colSpan || 1),
        0,
      )
      expect(ancho).toBe(6)
    }
  })

  it("las columnas visibles 'Cuotas' y 'Próx. vencimiento' sacan el subtítulo de la descripción", () => {
    window.localStorage.setItem("mispesitos.table.income.v1", JSON.stringify({ hidden: [] }))
    const { container } = render(
      <MovementList movements={[MOVIMIENTO]} categories={CATEGORIAS} today="2026-08-11" emptyMessage="vacío" kind="income" />,
    )
    const fila = container.querySelector("tbody tr")!
    const desc = fila.querySelector('[data-col="description"]')!
    expect(desc.textContent).toBe("Proyecto")
    expect(fila.querySelector('[data-col="installments"]')!.textContent).toBe("1/2")
    expect(fila.querySelector('[data-col="nextDue"]')!.textContent).toBe("Cuota 1/2 · vence hoy")
  })

  it("clickear un encabezado ordena por esa columna y el segundo click invierte", () => {
    const query = parseMovementQuery({}, "date")
    const { container, rerender } = render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="income"
        basePath="/ingresos"
        query={query}
        defaultSort="date"
      />,
    )
    const tabla = within(container.querySelector("table")!)
    expect(tabla.getByRole("columnheader", { name: /Fecha/ }).getAttribute("aria-sort")).toBe(
      "descending",
    )

    fireEvent.click(tabla.getByRole("button", { name: "Importe" }))
    expect(mocks.push).toHaveBeenLastCalledWith("/ingresos?sort=amount")

    rerender(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="income"
        basePath="/ingresos"
        query={parseMovementQuery({ sort: "amount" }, "date")}
        defaultSort="date"
      />,
    )
    fireEvent.click(tabla.getByRole("button", { name: "Importe" }))
    expect(mocks.push).toHaveBeenLastCalledWith("/ingresos?sort=amount&dir=asc")
  })

  describe("edición inline", () => {
    const UNA_CUOTA: MovementWithInstallments = {
      ...MOVIMIENTO,
      id: "11111111-1111-4111-8111-111111111111",
      description: "Una cuota",
      installments: [{ ...MOVIMIENTO.installments[0], movementId: "11111111-1111-4111-8111-111111111111" }],
    }
    const CATS = [
      ...CATEGORIAS,
      { ...CATEGORIAS[0], id: "cat-2", name: "Sueldo" },
    ]

    function renderTabla(m: MovementWithInstallments) {
      const r = render(
        <MovementList movements={[m]} categories={CATS} today="2026-08-11" emptyMessage="vacío" kind="income" />,
      )
      return within(r.container.querySelector("table")!)
    }

    it("el importe se edita con Enter y no despliega la fila", async () => {
      const tabla = renderTabla(UNA_CUOTA)
      fireEvent.click(tabla.getByRole("button", { name: "Cambiar importe de Una cuota" }))
      const input = tabla.getByRole("textbox", { name: "Importe de Una cuota" })
      fireEvent.change(input, { target: { value: "1.500" } })
      await act(async () => {
        fireEvent.keyDown(input, { key: "Enter" })
      })
      expect(mocks.patchMovement).toHaveBeenCalledWith(UNA_CUOTA.id, { amountCents: 150000 })
      expect(tabla.getByText("Una cuota").closest("tr")?.getAttribute("aria-expanded")).toBe("false")
    })

    it("Esc cancela la edición del importe sin guardar", () => {
      const tabla = renderTabla(UNA_CUOTA)
      fireEvent.click(tabla.getByRole("button", { name: "Cambiar importe de Una cuota" }))
      const input = tabla.getByRole("textbox", { name: "Importe de Una cuota" })
      fireEvent.change(input, { target: { value: "9" } })
      fireEvent.keyDown(input, { key: "Escape" })
      expect(mocks.patchMovement).not.toHaveBeenCalled()
      expect(tabla.getByRole("button", { name: "Cambiar importe de Una cuota" })).toBeTruthy()
    })

    it("con varias cuotas fecha e importe no se editan desde la tabla", () => {
      const tabla = renderTabla(MOVIMIENTO)
      expect(tabla.queryByRole("button", { name: /Cambiar importe/ })).toBeNull()
      expect(tabla.queryByRole("button", { name: /Cambiar fecha/ })).toBeNull()
      expect(tabla.getByText("11/08/2026").getAttribute("title")).toContain("recalcular cuotas")
    })

    it("la categoría se cambia desde un buscador", async () => {
      const tabla = renderTabla(UNA_CUOTA)
      fireEvent.click(tabla.getByRole("button", { name: "Cambiar categoría de Una cuota" }))
      await act(async () => {
        fireEvent.click(screen.getByRole("option", { name: "Sueldo" }))
      })
      expect(mocks.patchMovement).toHaveBeenCalledWith(UNA_CUOTA.id, { categoryId: "cat-2" })
    })

    it("el estado de una sola cuota ofrece marcarla hoy", async () => {
      const tabla = renderTabla(UNA_CUOTA)
      fireEvent.click(tabla.getByRole("button", { name: "Estado de Una cuota" }))
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Marcar cobrada hoy" }))
      })
      expect(mocks.setInstallmentPaid).toHaveBeenCalledWith("cuo-1", true, undefined)
    })
  })

  describe("etiquetas", () => {
    const CON_ETIQUETAS: MovementWithInstallments = {
      ...MOVIMIENTO,
      tags: [
        { id: "tag-1", name: "freelance" },
        { id: "tag-2", name: "viaje brasil" },
      ],
    }

    it("muestra las etiquetas al lado de la descripción y hacer clic no filtra", () => {
      const query = parseMovementQuery({ search: "pro", tagId: "tag-1" }, "date")
      const { container } = render(
        <MovementList
          movements={[CON_ETIQUETAS]}
          categories={CATEGORIAS}
          today="2026-08-11"
          emptyMessage="vacío"
          kind="income"
          basePath="/ingresos"
          query={query}
          defaultSort="date"
        />,
      )

      const tabla = within(container.querySelector("table")!)
      expect(tabla.queryByRole("button", { name: /Filtrar por etiqueta/ })).toBeNull()

      const badge = tabla.getByText("viaje brasil")
      expect(badge).toBeTruthy()

      fireEvent.click(badge)

      expect(mocks.push).not.toHaveBeenCalled()
    })

    it("permite editar etiquetas inline desde la tabla sin expandir la fila", async () => {
      const { container } = render(
        <MovementList
          movements={[CON_ETIQUETAS]}
          categories={CATEGORIAS}
          tags={[
            { id: "tag-1", name: "freelance", color: "celeste" },
            { id: "tag-2", name: "viaje brasil", color: "rosa" },
            { id: "tag-3", name: "urgente", color: "amarillo" },
          ]}
          today="2026-08-11"
          emptyMessage="vacío"
          kind="income"
        />,
      )

      const tabla = within(container.querySelector("table")!)
      fireEvent.click(tabla.getByRole("button", { name: "Editar etiquetas de Proyecto" }))

      await act(async () => {
        fireEvent.click(screen.getByRole("option", { name: "urgente" }))
      })
      expect(mocks.patchMovement).toHaveBeenCalledWith(CON_ETIQUETAS.id, {
        tags: ["freelance", "viaje brasil", "urgente"],
      })
      expect(tabla.getByText("Proyecto").closest("tr")?.getAttribute("aria-expanded")).toBe("false")
    })
  })

  it("muestra la fila Total al pie de la tabla con la suma de todos los datos filtrados", () => {
    const { container } = render(
      <MovementList
        movements={[MOVIMIENTO]}
        categories={CATEGORIAS}
        today="2026-08-11"
        emptyMessage="vacío"
        totals={{
          pending: { arsCents: 1500_00, usdCents: 0 },
          overdue: { arsCents: 500_00, usdCents: 20_00 },
          paid: { arsCents: 3000_00, usdCents: 30_00 },
        }}
      />,
    )

    const tfoot = container.querySelector("tfoot")!
    expect(tfoot).toBeTruthy()
    const footerCells = celdas(tfoot.querySelector("tr")!)
    expect(footerCells[1]).toBe("Total")
    expect(footerCells[4]).toBe("$ 5.000,00 + US$ 50,00")

    const mobileTotal = screen.getByLabelText("Total de movimientos filtrados")
    expect(mobileTotal.textContent?.replace(/\u00a0/g, " ")).toContain("Total$ 5.000,00 + US$ 50,00")
  })

  it("al editar un egreso con tarjetas livianas pide los vencimientos bajo demanda una sola vez", async () => {
    mocks.fetchCardOptions.mockResolvedValue([
      {
        id: "card-1",
        name: "Visa Galicia",
        closingDay: 20,
        dueDay: 5,
        color: null,
        archived: false,
        statements: [],
      },
    ])
    const gastoConTarjeta: MovementWithInstallments = {
      ...MOVIMIENTO,
      id: "mov-card",
      kind: "expense",
      description: "Pasaje",
      categoryId: "cat-exp",
      creditCardId: "card-1",
      installments: [
        {
          ...MOVIMIENTO.installments[0],
          id: "cuo-card",
          movementId: "mov-card",
          dueDate: "2026-09-05",
          statementId: "st-1",
          statementPeriod: "2026-08",
        },
      ],
    }

    render(
      <MovementList
        movements={[gastoConTarjeta]}
        categories={[
          { id: "cat-exp", name: "Viajes", kind: "expense", archived: false, parentId: null, color: null, icon: null },
        ]}
        cards={[{ id: "card-1", name: "Visa Galicia", archived: false }]}
        today="2026-08-11"
        emptyMessage="vacío"
        kind="all"
      />,
    )

    expect(mocks.fetchCardOptions).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole("button", { name: "Acciones de Pasaje" }))
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }))
    })

    expect(mocks.fetchCardOptions).toHaveBeenCalledTimes(1)
    const dialog = await screen.findByRole("dialog")
    expect(dialog.textContent).toContain("Editar egreso")
    expect(within(dialog).getByRole("radio", { name: "Visa Galicia" })).toBeTruthy()
  })
})
