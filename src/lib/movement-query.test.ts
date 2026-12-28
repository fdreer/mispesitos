import { describe, expect, it } from "vitest"

import {
  activeFilterCount,
  buildMovementHref,
  defaultSortForKind,
  hayFiltrosActivos,
  movementFiltersFromQuery,
  nextHeaderSort,
  parseMovementKind,
  parseMovementQuery,
  sanitizeQueryForKind,
} from "@/lib/movement-query"

describe("parseMovementQuery", () => {
  it("una URL pelada da todos los filtros vacíos y la página 1", () => {
    expect(parseMovementQuery({})).toEqual({
      search: "",
      categoryIds: [],
      tagIds: [],
      cardId: "all",
      currency: "all",
      status: "all",
      from: "",
      to: "",
      dateField: "effective",
      minCents: null,
      maxCents: null,
      sort: "date",
      dir: "desc",
      page: 1,
      view: "movements",
    })
  })

  it("usa vencimiento en egresos y fecha en ingresos/todos en vista movimientos; efectiva en vista cuotas", () => {
    expect(parseMovementQuery({}, defaultSortForKind("expense")).sort).toBe("due")
    expect(parseMovementQuery({}, defaultSortForKind("income")).sort).toBe("date")
    expect(parseMovementQuery({}, defaultSortForKind("all")).sort).toBe("date")
    expect(parseMovementQuery({}, defaultSortForKind("expense", "installments")).sort).toBe("due")
    expect(parseMovementQuery({}, defaultSortForKind("income", "installments")).sort).toBe(
      "effectiveDate",
    )
    expect(parseMovementQuery({}, defaultSortForKind("all", "installments")).sort).toBe(
      "effectiveDate",
    )
  })

  it("lee vista=cuotas y cae en movements ante valores ausentes o desconocidos", () => {
    expect(parseMovementQuery({ vista: "cuotas" }).view).toBe("installments")
    expect(parseMovementQuery({ vista: "movimientos" }).view).toBe("movements")
    expect(parseMovementQuery({ vista: "otra" }).view).toBe("movements")
  })

  it("lee los filtros que vienen bien, incluyendo múltiples categorías, tarjeta, importes y orden", () => {
    expect(
      parseMovementQuery({
        search: "kiosco",
        categoryId: "cat-1,cat-2",
        cardId: "card-1",
        currency: "USD",
        status: "overdue",
        from: "2026-01-01",
        to: "2026-12-31",
        min: "1000",
        max: "2500.5",
        sort: "amount",
        page: "3",
      }),
    ).toEqual({
      search: "kiosco",
      categoryIds: ["cat-1", "cat-2"],
      tagIds: [],
      cardId: "card-1",
      currency: "USD",
      status: "overdue",
      from: "2026-01-01",
      to: "2026-12-31",
      dateField: "effective",
      minCents: 100_000,
      maxCents: 250_050,
      sort: "amount",
      dir: "desc",
      page: 3,
      view: "movements",
    })
  })

  it("acepta categoryId y tagId repetidos o separados por coma y descarta 'all' o duplicados", () => {
    expect(parseMovementQuery({ categoryId: ["cat-1", "cat-2", "cat-1", "all"] }).categoryIds).toEqual([
      "cat-1",
      "cat-2",
    ])
    expect(parseMovementQuery({ tagId: "t1,t2,t1,all" }).tagIds).toEqual(["t1", "t2"])
    expect(parseMovementQuery({ tagId: ["t1", "t2", "t1"] }).tagIds).toEqual(["t1", "t2"])
  })

  it("un estado, moneda u orden inventado cae en su default", () => {
    expect(parseMovementQuery({ status: "borracho" }).status).toBe("all")
    expect(parseMovementQuery({ currency: "EUR" }).currency).toBe("all")
    expect(parseMovementQuery({ currency: "ars" }).currency).toBe("all")
    expect(parseMovementQuery({ sort: "color" }, "due").sort).toBe("due")
  })

  it("importes negativos o inválidos se descartan", () => {
    expect(parseMovementQuery({ min: "-100", max: "abc" })).toMatchObject({
      minCents: null,
      maxCents: null,
    })
  })

  it("una fecha que no es ISO se descarta", () => {
    expect(parseMovementQuery({ from: "ayer", to: "2026-13-45" })).toMatchObject({
      from: "",
      to: "",
    })
  })

  it("una página no numérica, cero o negativa cae en 1", () => {
    expect(parseMovementQuery({ page: "hola" }).page).toBe(1)
    expect(parseMovementQuery({ page: "0" }).page).toBe(1)
    expect(parseMovementQuery({ page: "-4" }).page).toBe(1)
  })

  it("recorta el buscador y lo limita al largo de la columna", () => {
    expect(parseMovementQuery({ search: "  kiosco  " }).search).toBe("kiosco")
    expect(parseMovementQuery({ search: "x".repeat(500) }).search).toHaveLength(200)
  })

  it("con el parámetro repetido se queda con el primero (salvo categoryId)", () => {
    expect(parseMovementQuery({ status: ["paid", "overdue"] }).status).toBe("paid")
  })
})

describe("hayFiltrosActivos / activeFilterCount", () => {
  it("una query pelada no tiene filtros activos", () => {
    expect(hayFiltrosActivos(parseMovementQuery({}))).toBe(false)
    expect(activeFilterCount(parseMovementQuery({}))).toBe(0)
  })

  it("cualquier filtro activo cuenta y activeFilterCount incluye el estado", () => {
    expect(hayFiltrosActivos(parseMovementQuery({ search: "kiosco" }))).toBe(true)
    expect(hayFiltrosActivos(parseMovementQuery({ categoryId: "cat-1" }))).toBe(true)
    expect(hayFiltrosActivos(parseMovementQuery({ tagId: "tag-1" }))).toBe(true)
    expect(hayFiltrosActivos(parseMovementQuery({ cardId: "cash" }))).toBe(true)
    expect(hayFiltrosActivos(parseMovementQuery({ currency: "USD" }))).toBe(true)
    expect(hayFiltrosActivos(parseMovementQuery({ status: "paid" }))).toBe(true)
    expect(hayFiltrosActivos(parseMovementQuery({ from: "2026-01-01" }))).toBe(true)
    expect(hayFiltrosActivos(parseMovementQuery({ min: "500" }))).toBe(true)

    expect(
      activeFilterCount(
        parseMovementQuery({
          status: "overdue",
          categoryId: "c1,c2",
          tagId: "t1,t2",
          min: "100",
          max: "500",
        }),
      ),
    ).toBe(4)
  })

  it("la página, el orden y la vista solos no cuentan como filtros activos", () => {
    expect(hayFiltrosActivos(parseMovementQuery({ page: "3", sort: "amount", vista: "cuotas" }))).toBe(
      false,
    )
    expect(activeFilterCount(parseMovementQuery({ vista: "cuotas" }))).toBe(0)
  })
})

describe("movementFiltersFromQuery", () => {
  it("una query pelada no manda ningún filtro a la consulta", () => {
    expect(movementFiltersFromQuery(parseMovementQuery({}))).toEqual({
      search: undefined,
      categoryIds: undefined,
      tagIds: undefined,
      cardId: undefined,
      currency: undefined,
      from: undefined,
      to: undefined,
      dateField: undefined,
      minCents: undefined,
      maxCents: undefined,
    })
  })

  it("manda los que están puestos", () => {
    const query = parseMovementQuery({
      search: "kiosco",
      categoryId: "cat-1,cat-2",
      tagId: "t1,t2",
      cardId: "card-1",
      currency: "USD",
      from: "2026-01-01",
      to: "2026-12-31",
      por: "pago",
      min: "100",
      max: "500",
    })

    expect(movementFiltersFromQuery(query)).toEqual({
      search: "kiosco",
      categoryIds: ["cat-1", "cat-2"],
      tagIds: ["t1", "t2"],
      cardId: "card-1",
      currency: "USD",
      from: "2026-01-01",
      to: "2026-12-31",
      dateField: "paid",
      minCents: 10_000,
      maxCents: 50_000,
    })
  })

  it("el estado nunca viaja: no es una columna, se deriva de las cuotas", () => {
    const filtros = movementFiltersFromQuery(parseMovementQuery({ status: "paid" }))
    expect("status" in filtros).toBe(false)
  })
})

describe("buildMovementHref", () => {
  const vacia = parseMovementQuery({}, "due")

  it("sin filtros devuelve la ruta pelada sin escribir el orden por defecto", () => {
    expect(buildMovementHref("/egresos", vacia, {}, "due")).toBe("/egresos")
  })

  it("no escribe los valores que ya son el default", () => {
    expect(buildMovementHref("/egresos", vacia, { categoryIds: [], status: "all" }, "due")).toBe(
      "/egresos",
    )
  })

  it("escribe sólo los filtros puestos", () => {
    expect(buildMovementHref("/egresos", vacia, { status: "overdue" }, "due")).toBe(
      "/egresos?status=overdue",
    )
    expect(
      buildMovementHref(
        "/egresos",
        vacia,
        { categoryIds: ["c1", "c2"], tagIds: ["t1", "t2"], cardId: "cash", minCents: 100_000, sort: "amount" },
        "due",
      ),
    ).toBe("/egresos?categoryId=c1%2Cc2&tagId=t1%2Ct2&cardId=cash&min=1000&sort=amount")
  })

  it("cambiar un filtro vuelve a la página 1", () => {
    const enPagina7 = parseMovementQuery({ status: "paid", page: "7" }, "due")

    expect(buildMovementHref("/egresos", enPagina7, { status: "overdue" }, "due")).toBe(
      "/egresos?status=overdue",
    )
  })

  it("cambiar sólo de página conserva los filtros", () => {
    const conFiltros = parseMovementQuery({ search: "kiosco", status: "paid" }, "due")

    expect(buildMovementHref("/egresos", conFiltros, { page: 4 }, "due")).toBe(
      "/egresos?search=kiosco&status=paid&page=4",
    )
  })

  it("codifica el buscador", () => {
    expect(buildMovementHref("/ingresos", parseMovementQuery({}), { search: "café & co" })).toBe(
      "/ingresos?search=caf%C3%A9+%26+co",
    )
  })

  it("serializa por=pago y por=operacion sólo cuando hay fechas y conserva parámetros extra", () => {
    expect(
      buildMovementHref("/egresos", vacia, { from: "2026-10-01", to: "2026-10-31", dateField: "paid" }, "due"),
    ).toBe("/egresos?from=2026-10-01&to=2026-10-31&por=pago")

    expect(
      buildMovementHref("/egresos", vacia, { from: "2026-10-01", to: "2026-10-31", dateField: "date" }, "due"),
    ).toBe("/egresos?from=2026-10-01&to=2026-10-31&por=operacion")

    expect(
      buildMovementHref("/egresos", vacia, { from: "2026-10-01", to: "2026-10-31", dateField: "effective" }, "due"),
    ).toBe("/egresos?from=2026-10-01&to=2026-10-31")

    expect(buildMovementHref("/egresos", vacia, { dateField: "paid" }, "due")).toBe("/egresos")
    expect(parseMovementQuery({ por: "pago" }).dateField).toBe("effective")
    expect(parseMovementQuery({ from: "2026-10-01", por: "operacion" }).dateField).toBe("date")
    expect(parseMovementQuery({ from: "2026-10-01", por: "pago" }).dateField).toBe("paid")
    expect(parseMovementQuery({ from: "2026-10-01" }).dateField).toBe("effective")

    expect(
      buildMovementHref(
        "/informes",
        parseMovementQuery({}),
        { from: "2026-11-01", to: "2026-11-30" },
        "date",
        { tab: "flujo", moneda: "USD" },
      ),
    ).toBe("/informes?tab=flujo&moneda=USD&from=2026-11-01&to=2026-11-30")
  })

  it("emite vista=cuotas sólo en vista installments y la omite en movements", () => {
    expect(buildMovementHref("/movimientos", vacia, { view: "installments" }, "due")).toBe(
      "/movimientos?vista=cuotas",
    )
    expect(
      buildMovementHref(
        "/movimientos",
        parseMovementQuery({ vista: "cuotas", status: "overdue" }, "due"),
        { view: "movements" },
        "due",
      ),
    ).toBe("/movimientos?status=overdue")
    expect(
      buildMovementHref(
        "/movimientos",
        parseMovementQuery({ vista: "cuotas", status: "pending", page: "3" }, "due"),
        { view: "movements" },
        "due",
      ),
    ).toBe("/movimientos?status=pending")
  })
})

describe("orden por encabezado (dir)", () => {
  it("lee sort y dir nuevos, y un dir inventado cae en el natural del orden", () => {
    expect(parseMovementQuery({ sort: "description" })).toMatchObject({ sort: "description", dir: "asc" })
    expect(parseMovementQuery({ sort: "category", dir: "desc" })).toMatchObject({
      sort: "category",
      dir: "desc",
    })
    expect(parseMovementQuery({ sort: "amount", dir: "arriba" }).dir).toBe("desc")
    expect(parseMovementQuery({}, "due").dir).toBe("asc")
  })

  it("escribe dir sólo cuando no es el natural, y cambiar el orden vuelve a la página 1", () => {
    const enPagina3 = parseMovementQuery({ page: "3" }, "due")
    expect(buildMovementHref("/egresos", enPagina3, { sort: "amount", dir: "asc" }, "due")).toBe(
      "/egresos?sort=amount&dir=asc",
    )
    expect(buildMovementHref("/egresos", enPagina3, { sort: "amount", dir: "desc" }, "due")).toBe(
      "/egresos?sort=amount",
    )
    expect(buildMovementHref("/egresos", enPagina3, { dir: "desc" }, "due")).toBe("/egresos?dir=desc")
  })

  it("cambiar de orden sin decir el sentido arranca en el natural", () => {
    const fechaAsc = parseMovementQuery({ sort: "date", dir: "asc" }, "due")
    expect(buildMovementHref("/egresos", fechaAsc, { sort: "description" }, "due")).toBe(
      "/egresos?sort=description",
    )
  })

  it("el ciclo de clicks: natural → invertido → default", () => {
    const q = parseMovementQuery({}, "due")
    const uno = nextHeaderSort(q, "amount", "due")
    expect(uno).toEqual({ sort: "amount", dir: "desc" })
    const dos = nextHeaderSort(uno, "amount", "due")
    expect(dos).toEqual({ sort: "amount", dir: "asc" })
    expect(nextHeaderSort(dos, "amount", "due")).toEqual({ sort: "due", dir: "asc" })
    expect(nextHeaderSort(q, "description", "due")).toEqual({ sort: "description", dir: "asc" })
  })
})

describe("parseMovementKind / sanitizeQueryForKind", () => {
  const categorias = [
    { id: "cat-exp-1", kind: "expense" },
    { id: "cat-exp-2", kind: "expense" },
    { id: "cat-inc-1", kind: "income" },
  ]

  it("parsea tipo y cae en 'all' cuando falta o es desconocido", () => {
    expect(parseMovementKind({})).toBe("all")
    expect(parseMovementKind({ tipo: "income" })).toBe("income")
    expect(parseMovementKind({ tipo: "expense" })).toBe("expense")
    expect(parseMovementKind({ tipo: "otra" })).toBe("all")
  })

  it("al pasar a income limpia cardId y categorías de egreso, conservando el resto", () => {
    const query = parseMovementQuery({
      search: "almuerzo",
      cardId: "card-1",
      categoryId: "cat-exp-1,cat-inc-1",
      tagId: "tag-1",
      currency: "USD",
      status: "paid",
      page: "3",
    })

    expect(sanitizeQueryForKind(query, "income", categorias)).toEqual({
      ...query,
      cardId: "all",
      categoryIds: ["cat-inc-1"],
      page: 1,
    })
  })

  it("al pasar a expense filtra categorías de ingreso y conserva cardId", () => {
    const query = parseMovementQuery({
      cardId: "card-1",
      categoryId: "cat-exp-1,cat-inc-1",
      page: "2",
    })

    expect(sanitizeQueryForKind(query, "expense", categorias)).toEqual({
      ...query,
      cardId: "card-1",
      categoryIds: ["cat-exp-1"],
      page: 1,
    })
  })

  it("al pasar a all conserva cardId y todas las categorías", () => {
    const query = parseMovementQuery({
      cardId: "cash",
      categoryId: "cat-exp-1,cat-inc-1",
      page: "4",
    })

    expect(sanitizeQueryForKind(query, "all", categorias)).toEqual({
      ...query,
      page: 1,
    })
  })
})
