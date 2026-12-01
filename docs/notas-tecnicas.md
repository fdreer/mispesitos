# Notas técnicas y decisiones de implementación

Índice modular de las decisiones técnicas, invariantes de dominio, seguridad e infraestructura de **Mis Pesitos**. Leé únicamente el archivo correspondiente al área en la que vas a trabajar para minimizar el contexto cargado.

| Documento | Qué cubre |
|---|---|
| [Base de datos, migraciones y RLS](tecnicas/base-de-datos.md) | Roles (`app_user` vs `postgres`), pool y prepared statements, `withUser` con pipelining (`page-data.ts`), saldo en SQL, índices parciales, `db-setup.mjs`, triggers y constraints (`0011`–`0016`). |
| [Autenticación y acceso privado](tecnicas/autenticacion.md) | Registro privado en hooks de `better-auth`, primer admin único, campos protegidos, invitaciones hasheadas, `cookieCache` (60 s), `React.cache` y revocación de acceso. |
| [Reglas de negocio y consultas](tecnicas/dominio-y-consultas.md) | Criterio de lo percibido, TC sólo en cambios y respaldo oficial con `after()`, categorías en árbol, tarjetas y resúmenes (`usd_paid_ars_cents`), edición de movimientos, `queryMovementsView` e informes. |
| [UI, sistema visual y móvil](tecnicas/ui-y-frontend.md) | Paleta oscura tipo Linear y regla de contraste, migración a `@base-ui/react`, Tailwind `source(none)`, límites de Suspense (+ caveat de `rAF` en pestañas ocultas), PWA y carga rápida móvil diferida. |
| [Infraestructura, Docker y CI](tecnicas/infraestructura-y-deploy.md) | Build `standalone`, Dockerfile único, secretos sin configuración (`init-secrets.mjs`), endurecimiento de Compose, checklist pre-deploy y pipeline multi-arch de GitHub Actions. |
| [Testing y herramientas](tecnicas/testing-y-herramientas.md) | Suites de Vitest (`pnpm test` vs `pnpm test:db`), cobertura y configuración de ESLint. |

Para lo que todavía está pendiente, decisiones abiertas y deuda técnica conocida, ver [PENDIENTES.md](PENDIENTES.md).
