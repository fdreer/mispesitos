import type { MovementSort } from "@/lib/movement-list-view"
import type { MovementKindFilter } from "@/lib/movement-query"

export type MovementKind = MovementKindFilter

export type ColumnId =
  | "date"
  | "effectiveDate"
  | "description"
  | "category"
  | "paymentMethod"
  | "amount"
  | "status"

export type ColumnDef = {
  id: ColumnId
  label: string
  defaultWidth: number
  minWidth: number
  /** Orden del servidor que dispara clickear el encabezado. */
  sortKey?: MovementSort
  align: "left" | "right"
  kinds: readonly MovementKind[]
  defaultVisible: boolean
}

const ALL_KINDS: readonly MovementKind[] = ["all", "income", "expense"]

/**
 * Columnas de la tabla de movimientos (escritorio, 1 cuota = 1 fila).
 * Las acciones no están acá: son fijas a la derecha, no se reordenan ni se ocultan.
 */
export const MOVEMENT_COLUMNS: readonly ColumnDef[] = [
  { id: "date", label: "Operación", defaultWidth: 92, minWidth: 82, sortKey: "date", align: "left", kinds: ALL_KINDS, defaultVisible: true },
  { id: "effectiveDate", label: "Pago / Vto.", defaultWidth: 134, minWidth: 108, sortKey: "effectiveDate", align: "left", kinds: ALL_KINDS, defaultVisible: true },
  { id: "description", label: "Descripción", defaultWidth: 215, minWidth: 130, sortKey: "description", align: "left", kinds: ALL_KINDS, defaultVisible: true },
  { id: "category", label: "Categoría", defaultWidth: 135, minWidth: 100, sortKey: "category", align: "left", kinds: ALL_KINDS, defaultVisible: true },
  { id: "paymentMethod", label: "Medio de pago", defaultWidth: 122, minWidth: 92, align: "left", kinds: ["all", "expense"], defaultVisible: true },
  { id: "amount", label: "Importe", defaultWidth: 116, minWidth: 88, sortKey: "amount", align: "right", kinds: ALL_KINDS, defaultVisible: true },
  { id: "status", label: "Estado", defaultWidth: 104, minWidth: 92, sortKey: "due", align: "left", kinds: ALL_KINDS, defaultVisible: true },
]

/** Ancho mínimo de la columna de acciones. */
export const ACTIONS_MIN_WIDTH = 100
export const MAX_COLUMN_WIDTH = 640

export function columnsForKind(kind: MovementKind): ColumnDef[] {
  return MOVEMENT_COLUMNS.filter((c) => c.kinds.includes(kind))
}

export function columnById(id: ColumnId): ColumnDef {
  const found = MOVEMENT_COLUMNS.find((c) => c.id === id)
  if (!found) throw new Error(`Columna desconocida: ${id}`)
  return found
}

export function clampWidth(def: ColumnDef, width: number): number {
  return Math.round(Math.min(MAX_COLUMN_WIDTH, Math.max(def.minWidth, width)))
}
