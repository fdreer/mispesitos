import "server-only"

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"

import {
  DEFAULT_POW_DIFFICULTY,
  hasLeadingZeroBits,
  MAX_POW_DIFFICULTY,
  POW_TTL_MS,
  powCandidate,
  powChallengePayload,
  type PowChallenge,
  type PowSolution,
} from "@/lib/pow"

const MAX_REPLAY_ENTRIES = 50_000
const usedSignatures = new Map<string, number>()

const ephemeralFallbackSecret = randomBytes(32).toString("hex")

function getPowSecret(): string {
  return process.env.BETTER_AUTH_SECRET?.trim() || ephemeralFallbackSecret
}

export function getPowDifficulty(): number {
  const raw = process.env.POW_DIFFICULTY?.trim()
  if (raw !== undefined && raw !== "") {
    const parsed = Number.parseInt(raw, 10)
    if (!Number.isFinite(parsed)) return DEFAULT_POW_DIFFICULTY
    return Math.max(0, Math.min(MAX_POW_DIFFICULTY, parsed))
  }
  if (process.env.NODE_ENV === "test") return 0
  return DEFAULT_POW_DIFFICULTY
}

export function isPowEnabled(): boolean {
  return getPowDifficulty() > 0
}

function signChallenge(salt: string, expiresAt: number, difficulty: number): string {
  const payload = powChallengePayload(salt, expiresAt, difficulty)
  return createHmac("sha256", getPowSecret()).update(payload).digest("hex")
}

export function createPowChallenge(options?: {
  difficulty?: number
  now?: number
  ttlMs?: number
}): PowChallenge {
  const difficulty = options?.difficulty ?? getPowDifficulty()
  const now = options?.now ?? Date.now()
  const ttlMs = options?.ttlMs ?? POW_TTL_MS
  const salt = randomBytes(16).toString("hex")
  const expiresAt = now + ttlMs
  const signature = signChallenge(salt, expiresAt, difficulty)
  return { salt, expiresAt, difficulty, signature }
}

function pruneReplayCache(now: number): void {
  for (const [sig, exp] of usedSignatures) {
    if (exp <= now) usedSignatures.delete(sig)
  }
  while (usedSignatures.size >= MAX_REPLAY_ENTRIES) {
    const oldest = usedSignatures.keys().next().value
    if (oldest === undefined) break
    usedSignatures.delete(oldest)
  }
}

export function resetPowReplayCache(): void {
  usedSignatures.clear()
}

export type PowVerifyResult =
  | { ok: true }
  | { ok: false; reason: "expired" | "invalid_difficulty" | "invalid_signature" | "invalid_proof" | "replay" }

export function verifyPowSolution(
  solution: PowSolution,
  options?: { now?: number; requiredDifficulty?: number },
): PowVerifyResult {
  const now = options?.now ?? Date.now()
  const requiredDifficulty = options?.requiredDifficulty ?? getPowDifficulty()

  if (solution.difficulty < requiredDifficulty || solution.difficulty > MAX_POW_DIFFICULTY) {
    return { ok: false, reason: "invalid_difficulty" }
  }

  if (now > solution.expiresAt || solution.expiresAt - now > POW_TTL_MS + 5_000) {
    return { ok: false, reason: "expired" }
  }

  const expectedSig = signChallenge(solution.salt, solution.expiresAt, solution.difficulty)
  const expectedBuf = Buffer.from(expectedSig, "hex")
  const actualBuf = Buffer.from(solution.signature, "hex")
  if (expectedBuf.length !== actualBuf.length || !timingSafeEqual(expectedBuf, actualBuf)) {
    return { ok: false, reason: "invalid_signature" }
  }

  const candidate = powCandidate(
    solution.salt,
    solution.expiresAt,
    solution.difficulty,
    solution.nonce,
  )
  const digest = createHash("sha256").update(candidate).digest()
  if (!hasLeadingZeroBits(digest, solution.difficulty)) {
    return { ok: false, reason: "invalid_proof" }
  }

  pruneReplayCache(now)
  if (usedSignatures.has(solution.signature)) {
    return { ok: false, reason: "replay" }
  }
  usedSignatures.set(solution.signature, solution.expiresAt)

  return { ok: true }
}
