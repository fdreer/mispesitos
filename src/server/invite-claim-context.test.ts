import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import {
  clearPendingInviteClaim,
  runWithInviteClaimContext,
  trackPendingInviteClaim,
} from "@/server/invite-claim-context"

describe("invite-claim-context (SEC-05)", () => {
  it("libera el reclamo pendiente si el alta termina sin llamar a clearPendingInviteClaim", async () => {
    const onUnfinished = vi.fn().mockResolvedValue(undefined)
    const claimedAt = new Date("2026-12-22T12:00:00Z")

    await runWithInviteClaimContext(async () => {
      trackPendingInviteClaim("tok-1", claimedAt)
      return new Response("error", { status: 400 })
    }, onUnfinished)

    expect(onUnfinished).toHaveBeenCalledTimes(1)
    expect(onUnfinished).toHaveBeenCalledWith({ token: "tok-1", claimedAt })
  })

  it("libera el reclamo pendiente si el handler lanza una excepción", async () => {
    const onUnfinished = vi.fn().mockResolvedValue(undefined)
    const claimedAt = new Date("2026-12-22T12:00:00Z")

    await expect(
      runWithInviteClaimContext(async () => {
        trackPendingInviteClaim("tok-2", claimedAt)
        throw new Error("db error")
      }, onUnfinished),
    ).rejects.toThrow("db error")

    expect(onUnfinished).toHaveBeenCalledTimes(1)
    expect(onUnfinished).toHaveBeenCalledWith({ token: "tok-2", claimedAt })
  })

  it("no libera el reclamo cuando el alta se completó y llamó a clearPendingInviteClaim", async () => {
    const onUnfinished = vi.fn().mockResolvedValue(undefined)
    const claimedAt = new Date("2026-12-22T12:00:00Z")

    await runWithInviteClaimContext(async () => {
      trackPendingInviteClaim("tok-3", claimedAt)
      clearPendingInviteClaim()
      return new Response("ok", { status: 200 })
    }, onUnfinished)

    expect(onUnfinished).not.toHaveBeenCalled()
  })
})
