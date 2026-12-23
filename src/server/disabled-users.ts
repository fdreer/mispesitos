import "server-only"

/**
 * Duración del cache de cookie de sesión en `src/auth.ts` (en segundos).
 * Se comparte aquí para cubrir toda la ventana en que una cookie firmada
 * podría seguir vigente tras deshabilitar a un usuario.
 */
export const SESSION_COOKIE_CACHE_MAX_AGE_SEC = 60

const DISABLED_TTL_MS = (SESSION_COOKIE_CACHE_MAX_AGE_SEC + 5) * 1000
const MAX_TRACKED_USERS = 10_000

const recentlyDisabled = new Map<string, number>()

export function markUserDisabled(userId: string, now = Date.now()): void {
  if (recentlyDisabled.size >= MAX_TRACKED_USERS) {
    for (const [id, expiresAt] of recentlyDisabled) {
      if (expiresAt <= now) recentlyDisabled.delete(id)
    }
    while (recentlyDisabled.size >= MAX_TRACKED_USERS) {
      const oldest = recentlyDisabled.keys().next().value
      if (oldest === undefined) break
      recentlyDisabled.delete(oldest)
    }
  }
  recentlyDisabled.set(userId, now + DISABLED_TTL_MS)
}

export function clearUserDisabled(userId: string): void {
  recentlyDisabled.delete(userId)
}

export function isUserRecentlyDisabled(userId: string, now = Date.now()): boolean {
  const expiresAt = recentlyDisabled.get(userId)
  if (expiresAt === undefined) return false
  if (expiresAt <= now) {
    recentlyDisabled.delete(userId)
    return false
  }
  return true
}
