import "server-only"

import { McpServer, type CallToolResult } from "@modelcontextprotocol/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"

import { todayInAr } from "@/lib/dates"
import { addMovements, addMovementsInput, MAX_BATCH } from "@/server/mcp/add-movements"
import { getMcpContext } from "@/server/mcp/context"

const INSTRUCTIONS = `Mis Pesitos: finanzas personales en pesos (ARS) y dólares (USD), Argentina.
Este servidor carga ingresos y egresos.

Flujo recomendado:
1. Llamá a get_context una vez al empezar: fecha de hoy, categorías válidas ("Padre > Hija"), tarjetas y descripciones recientes con su categoría.
2. Cargá con add_movements, todo lo que tengas en UNA llamada (hasta ${MAX_BATCH}). Es todo o nada: si algo falla no se guarda nada y la respuesta dice qué corregir.
3. Si tuviste que suponer algo (categoría, tarjeta, cuotas), usá dry_run: true, mostrale el resultado a la persona y después guardá.

Reglas:
- Importes en unidades de la moneda (15000.5), nunca en centavos. Con cuotas, el importe es el TOTAL.
- Sin tarjeta, en 1 cuota y con fecha hasta hoy, queda pagado; lo demás queda pendiente.
- Con tarjeta (sólo egresos) nunca está pagado: cada cuota cae en un resumen y vence con él.
- Si omitís la categoría se usa la de la última vez que se cargó esa descripción.
- Un movimiento idéntico a uno existente vuelve como "duplicate": no reintentes con allow_duplicates salvo que la persona confirme que es otro.`

function json(data: unknown, isError = false): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data) }], ...(isError ? { isError } : {}) }
}

/** Un servidor por request (el handler es sin estado), con el usuario del token ya resuelto. */
export function buildMcpServer(userId: string): McpServer {
  const server = new McpServer(
    { name: "mispesitos", version: "1.0.0" },
    { instructions: INSTRUCTIONS },
  )

  server.registerTool(
    "get_context",
    {
      title: "Contexto para cargar",
      description:
        "Fecha de hoy (Argentina), categorías válidas para cargar (rutas \"Padre > Hija\"), tarjetas activas con el resumen en que cae una compra de hoy, y descripciones recientes como [descripción, categoría]. Llamalo una vez antes de cargar.",
      inputSchema: z.object({
        kind: z
          .enum(["expense", "income"])
          .optional()
          .describe("Sólo egresos o sólo ingresos. Default: ambos."),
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
        `Carga uno o varios ingresos/egresos (hasta ${MAX_BATCH}) en una sola llamada, con las mismas reglas que la app. ` +
        "Todo o nada: si algún ítem tiene problemas no se guarda ninguno y cada resultado dice qué corregir. " +
        "Con dry_run: true muestra lo que se guardaría (categoría elegida, cuotas, resumen de tarjeta) sin guardar.",
      inputSchema: addMovementsInput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    },
    async (input) => {
      const result = await addMovements(userId, input, todayInAr())
      if (result.saved) revalidatePath("/", "layout")
      return json(result, !result.saved && !(result.dry_run && result.results.every((r) => r.status === "ok")))
    },
  )

  return server
}
