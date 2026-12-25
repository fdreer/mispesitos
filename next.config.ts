import type { NextConfig } from "next";

const devOrigins = (process.env.ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://lh3.googleusercontent.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const authenticatedRoutes = [
  "/dashboard",
  "/dashboard/:path*",
  "/movimientos",
  "/movimientos/:path*",
  "/tarjetas",
  "/tarjetas/:path*",
  "/categorias",
  "/categorias/:path*",
  "/cambios",
  "/cambios/:path*",
  "/informes",
  "/informes/:path*",
  "/ajustes",
  "/ajustes/:path*",
  "/onboarding",
  "/onboarding/:path*",
  "/ingresos",
  "/ingresos/:path*",
  "/egresos",
  "/egresos/:path*",
];

const nextConfig: NextConfig = {
  reactCompiler: true,
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  ...(devOrigins.length > 0 ? { allowedDevOrigins: devOrigins } : {}),
  experimental: {
    optimizePackageImports: ["@base-ui/react"],
    staleTimes: {
      dynamic: 30,
    },
  },
  typescript: {
    ignoreBuildErrors: process.env.SKIP_TYPECHECK === "1",
  },
  async headers() {
    return [
      {
        source: "/sounds/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      ...authenticatedRoutes.map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      })),
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, noai, noimageai" },
          { key: "Content-Security-Policy", value: csp },
        ],
      },
    ];
  },
};

export default nextConfig;
