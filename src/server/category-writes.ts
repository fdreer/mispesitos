import "server-only"

import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"

import type { Tx } from "@/db/client"
import { category, movement } from "@/db/schema"
import { isCheckViolation, isUniqueViolation } from "@/lib/db-errors"
import { failure, type ActionResult } from "@/server/actions/result"

/*
 * El alta de una categoría, sin nada de la Server Action. La usan
 * `createCategory` (la pantalla de categorías) y el servidor MCP.
 */

export const MENSAJE_TERCER_NIVEL = "Una subcategoría no puede tener subcategorías."
export const MENSAJE_PADRE_CON_MOVIMIENTOS =
  "La categoría todavía tiene movimientos. Recargá la página y probá de nuevo."

export function knownDbError(error: unknown): { message: string; label: string } | null {
  if (isUniqueViolation(error, "category_active_unique")) {
    return { message: "Ya tenés una categoría con ese nombre.", label: "nombre repetido" }
  }
  if (isCheckViolation(error, "category_two_levels")) {
    return { message: MENSAJE_TERCER_NIVEL, label: "tercer nivel" }
  }
  if (isCheckViolation(error, "movement_category_is_leaf")) {
    return { message: MENSAJE_PADRE_CON_MOVIMIENTOS, label: "padre con movimientos" }
  }
  return null
}

type ParentCheck = { ok: true; hadChildren: boolean } | { ok: false; message: string }

export async function checkParent(
  tx: Tx,
  userId: string,
  parentId: string,
  kind: string,
): Promise<ParentCheck> {
  const [parent] = await tx
    .select({ kind: category.kind, parentId: category.parentId, archived: category.archived })
    .from(category)
    .where(and(eq(category.id, parentId), eq(category.userId, userId)))
  if (!parent || parent.kind !== kind || parent.archived) {
    return { ok: false, message: "No encontramos esa categoría padre." }
  }
  if (parent.parentId !== null) return { ok: false, message: MENSAJE_TERCER_NIVEL }

  const [child] = await tx
    .select({ id: category.id })
    .from(category)
    .where(and(eq(category.parentId, parentId), eq(category.userId, userId)))
    .limit(1)
  return { ok: true, hadChildren: child !== undefined }
}

/**
 * Una categoría que pasa a tener su primera hija deja de ser hoja, y sólo se
 * carga en hojas: sus movimientos se mudan a la hija nueva o a una "General".
 */
export async function reassignParentMovements(
  tx: Tx,
  userId: string,
  parent: { id: string; kind: string },
  childId: string,
  childName: string,
  movementsTo: "general" | "child",
): Promise<void> {
  const [any] = await tx
    .select({ id: movement.id })
    .from(movement)
    .where(and(eq(movement.userId, userId), eq(movement.categoryId, parent.id)))
    .limit(1)
  if (!any) return

  let targetId = childId
  if (movementsTo === "general" && childName !== "General") {
    targetId = randomUUID()
    await tx.insert(category).values({
      id: targetId,
      userId,
      name: "General",
      kind: parent.kind,
      parentId: parent.id,
    })
  }

  await tx
    .update(movement)
    .set({ categoryId: targetId, updatedAt: new Date() })
    .where(and(eq(movement.userId, userId), eq(movement.categoryId, parent.id)))
}

export type NewCategoryInput = {
  name: string
  kind: "income" | "expense"
  color?: string
  icon?: string
  parentId?: string
  movementsTo: "general" | "child"
}

/** Valida el padre y crea la categoría, adentro de una transacción `withUser` ya abierta. */
export async function insertCategory(
  tx: Tx,
  userId: string,
  input: NewCategoryInput,
): Promise<{ ok: true; id: string } | Extract<ActionResult, { ok: false }>> {
  let parentHadChildren = true
  if (input.parentId) {
    const check = await checkParent(tx, userId, input.parentId, input.kind)
    if (!check.ok) return failure(check.message) as Extract<ActionResult, { ok: false }>
    parentHadChildren = check.hadChildren
  }

  const id = randomUUID()
  await tx.insert(category).values({
    id,
    userId,
    name: input.name,
    kind: input.kind,
    parentId: input.parentId ?? null,
    color: input.color ?? null,
    icon: input.icon ?? null,
  })

  if (input.parentId && !parentHadChildren) {
    await reassignParentMovements(
      tx,
      userId,
      { id: input.parentId, kind: input.kind },
      id,
      input.name,
      input.movementsTo,
    )
  }
  return { ok: true, id }
}
