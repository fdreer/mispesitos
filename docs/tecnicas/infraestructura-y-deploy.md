# Infraestructura, Docker, deploy y CI

Build de Next.js, contenedores, manejo automático de secretos, checklist de producción y pipeline de GitHub Actions.

---

## Next.js y Docker (`next.config.ts`, `Dockerfile`)

- **Build standalone:** en Docker se compila con `NEXT_OUTPUT=standalone` para generar `.next/standalone/server.js` con el mínimo de `node_modules`. Fuera de Docker no se activa porque `next start` no sirve builds standalone.
- **Imagen única para `secrets`, `app` y `migrate`:**
  - En `deps` se instala con `--node-linker=hoisted` porque con symlinks de pnpm el trazado standalone omite dependencias resueltas en runtime; por el mismo motivo se ejecuta `next build` directo y no `pnpm build`.
  - `drizzle-orm` y `postgres` se copian aparte en la imagen final: los scripts de `scripts/` corren fuera de Next, y ni el migrador entra en el trazado ni el driver queda en `node_modules` (Next lo empaqueta en sus chunks). Sin `postgres`, `migrate` falla con `ERR_MODULE_NOT_FOUND`.
- **Runtime:** `app` corre como usuario `node` (`1000`), y su entrypoint genera `BETTER_AUTH_SECRET` en `/app/data/auth-secret` (volumen `appdata`) si no llega por entorno.
- **Headers de seguridad (`next.config.ts`):** envía `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin` y `Permissions-Policy`. HSTS queda a cargo del reverse proxy.

---

## Secretos sin configuración (`scripts/init-secrets.mjs`, `docker-compose.yml`)

- El servicio `secrets` corre antes que `db` y deja en el volumen `secrets`:
  - `postgres-password` (`1000:70`, `0440`) — `70` es el usuario `postgres` de la imagen oficial.
  - `app-user-password` (`1000:1000`, `0440`) — `1000` es `node`.
  - Carpeta `1000:70` con permisos `0750`.
  - Corre como root sin red y sólo con `CHOWN`, `DAC_OVERRIDE` y `FOWNER`.
- **Prioridad:** variable de entorno (`POSTGRES_PASSWORD`, `APP_USER_PASSWORD`) > archivo existente > valor generado (`randomBytes(24)` en hex). Re-ejecutarlo es idempotente.
- **Armado de URLs:** `db` usa `POSTGRES_PASSWORD_FILE`; `migrate` y el entrypoint de `app` construyen las URLs con `DB_HOST`/`DB_PORT`/`DB_NAME` (default `db:5432/mispesitos`) salvo que reciban `MIGRATION_DATABASE_URL`/`DATABASE_URL` explícitas (desarrollo local).
- **Migración de instalaciones viejas:** si la contraseña generada falla con `28P01`, `db-setup.mjs` prueba la contraseña fija heredada (`mispesitos_postgres_local_only`) y, si entra, ejecuta `ALTER ROLE postgres` hacia la nueva.
- **Escape de contraseñas:** los `ALTER ROLE` escapan `'` → `''` y la URL de `postgres` usa `encodeURIComponent`. La de `app_user` mantiene un alfabeto seguro porque el entrypoint la inserta en la URL sin escapar.
- **Endurecimiento en Compose:** `app` y `migrate` usan `cap_drop: ALL` y `no-new-privileges`; `app` usa `init: true` (tini) para propagar `SIGTERM`. El puerto de `app` se publica en `127.0.0.1` por defecto (`APP_BIND_ADDRESS`) para no saltear `ufw` vía reglas iptables de Docker. Los logs rotan (`json-file`, 3 × 10 MB). En servidores conviene fijar `MISPESITOS_VERSION` en lugar de seguir `latest`.

---

## Checklist antes de desplegar (lo que falla en prod y no en dev)

1. **Volumen `secrets` vs `pgdata`:** nunca borrar `secrets` conservando `pgdata` (desincroniza las contraseñas).
2. **Dos cadenas de conexión fuera de Docker:** si `DATABASE_URL` apunta al rol dueño en vez de `app_user`, el guard de RLS aborta en la primera consulta.
3. **Contraseña de `app_user` fuera de Docker:** correr `pnpm db:setup` con `APP_USER_PASSWORD` antes de iniciar la app.
4. **`BETTER_AUTH_URL` exacto:** debe coincidir con el esquema y dominio público detrás del reverse proxy; si no, `better-auth` rechaza requests con `INVALID_ORIGIN` y genera links de invitación rotos.
5. **Un solo `X-Forwarded-For` en el reverse proxy:** con una cadena (`$proxy_add_x_forwarded_for`), `better-auth` no resuelve la IP y el rate limit de login pasa a ser un cupo compartido.
6. **Nunca correr `pnpm test:db` contra producción:** siembra y borra filas con IDs fijos sobre la base configurada en `.env.local`.

---

## CI (`.github/workflows/docker.yml`)

- **`verify` y `build` en paralelo, `merge` depende de ambos:** ningún tag (`latest`, `sha-*`, semver) se publica si fallan lint, typecheck o tests unitarios. En PRs compila sin publicar. Cambios exclusivos en `**.md`, `docs/**`, `.env.example` o `LICENSE` no disparan el workflow.
- **Multi-arquitectura nativa (sin QEMU):** `linux/amd64` en `ubuntu-latest` y `linux/arm64` en `ubuntu-24.04-arm` (gratuito en repos públicos; dejaría de serlo si el repo pasara a privado). El lockfile ya incluye binarios `linux-*-musl`.
- **Sin caché de capas de BuildKit:** exportarla a GHA tardaba 75–114 s por arquitectura para ahorrar sólo ~22 s de `pnpm install`. Además `builder` parte de `deps`, y el CI pasa `SKIP_TYPECHECK=1` (`typescript.ignoreBuildErrors`) porque `verify` ya ejecutó `tsc`.
- No corre `pnpm test:db` (requeriría levantar un servicio `postgres` con los roles).
