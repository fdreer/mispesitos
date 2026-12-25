"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, Check, Eye, EyeOff, Lock } from "lucide-react"

import { signIn, signUp } from "@/auth-client"
import { GoogleAuthButton } from "@/components/google-auth-button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Spinner } from "@/components/ui/spinner"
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
const MIN_PASSWORD_LENGTH = 8

const AUTH_INPUT_CLASS =
  "h-10 border-border/80 bg-foreground/[0.03] text-paper placeholder:text-ash hover:border-smoke hover:bg-foreground/[0.05] focus-visible:border-smoke focus-visible:bg-foreground/[0.05] focus-visible:ring-2 focus-visible:ring-ring/20"

const ERROR_MESSAGES_BY_CODE: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "El correo o la contraseña no son correctos.",
  USER_ALREADY_EXISTS: "Ya existe una cuenta con ese correo.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Ya existe una cuenta con ese correo.",
  PASSWORD_TOO_SHORT: "La contraseña debe tener al menos 8 caracteres.",
  PASSWORD_TOO_LONG: "La contraseña es demasiado larga.",
  INVALID_EMAIL: "Revisá que el correo esté bien escrito.",
  TOO_MANY_REQUESTS: "Hiciste demasiados intentos. Probá de nuevo en un momento.",
}

function formatAuthError(error: { code?: string; message?: string }): string {
  if (error.code && error.code in ERROR_MESSAGES_BY_CODE) {
    return ERROR_MESSAGES_BY_CODE[error.code]
  }
  const message = error.message?.trim()
  if (!message) return "No pudimos completar la operación."
  const lower = message.toLowerCase()
  if (lower.includes("invalid email or password")) {
    return ERROR_MESSAGES_BY_CODE.INVALID_EMAIL_OR_PASSWORD
  }
  if (lower.includes("user already exists")) {
    return ERROR_MESSAGES_BY_CODE.USER_ALREADY_EXISTS
  }
  if (lower.includes("password is too short")) {
    return ERROR_MESSAGES_BY_CODE.PASSWORD_TOO_SHORT
  }
  if (lower.includes("too many requests")) {
    return ERROR_MESSAGES_BY_CODE.TOO_MANY_REQUESTS
  }
  return message
}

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
  const [showPassword, setShowPassword] = useState(false)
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
  const remainingPasswordChars = MIN_PASSWORD_LENGTH - password.length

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
        ? await signUp.email({ name: name.trim(), email: email.trim(), password, fetchOptions: { headers } })
        : await signIn.email({ email: email.trim(), password, fetchOptions: { headers } })

    setPending(false)

    if (result.error) {
      void startPow().catch(() => {})
      setError(formatAuthError(result.error))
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
          <div className="flex items-center gap-3 py-0.5 text-xs text-fog" aria-hidden="true">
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
          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-xs font-medium text-mist">
              Nombre
            </Label>
            <Input
              id="name"
              autoComplete="name"
              placeholder="Tu nombre"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={googlePending}
              required
              className={AUTH_INPUT_CLASS}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-xs font-medium text-mist">
            Correo
          </Label>
          <div className="relative">
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="tu@correo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              readOnly={Boolean(fixedEmail)}
              aria-readonly={fixedEmail ? true : undefined}
              disabled={googlePending}
              required
              className={`${AUTH_INPUT_CLASS}${fixedEmail ? " pr-9 read-only:cursor-default read-only:opacity-80 read-only:hover:border-border/80" : ""}`}
            />
            {fixedEmail && (
              <Lock
                className="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-fog"
                aria-hidden="true"
              />
            )}
          </div>
          {fixedEmail && (
            <p className="text-xs text-fog">Asignado por tu invitación.</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password" className="text-xs font-medium text-mist">
            Contraseña
          </Label>
          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "registro" ? "new-password" : "current-password"}
              placeholder={mode === "registro" ? "Mínimo 8 caracteres" : "Tu contraseña"}
              minLength={MIN_PASSWORD_LENGTH}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={googlePending}
              required
              className={`${AUTH_INPUT_CLASS} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              disabled={googlePending}
              aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              aria-pressed={showPassword}
              className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-fog transition-colors hover:bg-foreground/[0.06] hover:text-mist focus-visible:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50"
            >
              {showPassword ? (
                <EyeOff className="size-4" aria-hidden="true" />
              ) : (
                <Eye className="size-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {mode === "registro" && (
            <p
              className={
                password.length === 0
                  ? "text-xs text-fog"
                  : remainingPasswordChars > 0
                    ? "text-xs text-ember-orange"
                    : "flex items-center gap-1 text-xs text-pulse-green"
              }
            >
              {password.length === 0 ? (
                `Al menos ${MIN_PASSWORD_LENGTH} caracteres.`
              ) : remainingPasswordChars > 0 ? (
                remainingPasswordChars === 1
                  ? "Falta 1 carácter."
                  : `Faltan ${remainingPasswordChars} caracteres.`
              ) : (
                <>
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                  Largo mínimo cumplido.
                </>
              )}
            </p>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>{error}</p>
          </div>
        )}

        <Button type="submit" className="mt-1 h-10 w-full gap-2" disabled={busy}>
          {pending ? (
            <>
              <Spinner className="size-4" aria-hidden="true" />
              {mode === "registro" ? "Creando cuenta…" : "Entrando…"}
            </>
          ) : (
            submitLabel ?? (mode === "registro" ? "Crear cuenta" : "Entrar")
          )}
        </Button>
      </form>
    </div>
  )
}
