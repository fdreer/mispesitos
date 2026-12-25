"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"

import { signIn, signUp } from "@/auth-client"
import { GoogleAuthButton } from "@/components/google-auth-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  encodePowSolution,
  POW_HEADER,
  solvePowChallenge,
  type PowChallengeResponse,
  type PowSolution,
} from "@/lib/pow"

type PreparedPow =
  | { enabled: false }
  | { enabled: true; solution: PowSolution }

const EXPIRY_SAFETY_MARGIN_MS = 5_000

async function fetchAndSolvePow(signal?: AbortSignal): Promise<PreparedPow> {
  const res = await fetch("/api/auth/pow", { cache: "no-store", signal })
  if (!res.ok) {
    throw new Error("No pudimos verificar la solicitud. Probá de nuevo.")
  }
  const data = (await res.json()) as PowChallengeResponse
  if (!data.enabled) {
    return { enabled: false }
  }
  const solution = await solvePowChallenge(data, { signal })
  return { enabled: true, solution }
}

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
  const [website, setWebsite] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [googlePending, setGooglePending] = useState(false)

  const powRef = useRef<PreparedPow | null>(null)
  const powPromiseRef = useRef<Promise<PreparedPow> | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  function startPow(): Promise<PreparedPow> {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    powRef.current = null
    const promise = fetchAndSolvePow(controller.signal)
      .then((prepared) => {
        if (!controller.signal.aborted) {
          powRef.current = prepared
        }
        return prepared
      })
      .finally(() => {
        if (powPromiseRef.current === promise) {
          powPromiseRef.current = null
        }
      })
    powPromiseRef.current = promise
    return promise
  }

  useEffect(() => {
    void startPow().catch(() => {})
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  async function resolvePowHeader(): Promise<Record<string, string>> {
    let prepared = powRef.current
    if (!prepared && powPromiseRef.current) {
      prepared = await powPromiseRef.current
    }
    if (
      !prepared ||
      (prepared.enabled && prepared.solution.expiresAt - Date.now() < EXPIRY_SAFETY_MARGIN_MS)
    ) {
      prepared = await startPow()
    }
    if (!prepared.enabled) return {}
    return { [POW_HEADER]: encodePowSolution(prepared.solution) }
  }

  const busy = pending || googlePending

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setError(null)

    if (website.trim().length > 0) {
      setError("No pudimos procesar la solicitud.")
      return
    }

    setPending(true)

    let headers: Record<string, string>
    try {
      headers = await resolvePowHeader()
    } catch {
      setPending(false)
      setError("No pudimos verificar la solicitud. Probá de nuevo en unos segundos.")
      return
    }

    // Consumimos el challenge local; si el envío falla preparamos uno nuevo.
    powRef.current = null

    const result =
      mode === "registro"
        ? await signUp.email({ name, email, password, fetchOptions: { headers } })
        : await signIn.email({ email, password, fetchOptions: { headers } })

    setPending(false)

    if (result.error) {
      void startPow().catch(() => {})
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
        <div className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
          <label htmlFor="website">No completar</label>
          <input
            id="website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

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
