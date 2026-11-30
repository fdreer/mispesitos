import "server-only"

import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server"
import { McpServer, type CallToolResult } from "@modelcontextprotocol/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"

import { todayInAr } from "@/lib/dates"
import { addMovements, addMovementsInput, MAX_BATCH } from "@/server/mcp/add-movements"
import {
  chooseCategory,
  chooseCategoryInput,
  createCategoryForMcp,
  createCategoryInput,
} from "@/server/mcp/categories"
import { getMcpContext } from "@/server/mcp/context"
import { UNDO_WINDOW_HOURS, undoMovements, undoMovementsInput } from "@/server/mcp/undo"
import { CATEGORY_PICKER_URI, categoryPickerHtml } from "@/server/mcp/widgets/category-picker"

const INSTRUCTIONS = `Mis Pesitos: finanzas personales en pesos (ARS) y dólares (USD), Argentina. Este servidor carga ingresos y egresos.

Al empezar, llamá a get_context UNA vez: fecha de hoy, categorías válidas ("Padre > Hija"), tarjetas y descripciones recientes con su categoría.

Cómo interpretar un pedido ("cargá un gasto de comida por 25 mil"):
- Fecha: hoy, salvo que diga otra ("ayer", "el viernes": calculala desde today).
- Medio de pago: si no menciona tarjeta, es efectivo/débito (omití card). No preguntes por el medio de pago.
- Cuotas: 1, salvo que diga cuántas. Si dice "en cuotas" sin número, preguntá cuántas.
- Descripción: resumí EN QUÉ consistió en 2 a 5 palabras ("Almuerzo con amigos", "Supermercado Coto"). Si sólo nombró una categoría y nada más ("un gasto de comida"), usá un resumen genérico de lo que dijo ("Comida").
- Categoría: si la descripción tiene historial (recent de get_context) o hay UNA categoría que encaja claramente, usala sin preguntar. Si es ambigua (nombró un padre como "Comida", o encajan varias), llamá a choose_category con tus mejores candidatas: la persona elige en un selector y su respuesta llega como mensaje. No adivines entre varias.

Confirmación: guardá directo con add_movements (no uses dry_run) salvo que algo sea ambiguo o raro (categoría dudosa, importe inusual, cuotas sin número); en ese caso preguntá antes. Después de guardar, confirmá en UNA línea por movimiento: descripción, importe, categoría, fecha si no es hoy, medio de pago (campo payment) y cuotas si hay. Si la persona dice que algo está mal, deshacelo con undo_movements (ids que devolvió add_movements) y volvé a cargarlo bien.

Reglas:
- Importes en unidades de la moneda (25000), nunca en centavos. Con cuotas, el importe es el TOTAL.
- Varios movimientos juntos van en UNA llamada a add_movements (hasta ${MAX_BATCH}); es todo o nada.
- Un "duplicate" es un movimiento idéntico ya cargado: no reintentes con allow_duplicates salvo que la persona confirme que es otro.`

function json(data: unknown, isError = false): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data) }], ...(isError ? { isError } : {}) }
}

/** Un servidor por request (el handler es sin estado), con el usuario del token ya resuelto. */
export function buildMcpServer(userId: string): McpServer {
  const server = new McpServer({ name: "mispesitos", version: "1.1.0" }, { instructions: INSTRUCTIONS })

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

  registerAppTool(
    server,
    "choose_category",
    {
      title: "Elegir categoría",
      description:
        "Muestra en el chat un selector interactivo para que la persona elija la categoría de un movimiento (o cree una nueva). " +
        "Usalo cuando la categoría es ambigua. Pasá tus mejores candidatas de get_context, la más probable primero. " +
        "La elección llega como un mensaje de la persona; recién ahí guardá con add_movements. " +
        "Si tu cliente no muestra el selector, preguntá con las opciones que devuelve.",
      inputSchema: chooseCategoryInput,
      annotations: { readOnlyHint: true, openWorldHint: false },
      _meta: { ui: { resourceUri: CATEGORY_PICKER_URI } },
    },
    async (input) => json(await chooseCategory(userId, input)),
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

  registerAppResource(server, "Selector de categoría", CATEGORY_PICKER_URI, {}, async () => ({
    contents: [{ uri: CATEGORY_PICKER_URI, mimeType: RESOURCE_MIME_TYPE, text: categoryPickerHtml() }],
  }))

  return server
}
