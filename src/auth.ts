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
  hasAnyUser,
  isUserDisabled,
  recordInvitationUser,
} from "@/server/access"
import { SESSION_COOKIE_CACHE_MAX_AGE_SEC } from "@/server/disabled-users"
import {
  clearPendingInviteClaim,
  trackPendingInviteClaim,
} from "@/server/invite-claim-context"

const trustedOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean)

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  ...(trustedOrigins.length > 0 ? { trustedOrigins } : {}),
  emailAndPassword: {
    enabled: true,
  },
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 10 },
      "/sign-up/email": { window: 60, max: 10 },
    },
  },
  advanced: {
    ipAddress: {
      ipAddressHeaders: ["x-forwarded-for", "x-real-ip"],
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
          if (!token) {
            throw new APIError("FORBIDDEN", { code: "SIGNUP_CLOSED", message: SIGNUP_CLOSED_MESSAGE })
          }
          const claimedAt = await claimInvitation(token, newUser.email)
          if (!claimedAt) {
            throw new APIError("FORBIDDEN", { code: "INVITE_INVALID", message: INVITE_INVALID_MESSAGE })
          }
          trackPendingInviteClaim(token, claimedAt)
          return { data: { ...newUser, role: "member" } }
        },
        after: async (createdUser, ctx) => {
          const token = ctx?.getCookie(INVITE_COOKIE)
          if (!token) return
          await recordInvitationUser(token, createdUser.id)
          clearPendingInviteClaim()
          ctx?.setCookie(INVITE_COOKIE, "", {
            httpOnly: true,
            sameSite: "lax",
            secure: (process.env.BETTER_AUTH_URL ?? "").startsWith("https://"),
            path: "/",
            maxAge: 0,
          })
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
