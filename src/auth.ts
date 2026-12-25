import "server-only"

import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"

import { db } from "@/db/client"
import * as schema from "@/db/schema"
import {
  ACCESS_DISABLED_MESSAGE,
  INVITE_COOKIE,
  INVITE_INVALID_MESSAGE,
  SIGNUP_CLOSED_MESSAGE,
} from "@/lib/invitations"
import {
  claimInvitation,
  claimInvitationByEmail,
  hasAnyUser,
  isUserDisabled,
  recordInvitationUser,
} from "@/server/access"
import { CLIENT_IP_HEADERS } from "@/server/client-ip"
import { SESSION_COOKIE_CACHE_MAX_AGE_SEC } from "@/server/disabled-users"
import {
  consumePendingInviteClaim,
  trackPendingInviteClaim,
} from "@/server/invite-claim-context"

const trustedOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)

function getGoogleOAuthConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
  if (!clientId || !clientSecret) return null
  return { clientId, clientSecret }
}

export function isGoogleOAuthEnabled(): boolean {
  return getGoogleOAuthConfig() !== null
}

const googleOAuth = getGoogleOAuthConfig()

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  ...(trustedOrigins.length > 0 ? { trustedOrigins } : {}),
  emailAndPassword: {
    enabled: true,
  },
  ...(googleOAuth
    ? {
        socialProviders: {
          google: {
            clientId: googleOAuth.clientId,
            clientSecret: googleOAuth.clientSecret,
            prompt: "select_account",
          },
        },
      }
    : {}),
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
      // Instalación privada con registro cerrado por invitación; los usuarios
      // creados con email/contraseña tienen emailVerified = false.
      requireLocalEmailVerified: false,
      // Al vincular Google a una cuenta existente, copia nombre y foto de
      // perfil sin pisar el correo ni sobrescribir cambios en logins futuros.
      updateUserInfoOnLink: true,
    },
  },
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 10 },
      "/sign-in/social": { window: 60, max: 20 },
    },
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: [...CLIENT_IP_HEADERS],
    },
  },
  session: {
    /*
     * La sesión (con el usuario) viaja firmada en una cookie y se relee de la
     * base recién cuando vence: sin esto, cada request —layout, página y cada
     * Server Action— consultaba `session` + `user`. Al deshabilitar a alguien,
     * `src/server/disabled-users.ts` invalida de inmediato la sesión en
     * memoria sin esperar a que venza el cache, y `requireAdmin` igual lee el
     * rol de la base.
     */
    cookieCache: { enabled: true, maxAge: SESSION_COOKIE_CACHE_MAX_AGE_SEC },
  },
  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "member", input: false },
      disabledAt: { type: "date", required: false, input: false },
    },
  },
  // Deja que `auth.api` escriba cookies desde Server Actions (por ejemplo,
  // refrescar la cookie de sesión de arriba). Tiene que ir último.
  plugins: [nextCookies()],
  databaseHooks: {
    user: {
      create: {
        before: async (newUser, ctx) => {
          if (!(await hasAnyUser())) {
            return { data: { ...newUser, role: "admin" } }
          }

          const token = ctx?.getCookie(INVITE_COOKIE)
          if (token) {
            const claim = await claimInvitation(token, newUser.email)
            if (!claim) {
              throw new APIError("FORBIDDEN", { code: "INVITE_INVALID", message: INVITE_INVALID_MESSAGE })
            }
            trackPendingInviteClaim(claim.id, claim.claimedAt)
            return { data: { ...newUser, role: "member" } }
          }

          const isVerifiedOAuthCallback =
            Boolean(newUser.emailVerified) && ctx?.path === "/callback/:id"
          if (isVerifiedOAuthCallback) {
            const claim = await claimInvitationByEmail(newUser.email)
            if (claim) {
              trackPendingInviteClaim(claim.id, claim.claimedAt)
              return { data: { ...newUser, role: "member" } }
            }
          }

          throw new APIError("FORBIDDEN", { code: "SIGNUP_CLOSED", message: SIGNUP_CLOSED_MESSAGE })
        },
        after: async (createdUser, ctx) => {
          const pending = consumePendingInviteClaim()
          if (pending) {
            await recordInvitationUser(pending.invitationId, createdUser.id)
          }
          if (ctx?.getCookie(INVITE_COOKIE)) {
            ctx.setCookie(INVITE_COOKIE, "", {
              httpOnly: true,
              sameSite: "lax",
              secure: (process.env.BETTER_AUTH_URL ?? "").startsWith("https://"),
              path: "/",
              maxAge: 0,
            })
          }
        },
      },
    },
    session: {
      create: {
        before: async (newSession) => {
          if (await isUserDisabled(newSession.userId)) {
            throw new APIError("FORBIDDEN", { code: "ACCESS_DISABLED", message: ACCESS_DISABLED_MESSAGE })
          }
        },
      },
    },
  },
})
