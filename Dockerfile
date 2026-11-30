# Mis Pesitos — imagen self-hosted única.
#
# Por defecto arranca la app (server.js de la build standalone de Next).
# La misma imagen cubre los otros dos pasos de docker-compose.yml:
#   node scripts/init-secrets.mjs  genera las contraseñas (servicio `secrets`)
#   node scripts/db-setup.mjs      roles, migraciones y app_user (servicio `migrate`)

FROM node:24-alpine AS base
WORKDIR /app
# pnpm en la versión exacta de `packageManager` de package.json.
RUN corepack enable

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# node_modules plano (como npm) y no el de symlinks de pnpm: con el layout
# de pnpm, el trazado de la build standalone deja afuera dependencias que Next
# resuelve en runtime (p. ej. @swc/helpers) y server.js no arranca. Fuera de
# Docker el proyecto sigue usando el layout normal de pnpm.
RUN pnpm install --frozen-lockfile --node-linker=hoisted

# Sobre `deps` y no copiando node_modules: hereda la capa tal cual en vez de
# duplicarla (la copia sola tardaba 7–13 s en CI).
FROM deps AS builder
COPY . .
# SKIP_TYPECHECK=1 saltea el chequeo de tipos de `next build` (~16 s). Sólo lo
# pasa el CI, donde el job `verify` ya corrió `tsc` y es requisito para
# publicar. Una build local lo sigue haciendo.
ARG SKIP_TYPECHECK=0
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone \
    SKIP_TYPECHECK=${SKIP_TYPECHECK}
# Valores de mentira SOLO para compilar: src/db/client.ts y better-auth los
# exigen al cargar los módulos, pero ninguna página se prerenderiza contra la
# base. Los de verdad llegan en runtime por variables de entorno.
#
# `next build` directo y no `pnpm build`: antes de correr un script, pnpm
# verifica las dependencias y, como el proyecto no declara node-linker
# hoisted, reinstala node_modules con symlinks y vuelve el problema de arriba.
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build" \
    BETTER_AUTH_SECRET="build-only-secret-not-used-at-runtime-0000" \
    BETTER_AUTH_URL="http://localhost:3000" \
    ./node_modules/.bin/next build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
COPY --from=builder --chown=node:node /app/public ./public
# Los scripts de scripts/ corren fuera de Next: ni el migrador de drizzle ni el
# driver `postgres` (que Next empaqueta dentro de sus chunks) quedan en el
# node_modules de la build standalone.
COPY --from=deps --chown=node:node /app/node_modules/drizzle-orm ./node_modules/drizzle-orm
COPY --from=deps --chown=node:node /app/node_modules/postgres ./node_modules/postgres
# Runtime del selector de categorías del MCP (src/server/mcp/widgets): se lee
# del disco y se inlinea en el HTML del widget, así que el trazado de Next no
# lo ve.
COPY --from=deps --chown=node:node /app/node_modules/@modelcontextprotocol/ext-apps/dist/src/app-with-deps.js ./node_modules/@modelcontextprotocol/ext-apps/dist/src/app-with-deps.js
COPY --chown=node:node drizzle ./drizzle
COPY --chown=node:node scripts/db-setup.mjs ./scripts/db-setup.mjs
COPY --chown=node:node scripts/init-secrets.mjs ./scripts/init-secrets.mjs
COPY --chown=node:node scripts/docker-entrypoint.sh ./docker-entrypoint.sh
RUN sed -i 's/\r$//' ./docker-entrypoint.sh && chmod +x ./docker-entrypoint.sh && mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 3000
CMD ["./docker-entrypoint.sh"]
