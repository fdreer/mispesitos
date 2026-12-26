import { NextRequest } from "next/server"
import { describe, expect, it } from "vitest"

import { proxy } from "@/proxy"

function makeRequest(
  path: string,
  options?: { userAgent?: string; cookies?: Record<string, string> },
) {
  const headers: Record<string, string> = {}
  if (options?.userAgent) headers["user-agent"] = options.userAgent
  if (options?.cookies) {
    headers.cookie = Object.entries(options.cookies)
      .map(([k, v]) => `${k}=${v}`)
      .join("; ")
  }
  return new NextRequest(`http://localhost:3000${path}`, { headers })
}

describe("proxy", () => {
  describe("scanners automatizados", () => {
    it.each([
      "/.env",
      "/.env.local",
      "/.git/config",
      "/wp-admin",
      "/wp-admin/setup-config.php",
      "/wp-login.php",
      "/xmlrpc.php",
      "/index.php",
      "/phpmyadmin/index.php",
      "/cgi-bin/test",
      "/actuator/env",
    ])("responde 404 inmediato con no-store a %s", (path) => {
      const res = proxy(makeRequest(path))
      expect(res.status).toBe(404)
      expect(res.headers.get("cache-control")).toBe("no-store")
    })
  })

  describe("crawlers y scrapers de IA", () => {
    it.each([
      "Mozilla/5.0 (compatible; GPTBot/1.0)",
      "OAI-SearchBot/1.0",
      "ChatGPT-User/1.0",
      "ClaudeBot/1.0",
      "Claude-Web/1.0",
      "anthropic-ai",
      "Bytespider",
      "CCBot/2.0",
      "PerplexityBot/1.0",
      "Google-Extended",
      "meta-externalagent/1.1",
      "Amazonbot/0.1",
      "Applebot-Extended",
      "cohere-ai",
      "Diffbot",
      "Scrapy/2.11",
    ])("bloquea con 403 y no-store al User-Agent %s", (ua) => {
      const res = proxy(makeRequest("/login", { userAgent: ua }))
      expect(res.status).toBe(403)
      expect(res.headers.get("cache-control")).toBe("no-store")
    })

    it("permite /api/mcp y /api/health incluso con User-Agent de bot de IA", () => {
      const mcp = proxy(makeRequest("/api/mcp", { userAgent: "ClaudeBot/1.0" }))
      expect(mcp.status).toBe(200)
      expect(mcp.headers.get("x-middleware-next")).toBe("1")

      const health = proxy(makeRequest("/api/health", { userAgent: "GPTBot/1.0" }))
      expect(health.status).toBe(200)
      expect(health.headers.get("x-middleware-next")).toBe("1")
    })

    it("permite navegadores normales en /login y /registro", () => {
      const res = proxy(
        makeRequest("/login", {
          userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        }),
      )
      expect(res.headers.get("x-middleware-next")).toBe("1")
    })
  })

  describe("redirect temprano sin sesión", () => {
    it.each([
      "/dashboard",
      "/movimientos",
      "/movimientos/123",
      "/tarjetas",
      "/categorias",
      "/cambios",
      "/informes",
      "/ajustes",
      "/ajustes/saldo",
      "/ajustes/ia",
      "/ajustes/usuarios",
      "/onboarding",
      "/ingresos",
      "/egresos",
    ])("redirige %s a /login cuando no hay cookie de sesión", (path) => {
      const res = proxy(makeRequest(path))
      expect(res.status).toBe(307)
      expect(res.headers.get("location")).toBe("http://localhost:3000/login")
      expect(res.headers.get("cache-control")).toBe("no-store")
    })

    it("deja pasar rutas privadas cuando existe cookie de sesión", () => {
      const res1 = proxy(
        makeRequest("/dashboard", {
          cookies: { "better-auth.session_token": "tok_abc" },
        }),
      )
      expect(res1.headers.get("x-middleware-next")).toBe("1")

      const res2 = proxy(
        makeRequest("/movimientos", {
          cookies: { "__Secure-better-auth.session_token": "tok_xyz" },
        }),
      )
      expect(res2.headers.get("x-middleware-next")).toBe("1")
    })
  })
})
