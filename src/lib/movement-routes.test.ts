import { describe, expect, it } from "vitest"

import {
  buildMovementsRedirectUrl,
  MOVEMENTS_PATH,
  movementsPathWithKind,
} from "@/lib/movement-routes"

describe("movement-routes", () => {
  it("construye rutas de /movimientos según el tipo", () => {
    expect(MOVEMENTS_PATH).toBe("/movimientos")
    expect(movementsPathWithKind("all")).toBe("/movimientos")
    expect(movementsPathWithKind("income")).toBe("/movimientos?tipo=income")
    expect(movementsPathWithKind("expense")).toBe("/movimientos?tipo=expense")
  })

  it("conserva los searchParams existentes al redirigir desde /ingresos o /egresos", () => {
    expect(buildMovementsRedirectUrl("income", {})).toBe("/movimientos?tipo=income")
    expect(
      buildMovementsRedirectUrl("expense", {
        status: "overdue",
        categoryId: ["hogar", "alquiler"],
        tipo: "all",
      }),
    ).toBe("/movimientos?tipo=expense&status=overdue&categoryId=hogar&categoryId=alquiler")
  })
})
