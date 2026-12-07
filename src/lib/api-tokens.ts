import { createHash, randomBytes } from "node:crypto"

/** Prefijo visible: permite reconocer el token (y que los escáneres de secretos lo detecten). */
export const API_TOKEN_PREFIX = "mp_"

/** 32 bytes al azar en base64url: 256 bits, imposible de adivinar. */
export function generateApiToken(): string {
  return API_TOKEN_PREFIX + randomBytes(32).toString("base64url")
}

/** Lo único que se guarda del token: sha256 en hex. */
export function hashApiToken(token: string): string {
  return createHash("sha256").update(token).digest("hex")
}

/** Forma válida de un token: prefijo + 43 caracteres base64url. */
export function looksLikeApiToken(token: string): boolean {
  return /^mp_[A-Za-z0-9_-]{43}$/.test(token)
}

export const API_TOKEN_NAME_MAX = 60
export const API_TOKENS_PER_USER_MAX = 20

/** "read": sólo consultar. "write": además cargar, corregir y deshacer. */
export const API_TOKEN_SCOPES = ["read", "write"] as const
export type ApiTokenScope = (typeof API_TOKEN_SCOPES)[number]

/** Vencimientos que se ofrecen al crear un token, en días; "never" = no vence. */
export const API_TOKEN_EXPIRY_OPTIONS = ["30", "90", "365", "never"] as const
export type ApiTokenExpiry = (typeof API_TOKEN_EXPIRY_OPTIONS)[number]
export const API_TOKEN_EXPIRY_DEFAULT: ApiTokenExpiry = "90"

/** La fecha en que vence un token creado `now` con esa opción, o null si no vence. */
export function apiTokenExpiresAt(expiry: ApiTokenExpiry, now = new Date()): Date | null {
  if (expiry === "never") return null
  return new Date(now.getTime() + Number(expiry) * 24 * 3600_000)
}
