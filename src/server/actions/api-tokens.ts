"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import { API_TOKEN_NAME_MAX, API_TOKENS_PER_USER_MAX } from "@/lib/api-tokens"
import { logDbError } from "@/lib/log-db-error"
import { failure, success, type ActionResult } from "@/server/actions/result"
import { countActiveApiTokens, insertApiToken, revokeApiTokenById } from "@/server/api-tokens"
import { requireUser } from "@/server/session"

const PATH = "/ajustes"

export type CreateApiTokenResult = ActionResult | { ok: true; token: string }

const nameSchema = z
  .string()
  .trim()
  .min(1, "Poné un nombre para reconocerlo.")
  .max(API_TOKEN_NAME_MAX, `Usá hasta ${API_TOKEN_NAME_MAX} caracteres.`)

export async function createApiToken(
  _prev: CreateApiTokenResult | null,
  formData: FormData,
): Promise<CreateApiTokenResult> {
  const user = await requireUser()
  const name = nameSchema.safeParse(String(formData.get("name") ?? ""))
  if (!name.success) {
    const message = name.error.issues[0]?.message ?? "Revisá el nombre."
    return failure(message, { name: [message] })
  }

  try {
    if ((await countActiveApiTokens(user.id)) >= API_TOKENS_PER_USER_MAX) {
      return failure(`Ya tenés ${API_TOKENS_PER_USER_MAX} tokens: revocá alguno que no uses.`)
    }
    const token = await insertApiToken(user.id, name.data)
    revalidatePath(PATH)
    return { ok: true, token }
  } catch (error) {
    logDbError("createApiToken", error)
    return failure("No pudimos crear el token. Probá de nuevo.")
  }
}

export async function revokeApiToken(id: string): Promise<ActionResult> {
  const user = await requireUser()
  if (!z.uuid().safeParse(id).success) return failure("Ese token no existe.")

  try {
    if (!(await revokeApiTokenById(user.id, id))) return failure("Ese token no existe o ya estaba revocado.")
  } catch (error) {
    logDbError("revokeApiToken", error)
    return failure("No pudimos revocar el token. Probá de nuevo.")
  }

  revalidatePath(PATH)
  return success()
}
