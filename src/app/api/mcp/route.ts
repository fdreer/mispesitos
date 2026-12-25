import { after } from "next/server"
import {
  createMcpHandler,
  hostHeaderValidationResponse,
  localhostAllowedHostnames,
  originValidationResponse,
} from "@modelcontextprotocol/server"

import { logDbError } from "@/lib/log-db-error"
import { resolveApiToken, type ApiTokenOwner } from "@/server/api-tokens"
import { getClientIp } from "@/server/client-ip"
import { consumeDbRateLimit } from "@/server/db-rate-limit"
import {
  MCP_PREAUTH_IP_RATE_LIMIT,
  MCP_RATE_LIMIT,
} from "@/server/mcp/rate-limit"
import { buildMcpServer } from "@/server/mcp/server"

/*
 * Servidor MCP (Streamable HTTP, sin estado) para que un agente de IA cargue
 * ingresos y egresos. Se autentica con un token personal creado en Ajustes:
 * `Authorization: Bearer mp_...`. Cada request valida Host/Origin, aplica un
 * límite pre-autenticación por IP en Postgres, resuelve el token, aplica el
 * límite por token en Postgres, arma un servidor para ese usuario y lo
 * descarta; las consultas corren en `withUser(userId)`, así que la RLS aísla
 * los datos igual que en la app.
 */

export const dynamic = "force-dynamic"

const MAX_REQUEST_BODY_BYTES = 256 * 1024
const NO_STORE = { "Cache-Control": "no-store" } as const

function parseHostname(raw: string): string | null {
  try {
    return new URL(raw).hostname
  } catch {
    return null
  }
}

export function getAllowedMcpHostnames(): string[] {
  const hostnames = new Set<string>(localhostAllowedHostnames())
  const rawUrls = [
    process.env.BETTER_AUTH_URL ?? "",
    ...(process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "").split(","),
  ]
  for (const raw of rawUrls) {
    const trimmed = raw.trim()
    if (!trimmed) continue
    const host = parseHostname(trimmed)
    if (host) hostnames.add(host)
  }
  return [...hostnames]
}

function unauthorized(message: string): Response {
  return Response.json(
    { error: "invalid_token", error_description: message },
    {
      status: 401,
      headers: {
        ...NO_STORE,
        "WWW-Authenticate": `Bearer realm="mispesitos", error="invalid_token"`,
      },
    },
  )
}

function rateLimited(description: string, retryAfterSec: number): Response {
  return Response.json(
    {
      error: "rate_limited",
      error_description: description,
    },
    {
      status: 429,
      headers: {
        ...NO_STORE,
        "Retry-After": String(retryAfterSec),
      },
    },
  )
}

async function handle(request: Request): Promise<Response> {
  const allowedHostnames = getAllowedMcpHostnames()
  const rejected =
    hostHeaderValidationResponse(request, allowedHostnames) ??
    originValidationResponse(request, allowedHostnames)
  if (rejected) {
    rejected.headers.set("Cache-Control", "no-store")
    return rejected
  }

  try {
    const ipLimit = await consumeDbRateLimit({
      key: `mcp:ip:${getClientIp(request)}`,
      ...MCP_PREAUTH_IP_RATE_LIMIT,
    })
    if (!ipLimit.ok) {
      return rateLimited(
        `Demasiados pedidos desde esta IP: esperá ${ipLimit.retryAfterSec} s.`,
        ipLimit.retryAfterSec,
      )
    }
  } catch (error) {
    logDbError("mcp.rate-limit.ip", error)
    return Response.json({ error: "server_error" }, { status: 500, headers: NO_STORE })
  }

  const header = request.headers.get("authorization") ?? ""
  const match = /^Bearer\s+(\S+)$/i.exec(header)
  if (!match) {
    return unauthorized(
      "Falta el token: mandá `Authorization: Bearer <token>` (se crea en Ajustes).",
    )
  }

  let owner: ApiTokenOwner | null
  try {
    owner = await resolveApiToken(match[1], { schedule: after })
  } catch (error) {
    logDbError("mcp.auth", error)
    return Response.json({ error: "server_error" }, { status: 500, headers: NO_STORE })
  }
  if (!owner) return unauthorized("Token inválido, vencido o revocado.")

  try {
    const limit = await consumeDbRateLimit({
      key: `mcp:token:${owner.tokenId}`,
      ...MCP_RATE_LIMIT,
    })
    if (!limit.ok) {
      return rateLimited(
        `Demasiados pedidos con este token: esperá ${limit.retryAfterSec} s.`,
        limit.retryAfterSec,
      )
    }
  } catch (error) {
    logDbError("mcp.rate-limit.token", error)
    return Response.json({ error: "server_error" }, { status: 500, headers: NO_STORE })
  }

  const caller = owner
  const handler = createMcpHandler(() => buildMcpServer(caller), {
    onerror: (error) => logDbError("mcp", error),
    maxRequestBodySize: MAX_REQUEST_BODY_BYTES,
  })
  return handler.fetch(request)
}

export const GET = handle
export const POST = handle
export const DELETE = handle
