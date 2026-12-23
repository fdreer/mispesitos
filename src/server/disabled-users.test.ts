import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import {
  clearUserDisabled,
  isUserRecentlyDisabled,
  markUserDisabled,
  SESSION_COOKIE_CACHE_MAX_AGE_SEC,
} from "@/server/disabled-users"

describe("disabled-users (SEC-03)", () => {
  it("marca al usuario como deshabilitado de inmediato y permite revertirlo", () => {
    const id = "user-sec-03-a"
    expect(isUserRecentlyDisabled(id, 1_000)).toBe(false)

    markUserDisabled(id, 1_000)
    expect(isUserRecentlyDisabled(id, 1_000)).toBe(true)
    expect(isUserRecentlyDisabled(id, 1_000 + SESSION_COOKIE_CACHE_MAX_AGE_SEC * 1000)).toBe(true)

    clearUserDisabled(id)
    expect(isUserRecentlyDisabled(id, 1_000)).toBe(false)
  })

  it("expira automáticamente una vez superada la ventana del cookieCache", () => {
    const id = "user-sec-03-b"
    markUserDisabled(id, 10_000)
    expect(isUserRecentlyDisabled(id, 10_000 + (SESSION_COOKIE_CACHE_MAX_AGE_SEC + 10) * 1000)).toBe(
      false,
    )
  })
})
