import { createMcpHandler } from "@modelcontextprotocol/server"

import { logDbError } from "@/lib/log-db-error"
import { resolveApiToken } from "@/server/api-tokens"
import { buildMcpServer } from "@/server/mcp/server"

/*
 * Servidor MCP (Streamable HTTP, sin estado) para que un agente de IA cargue
 * ingresos y egresos. Se autentica con un token personal creado en Ajustes:
 * `Authorization: Bearer mp_...`. Cada request resuelve el token, arma un
 * servidor para ese usuario y lo descarta; las consultas corren en
 * `withUser(userId)`, así que la RLS aísla los datos igual que en la app.
 */

export const dynamic = "force-dynamic"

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

  let owner: { userId: string } | null
  try {
    owner = await resolveApiToken(match[1])
  } catch (error) {
    logDbError("mcp.auth", error)
    return Response.json({ error: "server_error" }, { status: 500 })
  }
  if (!owner) return unauthorized("Token inválido o revocado.")

  const { userId } = owner
  const handler = createMcpHandler(() => buildMcpServer(userId), {
    onerror: (error) => logDbError("mcp", error),
  })
  return handler.fetch(request)
}

export const GET = handle
export const POST = handle
export const DELETE = handle
