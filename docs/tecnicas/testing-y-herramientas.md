# Testing y herramientas de desarrollo

Configuración de Vitest (suite unitaria y de base de datos), cobertura y linting.

---

## Suite unitaria (`pnpm test`, `vitest.config.ts`)

- Incluye `src/**/*.test.ts` y `src/**/*.test.tsx`, excluyendo `**/*.db.test.ts` por sufijo.
- Corre en entorno `node` por defecto; los tests de componentes declaran `// @vitest-environment jsdom` en su primera línea para no pagar el costo de `jsdom` en el resto de la suite.
- Timeout de **20 s** para dar margen a pruebas exhaustivas (como `splitAmount`) en máquinas con carga.
- **Cobertura (`pnpm test:coverage`):** usa `@vitest/coverage-v8`. Reporta únicamente los archivos importados por la suite unitaria (`src/db/**` y gran parte de `src/server/actions/**` se ejercitan en `pnpm test:db`).

## Suite de base de datos (`pnpm test:db`, `vitest.db.config.ts`)

- Corre `src/**/*.db.test.ts` **en serie** (`fileParallelism: false`) contra un Postgres real porque los archivos comparten tablas.
- Timeouts: **30 s** por test y **60 s** por hook.
- Mapea `"server-only"` a `node_modules/server-only/empty.js` (imitando la condición `react-server` de Next.js) para poder importar `src/db/client.ts` desde Vitest.
- Lee `.env.local` vía `dotenv-cli`. **No correr nunca contra una base con datos reales**, ya que siembra y borra filas con IDs fijos.

## Linting y typecheck (`eslint.config.mjs`)

- `pnpm lint` ejecuta ESLint (`eslint-config-next/core-web-vitals` + `typescript`) ignorando `.next/**`, `out/**`, `build/**`, `next-env.d.ts`, `coverage/**` y `.claude/**`.
- `pnpm typecheck` ejecuta `tsc --noEmit`.
