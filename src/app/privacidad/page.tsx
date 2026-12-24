import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"

import { BrandMark } from "@/components/brand-mark"
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { getPrivacyPageConfig } from "@/server/privacy"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Política de privacidad — Mis Pesitos",
  description:
    "Cómo Mis Pesitos protege tus datos personales y financieros en esta instancia privada self-hosted.",
}

export default function PrivacidadPage() {
  const config = getPrivacyPageConfig()
  if (!config) notFound()

  const { contactEmail } = config

  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center px-4 py-8 sm:py-12">
      <div className="mb-4">
        <Link
          href="/login"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md py-1 text-sm text-fog transition-colors hover:text-mist focus-visible:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Volver a iniciar sesión
        </Link>
      </div>

      <Card className="w-full border border-border/80 shadow-hairline">
        <CardHeader className="gap-4 px-6 pb-2 pt-8 sm:px-8">
          <div className="flex items-center gap-3">
            <BrandMark alt="Mis Pesitos" className="h-9 w-auto shrink-0" />
            <div className="space-y-1">
              <h1 className="text-2xl font-semibold tracking-tight text-paper">
                Política de privacidad
              </h1>
              <CardDescription>
                Mis Pesitos — aplicación privada de finanzas personales.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6 px-6 pb-8 pt-4 text-sm leading-relaxed text-mist sm:px-8">
          <section className="space-y-2">
            <h2 className="text-base font-medium text-paper">1. Qué es Mis Pesitos</h2>
            <p>
              Mis Pesitos es una aplicación web <span className="text-paper">self-hosted</span> de
              finanzas personales diseñada para uso privado. El acceso está restringido únicamente a
              personas invitadas por quien administra esta instancia; el registro abierto al público
              permanece deshabilitado.
            </p>
          </section>

          <Separator />

          <section className="space-y-2.5">
            <h2 className="text-base font-medium text-paper">2. Qué datos recopilamos</h2>
            <p>
              Solo guardamos la información estrictamente necesaria para que puedas iniciar sesión y
              llevar el registro de tus finanzas:
            </p>
            <ul className="list-disc space-y-1.5 pl-5 text-mist marker:text-fog">
              <li>
                <span className="font-medium text-paper">Datos de cuenta:</span> correo electrónico,
                nombre y, de manera opcional si ingresás con Google, la foto de perfil asociada a tu
                cuenta.
              </li>
              <li>
                <span className="font-medium text-paper">Datos financieros que cargás vos:</span>{" "}
                movimientos (ingresos, egresos y cambios de moneda), categorías, etiquetas, tarjetas
                de crédito, resúmenes y cuotas.
              </li>
              <li>
                <span className="font-medium text-paper">Datos técnicos mínimos de seguridad:</span>{" "}
                registros de sesión activos y controles básicos contra intentos abusivos de acceso.
              </li>
            </ul>
          </section>

          <Separator />

          <section className="space-y-2">
            <h2 className="text-base font-medium text-paper">3. Inicio de sesión con Google</h2>
            <p>
              Esta instancia tiene habilitado el inicio de sesión con Google (Google OAuth). El
              acceso se limita exclusivamente a los permisos básicos de perfil (
              <code className="rounded bg-obsidian px-1.5 py-0.5 font-mono text-xs text-paper">
                openid
              </code>
              ,{" "}
              <code className="rounded bg-obsidian px-1.5 py-0.5 font-mono text-xs text-paper">
                email
              </code>{" "}
              y{" "}
              <code className="rounded bg-obsidian px-1.5 py-0.5 font-mono text-xs text-paper">
                profile
              </code>
              ) con el único fin de autenticar tu identidad y vincular tu cuenta. Mis Pesitos no
              solicita acceso a Gmail, Google Drive, calendario ni a ningún otro servicio de tu
              cuenta de Google.
            </p>
          </section>

          <Separator />

          <section className="space-y-2">
            <h2 className="text-base font-medium text-paper">
              4. Aislamiento, seguridad y terceros
            </h2>
            <p>
              Todos los datos se almacenan en la base de datos privada de esta instancia, con
              aislamiento estricto por usuario aplicado a nivel de base de datos mediante{" "}
              <span className="text-paper">PostgreSQL Row-Level Security (RLS)</span>: cada persona
              accede únicamente a su propia información.
            </p>
            <p>
              No vendemos, alquilamos ni compartimos datos personales o financieros con terceros, y
              no utilizamos rastreadores publicitarios, cookies de marketing ni herramientas de
              analítica externa.
            </p>
          </section>

          <Separator />

          <section className="space-y-2">
            <h2 className="text-base font-medium text-paper">5. Cookies</h2>
            <p>
              Usamos únicamente cookies técnicas estrictamente necesarias para mantener tu sesión
              autenticada y gestionar invitaciones durante el alta de cuenta. No se instalan cookies
              publicitarias ni de seguimiento entre sitios.
            </p>
          </section>

          <Separator />

          <section className="space-y-2">
            <h2 className="text-base font-medium text-paper">
              6. Conservación, eliminación de datos y contacto
            </h2>
            <p>
              Tus datos se conservan mientras tu cuenta permanezca activa en esta instancia. Podés
              solicitar la desactivación o la eliminación completa de tu cuenta y de toda la
              información asociada en cualquier momento.
            </p>
            <p>
              Para consultas sobre privacidad o pedidos de eliminación de datos, escribí a{" "}
              <a
                href={`mailto:${contactEmail}`}
                className="font-medium text-acid-lime underline underline-offset-4 transition-colors hover:text-paper dark:text-primary dark:hover:text-paper"
              >
                {contactEmail}
              </a>
              .
            </p>
          </section>

          <Separator />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-fog">
            <span>Instancia privada self-hosted de Mis Pesitos</span>
            <Link
              href="/login"
              className="cursor-pointer font-medium text-fog transition-colors hover:text-mist focus-visible:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 rounded-sm"
            >
              Ir a iniciar sesión
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  )
}
