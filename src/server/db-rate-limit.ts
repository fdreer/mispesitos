import "server-only"

import { sql } from "drizzle-orm"

import { db } from "@/db/client"
import type { RateLimitResult } from "@/server/mcp/rate-limit"

/**
 * Rate limiter persistente y atómico en Postgres sobre la tabla `rate_limit`
 * (compartida con Better Auth mediante prefijos de clave para evitar colisiones).
 *
 * Funciona de forma consistente con múltiples réplicas/instancias sin requerir
 * Redis ni servicios externos.
 */
export const POW_IP_RATE_LIMIT = { max: 30, windowMs: 60_000 }
export const DEFAULT_PRUNE_AFTER_MS = 10 * 60_000

let lastPruneAt = 0
const PRUNE_INTERVAL_MS = 60_000

export function resetDbRateLimitPruneTimer(): void {
  lastPruneAt = 0
}

export async function consumeDbRateLimit({
  key,
  max,
  windowMs,
  now = Date.now(),
}: {
  key: string
  max: number
  windowMs: number
  now?: number
}): Promise<RateLimitResult> {
  const id = `rl:${crypto.randomUUID()}`

  const rows = await db.execute(sql`
    INSERT INTO "rate_limit" ("id", "key", "count", "last_request")
    VALUES (${id}, ${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN (${now}::bigint - "rate_limit"."last_request") >= ${windowMs}::bigint THEN 1
        ELSE "rate_limit"."count" + 1
      END,
      "last_request" = CASE
        WHEN (${now}::bigint - "rate_limit"."last_request") >= ${windowMs}::bigint THEN ${now}::bigint
        ELSE "rate_limit"."last_request"
      END
    RETURNING "count", "last_request"
  `)

  // Limpieza periódica oportunista de entradas vencidas.
  if (now - lastPruneAt >= PRUNE_INTERVAL_MS) {
    lastPruneAt = now
    const cutoff = now - Math.max(windowMs, DEFAULT_PRUNE_AFTER_MS)
    void db
      .execute(sql`DELETE FROM "rate_limit" WHERE "last_request" < ${cutoff}::bigint`)
      .catch(() => {})
  }

  const row = rows[0] as { count: number | string; last_request: number | string } | undefined
  if (!row) return { ok: true }

  const count = Number(row.count)
  const windowStart = Number(row.last_request)

  if (count <= max) return { ok: true }

  const retryAfterSec = Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000))
  return { ok: false, retryAfterSec }
}
