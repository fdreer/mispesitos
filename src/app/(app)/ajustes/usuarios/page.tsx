import { Suspense } from "react"
import { Lock, Mail } from "lucide-react"

import { isGoogleOAuthEnabled } from "@/auth"
import { InviteForm, RevokeInvitationButton, UserAccessButton } from "@/components/access-manager"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { invitationStatus, type InvitationStatus } from "@/lib/invitations"
import { listInvitations, listUsers } from "@/server/access"
import { requireAdmin } from "@/server/session"

const DATE = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
})

const STATUS_BADGE: Record<InvitationStatus, { label: string; variant: "warning" | "success" | "secondary" }> = {
  pendiente: { label: "Pendiente", variant: "warning" },
  usada: { label: "Usada", variant: "success" },
  revocada: { label: "Revocada", variant: "secondary" },
  vencida: { label: "Vencida", variant: "secondary" },
}

function initials(name: string, email: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  if (parts.length === 1 && parts[0].length >= 2) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0]?.[0] ?? email[0] ?? "?").toUpperCase()
}

async function UsuariosLists({ adminId }: { adminId: string }) {
  const [users, invitations] = await Promise.all([listUsers(), listInvitations()])
  const now = new Date()

  return (
    <>
      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-base">Cuentas</CardTitle>
          <CardDescription>{users.length === 1 ? "1 persona" : `${users.length} personas`}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-border">
            {users.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar size="sm">
                    <AvatarFallback>{initials(u.name, u.email)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 space-y-0.5">
                    <p className="flex flex-wrap items-center gap-2 text-sm text-paper">
                      <span className="truncate">{u.name}</span>
                      {u.role === "admin" && <Badge variant="outline">Admin</Badge>}
                      {u.disabledAt && <Badge variant="destructive">Sin acceso</Badge>}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {u.email} · desde {DATE.format(u.createdAt)}
                    </p>
                  </div>
                </div>
                {u.role !== "admin" && u.id !== adminId && (
                  <UserAccessButton userId={u.id} name={u.name} disabled={Boolean(u.disabledAt)} />
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-base">Invitaciones</CardTitle>
          <CardDescription>Las últimas 50.</CardDescription>
        </CardHeader>
        <CardContent>
          {invitations.length === 0 ? (
            <Empty className="border-0 py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <Mail aria-hidden />
                </EmptyMedia>
                <EmptyTitle>Sin invitaciones</EmptyTitle>
                <EmptyDescription>Todavía no generaste ninguna invitación.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <ul className="divide-y divide-border">
              {invitations.map((inv) => {
                const status = invitationStatus(inv, now)
                const badge = STATUS_BADGE[status]
                return (
                  <li key={inv.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0 space-y-0.5">
                      <p className="flex flex-wrap items-center gap-2 text-sm text-paper">
                        <span className="truncate">{inv.email ?? "Cualquier correo"}</span>
                        <Badge variant={badge.variant}>{badge.label}</Badge>
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        Creada el {DATE.format(inv.createdAt)}
                        {status === "pendiente" && ` · vence el ${DATE.format(inv.expiresAt)}`}
                        {status === "usada" && inv.usedByEmail && ` · la usó ${inv.usedByEmail}`}
                      </p>
                    </div>
                    {status === "pendiente" && <RevokeInvitationButton id={inv.id} />}
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  )
}

function UsuariosListsSkeleton() {
  return (
    <div className="space-y-6" aria-hidden>
      <Skeleton className="h-[200px] rounded-xl" />
      <Skeleton className="h-[180px] rounded-xl" />
    </div>
  )
}

export default async function UsuariosPage() {
  const admin = await requireAdmin()

  return (
    <div className="max-w-xl space-y-5">
      <header className="space-y-1">
        <h1 className="font-heading text-xl font-semibold tracking-tight text-paper">Usuarios</h1>
        <p className="text-sm text-fog">
          Invitá gente y administrá quién tiene acceso a la instalación.
        </p>
      </header>

      <Alert>
        <Lock aria-hidden />
        <AlertDescription>
          La instalación es privada: solo entra quien invitás. Cada persona ve únicamente sus propias finanzas.
        </AlertDescription>
      </Alert>

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-base">Invitar a alguien</CardTitle>
        </CardHeader>
        <CardContent>
          <InviteForm googleEnabled={isGoogleOAuthEnabled()} />
        </CardContent>
      </Card>

      <Suspense fallback={<UsuariosListsSkeleton />}>
        <UsuariosLists adminId={admin.id} />
      </Suspense>
    </div>
  )
}
