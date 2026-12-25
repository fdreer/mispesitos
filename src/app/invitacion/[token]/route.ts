import { NextResponse, type NextRequest } from "next/server"

import { INVITE_COOKIE, looksLikeInviteToken } from "@/lib/invitations"
import { logDbError } from "@/lib/log-db-error"
import { findUsableInvitation } from "@/server/access"
import { getClientIp } from "@/server/client-ip"
import { consumeDbRateLimit } from "@/server/db-rate-limit"
import { INVITE_IP_RATE_LIMIT } from "@/server/mcp/rate-limit"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const limit = await consumeDbRateLimit({
      key: `invite:ip:${getClientIp(request)}`,
      ...INVITE_IP_RATE_LIMIT,
    })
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
  } catch (error) {
    logDbError("invite.rate-limit", error)
    return NextResponse.json(
      { error: "No pudimos validar la invitación en este momento." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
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
