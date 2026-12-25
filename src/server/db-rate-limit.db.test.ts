import { describe, expect, it, beforeAll, afterAll } from "vitest"
import { like, sql } from "drizzle-orm"

import { db, sqlClient } from "@/db/client"
import { rateLimit } from "@/db/schema"
import { consumeDbRateLimit, resetDbRateLimitPruneTimer } from "@/server/db-rate-limit"

const KEY_PREFIX = "test:db-rl:"

describe("consumeDbRateLimit (Postgres)", () => {
  beforeAll(async () => {
    await db.delete(rateLimit).where(like(rateLimit.key, `${KEY_PREFIX}%`))
    resetDbRateLimitPruneTimer()
  })

  afterAll(async () => {
    try {
      await db.delete(rateLimit).where(like(rateLimit.key, `${KEY_PREFIX}%`))
    } finally {
      await sqlClient.end()
    }
  })

  it("corre bajo el rol app_user sin BYPASSRLS", async () => {
    const rows = await db.execute(
      sql`SELECT current_user::text AS rol, rolbypassrls, rolsuper FROM pg_roles WHERE rolname = current_user`,
    )
    const [fila] = [...rows] as { rol: string; rolbypassrls: boolean; rolsuper: boolean }[]
    expect(fila.rolbypassrls).toBe(false)
    expect(fila.rolsuper).toBe(false)
  })

  it("aplica ventana fija y resetea al vencer", async () => {
    const key = `${KEY_PREFIX}fixed-window`
    const t0 = Date.now()

    expect(await consumeDbRateLimit({ key, max: 2, windowMs: 10_000, now: t0 })).toEqual({
      ok: true,
    })
    expect(await consumeDbRateLimit({ key, max: 2, windowMs: 10_000, now: t0 + 1000 })).toEqual({
      ok: true,
    })
    const blocked = await consumeDbRateLimit({ key, max: 2, windowMs: 10_000, now: t0 + 2000 })
    expect(blocked.ok).toBe(false)
    if (!blocked.ok) {
      expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(7)
      expect(blocked.retryAfterSec).toBeLessThanOrEqual(8)
    }

    // Al vencer la ventana, vuelve a permitir.
    expect(await consumeDbRateLimit({ key, max: 2, windowMs: 10_000, now: t0 + 10_000 })).toEqual({
      ok: true,
    })
  })

  it("maneja requests concurrentes de forma atómica", async () => {
    const key = `${KEY_PREFIX}concurrent`
    const now = Date.now()
    const max = 5
    const total = 15

    const results = await Promise.all(
      Array.from({ length: total }, () =>
        consumeDbRateLimit({ key, max, windowMs: 60_000, now }),
      ),
    )

    const allowed = results.filter((r) => r.ok).length
    const denied = results.filter((r) => !r.ok).length
    expect(allowed).toBe(max)
    expect(denied).toBe(total - max)
  })
})
