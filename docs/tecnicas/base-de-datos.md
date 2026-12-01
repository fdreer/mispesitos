# Base de datos, migraciones y RLS

Decisiones de persistencia, aislamiento por usuario, pooling y rendimiento de consultas en Postgres 17 + Drizzle ORM.

---

## Roles y RLS (`DATABASE_URL` vs `MIGRATION_DATABASE_URL`)

- **`DATABASE_URL`** conecta como `app_user`, un rol sin `BYPASSRLS` ni `SUPERUSER` que no puede ejecutar DDL. Es la única conexión que usa la aplicación (`src/db/client.ts`).
- **`MIGRATION_DATABASE_URL`** conecta como `postgres` (dueño de las tablas) y sólo se usa para migraciones (`drizzle.config.ts`) y puesta a punto (`scripts/db-setup.mjs`).
- **Guard en runtime (`src/lib/rls-guard.ts`):** se ejecuta en el primer `withUser()`, consulta `pg_roles` y aborta con excepción si el rol de `DATABASE_URL` tiene `BYPASSRLS` o `SUPERUSER`.
- **`withUser(userId, fn)` (`src/db/client.ts`):** abre una transacción, fija `request.jwt.claims` con `{ sub: userId }` (`set_config(..., true)`) y cambia a `SET LOCAL ROLE authenticated` antes de correr `fn(tx)`.

## Pool de conexiones y prepared statements (`src/db/client.ts`)

- El pool de `postgres.js` es configurable por entorno: `DATABASE_POOL_MAX` (default `10`), `DATABASE_IDLE_TIMEOUT` (`20` s) y `DATABASE_CONNECT_TIMEOUT` (`10` s).
- **Prepared statements activados por defecto** (Postgres directo, sin pooler). Sólo hay que definir `DATABASE_PREPARE=false` si se corre detrás de PgBouncer en modo transaction.
- **Singleton en desarrollo:** en `NODE_ENV === "development"` el cliente se guarda en `globalThis.__mispesitosSql` para que HMR no abra un pool nuevo en cada recarga. No se hace en tests para no heredar un cliente ya cerrado con `end()`.

## Lecturas agrupadas y rendimiento (`src/server/page-data.ts`, `src/server/queries.ts`)

- **Una transacción `withUser` por pantalla:** `src/server/page-data.ts` agrupa las lecturas de `/dashboard`, `/informes`, `/tarjetas` y `/tarjetas/[cardId]` en una única transacción `withUser` usando `Promise.all` (pipelining de `postgres.js` sobre la misma conexión). Evita agotar el pool cuando varias consultas corren en paralelo.
- **Saldo en SQL (`selectBalances` / `getBalances`):** calcula los saldos acumulados en ARS y USD directamente en Postgres respetando el criterio de lo percibido (`<= today` y `>= initialBalanceDate`), sin traer todo el historial al servidor Node. El dashboard sólo lee los 12 meses necesarios para los gráficos.
- **Índices compuestos y parciales:**
  - `0013_indices_listados_y_filtros.sql`: índices `(user_id, kind, date)` y `(user_id, kind, amount_cents)` en `movement`.
  - `0016_indices_parciales_cuotas.sql`: índices parciales en `installment` para pagadas `(user_id, paid_date) WHERE paid = true` e impagas `(user_id, due_date) WHERE paid = false`, más `(user_id, period)` en `card_statement`.

## Puesta a punto y migraciones (`scripts/db-setup.mjs`, `drizzle/`)

El script corre en cada `docker compose up` (servicio `migrate`) y con `pnpm db:setup`, en tres pasos idempotentes:

1. Crea los roles `anon` y `authenticated` (`NOLOGIN`) si no existen.
2. Aplica las migraciones de `./drizzle` con el migrador de `drizzle-orm` (sin necesitar `drizzle-kit` en producción).
3. Si está definida `APP_USER_PASSWORD`, habilita `LOGIN` y asigna la contraseña a `app_user`.

### Snapshot ausente `drizzle/meta/0001_snapshot.json`
- La migración `0001_rls_tablas_de_auth.sql` se escribió a mano (RLS puro, sin cambios de esquema) y se agregó al journal sin generar snapshot.
- `drizzle-kit` sigue la cadena por `prevId` (`0002` apunta directo a `0000`), por lo que `check`, `up`, `generate` y `migrate` funcionan normalmente. No se repone artificialmente para no reescribir historia ya aplicada.

## Integridad y triggers en base de datos

- **Precisión numérica:** los campos `numeric` de Postgres llegan como `string` desde Drizzle; en formularios se pasan sin convertir a `Number` para no perder precisión. Los importes monetarios se guardan en centavos (`bigint`).
- **FK compuestas:** incluyen `user_id` (y `kind` cuando corresponde), impidiendo referencias cruzadas entre usuarios o tipos de movimiento.
- **Categorías en árbol (`0011`):** triggers que garantizan árbol de máximo 2 niveles y que todo movimiento apunte únicamente a una categoría hoja. Son `CONSTRAINT TRIGGER DEFERRABLE INITIALLY DEFERRED` para permitir crear la primera subcategoría y migrar los movimientos del padre dentro de la misma transacción. La FK al padre usa `ON DELETE NO ACTION` (no `RESTRICT`) para no romper el borrado en cascada desde `user`.
- **Tarjetas y resúmenes (`0012`):** triggers diferidos (`installment_matches_statement`) que garantizan que toda cuota con tarjeta comparta estado de pago y vencimiento con su resumen, y un trigger `BEFORE` que congela un resumen pagado.
- **Restricciones y permisos (`0014`):** `CHECK` y `UNIQUE` en `movement` e `installment` (`amount_cents > 0` en movimiento, `>= 0` en cuota, `number >= 1`, `UNIQUE(movement_id, number)`), y `REVOKE` de `PUBLIC`/`anon` sobre `check_installment_statement`.
- **Tipo de cambio sólo en cambios (`0015`):** `movement.rate` es `NULL` en ingresos/egresos y obligatorio (`> 0`) únicamente cuando `kind = 'exchange'`. En `card_statement`, el pago en pesos de consumos en dólares guarda el total exacto en `usd_paid_ars_cents` (no una tasa). `user_settings` guarda el respaldo de la última cotización oficial (`last_official_buy`, `last_official_sell`, `last_official_at`).
