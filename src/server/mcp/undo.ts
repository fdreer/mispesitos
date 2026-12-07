import "server-only"

import { z } from "zod"

import { withUser } from "@/db/client"
import { logDbError } from "@/lib/log-db-error"
import { deleteMovementRow } from "@/server/movement-writes"

/** Hasta cuándo se puede deshacer una carga: lo justo para corregir en la misma conversación. */
export const UNDO_WINDOW_HOURS = 24

export const undoMovementsInput = z.object({
  ids: z
    .array(z.uuid())
    .min(1)
    .max(50)
    .describe("Los id que devolvió add_movements para los movimientos a deshacer."),
})

export type UndoResult = {
  undone: string[]
  errors: { id: string; error: string }[]
}

/**
 * Borra movimientos recién cargados por este mismo token: sólo los creados
 * en las últimas `UNDO_WINDOW_HOURS` horas y con `api_token_id` = el token que
 * llama, así el "deshacer" de un agente no se convierte en un borrado del
 * historial ni alcanza lo que se cargó a mano o con otro token. Cada uno es
 * independiente: uno que no se puede borrar no frena a los demás.
 */
export async function undoMovements(
  userId: string,
  apiTokenId: string,
  ids: string[],
  now = new Date(),
): Promise<UndoResult> {
  const createdAfter = new Date(now.getTime() - UNDO_WINDOW_HOURS * 3600_000)
  const result: UndoResult = { undone: [], errors: [] }

  for (const id of [...new Set(ids)]) {
    try {
      const r = await withUser(userId, (tx) => deleteMovementRow(tx, userId, id, { createdAfter, apiTokenId }))
      if (r.ok) result.undone.push(id)
      else {
        result.errors.push({
          id,
          error:
            r.message === "Ese movimiento no existe."
              ? `No existe, no lo cargó este agente o se cargó hace más de ${UNDO_WINDOW_HOURS} h (eso se borra desde la app).`
              : r.message,
        })
      }
    } catch (error) {
      logDbError("mcp.undoMovements", error)
      result.errors.push({ id, error: "No pudimos borrarlo. Probá de nuevo." })
    }
  }
  return result
}
