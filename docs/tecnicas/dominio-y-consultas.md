# Reglas de negocio, dominio y consultas

Invariantes funcionales del dominio financiero, categorías, tarjetas, listados e informes.

---

## Criterio de lo percibido y saldos

- **Un único criterio en toda la app:** todo lo que muestra "el mes", la torta por categoría, las barras de 12 meses y el saldo acumulado suma **cuotas pagadas por su `paid_date`**, con `paid_date >= initialBalanceDate` y `paid_date <= today`.
- **Fecha de pago nunca futura:** marcar una cuota como pagada (o crear un movimiento "ya pagado") con fecha futura se rechaza en el servidor (`resolvePaidDate` en `src/lib/installments.ts`, `createMovement` en `src/server/actions/movements.ts`).
- **Tipo de cambio sólo en cambios de divisa:** desde la migración `0015`, únicamente los movimientos `kind = 'exchange'` guardan `rate`. Los ingresos y egresos comunes en USD no llevan TC propio.
- **Respaldo de cotización oficial (`src/server/rate.ts`):** `resolveOfficialRate` (memoizada con `React.cache`) consulta `dolarapi`. Si responde y el valor cambió, persiste `lastOfficialBuy`/`lastOfficialSell`/`lastOfficialAt` en `user_settings` usando `after()` para no frenar el render; si la API falla, devuelve el último respaldo guardado con `stale: true`.

---

## Categorías en árbol (`src/server/actions/categories.ts`, `src/lib/category-tree.ts`)

- **Máximo dos niveles y movimientos sólo en hojas:** al agregar la primera subcategoría a una categoría que ya tiene movimientos, el usuario debe elegir el destino: `"general"` (crea una subcategoría `"General"` y los mueve ahí) o `"child"` (los pasa a la subcategoría recién creada o movida). Las hijas archivadas cuentan para la regla de hoja.
- **Unicidad entre hermanas:** el índice único es `(user_id, kind, coalesce(parent_id, ''), name)`, permitiendo tener varias `"General"` u `"Otros"` bajo distintos padres.
- **Archivado y desarchivado:** archivar un padre archiva sus hijas en cascada; desarchivar una hija desarchiva sólo al padre (no a las hermanas). Si al desarchivar choca con un nombre activo, se informa en la fila correspondiente sin renombrar nada automáticamente.
- **Color e icono:** se eligen de listas fijas (`src/lib/category-color.ts`, `src/lib/category-icons.tsx`, ~130 iconos agrupados por tema). Sin color elegido, las subcategorías heredan el del padre y los padres derivan uno por hash de su nombre.
- **Filtro por padre:** filtrar movimientos por una categoría padre incluye automáticamente todas sus subcategorías bajo la misma RLS.

---

## Tarjetas de crédito y resúmenes (`src/server/actions/cards.ts`, `src/lib/cards.ts`, `src/server/card-plan.ts`)

- **Asignación a resúmenes:** los resúmenes se crean a demanda (al cargar una compra o corregir fechas). El resumen de una compra es el primero, desde el mes anterior, cuyo cierre es el día de la compra o posterior.
- **Edición de fechas:** cambiar el día de cierre o vencimiento en la tarjeta sólo afecta resúmenes futuros aún no creados. Corregir las fechas de un resumen existente actualiza el vencimiento de sus cuotas en la misma transacción, pero **no** reasigna compras a otro resumen; al editar una compra sin cambiar tarjeta ni fecha, el ancla de `assignStatements` la mantiene en su resumen original.
- **Pago de resumen:** es total y actualiza el resumen y todas sus cuotas en una sola transacción. No se puede pagar antes del cierre, con fecha futura ni vacío. Una cuota con tarjeta nunca se paga suelta.
- **Consumos en dólares pagados con pesos:** el resumen guarda el importe exacto abonado en `usd_paid_ars_cents` (migración `0015`). Al leer (`perceivedPayment`), esas cuotas se contabilizan como pesos por ese monto y no mueven la posición en dólares; desmarcar el resumen revierte todo limpiamente.
- **Archivo y revalidación:** las tarjetas se archivan (no se borran) para preservar históricos y permitir pagar saldos pendientes. Toda acción sobre resúmenes revalida la app completa (`/` layout) por su impacto en `/dashboard`, `/egresos` y `/cambios`.

---

## Movimientos, listados y filtros (`src/server/actions/movements.ts`, `src/server/queries.ts`)

- **Edición de movimientos (`updateMovement`):** rehace el plan de cuotas conservando `paid` y `paid_date` emparejando por número de cuota. Rechaza bajar la cantidad de cuotas por debajo de `highestPaidNumber`. No permite cambiar `kind` ni editar movimientos de tipo `exchange` (`EDITABLE_KINDS`).
- **Una sola pasada en `queryMovementsView`:** trae los movimientos que pasan el `WHERE` una sola vez para calcular `statusCounts` (antes del filtro de estado), `totals` cuota por cuota, orden y paginación. En `"Cargar más"` (móvil) saltea el cálculo de totales.
- **Fuente de verdad en URL (`FILTER_DEFAULTS` en `src/lib/movement-query.ts`):** centraliza valores por defecto, serialización de enlaces y conteo de filtros activos (`sort` y `page` no cuentan como filtro activo). Egresos ordena por `due` por defecto; ingresos por `date`.
- **Escape en `LIKE`:** en búsquedas de texto libre se escapan `\`, `%` y `_` (con `\` primero) para evitar comodines literales.
- **Filtro `?por=pago` (`dateField: "paid"`):** usado en los enlaces desde `/informes` para filtrar por fecha de pago de cuota en lugar de `movement.date`.

---

## Informes (`src/lib/reports-pnl.ts`, `src/lib/reports-cashflow.ts`, `src/lib/report-query.ts`)

- **Ingresos vs Gastos:** arranca en los últimos 12 meses y moneda `"Todo en pesos"`, agrupa por `paid_date` y calcula variación % en servidor trayendo un mes previo al rango (con tope defensivo de 60 meses).
- **Flujo de caja:** arranca en 3 meses cerrados + mes en curso mixto (pagado hasta hoy + impago hasta fin de mes) + 6 meses proyectados (o vista semanal de 3 meses en ventanas móviles de 7 días). Oculta filtros de categoría/tarjeta/importe/buscador para no distorsionar el saldo global.
- **Bloque `"Atrasado:"`:** las cuotas vencidas impagas (`dueDate < today`) se muestran aparte, pero su saldo neto sí se descuenta al calcular alertas de saldo negativo futuro.
