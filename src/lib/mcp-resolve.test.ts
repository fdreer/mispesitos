import { describe, expect, it } from "vitest"

import {
  amountToCents,
  categoryFromHistory,
  leafCategoryPaths,
  resolveCard,
  resolveCategory,
  type CatalogCategory,
} from "@/lib/mcp-resolve"

const cat = (id: string, name: string, kind: string, parentId: string | null = null, archived = false): CatalogCategory => ({
  id,
  name,
  kind,
  parentId,
  archived,
})

const categories: CatalogCategory[] = [
  cat("comida", "Comida", "expense"),
  cat("super", "Supermercado", "expense", "comida"),
  cat("resto", "Restaurantes", "expense", "comida"),
  cat("auto", "Auto", "expense"),
  cat("nafta", "Nafta", "expense", "auto"),
  cat("seguro-auto", "Seguro", "expense", "auto"),
  cat("casa", "Casa", "expense"),
  cat("seguro-casa", "Seguro", "expense", "casa"),
  cat("salud", "Salud", "expense"),
  cat("viejo", "Gimnasio", "expense", null, true),
  cat("sueldo", "Sueldo", "income"),
]

describe("leafCategoryPaths", () => {
  it("lista sólo hojas activas del tipo, con la ruta del padre", () => {
    expect(leafCategoryPaths(categories, "expense").map((l) => l.path)).toEqual([
      "Auto > Nafta",
      "Auto > Seguro",
      "Casa > Seguro",
      "Comida > Restaurantes",
      "Comida > Supermercado",
      "Salud",
    ])
  })
})

describe("resolveCategory", () => {
  it("acepta id, ruta y nombre de hoja sin tildes ni mayúsculas", () => {
    expect(resolveCategory(categories, "expense", "super")).toMatchObject({ ok: true, value: { id: "super" } })
    expect(resolveCategory(categories, "expense", "comida > SUPERMERCADO")).toMatchObject({
      ok: true,
      value: { id: "super" },
      partial: false,
    })
    expect(resolveCategory(categories, "expense", "Comida/Supermercado")).toMatchObject({ ok: true, value: { id: "super" } })
    expect(resolveCategory(categories, "expense", "salud")).toMatchObject({ ok: true, value: { id: "salud" } })
  })

  it("acepta una coincidencia parcial única y la marca", () => {
    expect(resolveCategory(categories, "expense", "resta")).toMatchObject({
      ok: true,
      value: { path: "Comida > Restaurantes" },
      partial: true,
    })
  })

  it("rechaza un nombre de hoja ambiguo con las rutas posibles", () => {
    const r = resolveCategory(categories, "expense", "Seguro")
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('"Auto > Seguro", "Casa > Seguro"')
  })

  it("rechaza un padre con hijas y sugiere las hijas", () => {
    const r = resolveCategory(categories, "expense", "Comida")
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain("Comida > Supermercado")
  })

  it("no mezcla tipos ni usa archivadas", () => {
    expect(resolveCategory(categories, "income", "super").ok).toBe(false)
    const r = resolveCategory(categories, "expense", "gimnasio")
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain("archivada")
  })
})

describe("resolveCard", () => {
  const cards = [
    { id: "v", name: "Visa Galicia", archived: false },
    { id: "m", name: "Master Galicia", archived: false },
    { id: "a", name: "Amex", archived: true },
  ]

  it("resuelve por nombre exacto, parcial único o id", () => {
    expect(resolveCard(cards, "visa galicia")).toMatchObject({ ok: true, value: { id: "v" }, partial: false })
    expect(resolveCard(cards, "visa")).toMatchObject({ ok: true, value: { id: "v" }, partial: true })
    expect(resolveCard(cards, "m")).toMatchObject({ ok: true, value: { id: "m" } })
  })

  it("rechaza ambiguas y archivadas", () => {
    expect(resolveCard(cards, "galicia").ok).toBe(false)
    const r = resolveCard(cards, "amex")
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain("archivada")
  })
})

describe("categoryFromHistory", () => {
  const leaves = leafCategoryPaths(categories, "expense")
  it("usa la categoría de la misma descripción, si sigue siendo una hoja activa", () => {
    const history = [
      { description: "Coto", categoryId: "super" },
      { description: "Gym", categoryId: "viejo" },
    ]
    expect(categoryFromHistory(history, leaves, "COTO")?.path).toBe("Comida > Supermercado")
    expect(categoryFromHistory(history, leaves, "Gym")).toBeNull()
    expect(categoryFromHistory(history, leaves, "Otra")).toBeNull()
  })
})

describe("amountToCents", () => {
  it("acepta números y texto con separadores argentinos o ingleses", () => {
    expect(amountToCents(15000.5)).toBe(1_500_050)
    expect(amountToCents(0.1 + 0.2)).toBe(30)
    expect(amountToCents("15.000,50")).toBe(1_500_050)
    expect(amountToCents("$ 15.000")).toBe(1_500_000)
    expect(amountToCents("USD 1,234.56")).toBe(123_456)
  })

  it("rechaza cero, negativos y basura", () => {
    expect(amountToCents(0)).toBeNull()
    expect(amountToCents(-5)).toBeNull()
    expect(amountToCents("abc")).toBeNull()
    expect(amountToCents(Number.NaN)).toBeNull()
  })

  it("no redondea en silencio: más de dos decimales o una coma de miles ambigua es un error", () => {
    expect(amountToCents(25.005)).toBeNull()
    expect(amountToCents("25,000")).toBeNull()
    expect(amountToCents("1.234,567")).toBeNull()
    expect(amountToCents("10.5555")).toBeNull()
    expect(amountToCents(19.99)).toBe(1999)
    expect(amountToCents("1.500")).toBe(150_000)
    expect(amountToCents("1,234,567")).toBe(123_456_700)
    expect(amountToCents("1.234.567,8")).toBe(123_456_780)
  })
})
