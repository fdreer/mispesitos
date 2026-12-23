import { NextResponse, type NextRequest } from "next/server"

import { INVITE_COOKIE, looksLikeInviteToken } from "@/lib/invitations"
import { findUsableInvitation } from "@/server/access"
import { getClientIp } from "@/server/client-ip"
import { createRateLimiter, INVITE_IP_RATE_LIMIT } from "@/server/mcp/rate-limit"

const inviteIpLimit = createRateLimiter(INVITE_IP_RATE_LIMIT)

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  const limit = inviteIpLimit(getClientIp(request))
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Demasiados intentos. Probá de nuevo en unos segundos." },
      {
        status: 429,
        headers: {
          "Cache-Control": "no-store",
          "Retry-After": String(limit.retryAfterSec),
        },
      },
    )
  }

  const { token } = await params
  const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000"

  const inv = looksLikeInviteToken(token) ? await findUsableInvitation(token) : null
  if (!inv) {
    const response = NextResponse.redirect(new URL("/registro?invitacion=invalida", base))
    response.headers.set("Cache-Control", "no-store")
    response.cookies.delete(INVITE_COOKIE)
    return response
  }

  const response = NextResponse.redirect(new URL("/registro", base))
  response.headers.set("Cache-Control", "no-store")
  response.cookies.set(INVITE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: base.startsWith("https://"),
    path: "/",
    expires: inv.expiresAt,
  })
  return response
}
