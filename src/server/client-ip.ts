import "server-only"

/**
 * Headers de IP en orden de precedencia para reverse proxies y CDNs estándar.
 * En despliegues self-hosted, el proxy de borde (Nginx/Caddy/Traefik) debe
 * sobrescribir estos headers para impedir falsificación desde el cliente.
 */
export const CLIENT_IP_HEADERS = [
  "cf-connecting-ip",
  "x-vercel-forwarded-for",
  "x-real-ip",
  "x-forwarded-for",
] as const

/**
 * Extrae la IP del cliente desde los headers de reenvío del reverse proxy.
 * Devuelve `"unknown"` si no hay header presente para compartir un bucket
 * acotado en vez de saltear el rate limit.
 */
export function getClientIp(request: Request): string {
  for (const header of CLIENT_IP_HEADERS) {
    const raw = request.headers.get(header)
    if (!raw) continue
    const first = raw.split(",")[0]?.trim()
    if (first) return first.slice(0, 64)
  }
  return "unknown"
}
