import { createMcpHandler } from "@modelcontextprotocol/server"

import { logDbError } from "@/lib/log-db-error"
import { resolveApiToken, type ApiTokenOwner } from "@/server/api-tokens"
import { createRateLimiter, MCP_RATE_LIMIT } from "@/server/mcp/rate-limit"
import { buildMcpServer } from "@/server/mcp/server"

/*
 * Servidor MCP (Streamable HTTP, sin estado) para que un agente de IA cargue
 * ingresos y egresos. Se autentica con un token personal creado en Ajustes:
 * `Authorization: Bearer mp_...`. Cada request resuelve el token, arma un
 * servidor para ese usuario y lo descarta; las consultas corren en
 * `withUser(userId)`, así que la RLS aísla los datos igual que en la app.
 *
 * Cada token tiene un límite de pedidos por minuto, y el cuerpo de un pedido
 * un tamaño máximo: un lote de 50 movimientos ocupa unos pocos KB.
 */

export const dynamic = "force-dynamic"

const MAX_REQUEST_BODY_BYTES = 256 * 1024

const rateLimit = createRateLimiter(MCP_RATE_LIMIT)

function unauthorized(message: string): Response {
  return Response.json(
    { error: "invalid_token", error_description: message },
    { status: 401, headers: { "WWW-Authenticate": `Bearer realm="mispesitos", error="invalid_token"` } },
  )
}

async function handle(request: Request): Promise<Response> {
  const header = request.headers.get("authorization") ?? ""
  const match = /^Bearer\s+(\S+)$/i.exec(header)
  if (!match) return unauthorized("Falta el token: mandá `Authorization: Bearer <token>` (se crea en Ajustes).")

  let owner: ApiTokenOwner | null
  try {
    owner = await resolveApiToken(match[1])
  } catch (error) {
    logDbError("mcp.auth", error)
    return Response.json({ error: "server_error" }, { status: 500 })
  }
  if (!owner) return unauthorized("Token inválido, vencido o revocado.")

  const limit = rateLimit(owner.tokenId)
  if (!limit.ok) {
    return Response.json(
      {
        error: "rate_limited",
        error_description: `Demasiados pedidos con este token: esperá ${limit.retryAfterSec} s.`,
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    )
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
