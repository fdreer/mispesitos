import "server-only"

/**
 * Extrae la IP del cliente desde los headers de reenvío del reverse proxy.
 * Devuelve `"unknown"` si no hay header presente para compartir un bucket
 * acotado en vez de saltear el rate limit.
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim()
    if (first) return first.slice(0, 64)
  }
  const realIp = request.headers.get("x-real-ip")?.trim()
  if (realIp) return realIp.slice(0, 64)
  return "unknown"
}
