import { describe, expect, it } from "vitest"

import { generateApiToken, hashApiToken, looksLikeApiToken } from "@/lib/api-tokens"

describe("api tokens", () => {
  it("genera tokens únicos con la forma esperada", () => {
    const a = generateApiToken()
    const b = generateApiToken()
    expect(a).not.toBe(b)
    expect(looksLikeApiToken(a)).toBe(true)
  })

  it("hashea de forma determinística, en hex", () => {
    const token = generateApiToken()
    expect(hashApiToken(token)).toBe(hashApiToken(token))
    expect(hashApiToken(token)).toMatch(/^[0-9a-f]{64}$/)
  })

  it("rechaza lo que no tiene la forma de un token", () => {
    expect(looksLikeApiToken("mp_corto")).toBe(false)
    expect(looksLikeApiToken("Bearer mp_x")).toBe(false)
    expect(looksLikeApiToken("")).toBe(false)
  })
})
