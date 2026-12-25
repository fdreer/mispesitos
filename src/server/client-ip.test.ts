import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { getClientIp } from "@/server/client-ip"

function reqWithHeaders(headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/mcp", { headers })
}

describe("getClientIp", () => {
  it("prioriza cf-connecting-ip sobre los demás headers", () => {
    const req = reqWithHeaders({
      "cf-connecting-ip": " 192.0.2.10 ",
      "x-vercel-forwarded-for": "198.51.100.1",
      "x-real-ip": "198.51.100.2",
      "x-forwarded-for": "203.0.113.5",
    })
    expect(getClientIp(req)).toBe("192.0.2.10")
  })

  it("usa x-vercel-forwarded-for antes de x-real-ip y x-forwarded-for", () => {
    const req = reqWithHeaders({
      "x-vercel-forwarded-for": "198.51.100.1, 10.0.0.1",
      "x-real-ip": "198.51.100.2",
      "x-forwarded-for": "203.0.113.5",
    })
    expect(getClientIp(req)).toBe("198.51.100.1")
  })

  it("usa x-real-ip antes de x-forwarded-for", () => {
    const req = reqWithHeaders({
      "x-real-ip": " 198.51.100.9 ",
      "x-forwarded-for": "203.0.113.5",
    })
    expect(getClientIp(req)).toBe("198.51.100.9")
  })

  it("toma la primera IP de x-forwarded-for haciendo trim", () => {
    const req = reqWithHeaders({ "x-forwarded-for": " 203.0.113.5 , 10.0.0.1, 127.0.0.1" })
    expect(getClientIp(req)).toBe("203.0.113.5")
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
    expect(getClientIp(reqWithHeaders({ "cf-connecting-ip": larga }))).toHaveLength(64)
  })
})
