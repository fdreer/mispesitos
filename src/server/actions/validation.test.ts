import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

const withUserMock = vi.fn()
const setUserDisabledMock = vi.fn()

vi.mock("@/db/client", () => ({
  withUser: (...args: unknown[]) => withUserMock(...args),
  db: {},
}))

vi.mock("@/server/session", () => ({
  requireUser: vi.fn().mockResolvedValue({ id: "user-1" }),
  requireAdmin: vi.fn().mockResolvedValue({ id: "admin-1" }),
}))

vi.mock("@/server/access", () => ({
  insertInvitation: vi.fn(),
  revokeInvitationById: vi.fn(),
  setUserDisabled: (...args: unknown[]) => setUserDisabledMock(...args),
}))

import { setUserAccess } from "@/server/actions/access"
import { setCardArchived } from "@/server/actions/cards"

describe("Validación runtime de booleanos en Server Actions (SEC-07)", () => {
  beforeEach(() => {
    withUserMock.mockReset()
    setUserDisabledMock.mockReset()
  })

  it.each(["false", null, {}, 1])("setCardArchived rechaza archived=%j sin tocar DB", async (bad) => {
    const res = await setCardArchived(
      "00000000-0000-4000-8000-000000000001",
      bad as unknown as boolean,
    )
    expect(res.ok).toBe(false)
    expect(withUserMock).not.toHaveBeenCalled()
  })

  it.each(["false", null, {}, 0])("setUserAccess rechaza enabled=%j sin tocar DB", async (bad) => {
    const res = await setUserAccess("member-1", bad as unknown as boolean)
    expect(res.ok).toBe(false)
    expect(setUserDisabledMock).not.toHaveBeenCalled()
  })
})
