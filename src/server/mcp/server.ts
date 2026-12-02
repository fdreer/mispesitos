import "server-only"

import { McpServer, type CallToolResult } from "@modelcontextprotocol/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"

import { todayInAr } from "@/lib/dates"
import { addMovements, addMovementsInput, MAX_BATCH } from "@/server/mcp/add-movements"
import { createCategoryForMcp, createCategoryInput } from "@/server/mcp/categories"
import { getMcpContext } from "@/server/mcp/context"
import { listMovements, listMovementsInput } from "@/server/mcp/list-movements"
import { UNDO_WINDOW_HOURS, undoMovements, undoMovementsInput } from "@/server/mcp/undo"
import { updateMovementForMcp, updateMovementInput } from "@/server/mcp/update-movement"

const INSTRUCTIONS = `Mis Pesitos: finanzas personales en pesos (ARS) y dólares (USD), Argentina. Este servidor carga ingresos y egresos.

Al empezar, llamá a get_context UNA vez: fecha de hoy, categorías válidas ("Padre > Hija"), tarjetas y descripciones recientes con su categoría.

Cómo interpretar un pedido ("cargá un gasto de comida por 25 mil"):
- Fecha: hoy, salvo que diga otra ("ayer", "el viernes": calculala desde today).
- Medio de pago: si no menciona tarjeta, es efectivo/débito (omití card). No preguntes por el medio de pago.
- Cuotas: 1, salvo que diga cuántas. Si dice "en cuotas" sin número, preguntá cuántas. "12 cuotas de 10 mil" es installments: 12 y amount: 120000 (el total, no el valor de la cuota). "60 mil en 3 cuotas" es amount: 60000. Si las cuotas no son iguales (con interés, o la primera distinta) y la persona dice los importes, mandalos en installment_amounts y amount = su suma.
- Descripción: resumí EN QUÉ consistió en 2 a 5 palabras ("Almuerzo con amigos", "Supermercado Coto"). Si sólo nombró una categoría y nada más ("un gasto de comida"), usá un resumen genérico de lo que dijo ("Comida").
- Categoría: elegila VOS, sin preguntar. Si la descripción está en recent (get_context), usá esa. Si no, elegí la hoja que mejor encaje por significado ("farmacia" → Salud, "almuerzo" → Comida > Restaurantes). Si la persona nombró un padre ("Comida"), elegí la subcategoría más probable según lo que dijo. Si nada encaja, usá la más genérica que exista (por ejemplo "Otros"). No crees categorías salvo que la persona lo pida.

Confirmación: guardá directo con add_movements (no uses dry_run). Sólo preguntá antes si falta algo que no se puede deducir (cuotas sin número) o el importe es claramente raro. Después de guardar, confirmá en UNA línea por movimiento: descripción, importe, categoría, fecha si no es hoy, medio de pago (campo payment) y cuotas si hay. Si un resultado trae warnings, decíselos a la persona en la misma respuesta.

Correcciones:
- Categoría o descripción mal: update_movement (no hace falta borrar).
- Importe, fecha, moneda, cuotas o tarjeta mal: undo_movements y volvé a cargarlo bien con add_movements.
- Si no tenés el id a mano (otra conversación, "el super de ayer"), buscalo con list_movements.
- Si la persona pregunta si ya cargó algo, o duda, fijate con list_movements antes de cargar.

Reglas:
- Importes como NÚMERO en unidades de la moneda (25000, 15000.5), nunca en centavos ni como texto con separadores. "25 mil" = 25000, "1,5 palos" = 1500000. Con cuotas, el importe es el TOTAL.
- En dólares ("50 dólares", "USD 50", "verdes"), currency: "USD".
- Varios movimientos juntos van en UNA llamada a add_movements (hasta ${MAX_BATCH}); es todo o nada.
- Un "duplicate" es un movimiento idéntico ya cargado: no reintentes con allow_duplicates salvo que la persona confirme que es otro.`

function json(data: unknown, isError = false): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data) }], ...(isError ? { isError } : {}) }
}

/** Un servidor por request (el handler es sin estado), con el usuario del token ya resuelto. */
export function buildMcpServer(userId: string): McpServer {
  const server = new McpServer({ name: "mispesitos", version: "1.2.0" }, { instructions: INSTRUCTIONS })

  server.registerTool(
    "get_context",
    {
      title: "Contexto para cargar",
      description:
        "Fecha de hoy (Argentina), categorías válidas para cargar (rutas \"Padre > Hija\"), tarjetas activas con el resumen en que cae una compra de hoy, y descripciones recientes como [descripción, categoría]. Llamalo una vez antes de cargar.",
      inputSchema: z.object({
        kind: z.enum(["expense", "income"]).optional().describe("Sólo egresos o sólo ingresos. Default: ambos."),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ kind }) => json(await getMcpContext(userId, todayInAr(), kind)),
  )

  server.registerTool(
    "add_movements",
    {
      title: "Cargar ingresos y egresos",
      description:
        `Guarda uno o varios ingresos/egresos (hasta ${MAX_BATCH}) en una sola llamada, con las mismas reglas que la app. ` +
        "Todo o nada: si algún ítem tiene problemas no se guarda ninguno y cada resultado dice qué corregir. " +
        "Cada resultado trae id (para undo_movements), categoría, payment y cuotas. dry_run: true sólo valida.",
      inputSchema: addMovementsInput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (input) => {
      const result = await addMovements(userId, input, todayInAr())
      if (result.saved) revalidatePath("/", "layout")
      return json(result, !result.saved && !(result.dry_run && result.results.every((r) => r.status === "ok")))
    },
  )

  server.registerTool(
    "list_movements",
    {
      title: "Ver lo cargado",
      description:
        "Últimos ingresos/egresos cargados (los más nuevos primero), con id, fecha, importe, categoría, medio de pago y si se puede deshacer. " +
        "Para encontrar algo a corregir o comprobar si ya se cargó. Filtros opcionales: kind, search (texto de la descripción), from/to (fecha).",
      inputSchema: listMovementsInput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async (input) => json(await listMovements(userId, input)),
  )

  server.registerTool(
    "update_movement",
    {
      title: "Corregir descripción o categoría",
      description:
        "Cambia la descripción y/o la categoría de un ingreso o egreso ya cargado, sin tocar importe, fecha ni cuotas. " +
        "Para corregir otra cosa, undo_movements y volver a cargar.",
      inputSchema: updateMovementInput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (input) => {
      const result = await updateMovementForMcp(userId, input)
      if (result.ok) revalidatePath("/", "layout")
      return json(result, !result.ok)
    },
  )

  server.registerTool(
    "create_category",
    {
      title: "Crear categoría",
      description:
        "Crea una categoría (como mucho dos niveles: \"Padre > Hija\"). Usalo cuando la persona pide una categoría nueva. Devuelve la ruta para usar en add_movements.",
      inputSchema: createCategoryInput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (input) => {
      const result = await createCategoryForMcp(userId, input)
      if (result.ok) revalidatePath("/", "layout")
      return json(result, !result.ok)
    },
  )

  server.registerTool(
    "undo_movements",
    {
      title: "Deshacer cargas",
      description:
        `Borra movimientos que cargaste con add_movements (sólo los creados en las últimas ${UNDO_WINDOW_HOURS} h). ` +
        "Usalo cuando la persona dice que una carga está mal; después volvé a cargarla bien.",
      inputSchema: undoMovementsInput,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ ids }) => {
      const result = await undoMovements(userId, ids)
      if (result.undone.length > 0) revalidatePath("/", "layout")
      return json(result, result.errors.length > 0 && result.undone.length === 0)
    },
  )

  return server
}
