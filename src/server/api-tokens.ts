import "server-only"

import { and, count, desc, eq, isNull, lt, or } from "drizzle-orm"

import { db } from "@/db/client"
import { apiToken, user } from "@/db/schema"
import { generateApiToken, hashApiToken, looksLikeApiToken } from "@/lib/api-tokens"

/*
 * Tokens personales (tabla `api_token`). Como las invitaciones, se consultan
 * FUERA de withUser(): la tabla es del lado de auth y cada consulta filtra por
 * `user_id` explícitamente.
 */

/** Cada cuánto, como mucho, se actualiza `last_used_at`. */
const LAST_USED_THROTTLE_MS = 5 * 60 * 1000

/**
 * El dueño de un token, o null si no existe, está revocado o su dueño tiene
 * el acceso quitado. Una sola consulta con el usuario, y el `last_used_at` se
 * actualiza aparte y sin esperar, como mucho cada cinco minutos.
 */
export async function resolveApiToken(token: string): Promise<{ userId: string } | null> {
  if (!looksLikeApiToken(token)) return null
  const tokenHash = hashApiToken(token)

  const [row] = await db
    .select({
      id: apiToken.id,
      userId: apiToken.userId,
      lastUsedAt: apiToken.lastUsedAt,
      disabledAt: user.disabledAt,
    })
    .from(apiToken)
    .innerJoin(user, eq(user.id, apiToken.userId))
    .where(and(eq(apiToken.tokenHash, tokenHash), isNull(apiToken.revokedAt)))
    .limit(1)

  if (!row || row.disabledAt) return null

  const now = new Date()
  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() > LAST_USED_THROTTLE_MS) {
    const stale = new Date(now.getTime() - LAST_USED_THROTTLE_MS)
    void db
      .update(apiToken)
      .set({ lastUsedAt: now })
      .where(
        and(
          eq(apiToken.id, row.id),
          or(isNull(apiToken.lastUsedAt), lt(apiToken.lastUsedAt, stale)),
        ),
      )
      .catch(() => {})
  }

  return { userId: row.userId }
}

export type ApiTokenRow = {
  id: string
  name: string
  createdAt: Date
  lastUsedAt: Date | null
}

/** Los tokens activos de un usuario, el más nuevo primero. */
export async function listApiTokens(userId: string): Promise<ApiTokenRow[]> {
  return db
    .select({
      id: apiToken.id,
      name: apiToken.name,
      createdAt: apiToken.createdAt,
      lastUsedAt: apiToken.lastUsedAt,
    })
    .from(apiToken)
    .where(and(eq(apiToken.userId, userId), isNull(apiToken.revokedAt)))
    .orderBy(desc(apiToken.createdAt))
}

export async function countActiveApiTokens(userId: string): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(apiToken)
    .where(and(eq(apiToken.userId, userId), isNull(apiToken.revokedAt)))
  return row?.n ?? 0
}

/** Devuelve el token en claro: es la única vez que existe fuera del cliente. */
export async function insertApiToken(userId: string, name: string): Promise<string> {
  const token = generateApiToken()
  await db.insert(apiToken).values({
    id: crypto.randomUUID(),
    userId,
    name,
    tokenHash: hashApiToken(token),
  })
  return token
}

export async function revokeApiTokenById(userId: string, id: string): Promise<boolean> {
  const rows = await db
    .update(apiToken)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiToken.id, id), eq(apiToken.userId, userId), isNull(apiToken.revokedAt)))
    .returning({ id: apiToken.id })
  return rows.length === 1
}
