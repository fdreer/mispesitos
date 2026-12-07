import { Suspense } from "react"
import Link from "next/link"
import { ChevronRight, Users } from "lucide-react"

import { ApiTokenForm, RevokeApiTokenButton } from "@/components/api-token-manager"
import { SettingsForm } from "@/components/settings-form"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { listApiTokens } from "@/server/api-tokens"
import { requireSettings, requireUser } from "@/server/session"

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
                  <span className="text-muted-foreground"> · {t.scope === "read" ? "sólo consulta" : "consulta y carga"}</span>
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

async function UsuariosLink() {
  const user = await requireUser()
  // El rol de la sesión alcanza para mostrar el link (puede tener hasta un
  // minuto de atraso por el cache de sesión). La pantalla de usuarios lo
  // vuelve a validar contra la base con `requireAdmin`.
  if (user.role !== "admin") return null

  return (
    <Link href="/ajustes/usuarios" className="block">
      <Card size="sm" className="transition-colors hover:bg-muted/40">
        <CardContent className="flex items-center gap-3">
          <Users className="size-5 text-muted-foreground" aria-hidden />
          <div className="flex-1">
            <p className="text-sm font-medium text-paper">Usuarios</p>
            <p className="text-xs text-muted-foreground">Invitá gente y manejá quién tiene acceso.</p>
          </div>
          <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
        </CardContent>
      </Card>
    </Link>
  )
}

async function AjustesBody() {
  const { settings } = await requireSettings()

  return (
    <SettingsForm
      defaults={{
        initialBalanceArs: String(settings.initialBalanceArsCents / 100),
        initialBalanceUsd: String(settings.initialBalanceUsdCents / 100),
        initialBalanceDate: settings.initialBalanceDate,
        preferredRate: settings.preferredRate,
      }}
      submitLabel="Guardar cambios"
    />
  )
}

function AjustesSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="space-y-1.5">
          <div className="h-4 w-2/3 animate-pulse rounded bg-graphite" />
          <div className="h-8 w-full animate-pulse rounded-lg bg-foreground/[0.03]" />
        </div>
      ))}
      <div className="h-8 w-full animate-pulse rounded-lg bg-graphite" />
    </div>
  )
}

export default function AjustesPage() {
  return (
    <div className="max-w-md space-y-6">
      <Card size="sm">
        <CardContent>
          <Suspense fallback={<AjustesSkeleton />}>
            <AjustesBody />
          </Suspense>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Agentes de IA (MCP)</CardTitle>
          <CardDescription>
            Un token deja que un agente (Claude u otro cliente MCP) cargue ingresos y egresos en tu
            nombre. Revocalo si ya no lo usás o si se filtró.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<div className="h-10 animate-pulse rounded-lg bg-foreground/[0.03]" />}>
            <AgentesBody />
          </Suspense>
        </CardContent>
      </Card>

      <Suspense fallback={null}>
        <UsuariosLink />
      </Suspense>
    </div>
  )
}
