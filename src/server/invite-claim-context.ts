import "server-only"

import { AsyncLocalStorage } from "node:async_hooks"

export type PendingInviteClaim = {
  invitationId: string
  claimedAt: Date
}

type InviteClaimStore = {
  claim?: PendingInviteClaim
}

const storage = new AsyncLocalStorage<InviteClaimStore>()

/**
 * Ejecuta una operación (p. ej. el handler POST de better-auth) con un contexto
 * por request que permite detectar si se reclamó una invitación y el alta
 * falló después del hook `before`.
 */
export async function runWithInviteClaimContext<T>(
  fn: () => Promise<T>,
  onUnfinishedClaim: (claim: PendingInviteClaim) => Promise<void>,
): Promise<T> {
  const store: InviteClaimStore = {}
  return storage.run(store, async () => {
    try {
      const result = await fn()
      if (store.claim) {
        const pending = store.claim
        store.claim = undefined
        await onUnfinishedClaim(pending).catch(() => {})
      }
      return result
    } catch (error) {
      if (store.claim) {
        const pending = store.claim
        store.claim = undefined
        await onUnfinishedClaim(pending).catch(() => {})
      }
      throw error
    }
  })
}

export function trackPendingInviteClaim(invitationId: string, claimedAt: Date): void {
  const store = storage.getStore()
  if (store) store.claim = { invitationId, claimedAt }
}

export function consumePendingInviteClaim(): PendingInviteClaim | undefined {
  const store = storage.getStore()
  if (!store?.claim) return undefined
  const pending = store.claim
  store.claim = undefined
  return pending
}

export function clearPendingInviteClaim(): void {
  const store = storage.getStore()
  if (store) store.claim = undefined
}
