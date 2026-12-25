import { NextResponse } from "next/server"

import { logDbError } from "@/lib/log-db-error"
import type { PowChallengeResponse } from "@/lib/pow"
import { getClientIp } from "@/server/client-ip"
import { consumeDbRateLimit, POW_IP_RATE_LIMIT } from "@/server/db-rate-limit"
import { createPowChallenge, isPowEnabled } from "@/server/pow"

export const dynamic = "force-dynamic"

const NO_STORE = { "Cache-Control": "no-store" } as const

export async function GET(request: Request): Promise<Response> {
  try {
    const limit = await consumeDbRateLimit({
      key: `pow:ip:${getClientIp(request)}`,
      ...POW_IP_RATE_LIMIT,
    })
    if (!limit.ok) {
      return NextResponse.json(
        { message: "Demasiados intentos. Probá de nuevo en unos segundos." },
        {
          status: 429,
          headers: {
            ...NO_STORE,
            "Retry-After": String(limit.retryAfterSec),
          },
        },
      )
    }
  } catch (error) {
    logDbError("auth.pow.rate-limit", error)
    return NextResponse.json(
      { message: "No pudimos generar el desafío de seguridad." },
      { status: 500, headers: NO_STORE },
    )
  }

  if (!isPowEnabled()) {
    const body: PowChallengeResponse = { enabled: false }
    return NextResponse.json(body, { headers: NO_STORE })
  }

  const body: PowChallengeResponse = { enabled: true, ...createPowChallenge() }
  return NextResponse.json(body, { headers: NO_STORE })
}
