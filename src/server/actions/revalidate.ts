import "server-only"

import { revalidatePath } from "next/cache"

/** Rutas afectadas por cambios en movimientos o cuotas. */
export function revalidateMovementRoutes() {
  revalidatePath("/dashboard")
  revalidatePath("/movimientos")
  revalidatePath("/informes")
  revalidatePath("/tarjetas", "layout")
}

/** Rutas afectadas por compras/ventas de dólares. */
export function revalidateExchangeRoutes() {
  revalidatePath("/dashboard")
  revalidatePath("/cambios")
  revalidatePath("/informes")
}

/** Rutas afectadas por cambios en tarjetas o resúmenes. */
export function revalidateCardRoutes() {
  revalidatePath("/dashboard")
  revalidatePath("/tarjetas", "layout")
  revalidatePath("/movimientos")
  revalidatePath("/informes")
}

/** Rutas afectadas por cambios en categorías. */
export function revalidateCategoryRoutes() {
  revalidatePath("/categorias")
  revalidatePath("/movimientos")
  revalidatePath("/dashboard")
  revalidatePath("/informes")
}

/** Rutas afectadas por cambios en ajustes iniciales / cotización preferida. */
export function revalidateSettingsRoutes() {
  revalidatePath("/ajustes/saldo")
  revalidatePath("/dashboard")
  revalidatePath("/informes")
  revalidatePath("/tarjetas", "layout")
}
