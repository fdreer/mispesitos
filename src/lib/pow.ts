export const POW_HEADER = "x-pow-solution"
export const POW_HONEYPOT_FIELDS = ["website", "url"] as const
export const DEFAULT_POW_DIFFICULTY = 16
export const POW_TTL_MS = 2 * 60_000
export const MAX_POW_DIFFICULTY = 28

export type PowChallenge = {
  salt: string
  expiresAt: number
  difficulty: number
  signature: string
}

export type PowSolution = PowChallenge & {
  nonce: number
}

export type PowChallengeResponse =
  | { enabled: false }
  | ({ enabled: true } & PowChallenge)

export function powChallengePayload(
  salt: string,
  expiresAt: number,
  difficulty: number,
): string {
  return `${salt}:${expiresAt}:${difficulty}`
}

export function powCandidate(
  salt: string,
  expiresAt: number,
  difficulty: number,
  nonce: number,
): string {
  return `${salt}:${expiresAt}:${difficulty}:${nonce}`
}

export function hasLeadingZeroBits(bytes: Uint8Array, difficulty: number): boolean {
  if (difficulty <= 0) return true
  const fullBytes = Math.floor(difficulty / 8)
  const remainingBits = difficulty % 8

  if (fullBytes > bytes.length) return false

  for (let i = 0; i < fullBytes; i++) {
    if (bytes[i] !== 0) return false
  }

  if (remainingBits === 0) return true
  const mask = 0xff << (8 - remainingBits)
  return (bytes[fullBytes] & mask) === 0
}

const textEncoder = new TextEncoder()

export async function solvePowChallenge(
  challenge: PowChallenge,
  options?: { signal?: AbortSignal; maxIterations?: number; yieldEvery?: number },
): Promise<PowSolution> {
  const signal = options?.signal
  const maxIterations = options?.maxIterations ?? 20_000_000
  const yieldEvery = options?.yieldEvery ?? 256
  const subtle = globalThis.crypto?.subtle
  if (!subtle) {
    throw new Error("Web Crypto API no está disponible en este entorno.")
  }

  for (let nonce = 0; nonce < maxIterations; nonce++) {
    if (signal?.aborted) {
      throw new DOMException("PoW aborted", "AbortError")
    }
    if (nonce > 0 && nonce % yieldEvery === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
    }
    const candidate = powCandidate(
      challenge.salt,
      challenge.expiresAt,
      challenge.difficulty,
      nonce,
    )
    const digest = await subtle.digest("SHA-256", textEncoder.encode(candidate))
    if (hasLeadingZeroBits(new Uint8Array(digest), challenge.difficulty)) {
      return { ...challenge, nonce }
    }
  }

  throw new Error("No se pudo resolver el desafío de seguridad.")
}

function toBase64Url(str: string): string {
  const bytes = textEncoder.encode(str)
  let binary = ""
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")
}

function fromBase64Url(input: string): string | null {
  try {
    const padded = input.replaceAll("-", "+").replaceAll("_", "/")
    const padLen = (4 - (padded.length % 4)) % 4
    const binary = atob(padded + "=".repeat(padLen))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i)
    }
    return new TextDecoder().decode(bytes)
  } catch {
    return null
  }
}

export function encodePowSolution(solution: PowSolution): string {
  return toBase64Url(JSON.stringify(solution))
}

export function parsePowSolutionHeader(raw: string | null): PowSolution | null {
  if (!raw || raw.length > 1024) return null
  const decoded = fromBase64Url(raw.trim())
  if (!decoded) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(decoded)
  } catch {
    return null
  }

  if (!parsed || typeof parsed !== "object") return null
  const obj = parsed as Record<string, unknown>

  const { salt, expiresAt, difficulty, signature, nonce } = obj
  if (typeof salt !== "string" || salt.length < 8 || salt.length > 128) return null
  if (typeof expiresAt !== "number" || !Number.isSafeInteger(expiresAt)) return null
  if (
    typeof difficulty !== "number" ||
    !Number.isInteger(difficulty) ||
    difficulty < 0 ||
    difficulty > MAX_POW_DIFFICULTY
  ) {
    return null
  }
  if (typeof signature !== "string" || !/^[0-9a-f]{64}$/i.test(signature)) return null
  if (typeof nonce !== "number" || !Number.isSafeInteger(nonce) || nonce < 0) return null

  return { salt, expiresAt, difficulty, signature: signature.toLowerCase(), nonce }
}
