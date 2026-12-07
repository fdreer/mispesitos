import { createMcpHandler } from "@modelcontextprotocol/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))
vi.mock("@/db/client", () => ({ withUser: vi.fn(), db: {}, sqlClient: {} }))

import { buildMcpServer } from "@/server/mcp/server"

async function rpc(
  scope: "read" | "write",
  method: string,
  params: Record<string, unknown> = {},
) {
  const handler = createMcpHandler(() =>
    buildMcpServer({ userId: "u-1", tokenId: "t-1", scope }),
  )
  const res = await handler.fetch(
    new Request("http://localhost/api/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  )
  expect(res.ok).toBe(true)
  const text = await res.text()
  const contentType = res.headers.get("content-type") ?? ""
  if (contentType.includes("application/json")) {
    return JSON.parse(text)
  }
  const dataLine = text
    .split(/\r?\n/)
    .find((line) => line.startsWith("data: "))
  expect(dataLine).toBeDefined()
  return JSON.parse(dataLine!.slice("data: ".length))
}

describe("buildMcpServer", () => {
  it("expone sólo herramientas de lectura y los prompts con scope=read", async () => {
    const init = await rpc("read", "initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "vitest", version: "1.0.0" },
    })
    expect(init.result.serverInfo).toEqual({ name: "mispesitos", version: "1.4.0" })
    expect(init.result.instructions).toContain("NO llames a get_context para consultas de lectura")
    expect(init.result.instructions).toContain("SÓLO LECTURA")

    const tools = await rpc("read", "tools/list")
    const toolNames = (tools.result.tools as { name: string; outputSchema?: unknown }[]).map((t) => t.name)
    expect(toolNames).toEqual([
      "get_financial_summary",
      "get_card_statements",
      "get_cashflow",
      "get_spending_report",
      "get_context",
      "list_movements",
    ])
    for (const tool of tools.result.tools as { name: string; outputSchema?: unknown }[]) {
      if (tool.name !== "get_context") {
        expect(tool.outputSchema).toBeDefined()
      }
    }

    const prompts = await rpc("read", "prompts/list")
    const promptNames = (prompts.result.prompts as { name: string }[]).map((p) => p.name)
    expect(promptNames).toEqual([
      "resumen-financiero",
      "revisar-tarjetas",
      "flujo-3-meses",
      "analisis-gastos-mes",
    ])
  })

  it("registra las herramientas de escritura con scope=write", async () => {
    const init = await rpc("write", "initialize", {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "vitest", version: "1.0.0" },
    })
    expect(init.result.instructions).toContain("NO llames a get_context para consultas de lectura")
    expect(init.result.instructions).toContain("add_movements")

    const tools = await rpc("write", "tools/list")
    const toolNames = (tools.result.tools as { name: string }[]).map((t) => t.name)
    expect(toolNames).toEqual([
      "get_financial_summary",
      "get_card_statements",
      "get_cashflow",
      "get_spending_report",
      "get_context",
      "list_movements",
      "add_movements",
      "update_movement",
      "create_category",
      "undo_movements",
    ])
  })

  it("resuelve los prompts con y sin argumentos", async () => {
    const p1 = await rpc("read", "prompts/get", { name: "resumen-financiero" })
    expect(p1.result.messages[0].content.text).toContain("get_financial_summary")

    const p2 = await rpc("read", "prompts/get", {
      name: "revisar-tarjetas",
      arguments: { card: "Visa" },
    })
    expect(p2.result.messages[0].content.text).toContain("Visa")
    expect(p2.result.messages[0].content.text).toContain("include_items=true")
  })
})
