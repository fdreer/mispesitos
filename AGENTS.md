<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Proyecto y stack

**Mis Pesitos**: app web self-hosted de finanzas personales en Argentina (`ARS` / `USD`, copy y UI en español rioplatense, formato `es-AR`).
- **Stack:** Next.js 16 (App Router, React 19 + React Compiler), TypeScript, Tailwind CSS v4, `@base-ui/react` (shadcn `base-nova`, **sin Radix UI**), Drizzle ORM + Postgres 17 (RLS), Better Auth, Recharts, Zod v4, Vitest, servidor MCP (`/api/mcp`).
- **Paquetes:** `pnpm`. Ver `docs/tecnicas/` para detalles profundos de DB, auth, dominio, UI, testing e infraestructura.

## Comandos

- Dev: `pnpm dev` (puerto `3100`) o `pnpm dev:docker` (levanta Postgres y genera `.env.local`).
- Verificación: `pnpm typecheck`, `pnpm lint`, `pnpm test` (unitarios), `pnpm test:db` (Postgres real de `.env.local`; **nunca contra datos reales**), `pnpm build`.
- DB: `pnpm db:generate` (migración Drizzle), `pnpm db:setup` (roles + migraciones idempotentes).
- Cape: `pnpm cape:sync` (espeja el proyecto local de Cape en `docs/cape/` y regenera `tokens.json` y `README.md`), `pnpm cape:import` (importa `docs/cape/project/` al workspace local de Cape en otra Mac).

## Base de datos, RLS y dominio

- **Roles:** `DATABASE_URL` usa `app_user` (sin `BYPASSRLS`/`SUPERUSER`, validado en runtime por `src/lib/rls-guard.ts`). `MIGRATION_DATABASE_URL` (`postgres`) es sólo para migraciones y `db:setup`.
- **Aislamiento:** toda query o escritura de usuario corre dentro de `withUser(userId, (tx) => ...)` (`src/db/client.ts`). En pantallas con varias lecturas, agrupar en **una sola** transacción `withUser` con `Promise.all` (`src/server/page-data.ts`).
- **Dinero y precisión:** montos en **centavos (`bigint`)**. Los `numeric` de Postgres llegan como `string` desde Drizzle: no convertirlos a `Number` en formularios.
- **Reglas clave:** criterio de lo percibido para saldos (`selectBalances` en SQL); categorías y tarjetas se **archivan**, no se borran; categorías en árbol de máx. 2 niveles y movimientos sólo en hojas; `movement.rate` es `NULL` salvo en `kind = 'exchange'`; cuotas con tarjeta siguen el estado/vencimiento de su `card_statement`.

## Auth, Server Actions y MCP

- **Acceso privado:** la primera cuenta es `admin` y cierra el registro; el resto entra por invitación (`src/auth.ts`). Guards en `src/server/session.ts`: `requireUser`, `requireAdmin` (consulta rol en DB, no en cookie cache) y `requireSettings`.
- **Server Actions:** devuelven `ActionResult` (`src/server/actions/result.ts`), validan con Zod (`src/lib/schemas.ts`) y revalidan con `src/server/actions/revalidate.ts`. Módulos de servidor llevan `import "server-only"`.
- **MCP (`src/server/mcp/`):** respeta tokens `read` vs `write`. Si cambiás reglas de negocio o consultas, verificá paridad en las tools MCP.

## UI, estilos y móvil

- **Tema oscuro único:** sin `.dark` ni `next-themes`. Por contraste, todo control con estado debe cambiar el color de la etiqueta (`Fog` → `Mist` → `Paper`) y no depender sólo del fondo.
- **Componentes y CSS:** usar `@base-ui/react` (no Radix). `src/app/globals.css` usa `source(none)` + `@source "../"` (Tailwind sólo escanea `src/`).
- **Diseño (Cape):** se usa el servidor MCP de Cape para diseñar y mantener páginas, componentes y tokens. Al seguir un diseño de Cape o pasarlo a código, leer sus valores exactos (`read_tokens`, `read_styles`, `read_frame`, `read_image`) y mantener coherencia con las reglas de este repo (tema oscuro único, `@base-ui/react`, Tailwind v4 y contraste `Fog` → `Mist` → `Paper`). Luego de editar componentes, páginas o tokens desde el MCP de Cape y posteriormente actualizar el código de la app, ejecutar siempre `pnpm cape:sync` para mantener `docs/cape/` sincronizado en el repositorio (en otra Mac tras hacer `git pull`, usar `pnpm cape:import` para actualizar el workspace local de Cape).
- **Móvil y PWA:** riel lateral en desktop; barra inferior + hoja `Más` en móvil. `QuickAddSheet` carga catálogos bajo demanda (`loadQuickAddData`), no en el layout.
- **Loading skeletons:** al agregar, quitar o reordenar bloques de layout en una página, actualizar su skeleton en `src/components/page-skeletons.tsx` (o `src/app/(app)/tarjetas/[cardId]/loading.tsx` / `src/app/(app)/ajustes/usuarios/loading.tsx`) para mantener desktop y móvil sincronizados. Toda página nueva con UI debe tener su `loading.tsx`.
- **Suspense en navegador automatizado:** la pestaña debe estar visible/en foco (`requestAnimationFrame` se pausa en pestañas ocultas y congela el skeleton).

## Testing

- Unitarios (`src/**/*.test.ts(x)`): corren en `node`; los tests de componentes declaran `// @vitest-environment jsdom` en la línea 1.
- DB (`src/**/*.db.test.ts`): corren en serie con `pnpm test:db`.
- Antes de cerrar una tarea: correr `pnpm typecheck`, `pnpm lint` y `pnpm test` (sumar `pnpm test:db` si cambiaste schema, RLS, queries o actions).
