import Link from "next/link"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { isGoogleOAuthEnabled } from "@/auth"
import { AuthCard, AuthNotice } from "@/components/auth-card"
import { AuthForm } from "@/components/auth-form"
import { buttonVariants } from "@/components/ui/button"
import { INVITE_COOKIE, INVITE_INVALID_MESSAGE, authErrorMessage } from "@/lib/invitations"
import { cn } from "@/lib/utils"
import { findUsableInvitation, hasAnyUser } from "@/server/access"
import { getOptionalUser } from "@/server/session"

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const loginLink = (
  <p className="pt-1 text-center text-sm text-fog">
    ¿Ya tenés cuenta?{" "}
    <Link
      href="/login"
      className="cursor-pointer font-medium text-acid-lime underline underline-offset-4 transition-colors hover:opacity-80 dark:text-primary"
    >
      Entrá
    </Link>
  </p>
)

export default async function RegistroPage({ searchParams }: Props) {
  if (await getOptionalUser()) redirect("/dashboard")

  const params = await searchParams
  const errorParam = typeof params.error === "string" ? params.error : undefined
  const error = authErrorMessage(errorParam)

  const googleEnabled = isGoogleOAuthEnabled()

  if (!(await hasAnyUser())) {
    return (
      <AuthCard
        title="Crear cuenta de administrador"
        description="Sos la primera persona en esta instalación. Después vas a poder invitar a quien quieras."
      >
        {error && <AuthNotice>{error}</AuthNotice>}
        <AuthForm
          mode="registro"
          submitLabel="Crear cuenta de administrador"
          googleEnabled={googleEnabled}
        />
      </AuthCard>
    )
  }

  const token = (await cookies()).get(INVITE_COOKIE)?.value
  const inv = token ? await findUsableInvitation(token) : null

  if (inv) {
    return (
      <AuthCard title="Crear cuenta" description="Te invitaron a Mis Pesitos. Tus finanzas son solo tuyas.">
        {error && <AuthNotice>{error}</AuthNotice>}
        <AuthForm
          mode="registro"
          fixedEmail={inv.email ?? undefined}
          googleEnabled={googleEnabled}
        />
        {loginLink}
      </AuthCard>
    )
  }

  const invalid = params.invitacion === "invalida" || Boolean(token)

  return (
    <AuthCard title="Instalación privada" description="Para crear una cuenta necesitás una invitación de quien administra esta instalación.">
      {(error || invalid) && <AuthNotice>{error ?? INVITE_INVALID_MESSAGE}</AuthNotice>}
      <Link href="/login" className={cn(buttonVariants({ variant: "default" }), "h-10 w-full")}>
        Ir a iniciar sesión
      </Link>
    </AuthCard>
  )
}
