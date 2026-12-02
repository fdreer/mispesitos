import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { asc, eq, inArray } from "drizzle-orm"
import type { z } from "zod"

import { db, sqlClient, withUser } from "@/db/client"
import { apiToken, cardStatement, category, creditCard, installment, movement, user } from "@/db/schema"
import { insertApiToken, resolveApiToken, revokeApiTokenById } from "@/server/api-tokens"
import { addMovements, addMovementsInput, type AddMovementsInput } from "@/server/mcp/add-movements"
import { createCategoryForMcp } from "@/server/mcp/categories"
import { getMcpContext } from "@/server/mcp/context"
import { listMovements, listMovementsInput } from "@/server/mcp/list-movements"
import { undoMovements } from "@/server/mcp/undo"
import { updateMovementForMcp } from "@/server/mcp/update-movement"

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

const lote = (input: z.input<typeof addMovementsInput>): AddMovementsInput => addMovementsInput.parse(input)

const movimientos = () =>
  withUser(U, (tx) => tx.select().from(movement).where(eq(movement.userId, U)).orderBy(asc(movement.description)))

const cuotas = (movementId: string) =>
  withUser(U, (tx) =>
    tx.select().from(installment).where(eq(installment.movementId, movementId)).orderBy(asc(installment.number)),
  )

async function limpiar() {
  for (const id of USUARIOS) {
    await withUser(id, async (tx) => {
      await tx.delete(installment)
      await tx.delete(movement)
      await tx.delete(cardStatement)
      await tx.delete(creditCard)
      await tx.delete(category)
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
})

describe("tokens de API", () => {
  it("resuelve el dueño de un token válido y deja de hacerlo al revocarlo", async () => {
    const token = await insertApiToken(U, "test")
    expect(await resolveApiToken(token)).toEqual({ userId: U })
    expect(await resolveApiToken(token.slice(0, -1) + (token.endsWith("A") ? "B" : "A"))).toBeNull()

    const [row] = await db.select({ id: apiToken.id }).from(apiToken).where(eq(apiToken.userId, U))
    expect(await revokeApiTokenById(OTRO, row.id)).toBe(false)
    expect(await revokeApiTokenById(U, row.id)).toBe(true)
    expect(await resolveApiToken(token)).toBeNull()
  })

  it("no sirve si al dueño le quitaron el acceso", async () => {
    const token = await insertApiToken(OTRO, "test")
    await db.update(user).set({ disabledAt: new Date() }).where(eq(user.id, OTRO))
    expect(await resolveApiToken(token)).toBeNull()
  })
})

describe("undo_movements", () => {
  it("borra lo recién cargado y no lo que se cargó hace más de un día", async () => {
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
    )
    const [uno, dos] = r.results.map((x) => x.id!)
    await withUser(U, (tx) =>
      tx.update(movement).set({ createdAt: new Date(Date.now() - 48 * 3600_000) }).where(eq(movement.id, dos)),
    )

    const undo = await undoMovements(U, [uno, dos])
    expect(undo.undone).toEqual([uno])
    expect(undo.errors).toMatchObject([{ id: dos }])
    expect((await movimientos()).map((m) => m.description)).toEqual(["Dos"])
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
    )
    const [coto] = r.results.map((x) => x.id!)
    await withUser(U, (tx) =>
      tx.update(movement).set({ createdAt: new Date(Date.now() - 48 * 3600_000) }).where(eq(movement.id, coto)),
    )

    const todos = await listMovements(U, listMovementsInput.parse({}))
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
    expect(ctx.recent.expense).toContainEqual(["Turno", "Salud > General"])
  })
})
