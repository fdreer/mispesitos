import { after } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const resolveApiTokenMock = vi.fn()
const buildMcpServerMock = vi.fn()
const consumeDbRateLimitMock = vi.fn()

vi.mock("@/server/api-tokens", () => ({
  resolveApiToken: (...args: unknown[]) => resolveApiTokenMock(...args),
}))

vi.mock("@/server/mcp/server", () => ({
  buildMcpServer: (...args: unknown[]) => buildMcpServerMock(...args),
}))

vi.mock("@/server/db-rate-limit", () => ({
  consumeDbRateLimit: (...args: unknown[]) => consumeDbRateLimitMock(...args),
}))

vi.mock("@/lib/log-db-error", () => ({
  logDbError: vi.fn(),
}))

import { POST } from "@/app/api/mcp/route"

function makeRequest(headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/mcp", {
    method: "POST",
    headers: {
      host: "localhost:3000",
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
  })
}

describe("POST /api/mcp — seguridad de frontera (SEC-01, SEC-02, HARD-02)", () => {
  const originalAuthUrl = process.env.BETTER_AUTH_URL

  beforeEach(() => {
    resolveApiTokenMock.mockReset()
    buildMcpServerMock.mockReset()
    consumeDbRateLimitMock.mockReset()
    consumeDbRateLimitMock.mockResolvedValue({ ok: true })
    process.env.BETTER_AUTH_URL = "https://pesitos.example.com"
  })

  afterEach(() => {
    process.env.BETTER_AUTH_URL = originalAuthUrl
  })

  it("rechaza con 403 y Cache-Control: no-store un Host no permitido (SEC-02)", async () => {
    const res = await POST(
      makeRequest({
        host: "evil.example",
        "x-forwarded-for": "10.0.0.1",
      }),
    )
    expect(res.status).toBe(403)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(resolveApiTokenMock).not.toHaveBeenCalled()
  })

  it("rechaza con 403 y Cache-Control: no-store un Origin externo (SEC-02)", async () => {
    const res = await POST(
      makeRequest({
        origin: "https://evil.example",
        "x-forwarded-for": "10.0.0.2",
      }),
    )
    expect(res.status).toBe(403)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(resolveApiTokenMock).not.toHaveBeenCalled()
  })

  it("acepta el origen configurado en BETTER_AUTH_URL y devuelve 401 con no-store si falta token", async () => {
    const res = await POST(
      makeRequest({
        host: "pesitos.example.com",
        origin: "https://pesitos.example.com",
        "x-forwarded-for": "10.0.0.3",
      }),
    )
    expect(res.status).toBe(401)
    expect(res.headers.get("cache-control")).toBe("no-store")
  })

  it("devuelve 500 con Cache-Control: no-store si falla la consulta de token (HARD-02)", async () => {
    const token = "mp_token_de_prueba_valido_en_formato_1234567890"
    resolveApiTokenMock.mockRejectedValueOnce(new Error("db down"))
    const res = await POST(
      makeRequest({
        authorization: `Bearer ${token}`,
        "x-forwarded-for": "10.0.0.4",
      }),
    )
    expect(res.status).toBe(500)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(resolveApiTokenMock).toHaveBeenCalledWith(token, { schedule: after })
  })

  it("frena con 429 antes de llamar a resolveApiToken cuando el rate limiter de DB bloquea la IP (SEC-01)", async () => {
    consumeDbRateLimitMock.mockResolvedValueOnce({ ok: false, retryAfterSec: 15 })

    const blocked = await POST(
      makeRequest({
        authorization: "Bearer mp_token_falso_0000000000000000000000000000000",
        "x-forwarded-for": "203.0.113.55",
      }),
    )
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get("cache-control")).toBe("no-store")
    expect(blocked.headers.get("retry-after")).toBe("15")
    expect(resolveApiTokenMock).not.toHaveBeenCalled()
  })
})
