// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { es } from "date-fns/locale"

import { MovementFilters } from "@/components/movement-filters"
import { MovementKindTabs } from "@/components/movement-kind-tabs"
import { dateToIso } from "@/lib/dates"
import { parseMovementQuery } from "@/lib/movement-query"
import type { CardOption } from "@/server/card-queries"

const replace = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: () => {} }),
}))

Element.prototype.hasPointerCapture ??= () => false
Element.prototype.scrollIntoView ??= () => {}

const HOY = dateToIso(new Date())

function dayInCurrentMonth(day: number): Date {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), day)
}

function getDayButton(date: Date, container?: HTMLElement): HTMLElement {
  const target = date.toLocaleDateString(es.code)
  const scope = container ? within(container) : screen
  const found = scope.getAllByRole("button").find((b) => b.getAttribute("data-day") === target)
  if (!found) throw new Error(`No se encontró el botón del ${target}`)
  return found
}

function getPeriodoTrigger(): HTMLElement {
  return screen.getByRole("button", { name: /^Período:/ })
}

function getCategoriaTrigger(): HTMLElement {
  return screen.getByRole("button", { name: /^Categoría:/ })
}

const CATEGORIAS = [
  { id: "hogar", userId: "u", name: "Hogar", kind: "expense" as const, archived: false, parentId: null, color: null, icon: null },
  { id: "alquiler", userId: "u", name: "Alquiler", kind: "expense" as const, archived: false, parentId: "hogar", color: null, icon: null },
  { id: "cat-1", userId: "u", name: "Supermercado", kind: "expense" as const, archived: false, parentId: null, color: null, icon: null },
  { id: "cat-2", userId: "u", name: "Ocio", kind: "expense" as const, archived: true, parentId: null, color: null, icon: null },
]

const TARJETAS: CardOption[] = [
  { id: "card-1", name: "Visa Galicia", closingDay: 20, dueDay: 5, color: null, archived: false, statements: [] },
]

function montar(
  raw: Record<string, string | string[]> = {},
  cards: CardOption[] = TARJETAS,
  today = HOY,
) {
  replace.mockClear()
  return render(
    <MovementFilters
      basePath="/egresos"
      query={parseMovementQuery(raw, "due")}
      defaultSort="due"
      today={today}
      categories={CATEGORIAS}
      cards={cards}
    />,
  )
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("MovementFilters", () => {
  it("el buscador espera a que se termine de tipear antes de navegar", () => {
    vi.useFakeTimers()
    montar()

    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "kio" } })
    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "kiosco" } })

    expect(replace).not.toHaveBeenCalled()

    vi.advanceTimersByTime(400)

    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith("/egresos?search=kiosco", { scroll: false })
  })

  it("desmontar mientras el buscador espera no navega después", () => {
    vi.useFakeTimers()
    const { unmount } = montar()

    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "kiosco" } })

    unmount()
    vi.advanceTimersByTime(400)

    expect(replace).not.toHaveBeenCalled()
  })

  it("un solo click en el calendario no navega; cerrar el popover lo aplica como filtro abierto", () => {
    montar()

    fireEvent.click(getPeriodoTrigger())
    const day = dayInCurrentMonth(10)
    fireEvent.click(getDayButton(day))

    expect(replace).not.toHaveBeenCalled()

    fireEvent.click(getPeriodoTrigger())

    const iso = dateToIso(day)
    expect(replace).toHaveBeenCalledWith(`/egresos?from=${iso}`, { scroll: false })
  })

  it("completar un rango de varios días con dos clicks en la misma apertura navega una sola vez", () => {
    montar()

    fireEvent.click(getPeriodoTrigger())
    const dayFrom = dayInCurrentMonth(5)
    fireEvent.click(getDayButton(dayFrom))
    expect(replace).not.toHaveBeenCalled()

    const dayTo = dayInCurrentMonth(20)
    fireEvent.click(getDayButton(dayTo))
    expect(replace).not.toHaveBeenCalled()

    fireEvent.click(getPeriodoTrigger())

    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith(
      `/egresos?from=${dateToIso(dayFrom)}&to=${dateToIso(dayTo)}`,
      { scroll: false },
    )
  })

  it("abrir y cerrar el popover sin tocar nada no navega", () => {
    montar({ status: "paid", from: "2026-01-05", to: "2026-01-20" })

    fireEvent.click(getPeriodoTrigger())
    fireEvent.click(getPeriodoTrigger())

    expect(replace).not.toHaveBeenCalled()
  })

  it("un estado inicial de sólo 'to' sin 'from' no se destruye al clickear un día", () => {
    montar({ to: "2026-03-20" })

    fireEvent.click(getPeriodoTrigger())
    const day = new Date(2026, 2, 10)
    fireEvent.click(getDayButton(day))
    fireEvent.click(getPeriodoTrigger())

    expect(replace).toHaveBeenCalledWith(`/egresos?from=${dateToIso(day)}`, { scroll: false })
  })

  it("el calendario llega al año que viene, no se topa en diciembre de este año", () => {
    const nextYear = new Date().getFullYear() + 1
    const day = new Date(nextYear, 0, 15)
    montar({ from: dateToIso(day) })

    fireEvent.click(getPeriodoTrigger())

    expect(getDayButton(day)).toBeTruthy()
  })

  it("borrar rango saca sólo las fechas y deja el resto de los filtros", () => {
    montar({ status: "paid", from: "2026-01-05", to: "2026-01-20" })

    fireEvent.click(getPeriodoTrigger())
    fireEvent.click(screen.getByRole("button", { name: "Borrar rango" }))

    expect(replace).toHaveBeenCalledWith("/egresos?status=paid", { scroll: false })
  })

  it("cerrar el popover justo después de 'Borrar rango' no dispara un segundo replace", () => {
    montar({ status: "paid", from: "2026-01-05", to: "2026-01-20" })

    fireEvent.click(getPeriodoTrigger())
    fireEvent.click(screen.getByRole("button", { name: "Borrar rango" }))
    expect(replace).toHaveBeenCalledTimes(1)

    fireEvent.click(getPeriodoTrigger())

    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenLastCalledWith("/egresos?status=paid", { scroll: false })
  })

  it("volver atrás con el navegador mientras el período está abierto no se deshace solo al cerrar", () => {
    replace.mockClear()
    const queryA = parseMovementQuery({ from: "2026-01-05", to: "2026-01-20" }, "due")
    const { rerender } = render(
      <MovementFilters
        basePath="/egresos"
        query={queryA}
        defaultSort="due"
        today={HOY}
        categories={CATEGORIAS}
        cards={TARJETAS}
      />,
    )

    fireEvent.click(getPeriodoTrigger())

    const queryB = parseMovementQuery({}, "due")
    rerender(
      <MovementFilters
        basePath="/egresos"
        query={queryB}
        defaultSort="due"
        today={HOY}
        categories={CATEGORIAS}
        cards={TARJETAS}
      />,
    )

    fireEvent.click(getPeriodoTrigger())

    expect(replace).not.toHaveBeenCalled()
  })

  it("los atajos de fecha navegan directo y las flechas ‹ › corren el período", () => {
    montar({}, TARJETAS, "2026-11-26")

    fireEvent.click(getPeriodoTrigger())
    fireEvent.click(screen.getByRole("button", { name: "Este mes" }))

    expect(replace).toHaveBeenCalledWith("/egresos?from=2026-11-01&to=2026-11-30", {
      scroll: false,
    })

    cleanup()
    montar({ from: "2026-11-01", to: "2026-11-30" }, TARJETAS, "2026-11-26")

    expect(getPeriodoTrigger().textContent).toContain("Este mes")
    fireEvent.click(screen.getAllByRole("button", { name: "Período anterior" })[0])
    expect(replace).toHaveBeenCalledWith("/egresos?from=2026-10-01&to=2026-10-31", {
      scroll: false,
    })
  })

  it("permite seleccionar múltiples categorías y elegir un padre marca sus hijas", () => {
    montar()

    fireEvent.click(getCategoriaTrigger())
    const dialog = screen.getByRole("dialog", { name: "Categoría" })
    fireEvent.click(within(dialog).getByRole("checkbox", { name: "Hogar" }))

    expect(replace).toHaveBeenCalledWith("/egresos?categoryId=hogar", { scroll: false })

    cleanup()
    montar({ categoryId: "hogar" })

    fireEvent.click(getCategoriaTrigger())
    const dialog2 = screen.getByRole("dialog", { name: "Categoría" })
    expect(
      within(dialog2).getByRole("checkbox", { name: "Hogar" }).hasAttribute("data-checked"),
    ).toBe(true)
    expect(
      within(dialog2).getByRole("checkbox", { name: "Hogar › Alquiler" }).hasAttribute("data-checked"),
    ).toBe(true)
  })

  it("filtra por medio de pago, moneda, importe y orden", () => {
    montar()

    fireEvent.click(screen.getByLabelText("Medio de pago"))
    const visa = screen.getByText("Visa Galicia")
    fireEvent.pointerDown(visa)
    fireEvent.click(visa)
    expect(replace).toHaveBeenCalledWith("/egresos?cardId=card-1", { scroll: false })

    fireEvent.click(screen.getByLabelText("Moneda"))
    const usd = screen.getByText("USD")
    fireEvent.pointerDown(usd)
    fireEvent.click(usd)
    expect(replace).toHaveBeenLastCalledWith("/egresos?cardId=card-1&currency=USD", {
      scroll: false,
    })

    fireEvent.click(screen.getByRole("button", { name: /^Importe:/ }))
    fireEvent.change(screen.getByLabelText("Mínimo"), { target: { value: "1000" } })
    fireEvent.change(screen.getByLabelText("Máximo"), { target: { value: "5000" } })
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }))
    expect(replace).toHaveBeenLastCalledWith(
      "/egresos?cardId=card-1&currency=USD&min=1000&max=5000",
      { scroll: false },
    )

    fireEvent.click(screen.getByLabelText("Orden"))
    const importe = screen.getByRole("option", { name: "Importe" })
    fireEvent.pointerDown(importe)
    fireEvent.click(importe)
    expect(replace).toHaveBeenLastCalledWith(
      "/egresos?cardId=card-1&currency=USD&min=1000&max=5000&sort=amount",
      { scroll: false },
    )
  })

  it("muestra chips de filtros activos con × y 'Limpiar todo'", () => {
    montar({ search: "alquiler", status: "overdue", cardId: "cash", page: "3" })

    const chips = screen.getByLabelText("Filtros activos")
    expect(chips.textContent).toContain('Buscar: "alquiler"')
    expect(chips.textContent).toContain("Medio: Efectivo / débito")
    expect(chips.textContent).toContain("Estado: Vencidos")

    fireEvent.click(within(chips).getByRole("button", { name: 'Quitar filtro Estado: Vencidos' }))
    expect(replace).toHaveBeenCalledWith("/egresos?search=alquiler&cardId=cash", { scroll: false })

    fireEvent.click(within(chips).getByRole("button", { name: "Limpiar todo" }))
    expect(replace).toHaveBeenLastCalledWith("/egresos", { scroll: false })
    expect(screen.getByLabelText<HTMLInputElement>("Buscar").value).toBe("")
  })

  it("sin filtros puestos no muestra chips ni 'Limpiar todo'", () => {
    montar()
    expect(screen.queryByLabelText("Filtros activos")).toBeNull()
  })

  it("cambiar otro filtro mientras el buscador espera cancela ese debounce", () => {
    vi.useFakeTimers()
    montar({ status: "paid" })

    fireEvent.change(screen.getByLabelText("Buscar"), { target: { value: "kiosco" } })
    fireEvent.click(screen.getByLabelText("Moneda"))
    const usd = screen.getByText("USD")
    fireEvent.pointerDown(usd)
    fireEvent.click(usd)

    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith("/egresos?currency=USD&status=paid", { scroll: false })

    vi.advanceTimersByTime(400)
    expect(replace).toHaveBeenCalledTimes(1)
  })

  it("limpiar todo no deja un debounce viejo que resucite el filtro borrado", () => {
    vi.useFakeTimers()
    montar({ search: "alquiler", status: "overdue", page: "3" })

    fireEvent.click(screen.getByRole("button", { name: "Limpiar todo" }))
    vi.advanceTimersByTime(400)

    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith("/egresos", { scroll: false })
  })

  it("los ids de la barra de filtros están prefijados para no chocar con el formulario de carga", () => {
    montar()

    expect(screen.getByLabelText("Buscar").id).toBe("filtro-buscar")
    expect(getCategoriaTrigger().id).toBe("filtro-categoria")
    expect(screen.getByLabelText("Medio de pago").id).toBe("filtro-tarjeta")
    expect(screen.getByLabelText("Moneda").id).toBe("filtro-moneda")
    expect(screen.getByRole("button", { name: /^Importe:/ }).id).toBe("filtro-importe")
    expect(getPeriodoTrigger().id).toBe("filtro-periodo")
    expect(screen.getByLabelText("Orden").id).toBe("filtro-orden")
  })

  it("en móvil el contador incluye el estado y la hoja inferior espera al botón Aplicar", () => {
    montar({ status: "overdue", categoryId: "hogar" })

    fireEvent.click(screen.getByRole("button", { name: "Filtros (2)" }))

    const panel = screen.getByRole("dialog", { name: "Filtros" })
    fireEvent.click(within(panel).getByRole("button", { name: "Pendientes" }))
    fireEvent.change(within(panel).getByLabelText("Importe mínimo"), { target: { value: "2500" } })

    // Todavía no navegó hasta apretar Aplicar.
    expect(replace).not.toHaveBeenCalled()

    fireEvent.click(within(panel).getByRole("button", { name: "Aplicar" }))
    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace).toHaveBeenCalledWith("/egresos?categoryId=hogar&status=pending&min=2500", {
      scroll: false,
    })
  })

  it("permite ocultar controles para /informes y conserva extraParams y el chip Pagado cuando por=pago", () => {
    replace.mockClear()
    render(
      <MovementFilters
        basePath="/informes"
        query={parseMovementQuery({ from: "2026-10-01", to: "2026-10-31", por: "pago" })}
        today="2026-11-26"
        categories={CATEGORIAS}
        cards={TARJETAS}
        showSearch={false}
        showCategory={false}
        showPaymentMethod={false}
        showCurrency={false}
        showAmount={false}
        showSort={false}
        showStatus={false}
        extraParams={{ tab: "flujo", moneda: "USD" }}
      />,
    )

    expect(screen.queryByLabelText("Buscar")).toBeNull()
    expect(screen.queryByRole("button", { name: /^Categoría:/ })).toBeNull()
    expect(screen.queryByLabelText("Orden")).toBeNull()

    const chips = screen.getByLabelText("Filtros activos")
    expect(chips.textContent).toContain("Pagado:")

    fireEvent.click(screen.getAllByRole("button", { name: "Período anterior" })[0])
    expect(replace).toHaveBeenCalledWith(
      "/informes?tab=flujo&moneda=USD&from=2026-09-01&to=2026-09-30&por=pago",
      { scroll: false },
    )
  })
})

describe("MovementFilters · layout toolbar (estilo ClickUp)", () => {
  function montarToolbar(raw: Record<string, string | string[]> = {}) {
    replace.mockClear()
    return render(
      <MovementFilters
        basePath="/egresos"
        query={parseMovementQuery(raw, "due")}
        defaultSort="due"
        today={HOY}
        categories={CATEGORIAS}
        cards={TARJETAS}
        tags={[
          { id: "tag-1", name: "auto" },
          { id: "tag-2", name: "viaje brasil" },
        ]}
        layout="toolbar"
        trailing={<button type="button">Nuevo</button>}
      />,
    )
  }

  it("deja a la vista Buscar, Período, Filtrar y lo de la derecha; sin selects sueltos ni Orden", () => {
    montarToolbar()
    expect(screen.getByLabelText("Buscar")).toBeTruthy()
    expect(getPeriodoTrigger()).toBeTruthy()
    expect(screen.getByRole("button", { name: /Filtrar/ })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Nuevo" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: /^Categoría:/ })).toBeNull()
    expect(screen.queryByLabelText("Orden")).toBeNull()
  })

  it("el panel agrega una regla y la aplica en vivo", () => {
    montarToolbar()
    fireEvent.click(screen.getByRole("button", { name: /Filtrar/ }))
    const panel = screen.getByRole("dialog", { name: "Filtros" })
    expect(panel.textContent).toContain("Sin filtros")

    fireEvent.click(within(panel).getByRole("button", { name: "Agregar filtro" }))
    fireEvent.click(screen.getByRole("menuitem", { name: "Moneda" }))

    fireEvent.click(within(panel).getByRole("button", { name: "Moneda: Todas" }))
    fireEvent.click(screen.getByRole("option", { name: "USD" }))
    expect(replace).toHaveBeenLastCalledWith("/egresos?currency=USD", { scroll: false })
  })

  it("una regla activa aparece en el panel con su valor y × la quita", () => {
    montarToolbar({ cardId: "card-1", currency: "USD" })
    fireEvent.click(screen.getByRole("button", { name: /Filtrar/ }))
    const panel = screen.getByRole("dialog", { name: "Filtros" })
    expect(within(panel).getByRole("button", { name: "Medio de pago: Visa Galicia" })).toBeTruthy()
    fireEvent.click(within(panel).getByRole("button", { name: "Quitar filtro Medio de pago" }))
    expect(replace).toHaveBeenLastCalledWith("/egresos?currency=USD", { scroll: false })
  })

  it("los chips resumen la regla, se editan desde el chip y × la quita", () => {
    montarToolbar({ categoryId: "cat-1,hogar,alquiler", currency: "USD" })
    const chips = screen.getByLabelText("Filtros activos")
    expect(chips.textContent).toContain("Categoría:Supermercado +2")
    expect(chips.textContent).toContain("Moneda:USD")

    fireEvent.click(within(chips).getByRole("button", { name: "Editar filtro Moneda: USD" }))
    fireEvent.click(screen.getByRole("option", { name: "ARS" }))
    expect(replace).toHaveBeenLastCalledWith(
      "/egresos?categoryId=cat-1%2Chogar%2Calquiler&currency=ARS",
      { scroll: false },
    )

    // Encadena sobre la última navegación (la moneda ya es ARS).
    fireEvent.click(within(chips).getByRole("button", { name: "Quitar filtro Categoría: Supermercado +2" }))
    expect(replace).toHaveBeenLastCalledWith("/egresos?currency=ARS", { scroll: false })

    fireEvent.click(within(chips).getByRole("button", { name: "Limpiar todo" }))
    expect(replace).toHaveBeenLastCalledWith("/egresos", { scroll: false })
  })

  it("el importe del panel se aplica al confirmar", () => {
    montarToolbar({ min: "100" })
    const chips = screen.getByLabelText("Filtros activos")
    fireEvent.click(within(chips).getByRole("button", { name: /^Editar filtro Importe/ }))
    const max = screen.getByLabelText("Importe máximo")
    fireEvent.change(max, { target: { value: "500" } })
    fireEvent.submit(max.closest("form")!)
    expect(replace).toHaveBeenLastCalledWith("/egresos?min=100&max=500", { scroll: false })
  })

  it("permite agregar filtro por múltiples etiquetas y muestra su chip activo", () => {
    montarToolbar({ tagId: "tag-1,tag-2" })
    const chips = screen.getByLabelText("Filtros activos")
    expect(chips.textContent).toContain("Etiquetas:auto +1")

    fireEvent.click(within(chips).getByRole("button", { name: "Editar filtro Etiquetas: auto +1" }))
    fireEvent.click(screen.getByRole("checkbox", { name: "auto" }))
    expect(replace).toHaveBeenLastCalledWith("/egresos?tagId=tag-2", { scroll: false })

    fireEvent.click(within(chips).getByRole("button", { name: "Quitar filtro Etiquetas: auto +1" }))
    expect(replace).toHaveBeenLastCalledWith("/egresos", { scroll: false })
  })

  it("oculta Medio de pago en Ingresos y el tab Ingresos limpia cardId y categorías de egreso", () => {
    replace.mockClear()
    const incomeCategory = {
      id: "sueldo",
      userId: "u",
      name: "Sueldo",
      kind: "income" as const,
      archived: false,
      parentId: null,
      color: null,
      icon: null,
    }
    const allCats = [...CATEGORIAS, incomeCategory]

    const { rerender } = render(
      <MovementFilters
        basePath="/movimientos"
        extraParams={{ tipo: "expense" }}
        query={parseMovementQuery({ cardId: "card-1", categoryId: "hogar,sueldo" }, "due")}
        defaultSort="due"
        today={HOY}
        categories={allCats}
        cards={TARJETAS}
        showPaymentMethod={true}
        layout="toolbar"
        headerTitle={<h1>Movimientos</h1>}
        middleSlot={
          <MovementKindTabs
            kind="expense"
            query={parseMovementQuery({ cardId: "card-1", categoryId: "hogar,sueldo" }, "due")}
            categories={allCats}
          />
        }
      />,
    )

    expect(screen.getByRole("link", { name: "Ingresos" }).getAttribute("href")).toBe(
      "/movimientos?tipo=income&categoryId=sueldo",
    )

    rerender(
      <MovementFilters
        basePath="/movimientos"
        extraParams={{ tipo: "income" }}
        query={parseMovementQuery({ categoryId: "sueldo" }, "date")}
        defaultSort="date"
        today={HOY}
        categories={[incomeCategory]}
        cards={[]}
        showPaymentMethod={false}
        layout="toolbar"
        headerTitle={<h1>Movimientos</h1>}
      />,
    )

    fireEvent.click(screen.getByRole("button", { name: /^Filtros/ }))
    const panel = screen.getByRole("dialog", { name: "Filtros" })
    expect(within(panel).queryByLabelText("Medio de pago")).toBeNull()
  })

  it("permite alternar criterio de fecha entre Pago / Vencimiento y Fecha de operación", () => {
    montarToolbar({ from: "2026-10-01", to: "2026-10-31" })
    fireEvent.click(getPeriodoTrigger())
    const popover = screen.getByRole("dialog", { name: "Período" })
    fireEvent.click(within(popover).getByRole("button", { name: "Fecha de operación" }))
    expect(replace).toHaveBeenLastCalledWith(
      "/egresos?from=2026-10-01&to=2026-10-31&por=operacion",
      { scroll: false },
    )
  })
})
