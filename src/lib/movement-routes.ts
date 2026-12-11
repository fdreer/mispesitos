import type { MovementKindFilter } from "@/lib/movement-query"

export const MOVEMENTS_PATH = "/movimientos"

export const BASE_PATHS: Record<"income" | "expense", string> = {
  income: "/ingresos",
  expense: "/egresos",
}

export function movementsPathWithKind(kind: MovementKindFilter): string {
  return kind === "all" ? MOVEMENTS_PATH : `${MOVEMENTS_PATH}?tipo=${kind}`
}

export function buildMovementsRedirectUrl(
  kind: "income" | "expense",
  searchParams: Record<string, string | string[] | undefined>,
): string {
  const params = new URLSearchParams()
  params.set("tipo", kind)
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === "tipo" || value === undefined) continue
    if (Array.isArray(value)) {
      for (const v of value) params.append(key, v)
    } else {
      params.set(key, value)
    }
  }
  return `${MOVEMENTS_PATH}?${params.toString()}`
}
