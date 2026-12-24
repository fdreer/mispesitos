import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

import { getPrivacyPageConfig, isPrivacyPageEnabled } from "@/server/privacy"

describe("privacy page config", () => {
  it("habilita /privacidad solo cuando Google OAuth y el contacto están configurados", () => {
    const env = {
      GOOGLE_CLIENT_ID: " client-id ",
      GOOGLE_CLIENT_SECRET: " client-secret ",
      PRIVACY_CONTACT_EMAIL: " privacidad@ejemplo.com ",
    }

    expect(getPrivacyPageConfig(env)).toEqual({ contactEmail: "privacidad@ejemplo.com" })
    expect(isPrivacyPageEnabled(env)).toBe(true)
  })

  it("deshabilita /privacidad si falta Google OAuth o viene en blanco", () => {
    expect(
      getPrivacyPageConfig({
        GOOGLE_CLIENT_ID: "",
        GOOGLE_CLIENT_SECRET: "secret",
        PRIVACY_CONTACT_EMAIL: "privacidad@ejemplo.com",
      })
    ).toBeNull()

    expect(
      isPrivacyPageEnabled({
        GOOGLE_CLIENT_ID: "id",
        GOOGLE_CLIENT_SECRET: "   ",
        PRIVACY_CONTACT_EMAIL: "privacidad@ejemplo.com",
      })
    ).toBe(false)
  })

  it("deshabilita /privacidad si falta el correo de contacto", () => {
    expect(
      getPrivacyPageConfig({
        GOOGLE_CLIENT_ID: "id",
        GOOGLE_CLIENT_SECRET: "secret",
      })
    ).toBeNull()

    expect(
      isPrivacyPageEnabled({
        GOOGLE_CLIENT_ID: "id",
        GOOGLE_CLIENT_SECRET: "secret",
        PRIVACY_CONTACT_EMAIL: "   ",
      })
    ).toBe(false)
  })
})
