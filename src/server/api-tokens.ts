import "server-only"

import { and, count, desc, eq, gt, isNull, lt, or, sql } from "drizzle-orm"

import { db } from "@/db/client"
import { apiToken, user } from "@/db/schema"
import {
  generateApiToken,
  hashApiToken,
  looksLikeApiToken,
  type ApiTokenScope,
} from "@/lib/api-tokens"

/*
 * Tokens personales (tabla `api_token`). Como las invitaciones, se consultan
 * FUERA de withUser(): la tabla es del lado de auth y cada consulta filtra por
 * `user_id` explícitamente.
 */

/** Cada cuánto, como mucho, se actualiza `last_used_at`. */
const LAST_USED_THROTTLE_MS = 5 * 60 * 1000

/** Quién llama con un token válido: su dueño, el token (para registrar qué cargó) y qué puede hacer. */
export type ApiTokenOwner = { userId: string; tokenId: string; scope: ApiTokenScope }

/** Sin revocar y sin vencer. */
const usable = (now: Date) =>
  and(isNull(apiToken.revokedAt), or(isNull(apiToken.expiresAt), gt(apiToken.expiresAt, now)))

export type ResolveApiTokenOptions = {
  now?: Date
  /**
   * Programador opcional para ejecutar la actualización best-effort de
   * `last_used_at` tras enviar la respuesta HTTP (p. ej. `after` de
   * `next/server`, evitando que un entorno serverless corte la promesa).
   */
  schedule?: (task: () => Promise<void>) => void
}

/**
 * El dueño de un token, o null si no existe, está revocado o vencido, o su
 * dueño tiene el acceso quitado. Una sola consulta con el usuario, y el
 * `last_used_at` se actualiza aparte y sin esperar, como mucho cada cinco
 * minutos.
 */
export async function resolveApiToken(
  token: string,
  nowOrOptions: Date | ResolveApiTokenOptions = {},
): Promise<ApiTokenOwner | null> {
  if (!looksLikeApiToken(token)) return null
  const now = nowOrOptions instanceof Date ? nowOrOptions : (nowOrOptions.now ?? new Date())
  const schedule = nowOrOptions instanceof Date ? undefined : nowOrOptions.schedule
  const tokenHash = hashApiToken(token)

  const [row] = await db
    .select({
      id: apiToken.id,
      userId: apiToken.userId,
      scope: apiToken.scope,
      lastUsedAt: apiToken.lastUsedAt,
      disabledAt: user.disabledAt,
    })
    .from(apiToken)
    .innerJoin(user, eq(user.id, apiToken.userId))
    .where(and(eq(apiToken.tokenHash, tokenHash), usable(now)))
    .limit(1)

  if (!row || row.disabledAt) return null

  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() > LAST_USED_THROTTLE_MS) {
    const stale = new Date(now.getTime() - LAST_USED_THROTTLE_MS)
    const touchLastUsed = async () => {
      try {
        await db
          .update(apiToken)
          .set({ lastUsedAt: now })
          .where(
            and(
              eq(apiToken.id, row.id),
              or(isNull(apiToken.lastUsedAt), lt(apiToken.lastUsedAt, stale)),
            ),
          )
      } catch {
        // Best-effort: `last_used_at` es orientativo.
      }
    }
    if (schedule) {
      schedule(touchLastUsed)
    } else {
      void touchLastUsed()
    }
  }

  return { userId: row.userId, tokenId: row.id, scope: row.scope === "read" ? "read" : "write" }
}

export type ApiTokenRow = {
  id: string
  name: string
  createdAt: Date
  lastUsedAt: Date | null
  scope: ApiTokenScope
  expiresAt: Date | null
}

/** Los tokens sin revocar de un usuario (también los vencidos, para poder revocarlos), el más nuevo primero. */
export async function listApiTokens(userId: string): Promise<ApiTokenRow[]> {
  return db
    .select({
      id: apiToken.id,
      name: apiToken.name,
      createdAt: apiToken.createdAt,
      lastUsedAt: apiToken.lastUsedAt,
      scope: apiToken.scope,
      expiresAt: apiToken.expiresAt,
    })
    .from(apiToken)
    .where(and(eq(apiToken.userId, userId), isNull(apiToken.revokedAt)))
    .orderBy(desc(apiToken.createdAt))
    .then((rows) => rows.map((r) => ({ ...r, scope: r.scope === "read" ? "read" : "write" })))
}

/** Los que todavía sirven: los vencidos no cuentan para el máximo por usuario. */

export async function countActiveApiTokens(userId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(apiToken)
    .where(and(eq(apiToken.userId, userId), usable(new Date())))
  return row?.n ?? 0
}

/** Devuelve el token en claro: es la única vez que existe fuera del cliente. */
export async function insertApiToken(
  userId: string,
  name: string,
  options: { scope?: ApiTokenScope; expiresAt?: Date | null } = {},
): Promise<string> {
  const token = generateApiToken()
  await db.insert(apiToken).values({
    id: crypto.randomUUID(),
    userId,
    name,
    tokenHash: hashApiToken(token),
    scope: options.scope ?? "write",
    expiresAt: options.expiresAt ?? null,
  })
  return token
}

/**
 * Crea un token respetando `maxTokens` de forma atómica por usuario mediante
 * un advisory lock transaccional. Devuelve `null` si ya alcanzó el tope.
 */
export async function createApiTokenAtomic(
  userId: string,
  name: string,
  maxTokens: number,
  options: { scope?: ApiTokenScope; expiresAt?: Date | null } = {},
): Promise<string | null> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`api_token:${userId}`}))`)
    const [row] = await tx
      .select({ n: count() })
      .from(apiToken)
      .where(and(eq(apiToken.userId, userId), usable(new Date())))
    if ((row?.n ?? 0) >= maxTokens) return null

    const token = generateApiToken()
    await tx.insert(apiToken).values({
      id: crypto.randomUUID(),
      userId,
      name,
      tokenHash: hashApiToken(token),
      scope: options.scope ?? "write",
      expiresAt: options.expiresAt ?? null,
    })
    return token
  })
}

export async function revokeApiTokenById(userId: string, id: string): Promise<boolean> {
  const rows = await db
    .update(apiToken)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiToken.id, id), eq(apiToken.userId, userId), isNull(apiToken.revokedAt)))
    .returning({ id: apiToken.id })
  return rows.length === 1
}
