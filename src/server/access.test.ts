import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

const executeMock = vi.fn()

vi.mock("@/db/client", () => ({
  db: {
    execute: (...args: unknown[]) => executeMock(...args),
  },
}))

import { hasAnyUser, resetHasAnyUserCache } from "@/server/access"

describe("hasAnyUser cache", () => {
  beforeEach(() => {
    executeMock.mockReset()
    resetHasAnyUserCache()
  })

  it("no cachea false (sigue consultando hasta que exista el admin)", async () => {
    executeMock.mockResolvedValueOnce([{ exists: false }])
    executeMock.mockResolvedValueOnce([{ exists: false }])

    expect(await hasAnyUser()).toBe(false)
    expect(await hasAnyUser()).toBe(false)
    expect(executeMock).toHaveBeenCalledTimes(2)
  })

  it("memoiza true una vez que existe al menos un usuario", async () => {
    executeMock.mockResolvedValueOnce([{ exists: true }])

    expect(await hasAnyUser()).toBe(true)
    expect(await hasAnyUser()).toBe(true)
    expect(await hasAnyUser()).toBe(true)
    expect(executeMock).toHaveBeenCalledTimes(1)

    resetHasAnyUserCache()
    executeMock.mockResolvedValueOnce([{ exists: false }])
    expect(await hasAnyUser()).toBe(false)
    expect(executeMock).toHaveBeenCalledTimes(2)
  })
})
