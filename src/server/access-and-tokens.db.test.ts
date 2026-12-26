import { randomUUID } from "node:crypto"

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import { eq, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"

import { db, sqlClient } from "@/db/client"
import { apiToken, invitation, session as sessionTable, user } from "@/db/schema"
import { API_TOKENS_PER_USER_MAX } from "@/lib/api-tokens"
import { hashInviteToken } from "@/lib/invitations"
import {
  claimInvitation,
  claimInvitationByEmail,
  findUsableInvitation,
  isUserDisabled,
  recordInvitationUser,
  releaseInvitationClaim,
} from "@/server/access"
import { createInvitation, revokeInvitation, setUserAccess } from "@/server/actions/access"
import { createApiToken, revokeApiToken } from "@/server/actions/api-tokens"
import { listApiTokens, resolveApiToken } from "@/server/api-tokens"
import { clearUserDisabled } from "@/server/disabled-users"

const sesion = vi.hoisted(() => ({ userId: "" }))

vi.mock("@/server/session", () => ({
  requireUser: async () => ({ id: sesion.userId }),
  requireAdmin: async () => ({ id: sesion.userId }),
}))

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

const ADMIN_1 = "access-test-admin-1"
const MEMBER_1 = "access-test-member-1"
const MEMBER_2 = "access-test-member-2"
const USUARIOS = [ADMIN_1, MEMBER_1, MEMBER_2]

function comoUsuario(id: string) {
  sesion.userId = id
}

function formulario(campos: Record<string, string | undefined>): FormData {
  const datos = new FormData()
  for (const [clave, valor] of Object.entries(campos)) {
    if (valor !== undefined) datos.append(clave, valor)
  }
  return datos
}

async function sembrarUsuario(id: string, role: "admin" | "member") {
  await db.insert(user).values({
    id,
    name: id,
    email: `${id}@test.local`,
    emailVerified: false,
    role,
    createdAt: new Date(),
    updatedAt: new Date(),
  })
}

async function limpiar() {
  for (const id of USUARIOS) clearUserDisabled(id)
  await db.delete(invitation).where(inArray(invitation.createdBy, USUARIOS))
  await db.delete(apiToken).where(inArray(apiToken.userId, USUARIOS))
  await db.delete(sessionTable).where(inArray(sessionTable.userId, USUARIOS))
  await db.delete(user).where(inArray(user.id, USUARIOS))
}

beforeAll(async () => {
  await limpiar()
  // La tabla `user` tiene un índice único `user_single_admin` (un solo admin en la base).
  // Como `requireAdmin` está mockeado para los tests, sembramos todos como `member`.
  await sembrarUsuario(ADMIN_1, "member")
  await sembrarUsuario(MEMBER_1, "member")
  await sembrarUsuario(MEMBER_2, "member")
})

beforeEach(() => {
  vi.mocked(revalidatePath).mockClear()
})

afterAll(async () => {
  let fallaDeLimpieza: unknown
  try {
    await limpiar()
  } catch (error) {
    fallaDeLimpieza = error
  } finally {
    await sqlClient.end()
  }
  if (fallaDeLimpieza !== undefined) {
    throw new Error("afterAll: falló la limpieza en access-and-tokens.db.test.ts", {
      cause: fallaDeLimpieza,
    })
  }
})

// ---------------------------------------------------------------------------
// Invitaciones: creación, revocación, reclamo y reversión (rollback)
// ---------------------------------------------------------------------------

describe("invitaciones (access actions + claim/release)", () => {
  it("crea una invitación con email normalizado, guarda sólo el hash y permite revocarla", async () => {
    comoUsuario(ADMIN_1)

    const res = await createInvitation(null, formulario({ email: "  Invitado@Example.COM " }))
    expect(res.ok).toBe(true)
    if (!res.ok || !("link" in res)) throw new Error("se esperaba link de invitación")

    const token = res.link.split("/invitacion/")[1]
    expect(token).toBeTruthy()
    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith("/ajustes/usuarios")

    const encontrada = await findUsableInvitation(token)
    expect(encontrada).not.toBeNull()
    expect(encontrada?.email).toBe("invitado@example.com")

    // En la base se guarda el hash, nunca el token en claro.
    const [fila] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.tokenHash, hashInviteToken(token)))
    expect(fila).toBeDefined()
    expect(fila.tokenHash).not.toBe(token)

    // Revocar funciona una vez; repetirla o pasar un UUID inválido falla.
    expect(await revokeInvitation("no-es-uuid")).toMatchObject({ ok: false })
    expect(await revokeInvitation(fila.id)).toEqual({ ok: true })
    expect(await findUsableInvitation(token)).toBeNull()
    expect(await revokeInvitation(fila.id)).toMatchObject({ ok: false })
  })

  it("rechaza un email mal formado sin insertar filas", async () => {
    comoUsuario(ADMIN_1)
    const antes = await db.select().from(invitation).where(eq(invitation.createdBy, ADMIN_1))

    const res = await createInvitation(null, formulario({ email: "esto-no-es-un-correo" }))
    expect(res.ok).toBe(false)
    if (!res.ok) expect(res.fieldErrors?.email).toBeDefined()

    const despues = await db.select().from(invitation).where(eq(invitation.createdBy, ADMIN_1))
    expect(despues).toHaveLength(antes.length)
  })

  it("reclama una invitación una sola vez y permite revertir el reclamo sólo si no se completó el alta", async () => {
    comoUsuario(ADMIN_1)
    const res = await createInvitation(null, formulario({ email: "nuevo@example.com" }))
    expect(res.ok).toBe(true)
    if (!res.ok || !("link" in res)) throw new Error("se esperaba link de invitación")
    const token = res.link.split("/invitacion/")[1]

    // Un correo distinto no puede reclamarla.
    expect(await claimInvitation(token, "otro@example.com")).toBeNull()

    // El correo esperado sí (case-insensitive). Un segundo reclamo simultáneo falla.
    const claim1 = await claimInvitation(token, "NUEVO@example.com")
    expect(claim1).not.toBeNull()
    expect(claim1?.claimedAt).toBeInstanceOf(Date)
    expect(await claimInvitation(token, "nuevo@example.com")).toBeNull()

    // Un `claimedAt` incorrecto NO revierte el reclamo.
    await releaseInvitationClaim(claim1!.id, new Date(claim1!.claimedAt.getTime() - 1000))
    expect(await findUsableInvitation(token)).toBeNull()

    // El `claimedAt` exacto con `usedBy IS NULL` SÍ revierte y vuelve a dejarla usable.
    await releaseInvitationClaim(claim1!.id, claim1!.claimedAt)
    expect(await findUsableInvitation(token)).not.toBeNull()

    // Reclamamos de nuevo y completamos el alta (`usedBy` seteado).
    const claim2 = await claimInvitation(token, "nuevo@example.com")
    expect(claim2).not.toBeNull()
    await recordInvitationUser(claim2!.id, MEMBER_1)

    // Una vez registrada `usedBy`, `releaseInvitationClaim` NO puede revertirla ni se puede revocar.
    await releaseInvitationClaim(claim2!.id, claim2!.claimedAt)
    expect(await findUsableInvitation(token)).toBeNull()

    const [fila] = await db
      .select()
      .from(invitation)
      .where(eq(invitation.tokenHash, hashInviteToken(token)))
    expect(fila.id).toBe(claim2!.id)
    expect(fila.usedBy).toBe(MEMBER_1)
    expect(await revokeInvitation(fila.id)).toMatchObject({ ok: false })
  })

  it("claimInvitationByEmail reclama la invitación vigente más reciente con correo fijo e ignora abiertas, vencidas, revocadas o usadas", async () => {
    comoUsuario(ADMIN_1)
    const email = "oauth-invitado@example.com"

    // Una invitación abierta (email NULL) nunca se reclama por correo.
    const abiertaRes = await createInvitation(null, formulario({ email: "" }))
    expect(abiertaRes.ok).toBe(true)
    expect(await claimInvitationByEmail(email)).toBeNull()

    // Dos invitaciones para el mismo correo: debe reclamar la más reciente.
    const viejaId = randomUUID()
    const nuevaId = randomUUID()
    const vencidaId = randomUUID()
    const revocadaId = randomUUID()
    const ahora = Date.now()
    await db.insert(invitation).values([
      {
        id: vencidaId,
        tokenHash: hashInviteToken(`vencida-${vencidaId}`),
        email,
        createdBy: ADMIN_1,
        createdAt: new Date(ahora - 5000),
        expiresAt: new Date(ahora - 1000),
      },
      {
        id: viejaId,
        tokenHash: hashInviteToken(`vieja-${viejaId}`),
        email,
        createdBy: ADMIN_1,
        createdAt: new Date(ahora - 3000),
        expiresAt: new Date(ahora + 60_000),
      },
      {
        id: nuevaId,
        tokenHash: hashInviteToken(`nueva-${nuevaId}`),
        email,
        createdBy: ADMIN_1,
        createdAt: new Date(ahora - 1000),
        expiresAt: new Date(ahora + 60_000),
      },
      {
        id: revocadaId,
        tokenHash: hashInviteToken(`revocada-${revocadaId}`),
        email,
        createdBy: ADMIN_1,
        createdAt: new Date(ahora),
        expiresAt: new Date(ahora + 60_000),
        revokedAt: new Date(ahora),
      },
    ])

    const claim = await claimInvitationByEmail("OAUTH-INVITADO@example.com")
    expect(claim?.id).toBe(nuevaId)
    expect(claim?.claimedAt).toBeInstanceOf(Date)

    // Rollback por invitationId funciona también para reclamos por correo.
    await releaseInvitationClaim(claim!.id, claim!.claimedAt)
    const claim2 = await claimInvitationByEmail(email)
    expect(claim2?.id).toBe(nuevaId)

    // Al registrar al usuario queda marcada como usada y no se puede revertir.
    await recordInvitationUser(claim2!.id, MEMBER_2)
    await releaseInvitationClaim(claim2!.id, claim2!.claimedAt)
    const [filaNueva] = await db.select().from(invitation).where(eq(invitation.id, nuevaId))
    expect(filaNueva.usedBy).toBe(MEMBER_2)
    expect(filaNueva.usedAt).not.toBeNull()

    // La invitación vieja sigue pendiente y ahora se reclama en un segundo llamado.
    const claimVieja = await claimInvitationByEmail(email)
    expect(claimVieja?.id).toBe(viejaId)
  })
})

// ---------------------------------------------------------------------------
// Acceso de usuarios (setUserAccess)
// ---------------------------------------------------------------------------

describe("setUserAccess", () => {
  it("deshabilita a un miembro borrando sus sesiones activas y permite rehabilitarlo", async () => {
    comoUsuario(ADMIN_1)

    const sessionId = randomUUID()
    await db.insert(sessionTable).values({
      id: sessionId,
      userId: MEMBER_1,
      token: `sess-${randomUUID()}`,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      createdAt: new Date(),
      updatedAt: new Date(),
    })

    expect(await setUserAccess(MEMBER_1, false)).toEqual({ ok: true })
    expect(await isUserDisabled(MEMBER_1)).toBe(true)
    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith("/ajustes/usuarios")

    // Sus sesiones se borran en la misma transacción.
    const sesionesRestantes = await db
      .select()
      .from(sessionTable)
      .where(eq(sessionTable.userId, MEMBER_1))
    expect(sesionesRestantes).toHaveLength(0)

    // Rehabilitar devuelve el acceso.
    expect(await setUserAccess(MEMBER_1, true)).toEqual({ ok: true })
    expect(await isUserDisabled(MEMBER_1)).toBe(false)
  })

  it("impide deshabilitarse a sí mismo y rechaza usuarios inexistentes o admins", async () => {
    comoUsuario(ADMIN_1)

    const aSiMismo = await setUserAccess(ADMIN_1, false)
    expect(aSiMismo.ok).toBe(false)
    expect(await isUserDisabled(ADMIN_1)).toBe(false)

    const inexistente = await setUserAccess("access-test-no-existe", false)
    expect(inexistente.ok).toBe(false)

    // Si existe un admin real en la base compartida, tampoco puede ser deshabilitado.
    const [adminReal] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.role, "admin"))
      .limit(1)
    if (adminReal && adminReal.id !== ADMIN_1) {
      const aAdmin = await setUserAccess(adminReal.id, false)
      expect(aAdmin.ok).toBe(false)
      expect(await isUserDisabled(adminReal.id)).toBe(false)
    }
  })
})

// ---------------------------------------------------------------------------
// Tokens personales de API (createApiToken / revokeApiToken)
// ---------------------------------------------------------------------------

describe("createApiToken y revokeApiToken", () => {
  it("crea, resuelve, respeta aislamiento entre usuarios y revoca tokens", async () => {
    comoUsuario(MEMBER_1)

    const creado = await createApiToken(
      null,
      formulario({ name: "Claude Desktop", scope: "read", expiry: "30" }),
    )
    expect(creado.ok).toBe(true)
    if (!creado.ok || !("token" in creado)) throw new Error("se esperaba token de API")
    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith("/ajustes/ia")

    const resuelto = await resolveApiToken(creado.token)
    expect(resuelto).toMatchObject({ userId: MEMBER_1, scope: "read" })

    const lista = await listApiTokens(MEMBER_1)
    expect(lista).toHaveLength(1)
    expect(lista[0].name).toBe("Claude Desktop")
    expect(lista[0].expiresAt).toBeInstanceOf(Date)

    // Si el usuario es deshabilitado, su token deja de resolver aunque siga vigente.
    comoUsuario(ADMIN_1)
    expect(await setUserAccess(MEMBER_1, false)).toEqual({ ok: true })
    expect(await resolveApiToken(creado.token)).toBeNull()
    expect(await setUserAccess(MEMBER_1, true)).toEqual({ ok: true })
    expect(await resolveApiToken(creado.token)).not.toBeNull()

    // Otro usuario NO puede revocar el token de MEMBER_1.
    comoUsuario(MEMBER_2)
    expect(await revokeApiToken(lista[0].id)).toMatchObject({ ok: false })
    expect(await resolveApiToken(creado.token)).not.toBeNull()

    // El dueño sí puede revocarlo, y repetirlo o usar UUID inválido falla.
    comoUsuario(MEMBER_1)
    expect(await revokeApiToken("no-es-uuid")).toMatchObject({ ok: false })
    expect(await revokeApiToken(lista[0].id)).toEqual({ ok: true })
    expect(await resolveApiToken(creado.token)).toBeNull()
    expect(await revokeApiToken(lista[0].id)).toMatchObject({ ok: false })
  })

  it("rechaza parámetros inválidos y hace cumplir el tope máximo por usuario", async () => {
    comoUsuario(MEMBER_2)

    expect(await createApiToken(null, formulario({ name: "   " }))).toMatchObject({ ok: false })
    expect(
      await createApiToken(null, formulario({ name: "Malo", scope: "admin" })),
    ).toMatchObject({ ok: false })
    expect(
      await createApiToken(null, formulario({ name: "Malo", expiry: "999d" })),
    ).toMatchObject({ ok: false })

    for (let i = 0; i < API_TOKENS_PER_USER_MAX; i++) {
      const ok = await createApiToken(
        null,
        formulario({ name: `Token ${i + 1}`, scope: "write", expiry: "never" }),
      )
      expect(ok.ok).toBe(true)
    }

    const excedido = await createApiToken(
      null,
      formulario({ name: "Uno de más", scope: "write", expiry: "never" }),
    )
    expect(excedido.ok).toBe(false)

    // Al revocar uno vuelve a haber lugar.
    const [primero] = await listApiTokens(MEMBER_2)
    expect(await revokeApiToken(primero.id)).toEqual({ ok: true })
    const reemplazo = await createApiToken(
      null,
      formulario({ name: "Reemplazo", scope: "read", expiry: "90" }),
    )
    expect(reemplazo.ok).toBe(true)
  })
})
