import { describe, expect, it } from "vitest"

import {
  encodePowSolution,
  hasLeadingZeroBits,
  parsePowSolutionHeader,
  solvePowChallenge,
} from "@/lib/pow"

describe("lib/pow", () => {
  it("hasLeadingZeroBits evalúa correctamente bytes y bits parciales", () => {
    expect(hasLeadingZeroBits(new Uint8Array([0x00, 0x0f]), 12)).toBe(true)
    expect(hasLeadingZeroBits(new Uint8Array([0x00, 0x10]), 12)).toBe(false)
    expect(hasLeadingZeroBits(new Uint8Array([0x00, 0x00, 0xff]), 16)).toBe(true)
    expect(hasLeadingZeroBits(new Uint8Array([0x00, 0x01, 0xff]), 16)).toBe(false)
    expect(hasLeadingZeroBits(new Uint8Array([0xff]), 0)).toBe(true)
  })

  it("resuelve un challenge con dificultad baja y serializa/deserializa el header", async () => {
    const challenge = {
      salt: "0123456789abcdef",
      expiresAt: Date.now() + 60_000,
      difficulty: 4,
      signature: "a".repeat(64),
    }

    const solution = await solvePowChallenge(challenge)
    expect(solution.nonce).toBeGreaterThanOrEqual(0)
    expect(solution.salt).toBe(challenge.salt)

    const encoded = encodePowSolution(solution)
    const parsed = parsePowSolutionHeader(encoded)
    expect(parsed).toEqual(solution)
  })

  it("rechaza headers malformados o con tipos inválidos", () => {
    expect(parsePowSolutionHeader(null)).toBeNull()
    expect(parsePowSolutionHeader("")).toBeNull()
    expect(parsePowSolutionHeader("no-es-json")).toBeNull()
    expect(
      parsePowSolutionHeader(
        btoa(JSON.stringify({ salt: "short", expiresAt: 1, difficulty: 4, signature: "a".repeat(64), nonce: 0 })),
      ),
    ).toBeNull()
    expect(
      parsePowSolutionHeader(
        btoa(
          JSON.stringify({
            salt: "0123456789abcdef",
            expiresAt: 1,
            difficulty: 4,
            signature: "not-hex",
            nonce: 0,
          }),
        ),
      ),
    ).toBeNull()
  })
})
