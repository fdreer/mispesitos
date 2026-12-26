import { Suspense } from "react"

import { ApiTokenForm, RevokeApiTokenButton } from "@/components/api-token-manager"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { listApiTokens } from "@/server/api-tokens"
import { requireUser } from "@/server/session"

const DATE = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
})

async function AgentesBody() {
  const user = await requireUser()
  const tokens = await listApiTokens(user.id)
  const endpoint = new URL("/api/mcp", process.env.BETTER_AUTH_URL ?? "http://localhost:3000").toString()
  const now = new Date()

  return (
    <div className="space-y-4">
      <ApiTokenForm endpoint={endpoint} />
      {tokens.length > 0 && (
        <ul className="divide-y divide-foreground/5">
          {tokens.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="truncate text-sm text-paper">
                  {t.name}
                  <span className="text-muted-foreground">
                    {" · "}
                    {t.scope === "read" ? "sólo consulta" : "consulta y carga"}
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Creado el {DATE.format(t.createdAt)}
                  {" · "}
                  {t.lastUsedAt ? `usado el ${DATE.format(t.lastUsedAt)}` : "sin usar"}
                  {" · "}
                  {t.expiresAt === null ? (
                    "no vence"
                  ) : t.expiresAt <= now ? (
                    <span className="text-coral-red">venció el {DATE.format(t.expiresAt)}</span>
                  ) : (
                    `vence el ${DATE.format(t.expiresAt)}`
                  )}
                </p>
              </div>
              <RevokeApiTokenButton id={t.id} name={t.name} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function AjustesIaPage() {
  return (
    <div className="max-w-xl space-y-5">
      <header className="space-y-1">
        <h1 className="font-heading text-xl font-semibold tracking-tight text-paper">IA</h1>
        <p className="text-sm text-fog">
          Conectá agentes de IA (MCP) para consultar o cargar movimientos en tu nombre.
        </p>
      </header>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Tokens de acceso (MCP)</CardTitle>
          <CardDescription>
            Un token deja que un agente (Claude u otro cliente MCP) opere en tu cuenta. Revocalo si
            ya no lo usás o si se filtró.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-10 rounded-lg" />}>
            <AgentesBody />
          </Suspense>
        </CardContent>
      </Card>
    </div>
  )
}
