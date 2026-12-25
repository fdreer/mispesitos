import { NextResponse, type NextRequest } from "next/server"

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const

const SCANNER_PATH_PATTERNS: readonly RegExp[] = [
  /(?:^|\/)\.env(?:$|\.|\/)/i,
  /(?:^|\/)\.git(?:$|\/)/i,
  /(?:^|\/)\.svn(?:$|\/)/i,
  /(?:^|\/)\.hg(?:$|\/)/i,
  /(?:^|\/)\.htaccess$/i,
  /(?:^|\/)\.htpasswd$/i,
  /(?:^|\/)\.ds_store$/i,
  /^\/wp-(?:admin|login|content|includes|json)(?:$|\/|\.)/i,
  /^\/wordpress(?:$|\/)/i,
  /^\/xmlrpc\.php$/i,
  /\.php(?:$|\/)/i,
  /^\/(?:phpmyadmin|pma|myadmin|adminer)(?:$|\/)/i,
  /^\/cgi-bin(?:$|\/)/i,
  /^\/boaform(?:$|\/)/i,
  /^\/actuator(?:$|\/)/i,
  /^\/vendor\/phpunit(?:$|\/)/i,
]

const AI_BOT_UA_PATTERN =
  /\b(?:GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-Web|anthropic-ai|Bytespider|CCBot|PerplexityBot|Perplexity-User|Google-Extended|meta-externalagent|meta-externalfetcher|Amazonbot|Applebot-Extended|cohere-ai|Diffbot|Scrapy|FacebookBot|Omgilibot|Omgili|YouBot|AI2Bot)\b/i

const PRIVATE_ROUTE_PREFIXES = [
  "/dashboard",
  "/movimientos",
  "/tarjetas",
  "/categorias",
  "/cambios",
  "/informes",
  "/ajustes",
  "/onboarding",
  "/ingresos",
  "/egresos",
] as const

const SESSION_COOKIE_NAMES = [
  "better-auth.session_token",
  "__Secure-better-auth.session_token",
] as const

function isBotExemptPath(pathname: string): boolean {
  return (
    pathname === "/api/mcp" ||
    pathname.startsWith("/api/mcp/") ||
    pathname === "/api/health" ||
    pathname.startsWith("/api/health/")
  )
}

function isScannerPath(pathname: string): boolean {
  return SCANNER_PATH_PATTERNS.some((pattern) => pattern.test(pathname))
}

function isPrivateRoute(pathname: string): boolean {
  return PRIVATE_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

function hasSessionCookie(request: NextRequest): boolean {
  return SESSION_COOKIE_NAMES.some((name) => Boolean(request.cookies.get(name)?.value))
}

export function proxy(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl

  if (isScannerPath(pathname)) {
    return new NextResponse(null, { status: 404, headers: NO_STORE_HEADERS })
  }

  if (!isBotExemptPath(pathname)) {
    const userAgent = request.headers.get("user-agent") ?? ""
    if (userAgent && AI_BOT_UA_PATTERN.test(userAgent)) {
      return new NextResponse("Forbidden", { status: 403, headers: NO_STORE_HEADERS })
    }
  }

  if (isPrivateRoute(pathname) && !hasSessionCookie(request)) {
    const response = NextResponse.redirect(new URL("/login", request.url))
    response.headers.set("Cache-Control", "no-store")
    return response
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.|apple-icon\\.png|manifest\\.webmanifest|robots\\.txt|sounds/).*)",
  ],
}
