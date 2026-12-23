import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { initSecrets, validateAppUserPassword } from "../../scripts/init-secrets.mjs"

describe("init-secrets.mjs (SEC-10)", () => {
  const dirs: string[] = []

  afterEach(() => {
    for (const dir of dirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("rechaza contraseñas APP_USER_PASSWORD cortas o con caracteres fuera de alfabeto", () => {
    expect(() => validateAppUserPassword("corta")).toThrow()
    expect(() => validateAppUserPassword("abcd1234abcd1234@invalid")).toThrow()
    expect(() => validateAppUserPassword("abcd1234abcd1234/invalid")).toThrow()
    expect(() => validateAppUserPassword("abcd1234abcd1234?invalid")).toThrow()
    expect(() => validateAppUserPassword("abcd1234abcd1234#invalid")).toThrow()
    expect(() => validateAppUserPassword("abcd1234_ABCD-5678")).not.toThrow()
  })

  it("genera los secretos con formato válido y sin depender de chown en tests", () => {
    const dir = mkdtempSync(join(tmpdir(), "mispesitos-secrets-"))
    dirs.push(dir)

    initSecrets({
      dir,
      env: { NODE_ENV: "test" },
      applyOwnership: false,
      log: () => {},
    })

    const pgPass = readFileSync(join(dir, "postgres-password"), "utf8")
    const appPass = readFileSync(join(dir, "app-user-password"), "utf8")
    expect(pgPass).toMatch(/^[a-f0-9]{48}$/)
    expect(appPass).toMatch(/^[a-f0-9]{48}$/)

    if (process.platform !== "win32") {
      expect(statSync(join(dir, "app-user-password")).mode & 0o777).toBe(0o440)
    }
  })

  it("falla antes de escribir app-user-password si la variable tiene caracteres inválidos", () => {
    const dir = mkdtempSync(join(tmpdir(), "mispesitos-secrets-bad-"))
    dirs.push(dir)

    expect(() =>
      initSecrets({
        dir,
        env: { NODE_ENV: "test", APP_USER_PASSWORD: "password@con#caracteres/invalidos" },
        applyOwnership: false,
        log: () => {},
      }),
    ).toThrow(/APP_USER_PASSWORD/)
  })
})
