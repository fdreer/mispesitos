# Pendientes, decisiones abiertas y deuda conocida

Estado vivo y acotado de lo que falta o se decidió dejar afuera deliberadamente en **Mis Pesitos**. Lo que ya está construido vive en el [README](../README.md) y las decisiones de implementación en [notas-tecnicas.md](notas-tecnicas.md).

---

## 1. Decisiones de producto / alcance abierto

No se resuelven mirando el código; requieren una definición explícita:

- **Mensaje de error en `saveSettings` (`src/server/actions/settings.ts`):** hoy devuelve un mensaje genérico ante cualquier error de Postgres, a diferencia de `createCategory` que distingue códigos con `src/lib/db-errors.ts`.
- **Límite de negocio para el tipo de cambio:** sólo existe la cota de columna (`numeric(12,4)`, hasta `99.999.999,9999`). Definir un techo razonable para evitar errores de tipeo es una decisión de producto.
- **Tema claro:** la app tiene un único tema oscuro (`:root` sin `.dark` ni `next-themes`). Soportar dos temas es alcance nuevo.
- **Acciones menores fuera de alcance actual:** acción masiva `"Pagar todos los vencidos"` en listados, y gesto de deslizar para pagar en tarjetas móviles (descartado para no interferir con el scroll vertical ni el gesto de volver atrás).

---

## 2. Deuda técnica conocida

### Base de datos y dominio
- **Borrar un usuario con movimientos categorizados falla:** la cascada desde `user` llega a `category` antes que a `movement` y choca contra `ON DELETE RESTRICT` de `movement → category` (migración `0002`). Hoy no existe pantalla de "borrar cuenta", pero `deleteUser` de `better-auth` lo encontrará al habilitarse. Mientras tanto, el borrado manual requiere eliminar cuotas, luego movimientos y después el resto.
- **Migraciones `0006` y `0008` no idempotentes:** usan `ADD CONSTRAINT` / `DROP CONSTRAINT` sin `IF EXISTS`. No afecta a `drizzle-kit` ni a `db-setup.mjs` (no reaplican migraciones registradas), pero no pueden ejecutarse dos veces a mano.
- **`installmentInput.amountCents` admite `0`:** el total del movimiento exige `> 0`, pero una cuota individual puede ser `0` (p. ej. 1 peso en 120 cuotas). No produce descuadres porque `installmentsSumMatches` valida la suma; cambiarlo requiere ajustar antes `buildInstallments`.

### Frontend y UX
- **Carrera acotada en `movement-pagination.tsx`:** al ser Server Component, arma enlaces desde la prop `query`; clickear una página en la ventana de milisegundos mientras viaja un cambio de filtro navega a la URL anterior y descarta ese filtro.
- **`logDbError` sólo cubre Server Actions:** las lecturas en `src/server/queries.ts` no llevan `try/catch` (un fallo durante el render lo loguea Next en crudo; sus parámetros son IDs y fechas, no payloads de escritura).
- **Eje X de gráficos:** muestra la clave cruda del mes (`2026-08`) en lugar de formato corto localizado (`ago 26`).

### Infraestructura y seguridad
- **Rate limit de `better-auth` en memoria:** se reinicia con cada deploy y no se comparte entre réplicas (suficiente para instancia única).
- **Sin `Content-Security-Policy`:** `next.config.ts` envía `nosniff`, `X-Frame-Options`, `Referrer-Policy` y `Permissions-Policy`, pero una CSP estricta con Next requiere nonces por request.
- **`/api/health` no consulta Postgres:** sólo confirma que el proceso Node responde.

---

## 3. Verificaciones pendientes

- **Suite de base de datos (`pnpm test:db`):** correrla periódicamente contra una base **descartable** (nunca contra producción ni datos reales) para verificar los tests de RLS, triggers, tarjetas, categorías e informes.
- **Escenarios visuales con datasets grandes / casos borde en navegador real:**
  - Paginación con más de 20 movimientos (rango `"21–40 de N"`, atenuado de `LinkPending` en escritorio y `"Cargar más"` en móvil).
  - Bloque `"Atrasado:"` y movimientos en USD / cambios de divisa dentro de `/informes` (cubiertos por tests unitarios y de componente, no inspeccionados visualmente con datos reales).
  - Ejes Y de gráficos con montos de 8+ cifras dentro del ancho disponible.
