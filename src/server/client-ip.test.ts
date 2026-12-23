import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { getClientIp } from "@/server/client-ip"

function reqWithHeaders(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/mcp", { headers })
}

describe("getClientIp", () => {
  it("toma la primera IP de x-forwarded-for haciendo trim", () => {
    const req = reqWithHeaders({ "x-forwarded-for": " 203.0.113.5 , 10.0.0.1, 127.0.0.1" })
    expect(getClientIp(req)).toBe("203.0.113.5")
  })

  it("cae a x-real-ip si x-forwarded-for falta o viene vacío", () => {
    expect(getClientIp(reqWithHeaders({ "x-real-ip": " 198.51.100.9 " }))).toBe("198.51.100.9")
    expect(
      getClientIp(reqWithHeaders({ "x-forwarded-for": "   , 10.0.0.1", "x-real-ip": "198.51.100.9" })),
    ).toBe("198.51.100.9")
  })

  it('devuelve "unknown" cuando no llega ningún header de IP', () => {
    expect(getClientIp(reqWithHeaders())).toBe("unknown")
    expect(getClientIp(reqWithHeaders({ "x-forwarded-for": "   ", "x-real-ip": "   " }))).toBe(
      "unknown",
    )
  })

  it("acota el resultado a 64 caracteres para evitar claves desmedidas en el rate limiter", () => {
    const larga = "a".repeat(120)
    expect(getClientIp(reqWithHeaders({ "x-forwarded-for": larga }))).toHaveLength(64)
    expect(getClientIp(reqWithHeaders({ "x-real-ip": larga }))).toHaveLength(64)
  })
})
