import { NextRequest } from "next/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const findUsableInvitationMock = vi.fn()

vi.mock("@/server/access", () => ({
  findUsableInvitation: (...args: unknown[]) => findUsableInvitationMock(...args),
}))

import { GET } from "@/app/invitacion/[token]/route"
import { generateInviteToken } from "@/lib/invitations"
import { INVITE_IP_RATE_LIMIT } from "@/server/mcp/rate-limit"

describe("GET /invitacion/[token] (SEC-09)", () => {
  beforeEach(() => {
    findUsableInvitationMock.mockReset()
  })

  it("rechaza tokens malformados sin consultar la base de datos", async () => {
    const req = new NextRequest("http://localhost:3000/invitacion/token-corto", {
      headers: { "x-forwarded-for": "198.51.100.1" },
    })
    const res = await GET(req, { params: Promise.resolve({ token: "token-corto" }) })
    expect(res.status).toBe(307)
    expect(res.headers.get("location")).toContain("/registro?invitacion=invalida")
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(findUsableInvitationMock).not.toHaveBeenCalled()
  })

  it("consulta la base para un token con formato válido y setea cookie si es usable", async () => {
    const token = generateInviteToken()
    findUsableInvitationMock.mockResolvedValueOnce({
      id: "inv-1",
      email: null,
      expiresAt: new Date(Date.now() + 86_400_000),
    })

    const req = new NextRequest(`http://localhost:3000/invitacion/${token}`, {
      headers: { "x-forwarded-for": "198.51.100.2" },
    })
    const res = await GET(req, { params: Promise.resolve({ token }) })
    expect(res.status).toBe(307)
    expect(res.headers.get("location")).toMatch(/\/registro$/)
    expect(findUsableInvitationMock).toHaveBeenCalledWith(token)
  })

  it("devuelve 429 ante ráfagas desde la misma IP sin consultar DB", async () => {
    const ip = "198.51.100.99"
    for (let i = 0; i < INVITE_IP_RATE_LIMIT.max; i++) {
      const req = new NextRequest("http://localhost:3000/invitacion/invalido", {
        headers: { "x-forwarded-for": ip },
      })
      const res = await GET(req, { params: Promise.resolve({ token: "invalido" }) })
      expect(res.status).toBe(307)
    }

    const blocked = await GET(
      new NextRequest("http://localhost:3000/invitacion/invalido", {
        headers: { "x-forwarded-for": ip },
      }),
      { params: Promise.resolve({ token: "invalido" }) },
    )
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get("cache-control")).toBe("no-store")
    expect(findUsableInvitationMock).not.toHaveBeenCalled()
  })
})
