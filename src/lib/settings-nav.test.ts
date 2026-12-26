import { describe, expect, it } from "vitest"

import { getSettingsNavGroups } from "@/lib/settings-nav"

describe("getSettingsNavGroups", () => {
  it("oculta el grupo de administración para usuarios sin rol admin", () => {
    const groups = getSettingsNavGroups(false)

    expect(groups.map((g) => g.id)).toEqual(["general"])
    expect(groups[0].items.map((item) => item.href)).toEqual([
      "/ajustes/saldo",
      "/ajustes/ia",
    ])
  })

  it("incluye el grupo de administración con Usuarios para admins", () => {
    const groups = getSettingsNavGroups(true)

    expect(groups.map((g) => g.id)).toEqual(["general", "admin"])
    expect(groups[1].items.map((item) => item.href)).toEqual(["/ajustes/usuarios"])
  })
})
