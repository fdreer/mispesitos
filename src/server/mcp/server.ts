import "server-only"

import { McpServer, type CallToolResult } from "@modelcontextprotocol/server"
import { revalidatePath } from "next/cache"
import { z } from "zod"

import { todayInAr } from "@/lib/dates"
import { logDbError } from "@/lib/log-db-error"
import type { ApiTokenOwner } from "@/server/api-tokens"
import { addMovements, addMovementsInput, MAX_BATCH } from "@/server/mcp/add-movements"
import {
  cardStatementsInput,
  cardStatementsOutput,
  getCardStatements,
} from "@/server/mcp/card-statements"
import { cashflowInput, cashflowOutput, getCashflow } from "@/server/mcp/cashflow"
import { createCategoryForMcp, createCategoryInput } from "@/server/mcp/categories"
import { getMcpContext } from "@/server/mcp/context"
import {
  financialSummaryInput,
  financialSummaryOutput,
  getFinancialSummary,
} from "@/server/mcp/financial-summary"
import { McpToolError } from "@/server/mcp/helpers"
import {
  listMovements,
  listMovementsInput,
  listMovementsOutput,
} from "@/server/mcp/list-movements"
import {
  getSpendingReport,
  spendingReportInput,
  spendingReportOutput,
} from "@/server/mcp/spending-report"
import { UNDO_WINDOW_HOURS, undoMovements, undoMovementsInput } from "@/server/mcp/undo"
import { updateMovementForMcp, updateMovementInput } from "@/server/mcp/update-movement"

const QUERY_INSTRUCTIONS = `Consultas y análisis (llamá directo a la tool adecuada, NO llames a get_context para consultas de lectura):
- Saldo actual en ARS/USD, vencidos y próximos 30 días: get_financial_summary.
- Tarjetas, límite disponible, cierre/vencimiento y resúmenes: get_card_statements (usá include_items: true sólo si piden el detalle de compras/cuotas).
- Flujo de fondos proyectado (mensual o semanal), alertas de saldo negativo y qué vence próximamente: get_cashflow (usá include_items: true si piden el detalle puntual).
- En qué se gastó más, ingresos, tasa de ahorro y comparativas por mes/categoría/etiquetas (sobre lo pagado): get_spending_report.
- Buscar movimientos puntuales, filtrar por vencimiento/pago/tarjeta/categoría/etiquetas o ver el plan de cuotas de una compra: list_movements (revisá total_count y has_more para paginar con offset).`

const INSTRUCTIONS = `Mis Pesitos: finanzas personales en pesos (ARS) y dólares (USD), Argentina.

${QUERY_INSTRUCTIONS}

Cargas y correcciones:
Al empezar a cargar o corregir, llamá a get_context UNA vez: fecha de hoy, categorías válidas ("Padre > Hija"), tarjetas, etiquetas existentes y descripciones recientes con su categoría.

Cómo interpretar un pedido ("cargá un gasto de comida por 25 mil"):
- Fecha: hoy, salvo que diga otra ("ayer", "el viernes": calculala desde today).
- Medio de pago: si no menciona tarjeta, es efectivo/débito (omití card). No preguntes por el medio de pago.
- Cuotas: 1, salvo que diga cuántas. Si dice "en cuotas" sin número, preguntá cuántas. "12 cuotas de 10 mil" es installments: 12 y amount: 120000 (el total, no el valor de la cuota). "60 mil en 3 cuotas" es amount: 60000. Si las cuotas no son iguales (con interés, o la primera distinta) y la persona dice los importes, mandalos en installment_amounts y amount = su suma.
- Descripción: resumí EN QUÉ consistió en 2 a 5 palabras ("Almuerzo con amigos", "Supermercado Coto"). Si sólo nombró una categoría y nada más ("un gasto de comida"), usá un resumen genérico de lo que dijo ("Comida").
- Categoría: elegila VOS, sin preguntar. Si la descripción está en recent (get_context), usá esa. Si no, elegí la hoja que mejor encaje por significado ("farmacia" → Salud, "almuerzo" → Comida > Restaurantes). Si la persona nombró un padre ("Comida"), elegí la subcategoría más probable según lo que dijo. Si nada encaja, usá la más genérica que exista (por ejemplo "Otros"). No crees categorías salvo que la persona lo pida.
- Etiquetas (tags): opcionales. Usalas si la persona menciona una etiqueta o proyecto ("tag vacaciones", "reembolsable"); reutilizá las de get_context cuando encajen.

Confirmación: guardá directo con add_movements (no uses dry_run). Sólo preguntá antes si falta algo que no se puede deducir (cuotas sin número) o el importe es claramente raro. Después de guardar, confirmá en UNA línea por movimiento: descripción, importe, categoría, fecha si no es hoy, medio de pago (campo payment) y cuotas si hay. Si un resultado trae warnings, decíselos a la persona en la misma respuesta.

Correcciones:
- Categoría, descripción o etiquetas mal: update_movement (no hace falta borrar).
- Importe, fecha, moneda, cuotas o tarjeta mal: undo_movements y volvé a cargarlo bien con add_movements.
- Si no tenés el id a mano (otra conversación, "el super de ayer"), buscalo con list_movements.
- Si la persona pregunta si ya cargó algo, o duda, fijate con list_movements antes de cargar.

Reglas:
- Importes como NÚMERO en unidades de la moneda (25000, 15000.5), nunca en centavos ni como texto con separadores. "25 mil" = 25000, "1,5 palos" = 1500000. Con cuotas, el importe es el TOTAL.
- En dólares ("50 dólares", "USD 50", "verdes"), currency: "USD".
- Varios movimientos juntos van en UNA llamada a add_movements (hasta ${MAX_BATCH}); es todo o nada.
- Un "duplicate" es un movimiento idéntico ya cargado: no reintentes con allow_duplicates salvo que la persona confirme que es otro.`

const READ_ONLY_INSTRUCTIONS = `Mis Pesitos: finanzas personales en pesos (ARS) y dólares (USD), Argentina.

${QUERY_INSTRUCTIONS}

Este token es de SÓLO LECTURA: podés consultar saldos, tarjetas, flujo de fondos, reportes de gastos y movimientos (y opcionalmente get_context para ver el catálogo de categorías/tarjetas), pero no cargar, corregir ni borrar. Si la persona pide cargar, editar o borrar algo, decile que el token es de sólo lectura y que cree uno con permiso de carga en Ajustes.`

function json(data: Record<string, unknown>, isError = false): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    ...(isError ? { isError: true } : { structuredContent: data }),
  }
}

async function runTool(
  name: string,
  fn: () => Promise<CallToolResult>,
): Promise<CallToolResult> {
  try {
    return await fn()
  } catch (error) {
    if (error instanceof McpToolError) {
      return json({ error: error.message }, true)
    }
    logDbError(`mcp.${name}`, error)
    return json({ error: "No se pudo completar la consulta por un error interno." }, true)
  }
}

/**
 * Un servidor por request (el handler es sin estado), con el dueño del token
 * ya resuelto. Un token de sólo lectura recibe sólo las herramientas de
 * consulta: las de escritura ni se registran, así que no se pueden llamar.
 */
export function buildMcpServer({ userId, tokenId, scope }: ApiTokenOwner): McpServer {
  const canWrite = scope === "write"
  const server = new McpServer(
    { name: "mispesitos", version: "1.4.0" },
    { instructions: canWrite ? INSTRUCTIONS : READ_ONLY_INSTRUCTIONS },
  )

  server.registerTool(
    "get_financial_summary",
    {
      title: "Resumen financiero actual",
      description:
        "Foto financiera de hoy: saldo actual en ARS, USD y total consolidado en ARS, cotización oficial utilizada, cuotas vencidas/atrasadas y compromisos/ingresos de los próximos 30 días.",
      inputSchema: financialSummaryInput,
      outputSchema: financialSummaryOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => runTool("get_financial_summary", async () => json(await getFinancialSummary(userId, input))),
  )

  server.registerTool(
    "get_card_statements",
    {
      title: "Tarjetas y resúmenes",
      description:
        "Estado de las tarjetas de crédito: cierre, vencimiento, límite, crédito usado y disponible, y sus resúmenes con totales ARS/USD y estimado en ARS. Usá include_items: true para ver cada cuota del resumen.",
      inputSchema: cardStatementsInput,
      outputSchema: cardStatementsOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => runTool("get_card_statements", async () => json(await getCardStatements(userId, input))),
  )

  server.registerTool(
    "get_cashflow",
    {
      title: "Flujo de fondos proyectado",
      description:
        "Proyección de flujo de fondos (mensual o semanal) a partir del saldo de hoy y las cuotas pendientes, con alertas de saldo negativo, vencidos y próximos resúmenes de tarjeta.",
      inputSchema: cashflowInput,
      outputSchema: cashflowOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => runTool("get_cashflow", async () => json(await getCashflow(userId, input))),
  )

  server.registerTool(
    "get_spending_report",
    {
      title: "Reporte de gastos e ingresos",
      description:
        "Informe de ingresos, egresos, neto y tasa de ahorro por período (sobre cuotas efectivamente pagadas, incluyendo pesos debitados por consumos USD en tarjeta), con variaciones mes a mes y desglose por categoría.",
      inputSchema: spendingReportInput,
      outputSchema: spendingReportOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => runTool("get_spending_report", async () => json(await getSpendingReport(userId, input))),
  )

  server.registerTool(
    "get_context",
    {
      title: "Contexto para cargar",
      description:
        "Fecha de hoy (Argentina), categorías válidas para cargar (rutas \"Padre > Hija\"), tarjetas activas con el resumen en que cae una compra de hoy, etiquetas existentes y descripciones recientes como [descripción, categoría]. Llamalo una vez antes de cargar.",
      inputSchema: z.object({
        kind: z.enum(["expense", "income"]).optional().describe("Sólo egresos o sólo ingresos. Default: ambos."),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ kind }) => runTool("get_context", async () => json(await getMcpContext(userId, todayInAr(), kind))),
  )

  server.registerTool(
    "list_movements",
    {
      title: "Listar movimientos",
      description:
        "Ingresos/egresos cargados con paginación (total_count, has_more, offset), filtros por kind, search, from/to (sobre date_field: date, due o paid), card (nombre o 'cash'), category, tags, currency y status (paid/pending/all), ordenamiento y detalle de cuotas (include_installments).",
      inputSchema: listMovementsInput,
      outputSchema: listMovementsOutput,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    (input) => runTool("list_movements", async () => json(await listMovements(userId, input, tokenId))),
  )

  server.registerPrompt(
    "resumen-financiero",
    {
      title: "Resumen financiero",
      description: "Estado actual de saldos, cotización, atrasos y vencimientos de los próximos 30 días.",
    },
    () => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: "Llamá a get_financial_summary y presentame un resumen claro con mi saldo actual (ARS, USD y total en ARS), si tengo cuotas vencidas/atrasadas y qué gastos e ingresos tengo en los próximos 30 días.",
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    "revisar-tarjetas",
    {
      title: "Revisar tarjetas",
      description: "Resumen de tarjetas activas, cierres, vencimientos, disponible y consumos.",
      argsSchema: z.object({
        card: z.string().optional().describe("Nombre de una tarjeta específica (opcional)."),
      }),
    },
    ({ card }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: card
              ? `Llamá a get_card_statements con card="${card}" e include_items=true y mostrame el estado de esa tarjeta, sus resúmenes pendientes, vencimientos, disponible y detalle de consumos.`
              : "Llamá a get_card_statements y mostrame un resumen de todas mis tarjetas activas con cierre, vencimiento, total ARS/USD, estimado en ARS y límite disponible.",
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    "flujo-3-meses",
    {
      title: "Flujo de fondos a 3 meses",
      description: "Proyección de flujo de fondos con tabla por período, gráfico y alertas de saldo negativo.",
      argsSchema: z.object({
        months: z.string().optional().describe("Cantidad de meses a proyectar (default: 3)."),
      }),
    },
    ({ months }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: `Llamá a get_cashflow${months ? ` con months=${months}` : " (3 meses)"} y armá una tabla y un resumen visual/gráfico con saldo inicial, ingresos, egresos, neto y cierre por período, destacando vencimientos de tarjetas y si hay alerta de saldo negativo.`,
          },
        },
      ],
    }),
  )

  server.registerPrompt(
    "analisis-gastos-mes",
    {
      title: "Análisis de gastos del mes",
      description: "Top categorías de gasto del mes, variación contra el mes anterior y tasa de ahorro.",
      argsSchema: z.object({
        month: z.string().optional().describe("Mes a analizar en formato AAAA-MM (default: mes actual)."),
      }),
    },
    ({ month }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: month
              ? `Llamá a get_spending_report para el mes ${month} (desde ${month}-01 hasta fin de ese mes) con detail="by_leaf" y mostrame ingresos, gastos, neto, tasa de ahorro, top categorías y variación respecto al mes anterior.`
              : `Llamá a get_spending_report para el mes actual con detail="by_leaf" y mostrame ingresos, gastos, neto, tasa de ahorro, top categorías y variación respecto al mes anterior.`,
          },
        },
      ],
    }),
  )

  if (!canWrite) return server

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
    (input) =>
      runTool("add_movements", async () => {
        const result = await addMovements(userId, input, todayInAr(), tokenId)
        if (result.saved) revalidatePath("/", "layout")
        return json(result, !result.saved && !(result.dry_run && result.results.every((r) => r.status === "ok")))
      }),
  )

  server.registerTool(
    "update_movement",
    {
      title: "Corregir descripción, categoría o etiquetas",
      description:
        "Cambia la descripción, la categoría y/o las etiquetas de un ingreso o egreso ya cargado, sin tocar importe, fecha ni cuotas. " +
        "Para corregir otra cosa, undo_movements y volver a cargar.",
      inputSchema: updateMovementInput,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    (input) =>
      runTool("update_movement", async () => {
        const result = await updateMovementForMcp(userId, input)
        if (result.ok) revalidatePath("/", "layout")
        return json(result, !result.ok)
      }),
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
    (input) =>
      runTool("create_category", async () => {
        const result = await createCategoryForMcp(userId, input)
        if (result.ok) revalidatePath("/", "layout")
        return json(result, !result.ok)
      }),
  )

  server.registerTool(
    "undo_movements",
    {
      title: "Deshacer cargas",
      description:
        `Borra movimientos que cargaste con add_movements con este mismo token (sólo los creados en las últimas ${UNDO_WINDOW_HOURS} h; nada cargado desde la app ni por otro agente). ` +
        "Usalo cuando la persona dice que una carga está mal; después volvé a cargarla bien.",
      inputSchema: undoMovementsInput,
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    },
    ({ ids }) =>
      runTool("undo_movements", async () => {
        const result = await undoMovements(userId, tokenId, ids)
        if (result.undone.length > 0) revalidatePath("/", "layout")
        return json(result, result.errors.length > 0 && result.undone.length === 0)
      }),
  )

  return server
}
