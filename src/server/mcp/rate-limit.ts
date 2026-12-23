import "server-only"

/*
 * Límite de pedidos en memoria (MCP por token, MCP pre-auth por IP e
 * invitaciones por IP). Alcanza porque la app corre en un solo proceso (ver
 * docs/tecnicas/infraestructura-y-deploy.md); con varias réplicas cada una
 * contaría por su lado y habría que moverlo a la base o a un store compartido.
 *
 * Ventana fija con cota máxima de claves (evicción FIFO de la entrada más
 * vieja si tras barrer vencidas sigue al tope) para evitar crecimiento
 * ilimitado de memoria ante ataques distribuidos.
 */

export const MCP_RATE_LIMIT = { max: 60, windowMs: 60_000 }
export const MCP_PREAUTH_IP_RATE_LIMIT = { max: 120, windowMs: 60_000 }
export const INVITE_IP_RATE_LIMIT = { max: 30, windowMs: 60_000 }

/** Cuántas claves se guardan como máximo en el mapa en memoria. */
const DEFAULT_MAX_KEYS = 10_000

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number }

export function createRateLimiter({
  max,
  windowMs,
  maxKeys = DEFAULT_MAX_KEYS,
}: {
  max: number
  windowMs: number
  maxKeys?: number
}) {
  const buckets = new Map<string, { start: number; count: number }>()

  return function hit(key: string, now = Date.now()): RateLimitResult {
    let bucket = buckets.get(key)
    if (!bucket || now - bucket.start >= windowMs) {
      if (bucket) buckets.delete(key)
      if (buckets.size >= maxKeys) {
        for (const [k, b] of buckets) {
          if (now - b.start >= windowMs) buckets.delete(k)
        }
        while (buckets.size >= maxKeys) {
          const oldest = buckets.keys().next().value
          if (oldest === undefined) break
          buckets.delete(oldest)
        }
      }
      bucket = { start: now, count: 0 }
      buckets.set(key, bucket)
    }
    bucket.count++
    if (bucket.count <= max) return { ok: true }
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((bucket.start + windowMs - now) / 1000)),
    }
  }
}
