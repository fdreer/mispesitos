"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

import { signIn, signUp } from "@/auth-client"
import { GoogleAuthButton } from "@/components/google-auth-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function AuthForm({
  mode,
  fixedEmail,
  submitLabel,
  googleEnabled = false,
}: {
  mode: "login" | "registro"
  fixedEmail?: string
  submitLabel?: string
  googleEnabled?: boolean
}) {
  const router = useRouter()
  const [name, setName] = useState("")
  const [email, setEmail] = useState(fixedEmail ?? "")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [googlePending, setGooglePending] = useState(false)

  const busy = pending || googlePending

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setPending(true)

    const result =
      mode === "registro"
        ? await signUp.email({ name, email, password })
        : await signIn.email({ email, password })

    setPending(false)

    if (result.error) {
      setError(result.error.message ?? "No pudimos completar la operación.")
      return
    }

    router.push("/dashboard")
    router.refresh()
  }

  return (
    <div className="space-y-4">
      {googleEnabled && (
        <>
          <GoogleAuthButton
            errorCallbackURL={mode === "registro" ? "/registro" : "/login"}
            loginHint={fixedEmail}
            disabled={pending}
            onPendingChange={setGooglePending}
          />
          <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
            <span className="h-px flex-1 bg-border" />
            <span>o con tu correo</span>
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        {mode === "registro" && (
          <div className="space-y-2">
            <Label htmlFor="name">Nombre</Label>
            <Input
              id="name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={googlePending}
              required
              className="h-10"
            />
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="email">Correo</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            readOnly={Boolean(fixedEmail)}
            aria-readonly={fixedEmail ? true : undefined}
            disabled={googlePending}
            required
            className="h-10 read-only:opacity-70"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Contraseña</Label>
          <Input
            id="password"
            type="password"
            autoComplete={mode === "registro" ? "new-password" : "current-password"}
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={googlePending}
            required
            className="h-10"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <Button type="submit" className="mt-2 h-10 w-full" disabled={busy}>
          {pending ? "Un segundo…" : (submitLabel ?? (mode === "registro" ? "Crear cuenta" : "Entrar"))}
        </Button>
      </form>
    </div>
  )
}
