import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { createRateLimiter } from "@/server/mcp/rate-limit"

describe("createRateLimiter", () => {
  it("deja pasar hasta el máximo por ventana y después dice cuánto esperar", () => {
    const hit = createRateLimiter({ max: 3, windowMs: 60_000 })
    expect([hit("a", 0), hit("a", 1), hit("a", 2)]).toEqual([
      { ok: true },
      { ok: true },
      { ok: true },
    ])
    expect(hit("a", 30_000)).toEqual({ ok: false, retryAfterSec: 30 })
  })

  it("cuenta cada token por separado", () => {
    const hit = createRateLimiter({ max: 1, windowMs: 60_000 })
    expect(hit("a", 0).ok).toBe(true)
    expect(hit("b", 0).ok).toBe(true)
    expect(hit("a", 0).ok).toBe(false)
  })

  it("vuelve a dejar pasar cuando termina la ventana", () => {
    const hit = createRateLimiter({ max: 1, windowMs: 60_000 })
    hit("a", 0)
    expect(hit("a", 59_999).ok).toBe(false)
    expect(hit("a", 60_000).ok).toBe(true)
  })

  it("evicta la clave más antigua cuando se supera maxKeys con ventanas activas", () => {
    const hit = createRateLimiter({ max: 1, windowMs: 60_000, maxKeys: 2 })
    expect(hit("ip-1", 0).ok).toBe(true)
    expect(hit("ip-2", 1).ok).toBe(true)
    // Al insertar ip-3 dentro de la misma ventana, se evicta ip-1 para acotar memoria.
    expect(hit("ip-3", 2).ok).toBe(true)
    expect(hit("ip-2", 3).ok).toBe(false)
    expect(hit("ip-1", 4).ok).toBe(true)
  })
})
