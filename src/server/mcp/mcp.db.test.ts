import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { asc, eq, inArray } from "drizzle-orm"
import type { z } from "zod"

import { db, sqlClient, withUser } from "@/db/client"
import { apiToken, cardStatement, category, creditCard, installment, movement, user, userSettings } from "@/db/schema"
import type { OfficialRateSnapshot } from "@/lib/rate"
import { insertApiToken, resolveApiToken, revokeApiTokenById } from "@/server/api-tokens"
import { addMovements, addMovementsInput, type AddMovementsInput } from "@/server/mcp/add-movements"
import { cardStatementsInput, getCardStatements } from "@/server/mcp/card-statements"
import { cashflowInput, getCashflow } from "@/server/mcp/cashflow"
import { createCategoryForMcp } from "@/server/mcp/categories"
import { getMcpContext } from "@/server/mcp/context"
import { financialSummaryInput, getFinancialSummary } from "@/server/mcp/financial-summary"
import { McpToolError } from "@/server/mcp/helpers"
import { listMovements, listMovementsInput } from "@/server/mcp/list-movements"
import { getSpendingReport, spendingReportInput } from "@/server/mcp/spending-report"
import { undoMovements } from "@/server/mcp/undo"
import { updateMovementForMcp, updateMovementInput } from "@/server/mcp/update-movement"

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

const U = "mcp-test-a"
const OTRO = "mcp-test-b"
const USUARIOS = [U, OTRO]
const HOY = "2026-11-30"

const CAT = {
  comida: "mcp-cat-comida",
  super: "mcp-cat-super",
  resto: "mcp-cat-resto",
  salud: "mcp-cat-salud",
  sueldo: "mcp-cat-sueldo",
}
const VISA = "6b0f1f8e-3f0a-4d4e-9d1e-1a2b3c4d5e6f"
const OTRA_CAT = "mcp-cat-otro"

/** El token con el que "carga el agente" en los tests que lo necesitan (undo, can_undo). */
let AGENTE = ""
let OTRO_AGENTE = ""

const lote = (input: z.input<typeof addMovementsInput>): AddMovementsInput => addMovementsInput.parse(input)

const movimientos = () =>
  withUser(U, (tx) => tx.select().from(movement).where(eq(movement.userId, U)).orderBy(asc(movement.description)))

const cuotas = (movementId: string) =>
  withUser(U, (tx) =>
    tx.select().from(installment).where(eq(installment.movementId, movementId)).orderBy(asc(installment.number)),
  )

const RATE: OfficialRateSnapshot = {
  compra: 1000,
  venta: 1050,
  fetchedAt: new Date("2026-11-30T15:00:00.000Z"),
  stale: false,
}

async function limpiar() {
  for (const id of USUARIOS) {
    await withUser(id, async (tx) => {
      await tx.delete(installment)
      await tx.delete(movement)
      await tx.delete(cardStatement)
      await tx.delete(creditCard)
      await tx.delete(category)
      await tx.delete(userSettings)
    })
  }
  await db.delete(apiToken).where(inArray(apiToken.userId, USUARIOS))
  await db.delete(user).where(inArray(user.id, USUARIOS))
}

async function borrarMovimientos() {
  await withUser(U, async (tx) => {
    await tx.delete(installment)
    await tx.delete(movement)
    await tx.delete(cardStatement)
    await tx.delete(userSettings)
  })
}

beforeAll(async () => {
  await limpiar()
  for (const id of USUARIOS) {
    await db.insert(user).values({
      id,
      name: id,
      email: `${id}@test.local`,
      emailVerified: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    })
  }
  await withUser(U, async (tx) => {
    await tx.insert(category).values([
      { id: CAT.comida, userId: U, name: "Comida", kind: "expense" },
      { id: CAT.salud, userId: U, name: "Salud", kind: "expense" },
      { id: CAT.sueldo, userId: U, name: "Sueldo", kind: "income" },
    ])
    await tx.insert(category).values([
      { id: CAT.super, userId: U, name: "Supermercado", kind: "expense", parentId: CAT.comida },
      { id: CAT.resto, userId: U, name: "Restaurantes", kind: "expense", parentId: CAT.comida },
    ])
    await tx.insert(creditCard).values({ id: VISA, userId: U, name: "Visa", closingDay: 25, dueDay: 5 })
  })
  await withUser(OTRO, (tx) =>
    tx.insert(category).values({ id: OTRA_CAT, userId: OTRO, name: "Ajena", kind: "expense" }),
  )
  AGENTE = (await resolveApiToken(await insertApiToken(U, "agente")))!.tokenId
  OTRO_AGENTE = (await resolveApiToken(await insertApiToken(U, "otro agente")))!.tokenId
})

afterAll(async () => {
  let falla: unknown
  try {
    await limpiar()
  } catch (error) {
    falla = error
  } finally {
    await sqlClient.end()
  }
  if (falla !== undefined) throw new Error("afterAll: falló la limpieza", { cause: falla })
})

describe("get_context", () => {
  it("devuelve hojas con ruta, tarjetas con el resumen de hoy y nada de otro usuario", async () => {
    const ctx = await getMcpContext(U, HOY)
    expect(ctx.today).toBe(HOY)
    expect(ctx.categories.expense).toEqual(["Comida > Restaurantes", "Comida > Supermercado", "Salud"])
    expect(ctx.categories.income).toEqual(["Sueldo"])
    // Cierra el 25: una compra del 30/11 cae en el resumen de diciembre, que vence el 5/1.
    expect(ctx.cards).toEqual([
      {
        name: "Visa",
        closing_day: 25,
        due_day: 5,
        purchase_today: { statement: "2026-12", closing: "2026-12-25", due: "2027-01-05", paid: false },
      },
    ])
    expect(JSON.stringify(ctx)).not.toContain("Ajena")
  })
})

describe("add_movements", () => {
  it("guarda un lote con los defaults del formulario", async () => {
    await borrarMovimientos()
    const r = await addMovements(
      U,
      lote({
        movements: [
          { kind: "expense", description: "Coto", amount: "15.000,50", category: "super", date: "2026-11-29" },
          { kind: "income", description: "Sueldo", amount: 1_000_000, category: "Sueldo" },
          { kind: "expense", description: "Farmacia", amount: 8000, category: "salud", date: "2026-12-10" },
        ],
      }),
      HOY,
    )
    expect(r).toMatchObject({ saved: true, count: 3 })
    expect(r.results.map((x) => x.status)).toEqual(["saved", "saved", "saved"])
    expect(r.results[0]).toMatchObject({
      category: "Comida > Supermercado",
      amount: "15000.50",
      paid: true,
      payment: "efectivo/débito",
    })

    const [coto, farmacia, sueldo] = await movimientos()
    expect(coto).toMatchObject({ amountCents: 1_500_050, categoryId: CAT.super, currency: "ARS" })
    expect(sueldo).toMatchObject({ date: HOY, kind: "income" })
    expect(await cuotas(coto.id)).toMatchObject([{ paid: true, paidDate: "2026-11-29" }])
    // Fecha futura: queda pendiente, no pagada.
    expect(await cuotas(farmacia.id)).toMatchObject([{ paid: false, paidDate: null, dueDate: "2026-12-10" }])
  })

  it("toma la categoría del historial cuando se omite", async () => {
    const r = await addMovements(
      U,
      lote({ movements: [{ kind: "expense", description: "COTO", amount: 100, date: "2026-11-01" }] }),
      HOY,
    )
    expect(r.saved).toBe(true)
    expect(r.results[0]).toMatchObject({ category: "Comida > Supermercado" })
    expect(r.results[0].category_note).toMatch(/última vez/)
  })

  it("con tarjeta reparte las cuotas en los resúmenes y nunca las da por pagadas", async () => {
    await borrarMovimientos()
    const r = await addMovements(
      U,
      lote({
        movements: [
          { kind: "expense", description: "Heladera", amount: 900_000, category: "super", card: "visa", installments: 3 },
        ],
      }),
      HOY,
    )
    expect(r.saved).toBe(true)
    expect(r.results[0]).toMatchObject({
      card: "Visa",
      payment: "tarjeta Visa",
      paid: false,
      installments: [
        { n: 1, amount: "300000.00", due: "2027-01-05", paid: false, statement: "2026-12" },
        { n: 2, amount: "300000.00", due: "2027-02-05", paid: false, statement: "2027-01" },
        { n: 3, amount: "300000.00", due: "2027-03-05", paid: false, statement: "2027-02" },
      ],
    })
    const [heladera] = await movimientos()
    expect(heladera.creditCardId).toBe(VISA)
  })

  it("acepta cuotas de distinto importe, con tarjeta o sin ella", async () => {
    await borrarMovimientos()
    const r = await addMovements(
      U,
      lote({
        movements: [
          {
            kind: "expense",
            description: "Tele",
            amount: 330_000,
            category: "super",
            card: "visa",
            installments: 3,
            installment_amounts: [120_000, 105_000, "105.000"],
          },
          {
            kind: "expense",
            description: "Curso",
            amount: 50_000,
            category: "salud",
            installments: 2,
            installment_amounts: [30_000, 20_000],
            first_due_date: "2026-12-10",
          },
        ],
      }),
      HOY,
    )
    expect(r, JSON.stringify(r)).toMatchObject({ saved: true })
    expect(r.results[0].installments).toMatchObject([
      { n: 1, amount: "120000.00", statement: "2026-12" },
      { n: 2, amount: "105000.00", statement: "2027-01" },
      { n: 3, amount: "105000.00", statement: "2027-02" },
    ])
    expect(await cuotas(r.results[1].id!)).toMatchObject([
      { amountCents: 3_000_000, dueDate: "2026-12-10", paid: false },
      { amountCents: 2_000_000, dueDate: "2027-01-10", paid: false },
    ])
  })

  it("rechaza cuotas que no suman el total o que no son tantas como installments", async () => {
    await borrarMovimientos()
    const r = await addMovements(
      U,
      lote({
        movements: [
          { kind: "expense", description: "A", amount: 100, category: "salud", installments: 2, installment_amounts: [60, 50] },
          { kind: "expense", description: "B", amount: 100, category: "salud", installments: 3, installment_amounts: [50, 50] },
          { kind: "expense", description: "C", amount: 100, category: "salud", installments: 2, installment_amounts: [50, "50,000"] },
        ],
      }),
      HOY,
    )
    expect(r.saved).toBe(false)
    expect(r.results[0].errors?.[0]).toMatch(/suman 110.00/)
    expect(r.results[1].errors?.[0]).toMatch(/tienen que coincidir/)
    expect(r.results[2].errors?.[0]).toMatch(/cuota 2 inválido/)
    expect(await movimientos()).toEqual([])
  })

  it("dry_run muestra lo mismo y no guarda nada (ni resúmenes nuevos)", async () => {
    await borrarMovimientos()
    const r = await addMovements(
      U,
      lote({
        dry_run: true,
        movements: [{ kind: "expense", description: "TV", amount: 600_000, category: "super", card: "Visa", installments: 6 }],
      }),
      HOY,
    )
    expect(r).toMatchObject({ saved: false, dry_run: true, count: 1 })
    expect(r.results[0].status).toBe("ok")
    expect(r.results[0].installments).toHaveLength(6)
    expect(r.results[0].id).toBeUndefined()
    expect(await movimientos()).toEqual([])
    expect(await withUser(U, (tx) => tx.select().from(cardStatement))).toEqual([])
  })

  it("es todo o nada: un ítem con error frena el lote y dice qué corregir", async () => {
    await borrarMovimientos()
    const r = await addMovements(
      U,
      lote({
        movements: [
          { kind: "expense", description: "Bien", amount: 100, category: "salud" },
          { kind: "expense", description: "Mal", amount: 100, category: "Comida" },
          { kind: "income", description: "Con tarjeta", amount: 100, category: "Sueldo", card: "Visa" },
          { kind: "expense", description: "Sin historial", amount: 0 },
          { kind: "expense", description: "Ajena", amount: 100, category: OTRA_CAT },
        ],
      }),
      HOY,
    )
    expect(r.saved).toBe(false)
    expect(r.results.map((x) => x.status)).toEqual(["ok", "error", "error", "error", "error"])
    expect(r.results[1].errors?.[0]).toMatch(/subcategorías/)
    expect(r.results[2].errors?.[0]).toMatch(/Sólo un egreso/)
    expect(r.results[3].errors).toHaveLength(2)
    expect(r.results[4].errors?.[0]).toMatch(/No hay una categoría/)
    expect(await movimientos()).toEqual([])
  })

  it("rechaza duplicados salvo con allow_duplicates", async () => {
    await borrarMovimientos()
    const item = { kind: "expense" as const, description: "Café", amount: 3500, category: "restaurantes", date: "2026-11-28" }
    const primero = await addMovements(U, lote({ movements: [item] }), HOY)
    expect(primero, JSON.stringify(primero)).toMatchObject({ saved: true })

    const repetido = await addMovements(U, lote({ movements: [{ ...item, description: "café" }] }), HOY)
    expect(repetido.saved).toBe(false)
    expect(repetido.results[0].status).toBe("duplicate")

    const forzado = await addMovements(U, lote({ allow_duplicates: true, movements: [item] }), HOY)
    expect(forzado.saved).toBe(true)
    expect(await movimientos()).toHaveLength(2)
  })

  it("dos llamadas simultáneas iguales no se guardan las dos (reintento con timeout)", async () => {
    await borrarMovimientos()
    const item = { kind: "expense" as const, description: "Taxi", amount: 4200, category: "salud" }
    const [a, b] = await Promise.all([
      addMovements(U, lote({ movements: [item] }), HOY, AGENTE),
      addMovements(U, lote({ movements: [item] }), HOY, AGENTE),
    ])
    expect([a.saved, b.saved].sort()).toEqual([false, true])
    expect((a.saved ? b : a).results[0].status).toBe("duplicate")
    expect(await movimientos()).toHaveLength(1)
  })

  it("registra con qué token se cargó cada movimiento", async () => {
    await borrarMovimientos()
    await addMovements(U, lote({ movements: [{ kind: "expense", description: "Con token", amount: 1, category: "salud" }] }), HOY, AGENTE)
    await addMovements(U, lote({ movements: [{ kind: "expense", description: "Sin token", amount: 2, category: "salud" }] }), HOY)
    expect((await movimientos()).map((m) => [m.description, m.apiTokenId])).toEqual([
      ["Con token", AGENTE],
      ["Sin token", null],
    ])
  })
})

describe("tokens de API", () => {
  it("resuelve el dueño de un token válido y deja de hacerlo al revocarlo", async () => {
    const token = await insertApiToken(U, "test")
    const owner = await resolveApiToken(token)
    expect(owner).toMatchObject({ userId: U, scope: "write" })
    expect(await resolveApiToken(token.slice(0, -1) + (token.endsWith("A") ? "B" : "A"))).toBeNull()

    expect(await revokeApiTokenById(OTRO, owner!.tokenId)).toBe(false)
    expect(await revokeApiTokenById(U, owner!.tokenId)).toBe(true)
    expect(await resolveApiToken(token)).toBeNull()
  })

  it("guarda el alcance y deja de servir al vencer", async () => {
    const vence = new Date("2026-12-31T00:00:00Z")
    const token = await insertApiToken(U, "lectura", { scope: "read", expiresAt: vence })
    expect(await resolveApiToken(token, new Date("2026-12-30T23:59:59Z"))).toMatchObject({ scope: "read" })
    expect(await resolveApiToken(token, vence)).toBeNull()
  })

  it("la base rechaza un alcance que no existe", async () => {
    await expect(
      db.insert(apiToken).values({ id: crypto.randomUUID(), userId: U, name: "x", tokenHash: "x".repeat(64), scope: "admin" }),
    ).rejects.toThrow()
  })

  it("no sirve si al dueño le quitaron el acceso", async () => {
    const token = await insertApiToken(OTRO, "test")
    await db.update(user).set({ disabledAt: new Date() }).where(eq(user.id, OTRO))
    expect(await resolveApiToken(token)).toBeNull()
  })
})

describe("undo_movements", () => {
  it("borra lo recién cargado por el token y no lo que se cargó hace más de un día", async () => {
    await borrarMovimientos()
    const r = await addMovements(
      U,
      lote({
        movements: [
          { kind: "expense", description: "Uno", amount: 10, category: "salud" },
          { kind: "expense", description: "Dos", amount: 20, category: "salud" },
        ],
      }),
      HOY,
      AGENTE,
    )
    const [uno, dos] = r.results.map((x) => x.id!)
    await withUser(U, (tx) =>
      tx.update(movement).set({ createdAt: new Date(Date.now() - 48 * 3600_000) }).where(eq(movement.id, dos)),
    )

    const undo = await undoMovements(U, AGENTE, [uno, dos])
    expect(undo.undone).toEqual([uno])
    expect(undo.errors).toMatchObject([{ id: dos }])
    expect((await movimientos()).map((m) => m.description)).toEqual(["Dos"])
  })

  it("no borra lo cargado desde la app ni por otro token, aunque sea reciente", async () => {
    await borrarMovimientos()
    const item = (description: string) => lote({ movements: [{ kind: "expense", description, amount: 10, category: "salud" }] })
    const [app] = (await addMovements(U, item("Desde la app"), HOY)).results.map((x) => x.id!)
    const [otro] = (await addMovements(U, item("Otro agente"), HOY, OTRO_AGENTE)).results.map((x) => x.id!)

    const undo = await undoMovements(U, AGENTE, [app, otro])
    expect(undo.undone).toEqual([])
    expect(undo.errors.map((e) => e.id)).toEqual([app, otro])
    expect(await movimientos()).toHaveLength(2)

    expect((await undoMovements(U, OTRO_AGENTE, [otro])).undone).toEqual([otro])
  })
})

describe("avisos de add_movements", () => {
  it("guarda pero avisa una fecha lejana o un ítem repetido en el lote", async () => {
    await borrarMovimientos()
    const r = await addMovements(
      U,
      lote({
        movements: [
          { kind: "expense", description: "Café", amount: 3000, category: "Restaurantes" },
          { kind: "expense", description: "café", amount: 3000, category: "Restaurantes" },
          { kind: "expense", description: "Médico", amount: 5000, category: "salud", date: "2025-11-30" },
        ],
      }),
      HOY,
    )
    expect(r, JSON.stringify(r)).toMatchObject({ saved: true })
    expect(r.results[0].warnings).toBeUndefined()
    expect(r.results[1].warnings?.[0]).toMatch(/ítem 0/)
    expect(r.results[2].warnings?.[0]).toMatch(/hace 365 días/)
  })

  it("rechaza un importe ambiguo en vez de guardarlo mal", async () => {
    const r = await addMovements(
      U,
      lote({ movements: [{ kind: "expense", description: "Nafta", amount: "25,000", category: "salud" }] }),
      HOY,
    )
    expect(r.saved).toBe(false)
    expect(r.results[0].errors?.[0]).toMatch(/Importe inválido/)
  })
})

describe("list_movements", () => {
  it("lista lo último cargado con ruta, medio de pago y si se puede deshacer", async () => {
    await borrarMovimientos()
    const r = await addMovements(
      U,
      lote({
        movements: [
          { kind: "expense", description: "Coto", amount: 100, category: "super" },
          { kind: "expense", description: "Zapatillas", amount: 90_000, category: "salud", card: "visa", installments: 3 },
          { kind: "income", description: "Sueldo", amount: 1000, category: "Sueldo" },
        ],
      }),
      HOY,
      AGENTE,
    )
    const [coto] = r.results.map((x) => x.id!)
    await withUser(U, (tx) =>
      tx.update(movement).set({ createdAt: new Date(Date.now() - 48 * 3600_000) }).where(eq(movement.id, coto)),
    )

    const todos = await listMovements(U, listMovementsInput.parse({}), AGENTE)
    expect(todos.movements).toHaveLength(3)
    expect(todos.movements.at(-1)).toMatchObject({
      id: coto,
      category: "Comida > Supermercado",
      payment: "efectivo/débito",
      paid: true,
      can_undo: false,
    })
    const zapas = todos.movements.find((m) => m.description === "Zapatillas")
    expect(zapas).toMatchObject({ payment: "tarjeta Visa", installments: 3, paid: false, can_undo: true })
    // Otro token (o sin token) no puede deshacer lo que cargó este.
    const desdeOtro = await listMovements(U, listMovementsInput.parse({}), OTRO_AGENTE)
    expect(desdeOtro.movements.every((m) => !m.can_undo)).toBe(true)

    const filtrado = await listMovements(U, listMovementsInput.parse({ kind: "expense", search: "zapa" }))
    expect(filtrado.movements.map((m) => m.description)).toEqual(["Zapatillas"])
    expect((await listMovements(OTRO, listMovementsInput.parse({}))).movements).toEqual([])
  })
})

describe("update_movement", () => {
  it("cambia categoría y descripción sin tocar las cuotas", async () => {
    await borrarMovimientos()
    const r = await addMovements(
      U,
      lote({ movements: [{ kind: "expense", description: "Almuerzo", amount: 9000, category: "super", card: "visa", installments: 2 }] }),
      HOY,
    )
    const id = r.results[0].id!
    const antes = await cuotas(id)

    const u = await updateMovementForMcp(U, { id, category: "Restaurantes", description: "Almuerzo con amigos" })
    expect(u).toMatchObject({ ok: true, category: "Comida > Restaurantes", description: "Almuerzo con amigos" })
    const [m] = await movimientos()
    expect(m).toMatchObject({ categoryId: CAT.resto, description: "Almuerzo con amigos", amountCents: 900_000 })
    expect(await cuotas(id)).toEqual(antes)
  })

  it("rechaza un padre, otro tipo o un movimiento ajeno", async () => {
    const [m] = await movimientos()
    expect(await updateMovementForMcp(U, { id: m.id, category: "Comida" })).toMatchObject({ ok: false })
    expect(await updateMovementForMcp(U, { id: m.id, category: "Sueldo" })).toMatchObject({ ok: false })
    expect(await updateMovementForMcp(OTRO, { id: m.id, description: "Hackeado" })).toMatchObject({ ok: false })
    expect((await movimientos())[0]).toMatchObject({ categoryId: CAT.resto, description: "Almuerzo con amigos" })
  })
})

describe("create_category", () => {
  it("crea de primer nivel y como hija, y respeta los dos niveles", async () => {
    await borrarMovimientos()
    expect(await createCategoryForMcp(U, { kind: "expense", name: "Mascotas" })).toEqual({
      ok: true,
      path: "Mascotas",
    })
    expect(await createCategoryForMcp(U, { kind: "expense", name: "Verdulería", parent: "comida" })).toEqual({
      ok: true,
      path: "Comida > Verdulería",
    })
    const nieta = await createCategoryForMcp(U, { kind: "expense", name: "X", parent: "Supermercado" })
    expect(nieta).toMatchObject({ ok: false })
    if (!nieta.ok) expect(nieta.error).toMatch(/subcategoría/)

    const repetida = await createCategoryForMcp(U, { kind: "expense", name: "Mascotas" })
    expect(repetida).toMatchObject({ ok: false, error: "Ya tenés una categoría con ese nombre." })

    const ctx = await getMcpContext(U, HOY, "expense")
    expect(ctx.categories.expense).toContain("Comida > Verdulería")
    expect(ctx.categories.expense).toContain("Mascotas")
  })

  it("al darle la primera hija a una hoja con movimientos, los muda a General", async () => {
    await borrarMovimientos()
    await addMovements(U, lote({ movements: [{ kind: "expense", description: "Turno", amount: 10, category: "Salud" }] }), HOY)
    const r = await createCategoryForMcp(U, { kind: "expense", name: "Farmacia", parent: "Salud" })
    expect(r).toMatchObject({ ok: true, path: "Salud > Farmacia" })

    const ctx = await getMcpContext(U, HOY, "expense")
    expect(ctx.categories.expense).toEqual(expect.arrayContaining(["Salud > Farmacia", "Salud > General"]))
    expect(ctx.categories.expense).toContain("Comida > Supermercado")
    expect(ctx.recent.expense).toContainEqual(["Turno", "Salud > General"])
  })
})

describe("list_movements mejorado", () => {
  it("pagina con offset/total_count/has_more, filtra por tarjeta/cash/categoría/moneda/estado/date_field y trae cuotas", async () => {
    await borrarMovimientos()
    await addMovements(
      U,
      lote({
        movements: [
          { kind: "expense", description: "Super Ayer", amount: 12000, category: "Supermercado", date: "2026-11-28" },
          { kind: "expense", description: "Resto Hoy", amount: 25000, category: "Restaurantes", date: "2026-11-30" },
          {
            kind: "expense",
            description: "Notebook",
            amount: 300,
            currency: "USD",
            category: "Supermercado",
            card: "Visa",
            installments: 3,
            date: "2026-11-20",
          },
          { kind: "income", description: "Honorarios", amount: 50000, category: "Sueldo", date: "2026-12-15" },
        ],
      }),
      HOY,
      AGENTE,
    )

    const p1 = await listMovements(U, listMovementsInput.parse({ limit: 2, offset: 0, sort: "amount" }), AGENTE)
    expect(p1.total_count).toBe(4)
    expect(p1.has_more).toBe(true)
    expect(p1.movements.map((m) => m.description)).toEqual(["Honorarios", "Resto Hoy"])

    const p2 = await listMovements(U, listMovementsInput.parse({ limit: 2, offset: 2, sort: "amount" }), AGENTE)
    expect(p2.total_count).toBe(4)
    expect(p2.has_more).toBe(false)
    expect(p2.movements.map((m) => m.description)).toEqual(["Super Ayer", "Notebook"])

    const soloCash = await listMovements(U, listMovementsInput.parse({ card: "cash", status: "paid" }), AGENTE)
    expect(soloCash.movements.map((m) => m.description).sort()).toEqual(["Resto Hoy", "Super Ayer"])

    const padreComida = await listMovements(U, listMovementsInput.parse({ category: "Comida", currency: "USD" }), AGENTE)
    expect(padreComida.movements.map((m) => m.description)).toEqual(["Notebook"])

    // Filtrar por vencimiento de la 2da cuota de Notebook (2027-01-05)
    const porVenc = await listMovements(
      U,
      listMovementsInput.parse({
        date_field: "due",
        from: "2027-01-01",
        to: "2027-01-31",
        include_installments: true,
      }),
      AGENTE,
    )
    expect(porVenc.movements).toHaveLength(1)
    expect(porVenc.movements[0].description).toBe("Notebook")
    expect(porVenc.movements[0].installment_details).toHaveLength(3)
    expect(porVenc.movements[0].installment_details?.[0]).toMatchObject({
      n: 1,
      amount: "100.00",
      due: "2026-12-05",
      paid: false,
      statement: "2026-11",
    })

    // Errores claros si la tarjeta o categoría no existe
    await expect(listMovements(U, listMovementsInput.parse({ card: "Amex" }))).rejects.toThrow(McpToolError)
    await expect(listMovements(U, listMovementsInput.parse({ category: "Inexistente" }))).rejects.toThrow(McpToolError)
  })
})

describe("get_financial_summary", () => {
  it("calcula saldos (iniciales + pagos + FX), atrasados y próximos 30 días sin mezclar usuarios", async () => {
    await borrarMovimientos()
    await withUser(U, async (tx) => {
      await tx.insert(userSettings).values({
        userId: U,
        initialBalanceArsCents: 100_000_00, // 100.000
        initialBalanceUsdCents: 100_00, // 100
        initialBalanceDate: "2026-11-01",
      })
      // Compra de USD 50 a $1000 => ARS -50.000, USD +50
      await tx.insert(movement).values({
        id: "mcp-fx-1",
        userId: U,
        kind: "exchange",
        description: "Compra USD",
        categoryId: null,
        date: "2026-11-10",
        currency: "USD",
        amountCents: 50_00,
        rate: "1000.0000",
        direction: "buy",
      })
      // Cuota vencida impaga (2026-11-25 < HOY 2026-11-30)
      await tx.insert(movement).values({
        id: "mcp-overdue-mov",
        userId: U,
        kind: "expense",
        description: "Expensas atrasadas",
        categoryId: CAT.super,
        date: "2026-11-25",
        currency: "ARS",
        amountCents: 15_000_00,
      })
      await tx.insert(installment).values({
        id: "mcp-overdue-inst",
        userId: U,
        movementId: "mcp-overdue-mov",
        number: 1,
        dueDate: "2026-11-25",
        amountCents: 15_000_00,
        paid: false,
      })
    })

    await addMovements(
      U,
      lote({
        movements: [
          { kind: "income", description: "Sueldo", amount: 50_000, category: "Sueldo", date: "2026-11-20" },
          { kind: "expense", description: "Super", amount: 20_000, category: "Supermercado", date: "2026-11-28" },
          // Próximos 30 días (2026-12-10)
          { kind: "expense", description: "Alquiler dic", amount: 30_000, category: "Supermercado", date: "2026-12-10" },
          { kind: "income", description: "Bono dic", amount: 10_000, category: "Sueldo", date: "2026-12-15" },
          // Compra con tarjeta que cae en resumen 2026-12 (vence 2027-01-05, fuera de 30 días desde 2026-11-30)
          { kind: "expense", description: "Cena", amount: 5_000, category: "Restaurantes", card: "Visa", date: "2026-11-30" },
          // Compra con tarjeta que cayó en resumen 2026-11 (vence 2026-12-05, dentro de 30 días)
          { kind: "expense", description: "Compra nov", amount: 8_000, category: "Supermercado", card: "Visa", date: "2026-11-15" },
        ],
      }),
      HOY,
    )

    const summary = await getFinancialSummary(U, financialSummaryInput.parse({}), HOY, { officialRate: RATE })
    // ARS = 100.000 - 50.000 (fx) + 50.000 (sueldo) - 20.000 (super) = 80.000
    // USD = 100 + 50 = 150 -> * 1000 (compra) = 150.000 ARS -> total = 230.000
    expect(summary.balances).toEqual({
      ars: 80_000,
      usd: 150,
      usd_in_ars: 150_000,
      total_in_ars: 230_000,
    })
    expect(summary.exchange_rate).toMatchObject({ type: "oficial", buy: 1000, sell: 1050, stale: false })
    expect(summary.overdue).toMatchObject({ expense_ars: 15_000, expense_count: 1, income_count: 0 })
    expect(summary.next_30_days).toEqual({
      due_expenses_ars: 38_000, // 30.000 alquiler + 8.000 tarjeta dic 5
      due_expenses_usd: 0,
      expected_income_ars: 10_000,
      expected_income_usd: 0,
      upcoming_cards_count: 1,
    })

    // Sin datos para OTRO
    const otroSummary = await getFinancialSummary(OTRO, financialSummaryInput.parse({}), HOY, { officialRate: null })
    expect(otroSummary.balances).toEqual({ ars: 0, usd: 0, usd_in_ars: null, total_in_ars: 0 })
  })
})

describe("get_card_statements", () => {
  it("devuelve resúmenes impagos/pagados, disponible y detalle de cuotas", async () => {
    await borrarMovimientos()
    await withUser(U, (tx) =>
      tx.update(creditCard).set({ creditLimitCents: 500_000_00 }).where(eq(creditCard.id, VISA)),
    )

    await addMovements(
      U,
      lote({
        movements: [
          // Resumen 2026-10 (vence 2026-11-05) - lo vamos a marcar pagado
          { kind: "expense", description: "Compra oct", amount: 10_000, category: "Supermercado", card: "Visa", date: "2026-10-10" },
          // Resumen 2026-11 (vence 2026-12-05) - impago ARS + USD
          { kind: "expense", description: "Super nov", amount: 25_000, category: "Supermercado", card: "Visa", date: "2026-11-10" },
          { kind: "expense", description: "SaaS USD", amount: 20, currency: "USD", category: "Supermercado", card: "Visa", date: "2026-11-15" },
          // Resumen 2026-12 (vence 2027-01-05) - impago en cuotas
          { kind: "expense", description: "Cuota dic", amount: 60_000, category: "Restaurantes", card: "Visa", installments: 2, date: "2026-11-28" },
        ],
      }),
      HOY,
    )

    // Pagar resumen 2026-10 respetando el trigger installment_matches_statement
    await withUser(U, async (tx) => {
      const [oct] = await tx
        .select()
        .from(cardStatement)
        .where(eq(cardStatement.period, "2026-10"))
      await tx.update(cardStatement).set({ paidDate: "2026-11-05" }).where(eq(cardStatement.id, oct.id))
      await tx
        .update(installment)
        .set({ paid: true, paidDate: "2026-11-05" })
        .where(eq(installment.statementId, oct.id))
    })

    const unpaid = await getCardStatements(
      U,
      cardStatementsInput.parse({ card: "visa", include_items: true }),
      HOY,
      { officialRate: RATE },
    )
    expect(unpaid.cards).toHaveLength(1)
    const visa = unpaid.cards[0]
    // Crédito usado impago: 25.000 + 60.000 = 85.000 ARS, 20 USD (* 1050 = 21.000 ARS) => 106.000 usado -> 394.000 disponible
    expect(visa.credit_limit).toBe(500_000)
    expect(visa.used_credit_ars).toBe(85_000)
    expect(visa.used_credit_usd).toBe(20)
    expect(visa.available_credit_ars).toBe(394_000)
    expect(visa.statements.map((s) => s.period)).toEqual(["2026-11", "2026-12", "2027-01"])

    const nov = visa.statements[0]
    expect(nov.total_ars).toBe(25_000)
    expect(nov.total_usd).toBe(20)
    expect(nov.estimated_total_ars).toBe(25_000 + 20 * 1050)
    expect(nov.items_count).toBe(2)
    expect(nov.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ description: "SaaS USD", installment: "1/1", amount: 20, currency: "USD" }),
      ]),
    )

    const paidOnly = await getCardStatements(
      U,
      cardStatementsInput.parse({ status: "paid", period: "2026-10" }),
      HOY,
      { officialRate: RATE },
    )
    expect(paidOnly.cards[0].statements).toHaveLength(1)
    expect(paidOnly.cards[0].statements[0]).toMatchObject({ period: "2026-10", paid_date: "2026-11-05", total_ars: 10_000 })

    // Limpiar límite para los tests siguientes
    await withUser(U, (tx) =>
      tx.update(creditCard).set({ creditLimitCents: null }).where(eq(creditCard.id, VISA)),
    )
  })
})

describe("get_cashflow", () => {
  it("proyecta 3 meses, alerta saldo negativo, lista tarjetas próximas y detalle de cuotas", async () => {
    await borrarMovimientos()
    await withUser(U, (tx) =>
      tx.insert(userSettings).values({
        userId: U,
        initialBalanceArsCents: 20_000_00,
        initialBalanceUsdCents: 0,
        initialBalanceDate: "2026-11-01",
      }),
    )

    await addMovements(
      U,
      lote({
        movements: [
          { kind: "expense", description: "Compra tarj", amount: 50_000, category: "Supermercado", card: "Visa", date: "2026-11-10" },
          { kind: "income", description: "Cobro ene", amount: 40_000, category: "Sueldo", date: "2027-01-10" },
        ],
      }),
      HOY,
    )

    const cf = await getCashflow(
      U,
      cashflowInput.parse({ months: 3, granularity: "monthly", include_items: true }),
      HOY,
      { officialRate: RATE },
    )
    expect(cf.current_balance_ars).toBe(20_000)
    // 2026-11: 20.000; 2026-12: -50.000 => -30.000; 2027-01: +40.000 => +10.000
    expect(cf.periods.map((p) => [p.key, p.closing])).toEqual([
      ["2026-11", 20_000],
      ["2026-12", -30_000],
      ["2027-01", 10_000],
    ])
    expect(cf.projected_end_balance_ars).toBe(10_000)
    expect(cf.negative_alert).toMatchObject({ period_key: "2026-12", shortage_ars: 30_000 })
    expect(cf.upcoming_cards).toHaveLength(1)
    expect(cf.upcoming_cards[0]).toMatchObject({ card_name: "Visa", period: "2026-11", ars: 50_000 })
    expect(cf.items).toHaveLength(2)

    const weekly = await getCashflow(
      U,
      cashflowInput.parse({ granularity: "weekly" }),
      HOY,
      { officialRate: RATE },
    )
    expect(weekly.granularity).toBe("weekly")
    expect(weekly.periods.length).toBeGreaterThan(4)
  })
})

describe("get_spending_report", () => {
  it("resume gastos, ingresos, ahorro, variación mensual y drill-down por categoría", async () => {
    await borrarMovimientos()
    const added = await addMovements(
      U,
      lote({
        movements: [
          // Octubre 2026 (mes previo para variación)
          { kind: "expense", description: "Super oct", amount: 10_000, category: "Supermercado", date: "2026-10-15" },
          // Noviembre 2026
          { kind: "income", description: "Sueldo nov", amount: 100_000, category: "Sueldo", date: "2026-11-05" },
          { kind: "expense", description: "Super nov", amount: 15_000, category: "Supermercado", date: "2026-11-10" },
          { kind: "expense", description: "Resto nov", amount: 5_000, category: "Restaurantes", date: "2026-11-12" },
          { kind: "expense", description: "Farmacia nov", amount: 10_000, category: "Farmacia", date: "2026-11-18" },
        ],
      }),
      HOY,
    )
    expect(added.saved).toBe(true)

    const rep = await getSpendingReport(
      U,
      spendingReportInput.parse({ from: "2026-11-01", to: "2026-11-30", detail: "by_leaf" }),
      HOY,
    )
    expect(rep.summary.ars).toEqual({
      income: 100_000,
      expense: 30_000,
      net: 70_000,
      savings_rate_pct: 70,
    })
    expect(rep.by_month).toHaveLength(1)
    // Egresos: 10.000 oct -> 30.000 nov = +200%
    expect(rep.by_month[0].expense_ars_var_pct).toBe(200)
    expect(rep.expense_categories?.[0]).toMatchObject({ name: "Comida", total_ars: 20_000 })
    expect(rep.expense_categories?.[0].children?.map((c) => [c.name, c.total_ars])).toEqual([
      ["Supermercado", 15_000],
      ["Restaurantes", 5_000],
    ])

    // Filtro por categoría padre y kind="expense"
    const soloComida = await getSpendingReport(
      U,
      spendingReportInput.parse({
        from: "2026-10-01",
        to: "2026-11-30",
        kind: "expense",
        category: "Comida",
        detail: "by_parent",
      }),
      HOY,
    )
    expect(soloComida.summary.ars).toEqual({
      income: 0,
      expense: 30_000,
      net: -30_000,
      savings_rate_pct: null,
    })
    expect(soloComida.income_categories).toBeUndefined()
    expect(soloComida.expense_categories?.[0].by_month).toEqual([
      { month: "2026-10", ars: 10_000, usd: 0, ars_var_pct: null, usd_var_pct: null },
      { month: "2026-11", ars: 20_000, usd: 0, ars_var_pct: 100, usd_var_pct: null },
    ])
  })

  it("soporta etiquetas (tags) en add_movements, get_context, list_movements, update_movement y get_spending_report", async () => {
    const added = await addMovements(
      U,
      addMovementsInput.parse({
        movements: [
          {
            kind: "expense",
            description: "Hotel Bariloche",
            amount: 50_000,
            date: "2026-11-10",
            category: "Comida > Restaurantes",
            tags: ["Vacaciones", "reembolsable", "vacaciones"],
          },
          {
            kind: "expense",
            description: "Cena Bariloche",
            amount: 12_000,
            date: "2026-11-11",
            category: "Comida > Restaurantes",
            tags: ["vacaciones"],
          },
          {
            kind: "expense",
            description: "Super semanal",
            amount: 20_000,
            date: "2026-11-12",
            category: "Comida > Supermercado",
          },
        ],
      }),
      HOY,
    )
    expect(added.saved).toBe(true)
    expect(added.results[0].tags).toEqual(["vacaciones", "reembolsable"])
    expect(added.results[2].tags).toBeUndefined()

    const ctx = await getMcpContext(U, HOY)
    expect(ctx.tags).toEqual(["reembolsable", "vacaciones"])

    const byVacaciones = await listMovements(U, listMovementsInput.parse({ tags: ["Vacaciones"] }))
    expect(byVacaciones.total_count).toBe(2)
    expect(byVacaciones.movements.map((m) => m.description).sort()).toEqual([
      "Cena Bariloche",
      "Hotel Bariloche",
    ])
    const hotel = byVacaciones.movements.find((m) => m.description === "Hotel Bariloche")!
    expect(hotel.tags).toEqual(["reembolsable", "vacaciones"])

    const byBoth = await listMovements(
      U,
      listMovementsInput.parse({ tags: ["vacaciones", "reembolsable"] }),
    )
    expect(byBoth.total_count).toBe(1)
    expect(byBoth.movements[0].description).toBe("Hotel Bariloche")

    await expect(
      listMovements(U, listMovementsInput.parse({ tags: ["inexistente"] })),
    ).rejects.toThrow(/No existe la etiqueta/)

    const repTag = await getSpendingReport(
      U,
      spendingReportInput.parse({
        from: "2026-11-01",
        to: "2026-11-30",
        kind: "expense",
        tags: ["vacaciones"],
      }),
      HOY,
    )
    expect(repTag.summary.ars.expense).toBe(62_000)

    const updated = await updateMovementForMcp(
      U,
      updateMovementInput.parse({ id: hotel.id, tags: ["trabajo"] }),
    )
    expect(updated).toMatchObject({ ok: true, id: hotel.id, tags: ["trabajo"] })

    // "reembolsable" quedó huérfana y se borró automáticamente.
    const ctxAfter = await getMcpContext(U, HOY)
    expect(ctxAfter.tags).toEqual(["trabajo", "vacaciones"])

    const cleared = await updateMovementForMcp(
      U,
      updateMovementInput.parse({ id: hotel.id, tags: [] }),
    )
    expect(cleared).toMatchObject({ ok: true, id: hotel.id, tags: [] })
  })
})
