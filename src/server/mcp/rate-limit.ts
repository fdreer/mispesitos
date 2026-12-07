/*
 * Límite de pedidos al servidor MCP, por token y en memoria. Alcanza porque la
 * app corre en un solo proceso (ver docs/tecnicas/infraestructura-y-deploy.md);
 * con varias réplicas cada una contaría por su lado y habría que moverlo a la
 * base o a un store compartido.
 *
 * Ventana fija: simple y suficiente para frenar a un token filtrado o a un
 * agente en loop. Un cliente normal hace unos pocos pedidos por carga.
 */

export const MCP_RATE_LIMIT = { max: 60, windowMs: 60_000 }

/** Cuántas claves se guardan antes de limpiar las ventanas vencidas. */
const SWEEP_AT = 10_000

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number }

export function createRateLimiter({ max, windowMs }: { max: number; windowMs: number }) {
  const buckets = new Map<string, { start: number; count: number }>()

  return function hit(key: string, now = Date.now()): RateLimitResult {
    let bucket = buckets.get(key)
    if (!bucket || now - bucket.start >= windowMs) {
      if (buckets.size >= SWEEP_AT) {
        for (const [k, b] of buckets) if (now - b.start >= windowMs) buckets.delete(k)
      }
      bucket = { start: now, count: 0 }
      buckets.set(key, bucket)
    }
    bucket.count++
    if (bucket.count <= max) return { ok: true }
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((bucket.start + windowMs - now) / 1000)) }
  }
}
