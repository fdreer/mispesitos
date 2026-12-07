"use client"

import { useActionState, useState, useTransition } from "react"
import { Check, Copy } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { API_TOKEN_EXPIRY_DEFAULT, API_TOKEN_NAME_MAX } from "@/lib/api-tokens"
import { createApiToken, revokeApiToken } from "@/server/actions/api-tokens"

const SELECT_CLASS =
  "h-10 w-full cursor-pointer rounded-lg border border-transparent bg-foreground/[0.04] px-3 text-sm outline-none transition-colors hover:bg-foreground/[0.06] focus-visible:border-foreground/15"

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

  const token = state?.ok && "token" in state ? state.token : null
  const nameError = state && !state.ok ? state.fieldErrors?.name?.[0] : undefined
  const command = token
    ? `claude mcp add --transport http mispesitos ${endpoint} --header "Authorization: Bearer ${token}"`
    : ""

  return (
    <div className="space-y-4">
      <form action={action} className="space-y-2" onSubmit={reset}>
        <Label htmlFor="api-token-name">Nombre</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="api-token-name"
            name="name"
            placeholder="Claude Desktop, notebook…"
            maxLength={API_TOKEN_NAME_MAX}
            aria-invalid={nameError ? true : undefined}
            className="h-10"
          />
          <Button type="submit" className="h-10 shrink-0" disabled={pending}>
            {pending ? "Creando…" : "Crear token"}
          </Button>
        </div>
        {nameError && <p className="text-destructive text-xs">{nameError}</p>}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="api-token-scope">Puede</Label>
            <select id="api-token-scope" name="scope" defaultValue="write" className={SELECT_CLASS}>
              <option value="write">Consultar y cargar</option>
              <option value="read">Sólo consultar</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="api-token-expiry">Vence</Label>
            <select
              id="api-token-expiry"
              name="expiry"
              defaultValue={API_TOKEN_EXPIRY_DEFAULT}
              className={SELECT_CLASS}
            >
              <option value="30">En 30 días</option>
              <option value="90">En 90 días</option>
              <option value="365">En un año</option>
              <option value="never">Nunca</option>
            </select>
          </div>
        </div>
        {state && !state.ok && !nameError && (
          <p role="alert" className="text-destructive text-xs">{state.message}</p>
        )}
      </form>

      {token && (
        <div className="space-y-3 rounded-lg bg-foreground/[0.03] px-3.5 py-3" aria-live="polite">
          <p className="text-sm text-paper">Copiá el token ahora: no se vuelve a mostrar.</p>
          <div className="flex gap-2">
            <Input
              value={token}
              readOnly
              className="h-10 font-mono text-xs"
              onFocus={(e) => e.currentTarget.select()}
              aria-label="Token"
            />
            <Button type="button" variant="outline" className="h-10 shrink-0 gap-2" onClick={() => copy("token", token)}>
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
            else toast.success(`Token “${name}” revocado`)
          })
        }
      >
        {pending ? "Revocando…" : "Revocar"}
      </Button>
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  )
}
