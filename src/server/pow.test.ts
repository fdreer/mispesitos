import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { solvePowChallenge } from "@/lib/pow"
import {
  createPowChallenge,
  getPowDifficulty,
  resetPowReplayCache,
  verifyPowSolution,
} from "@/server/pow"

describe("server/pow", () => {
  const originalPowDifficulty = process.env.POW_DIFFICULTY
  const originalSecret = process.env.BETTER_AUTH_SECRET

  beforeEach(() => {
    resetPowReplayCache()
    process.env.BETTER_AUTH_SECRET = "test-secret-for-pow-signing-1234567890"
    delete process.env.POW_DIFFICULTY
  })

  afterEach(() => {
    process.env.POW_DIFFICULTY = originalPowDifficulty
    process.env.BETTER_AUTH_SECRET = originalSecret
    resetPowReplayCache()
  })

  it("desactiva PoW por defecto en NODE_ENV=test y respeta POW_DIFFICULTY", () => {
    expect(getPowDifficulty()).toBe(0)
    process.env.POW_DIFFICULTY = "12"
    expect(getPowDifficulty()).toBe(12)
    process.env.POW_DIFFICULTY = "0"
    expect(getPowDifficulty()).toBe(0)
  })

  it("acepta una solución válida y rechaza replay del mismo challenge", async () => {
    const now = Date.now()
    const challenge = createPowChallenge({ difficulty: 4, now, ttlMs: 60_000 })
    const solution = await solvePowChallenge(challenge)

    expect(verifyPowSolution(solution, { now, requiredDifficulty: 4 })).toEqual({ ok: true })
    expect(verifyPowSolution(solution, { now, requiredDifficulty: 4 })).toEqual({
      ok: false,
      reason: "replay",
    })
  })

  it("rechaza una firma alterada", async () => {
    const now = Date.now()
    const challenge = createPowChallenge({ difficulty: 4, now, ttlMs: 60_000 })
    const solution = await solvePowChallenge(challenge)
    const tampered = {
      ...solution,
      signature: solution.signature.startsWith("0")
        ? `1${solution.signature.slice(1)}`
        : `0${solution.signature.slice(1)}`,
    }

    expect(verifyPowSolution(tampered, { now, requiredDifficulty: 4 })).toEqual({
      ok: false,
      reason: "invalid_signature",
    })
  })

  it("rechaza un challenge vencido", async () => {
    const now = Date.now()
    const challenge = createPowChallenge({ difficulty: 4, now: now - 120_000, ttlMs: 60_000 })
    const solution = await solvePowChallenge(challenge)

    expect(verifyPowSolution(solution, { now, requiredDifficulty: 4 })).toEqual({
      ok: false,
      reason: "expired",
    })
  })

  it("rechaza una dificultad menor a la requerida", async () => {
    const now = Date.now()
    const challenge = createPowChallenge({ difficulty: 4, now, ttlMs: 60_000 })
    const solution = await solvePowChallenge(challenge)

    expect(verifyPowSolution(solution, { now, requiredDifficulty: 16 })).toEqual({
      ok: false,
      reason: "invalid_difficulty",
    })
  })
})
