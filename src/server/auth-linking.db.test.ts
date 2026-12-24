import { handleOAuthUserInfo } from "better-auth/oauth2"
import type { GenericEndpointContext } from "better-auth"
import { and, eq, inArray } from "drizzle-orm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { auth } from "@/auth"
import { db, sqlClient } from "@/db/client"
import { account, session as sessionTable, user } from "@/db/schema"

const USER_LINK = "auth-linking-test-user-1"
const USER_NO_IMAGE = "auth-linking-test-user-2"
const USERS = [USER_LINK, USER_NO_IMAGE]

async function cleanup() {
  await db.delete(sessionTable).where(inArray(sessionTable.userId, USERS))
  await db.delete(account).where(inArray(account.userId, USERS))
  await db.delete(user).where(inArray(user.id, USERS))
}

async function seedCredentialUser(params: {
  id: string
  name: string
  email: string
  image: string | null
}) {
  const now = new Date()
  await db.insert(user).values({
    id: params.id,
    name: params.name,
    email: params.email,
    emailVerified: false,
    image: params.image,
    role: "member",
    createdAt: now,
    updatedAt: now,
  })
  await db.insert(account).values({
    id: `${params.id}-credential`,
    accountId: params.id,
    providerId: "credential",
    userId: params.id,
    password: "hashed-password-placeholder",
    createdAt: now,
    updatedAt: now,
  })
}

async function buildOAuthContext(): Promise<GenericEndpointContext> {
  const context = await auth.$context
  return {
    context,
    request: undefined,
    headers: new Headers(),
    path: "/callback/:id",
  } as unknown as GenericEndpointContext
}

beforeAll(async () => {
  await cleanup()
})

afterAll(async () => {
  let cleanupError: unknown
  try {
    await cleanup()
  } catch (error) {
    cleanupError = error
  } finally {
    await sqlClient.end()
  }
  if (cleanupError !== undefined) {
    throw new Error("afterAll: falló la limpieza en auth-linking.db.test.ts", {
      cause: cleanupError,
    })
  }
})

describe("vinculación automática de Google OAuth (updateUserInfoOnLink)", () => {
  it("actualiza name, image y emailVerified al vincular Google y no los pisa en logins posteriores", async () => {
    const email = "auth-link-1@test.local"
    const googleAccountId = "google-sub-auth-link-1"
    const googleAvatar = "https://lh3.googleusercontent.com/a/avatar-1"

    await seedCredentialUser({
      id: USER_LINK,
      name: "Nombre Local",
      email,
      image: null,
    })

    const ctx = await buildOAuthContext()

    const linkResult = await handleOAuthUserInfo(ctx, {
      userInfo: {
        id: googleAccountId,
        email,
        emailVerified: true,
        name: "Francisco Pérez",
        image: googleAvatar,
      },
      account: {
        providerId: "google",
        accountId: googleAccountId,
      },
      callbackURL: "/dashboard",
      source: {
        method: "oauth",
        oauth: { providerId: "google" },
      },
    })

    expect(linkResult.error).toBeNull()
    expect(linkResult.isRegister).toBe(false)
    expect(linkResult.data?.user.id).toBe(USER_LINK)
    expect(linkResult.data?.user.name).toBe("Francisco Pérez")
    expect(linkResult.data?.user.image).toBe(googleAvatar)

    const [afterLink] = await db.select().from(user).where(eq(user.id, USER_LINK))
    expect(afterLink).toMatchObject({
      id: USER_LINK,
      email,
      emailVerified: true,
      name: "Francisco Pérez",
      image: googleAvatar,
      role: "member",
    })

    const linkedAccounts = await db
      .select()
      .from(account)
      .where(and(eq(account.userId, USER_LINK), eq(account.providerId, "google")))
    expect(linkedAccounts).toHaveLength(1)
    expect(linkedAccounts[0]?.accountId).toBe(googleAccountId)

    // Un login posterior con Google no debe sobrescribir cambios locales de perfil.
    await db
      .update(user)
      .set({ name: "Nombre Editado Local" })
      .where(eq(user.id, USER_LINK))

    const secondSignIn = await handleOAuthUserInfo(ctx, {
      userInfo: {
        id: googleAccountId,
        email,
        emailVerified: true,
        name: "Otro Nombre Google",
        image: "https://lh3.googleusercontent.com/a/avatar-2",
      },
      account: {
        providerId: "google",
        accountId: googleAccountId,
      },
      callbackURL: "/dashboard",
      source: {
        method: "oauth",
        oauth: { providerId: "google" },
      },
    })

    expect(secondSignIn.error).toBeNull()
    expect(secondSignIn.isRegister).toBe(false)

    const [afterSecondSignIn] = await db.select().from(user).where(eq(user.id, USER_LINK))
    expect(afterSecondSignIn?.name).toBe("Nombre Editado Local")
    expect(afterSecondSignIn?.image).toBe(googleAvatar)
  })

  it("conserva la imagen existente si el proveedor no envía image al vincular", async () => {
    const email = "auth-link-2@test.local"
    const googleAccountId = "google-sub-auth-link-2"
    const existingAvatar = "https://cdn.example.com/existing-avatar.png"

    await seedCredentialUser({
      id: USER_NO_IMAGE,
      name: "Solo Nombre",
      email,
      image: existingAvatar,
    })

    const ctx = await buildOAuthContext()

    const linkResult = await handleOAuthUserInfo(ctx, {
      userInfo: {
        id: googleAccountId,
        email,
        emailVerified: true,
        name: "Nombre Completo Google",
        image: undefined,
      },
      account: {
        providerId: "google",
        accountId: googleAccountId,
      },
      callbackURL: "/dashboard",
      source: {
        method: "oauth",
        oauth: { providerId: "google" },
      },
    })

    expect(linkResult.error).toBeNull()
    expect(linkResult.isRegister).toBe(false)

    const [afterLink] = await db.select().from(user).where(eq(user.id, USER_NO_IMAGE))
    expect(afterLink?.name).toBe("Nombre Completo Google")
    expect(afterLink?.image).toBe(existingAvatar)
    expect(afterLink?.emailVerified).toBe(true)
  })
})
