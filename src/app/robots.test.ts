import { describe, expect, it } from "vitest"

import robots from "@/app/robots"

describe("robots.ts", () => {
  it("bloquea la indexación de todo el sitio para todos los user-agents", () => {
    expect(robots()).toEqual({
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    })
  })
})
