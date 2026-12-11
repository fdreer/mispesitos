# Mis Pesitos

App web de finanzas personales, privada y self-hosted: ingresos, egresos en cuotas, tarjetas de crédito por resumen, compra y venta de dólares, informes y flujo de caja.

La primera cuenta que se crea queda como administradora y cierra el registro público; el resto entra sólo por invitación. Cada persona ve únicamente sus propias finanzas.

- [Instalar](#instalar)
- [Operación](#operación)
- [Acceso privado e invitaciones](#acceso-privado-e-invitaciones)
- [Desarrollo local](#desarrollo-local)

## Instalar

### Con un agente de código

Pegá esta instrucción en Claude Code, Codex, Antigravity, Cursor o tu agente preferido:

> Instalá Mis Pesitos en esta máquina con Docker Compose: verificá que Docker esté corriendo, preguntame carpeta, puerto (default `3000`) y si necesito `BETTER_AUTH_URL`, cloná `https://github.com/fdreer/mispesitos.git`, creá `.env` sólo si cambié algún default (sin definir contraseñas ni secretos, se generan solos), compilá la imagen (`docker build -t ghcr.io/fdreer/mispesitos:latest .`), corré `docker compose up -d` y verificá `docker compose ps -a` y `http://127.0.0.1:<puerto>/api/health`.

### macOS / Linux

```bash
git clone https://github.com/fdreer/mispesitos.git && cd mispesitos
docker build -t ghcr.io/fdreer/mispesitos:latest .
docker compose up -d
```

### Windows (PowerShell)

```powershell
git clone https://github.com/fdreer/mispesitos.git; cd mispesitos
docker build -t ghcr.io/fdreer/mispesitos:latest .
docker compose up -d
```

Abrí `http://localhost:3000` y creá la cuenta de administrador. Las contraseñas de Postgres y el secreto de sesiones se generan automáticamente en el primer arranque.

## Operación

### Variables opcionales (`.env`)

| Variable | Por defecto |
|---|---|
| `APP_PORT` | `3000` |
| `MISPESITOS_VERSION` | `latest` |
| `BETTER_AUTH_URL` | `http://localhost:3000` |

### Actualizar

```bash
git pull
docker build -t ghcr.io/fdreer/mispesitos:latest .
docker compose up -d
```

### Backup

```bash
docker compose exec db pg_dump -U postgres -Fc -f /tmp/mispesitos.dump mispesitos
docker compose cp db:/tmp/mispesitos.dump ./mispesitos.dump
```

### Restaurar

```bash
docker compose up -d
docker compose stop app
docker compose cp ./mispesitos.dump db:/tmp/restore.dump
docker compose exec db pg_restore -U postgres -d mispesitos --clean --if-exists /tmp/restore.dump
docker compose start app
```

### Verificar estado

```bash
docker compose ps -a
docker compose logs migrate
curl -fsS http://127.0.0.1:3000/api/health   # Windows PowerShell: curl.exe -fsS ...
```

## Acceso privado e invitaciones

- **Primera cuenta = admin:** cierra el registro público automáticamente.
- **Invitaciones:** desde `/ajustes/usuarios` (un solo uso, vencen a los 7 días).
- **Aislamiento:** cada usuario ve únicamente sus datos (RLS en Postgres).

## Desarrollo local

```bash
pnpm install
pnpm dev:docker
```

Abre la app en `http://localhost:3100` con Postgres en Docker y `.env.local` generado automáticamente.

Sin Docker: copiá `.env.example` a `.env.local` (`DATABASE_URL` como `app_user` y `MIGRATION_DATABASE_URL` como `postgres`) y corré:

```bash
pnpm db:setup
pnpm dev
```

```bash
pnpm test
pnpm test:db
pnpm typecheck
pnpm lint
pnpm build
```

## Licencia

MIT. Ver [LICENSE](LICENSE).
