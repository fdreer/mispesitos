import "server-only"

import { and, eq } from "drizzle-orm"
import { z } from "zod"

import { withUser } from "@/db/client"
import { category, movement } from "@/db/schema"
import { isCheckViolation } from "@/lib/db-errors"
import { logDbError } from "@/lib/log-db-error"
import { resolveCategory } from "@/lib/mcp-resolve"
import { movementTagsSchema } from "@/lib/schemas"
import { CATEGORIA_NO_HOJA, syncMovementTags } from "@/server/movement-writes"

export const updateMovementInput = z
  .object({
    id: z.string().min(1).describe("Id del movimiento (de add_movements o list_movements)."),
    description: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .optional()
      .describe("Descripción nueva, con el mismo criterio que en add_movements."),
    category: z.string().optional().describe("Categoría nueva: ruta \"Padre > Hija\" de get_context."),
    tags: movementTagsSchema
      .optional()
      .describe(
        "Etiquetas nuevas (reemplaza las actuales; mandá [] para quitarlas todas). Se normalizan a minúsculas.",
      ),
  })
  .refine((v) => v.description !== undefined || v.category !== undefined || v.tags !== undefined, {
    message: "Mandá description, category, tags o alguna combinación.",
  })

export type UpdateMovementInput = z.output<typeof updateMovementInput>

export type UpdateMovementResult =
  | {
      ok: true
      id: string
      description: string
      category: string
      category_note?: string
      tags?: string[]
    }
  | { ok: false; error: string }

/**
 * Corrige la descripción o la categoría de un ingreso o egreso. Son los dos
 * campos que no tocan cuotas ni resúmenes de tarjeta, así que se pueden
 * cambiar en el lugar, sin borrar y volver a cargar. Importe, fecha, cuotas
 * o medio de pago se corrigen con undo_movements + add_movements (o desde la
 * app), donde se recalculan con todas las reglas.
 */
export async function updateMovementForMcp(
  userId: string,
  input: UpdateMovementInput,
): Promise<UpdateMovementResult> {
  try {
    return await withUser(userId, async (tx): Promise<UpdateMovementResult> => {
      const [current] = await tx
        .select({ kind: movement.kind, description: movement.description, categoryId: movement.categoryId })
        .from(movement)
        .where(and(eq(movement.id, input.id), eq(movement.userId, userId)))
        .limit(1)
      if (!current || (current.kind !== "expense" && current.kind !== "income")) {
        return { ok: false, error: "No existe un ingreso o egreso con ese id (buscalo con list_movements)." }
      }

      const categories = await tx
        .select({
          id: category.id,
          name: category.name,
          kind: category.kind,
          parentId: category.parentId,
          archived: category.archived,
        })
        .from(category)
        .where(and(eq(category.userId, userId), eq(category.kind, current.kind)))

      let categoryId = current.categoryId
      let note: string | undefined
      if (input.category !== undefined) {
        const cat = resolveCategory(categories, current.kind, input.category)
        if (!cat.ok) return { ok: false, error: cat.error }
        categoryId = cat.value.id
        if (cat.partial) note = `"${input.category}" interpretada como "${cat.value.path}".`
      }
      const description = input.description ?? current.description

      await tx
        .update(movement)
        .set({ description, categoryId, updatedAt: new Date() })
        .where(and(eq(movement.id, input.id), eq(movement.userId, userId)))

      if (input.tags !== undefined) {
        await syncMovementTags(tx, userId, input.id, input.tags)
      }

      const byId = new Map(categories.map((c) => [c.id, c]))
      const leaf = categoryId === null ? undefined : byId.get(categoryId)
      const parent = leaf?.parentId ? byId.get(leaf.parentId) : undefined
      const path = leaf ? (parent ? `${parent.name} > ${leaf.name}` : leaf.name) : ""

      return {
        ok: true,
        id: input.id,
        description,
        category: path,
        ...(note ? { category_note: note } : {}),
        ...(input.tags !== undefined ? { tags: input.tags } : {}),
      }
    })
  } catch (error) {
    logDbError("mcp.updateMovement", error)
    if (isCheckViolation(error, "movement_category_is_leaf")) return { ok: false, error: CATEGORIA_NO_HOJA }
    return { ok: false, error: "No pudimos guardar el cambio. Probá de nuevo." }
  }
}
