import { toNextJsHandler } from "better-auth/next-js"

import { auth } from "@/auth"
import { parsePowSolutionHeader, POW_HEADER, POW_HONEYPOT_FIELDS } from "@/lib/pow"
import { releaseInvitationClaim } from "@/server/access"
import { runWithInviteClaimContext } from "@/server/invite-claim-context"
import { isPowEnabled, verifyPowSolution } from "@/server/pow"

const handlers = toNextJsHandler(auth)

const NO_STORE = { "Cache-Control": "no-store" } as const
const POW_PROTECTED_PATHS = new Set([
  "/api/auth/sign-in/email",
  "/api/auth/sign-up/email",
])

function normalizePathname(url: string): string {
  try {
    const { pathname } = new URL(url)
    return pathname.endsWith("/") && pathname.length > 1 ? pathname.slice(0, -1) : pathname
  } catch {
    return ""
  }
}

async function hasHoneypotValue(request: Request): Promise<boolean> {
  const contentType = request.headers.get("content-type") ?? ""
  if (!contentType.includes("application/json")) return false
  try {
    const body = (await request.clone().json()) as Record<string, unknown> | null
    if (!body || typeof body !== "object") return false
    return POW_HONEYPOT_FIELDS.some((field) => {
      const value = body[field]
      return typeof value === "string" && value.trim().length > 0
    })
  } catch {
    return false
  }
}

function forbidden(message: string): Response {
  return Response.json({ message }, { status: 403, headers: NO_STORE })
}

export async function GET(request: Request): Promise<Response> {
  return runWithInviteClaimContext(
    () => handlers.GET(request),
    async ({ invitationId, claimedAt }) => {
      await releaseInvitationClaim(invitationId, claimedAt)
    },
  )
}

export async function POST(request: Request): Promise<Response> {
  const pathname = normalizePathname(request.url)

  if (POW_PROTECTED_PATHS.has(pathname)) {
    if (await hasHoneypotValue(request)) {
      return forbidden("No pudimos procesar la solicitud.")
    }

    if (isPowEnabled()) {
      const solution = parsePowSolutionHeader(request.headers.get(POW_HEADER))
      if (!solution) {
        return forbidden("No pudimos verificar la solicitud. Recargá la página e intentá de nuevo.")
      }
      const verification = verifyPowSolution(solution)
      if (!verification.ok) {
        return forbidden("No pudimos verificar la solicitud. Recargá la página e intentá de nuevo.")
      }
    }
  }

  return runWithInviteClaimContext(
    () => handlers.POST(request),
    async ({ invitationId, claimedAt }) => {
      await releaseInvitationClaim(invitationId, claimedAt)
    },
  )
}
