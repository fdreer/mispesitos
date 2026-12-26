"use client"

import { useActionState, useState, useTransition } from "react"
import { Check, Copy } from "lucide-react"
import { toast } from "sonner"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Spinner } from "@/components/ui/spinner"
import { useActionSuccess } from "@/hooks/use-action-success"
import { API_TOKEN_EXPIRY_DEFAULT, API_TOKEN_NAME_MAX } from "@/lib/api-tokens"
import { playSound } from "@/lib/click-sound"
import { createApiToken, revokeApiToken } from "@/server/actions/api-tokens"

const SCOPE_ITEMS = {
  write: "Consultar y cargar",
  read: "Sólo consultar",
} as const

const EXPIRY_ITEMS = {
  "30": "En 30 días",
  "90": "En 90 días",
  "365": "En un año",
  never: "Nunca",
} as const

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null)
  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setTimeout(() => setCopied(null), 2000)
    } catch {
      // Sin permiso de portapapeles: el texto igual queda a la vista para copiarlo a mano.
    }
  }
  return { copied, copy, reset: () => setCopied(null) }
}

/** Configuración para un cliente MCP por HTTP (Claude Code, Claude Desktop, etc.). */
function clientConfig(endpoint: string, token: string): string {
  return JSON.stringify(
    {
      mcpServers: {
        mispesitos: { type: "http", url: endpoint, headers: { Authorization: `Bearer ${token}` } },
      },
    },
    null,
    2,
  )
}

export function ApiTokenForm({ endpoint }: { endpoint: string }) {
  const [state, action, pending] = useActionState(createApiToken, null)
  const { copied, copy, reset } = useCopy()

  useActionSuccess(state, () => {
    playSound("success")
  })

  const token = state?.ok && "token" in state ? state.token : null
  const nameError = state && !state.ok ? state.fieldErrors?.name?.[0] : undefined
  const command = token
    ? `claude mcp add --transport http mispesitos ${endpoint} --header "Authorization: Bearer ${token}"`
    : ""

  return (
    <div className="space-y-3">
      <form action={action} className="space-y-3" onSubmit={reset}>
        <FieldGroup className="gap-3">
          <Field className="gap-1.5" data-invalid={nameError ? true : undefined}>
            <FieldLabel htmlFor="api-token-name">Nombre</FieldLabel>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="api-token-name"
                name="name"
                placeholder="Claude Desktop, notebook…"
                maxLength={API_TOKEN_NAME_MAX}
                aria-invalid={nameError ? true : undefined}
                className="h-9"
              />
              <Button type="submit" size="sm" className="h-9 shrink-0 px-4" disabled={pending}>
                {pending && <Spinner />}
                {pending ? "Creando…" : "Crear token"}
              </Button>
            </div>
            {nameError && <FieldError>{nameError}</FieldError>}
          </Field>

          <div className="grid grid-cols-2 gap-2.5">
            <Field className="gap-1.5">
              <FieldLabel htmlFor="api-token-scope">Puede</FieldLabel>
              <div>
                <Select name="scope" defaultValue="write" items={SCOPE_ITEMS}>
                  <SelectTrigger id="api-token-scope" className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="write">Consultar y cargar</SelectItem>
                      <SelectItem value="read">Sólo consultar</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </Field>
            <Field className="gap-1.5">
              <FieldLabel htmlFor="api-token-expiry">Vence</FieldLabel>
              <div>
                <Select name="expiry" defaultValue={API_TOKEN_EXPIRY_DEFAULT} items={EXPIRY_ITEMS}>
                  <SelectTrigger id="api-token-expiry" className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="30">En 30 días</SelectItem>
                      <SelectItem value="90">En 90 días</SelectItem>
                      <SelectItem value="365">En un año</SelectItem>
                      <SelectItem value="never">Nunca</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </Field>
          </div>
        </FieldGroup>

        {state && !state.ok && !nameError && (
          <Alert variant="destructive">
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
        )}
      </form>

      {token && (
        <div className="space-y-3 rounded-lg bg-foreground/[0.03] px-3.5 py-3" aria-live="polite">
          <Alert>
            <AlertTitle>Copiá el token ahora</AlertTitle>
            <AlertDescription>No se vuelve a mostrar una vez que salgas de esta pantalla.</AlertDescription>
          </Alert>
          <div className="flex gap-2">
            <Input
              value={token}
              readOnly
              className="h-9 font-mono text-xs"
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Token"
            />
            <Button type="button" variant="outline" size="sm" className="h-9 shrink-0 gap-2" onClick={() => copy("token", token)}>
              {copied === "token" ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied === "token" ? "Copiado" : "Copiar"}
            </Button>
          </div>

          <CopyBlock label="Claude Code" text={command} copied={copied === "cmd"} onCopy={() => copy("cmd", command)} />
          <CopyBlock
            label="Configuración JSON (otros clientes)"
            text={clientConfig(endpoint, token)}
            copied={copied === "json"}
            onCopy={() => copy("json", clientConfig(endpoint, token))}
          />
        </div>
      )}
    </div>
  )
}

function CopyBlock({
  label,
  text,
  copied,
  onCopy,
}: {
  label: string
  text: string
  copied: boolean
  onCopy: () => void
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{label}</p>
        <Button type="button" variant="ghost" size="sm" className="gap-1.5" onClick={onCopy}>
          {copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
          {copied ? "Copiado" : "Copiar"}
        </Button>
      </div>
      <pre className="overflow-x-auto rounded-md bg-black/30 p-2.5 font-mono text-[11px] leading-relaxed text-paper/90 whitespace-pre-wrap break-all">
        {text}
      </pre>
    </div>
  )
}

export function RevokeApiTokenButton({ id, name }: { id: string; name: string }) {
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={pending}
        className="text-coral-red hover:text-coral-red"
        onClick={() =>
          startTransition(async () => {
            setError(null)
            const result = await revokeApiToken(id)
            if (!result.ok) setError(result.message)
            else {
              playSound("cancel")
              toast.success(`Token “${name}” revocado`)
            }
          })
        }
      >
        {pending && <Spinner />}
        {pending ? "Revocando…" : "Revocar"}
      </Button>
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  )
}
