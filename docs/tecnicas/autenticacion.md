# Autenticación, sesiones y acceso privado

Reglas de seguridad, control de acceso y manejo de sesiones con `better-auth`.

---

## Registro privado e invitaciones (`src/auth.ts`, `src/server/access.ts`)

- **Cierre de registro en el servidor:** la validación de instalación privada vive en `databaseHooks.user.create.before` de `better-auth` (no sólo en la UI), cubriendo llamadas directas a `/api/auth/sign-up/email`.
- **Primer usuario administrador:** en una instalación vacía, el primer registro recibe `role: "admin"`. Ante una carrera simultánea, el índice único `user_single_admin` rechaza el segundo `INSERT`.
- **Campos protegidos:** `role` y `disabledAt` se declaran en `user.additionalFields` con `input: false` para impedir que lleguen manipulados desde el formulario de registro.
- **Invitaciones:** el token en claro se muestra una sola vez al generarlo; en base sólo se guarda su hash. Al consumirse (`databaseHooks.user.create.after`), se vincula al usuario creado usando el `invitationId` registrado en el contexto del request y se invalida la cookie de invitación (`maxAge: 0`).
- **Rollback en `GET` y `POST`:** `src/app/api/auth/[...all]/route.ts` envuelve tanto `GET` (callback OAuth) como `POST` (alta con correo/contraseña) con `runWithInviteClaimContext`. Si el alta falla después del hook `before`, se libera el reclamo con `releaseInvitationClaim(invitationId, claimedAt)`.

## Google OAuth opcional (`src/auth.ts`)

- **Activación condicional:** Google se habilita únicamente cuando `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` están definidas (`isGoogleOAuthEnabled()`). Convive con email/contraseña; si faltan, la UI y el backend funcionan exactamente igual que sin OAuth.
- **Invitaciones híbridas:**
  - Si hay cookie `mp_invitacion`, se reclama esa invitación con `claimInvitation(token, email)` (si no coincide o es inválida, devuelve `INVITE_INVALID` sin borrar la cookie para permitir reintentar).
  - Si no hay cookie y el alta llega por el callback OAuth verificado (`newUser.emailVerified` y `ctx.path === "/callback/:id"`), se intenta `claimInvitationByEmail(email)` sobre invitaciones vigentes **con correo fijo** (`email IS NOT NULL`). Las invitaciones abiertas (`email IS NULL`) siguen requiriendo el link. El alta con contraseña nunca reclama invitaciones por correo sin cookie.
- **Vinculación automática:** `account.accountLinking` está activo con `trustedProviders: ["google"]`, `requireLocalEmailVerified: false` y `updateUserInfoOnLink: true`. Como la instalación es privada y los usuarios creados con email/contraseña tienen `emailVerified = false`, desactivar esa exigencia permite vincular Google automáticamente a cuentas existentes del mismo correo: Better Auth marca `emailVerified = true` y actualiza `name` e `image` con el perfil de Google al vincular (sin tocar `email` ni volver a pisar esos campos en inicios de sesión posteriores).
- **URI de callback:** `<BETTER_AUTH_URL>/api/auth/callback/google` (ej. `http://localhost:3100/api/auth/callback/google` en desarrollo).

## Sesiones, caché y revocación (`src/auth.ts`, `src/server/session.ts`)

- **Caché de sesión en cookie (`cookieCache`):** la sesión (con los datos del usuario) viaja firmada en una cookie con `maxAge: 60` s, acompañada del plugin `nextCookies()` (siempre último en `plugins`) para permitir que `auth.api` escriba cookies desde Server Actions. Evita consultar `session` + `user` en cada request.
- **Costo del caché:** deshabilitar un usuario o cambiar su rol puede tardar hasta 60 s en reflejarse en una sesión abierta. Para mitigarlo, `requireAdmin` relee el rol directamente desde la base de datos en lugar de confiar sólo en la cookie.
- **Revocación de acceso:** deshabilitar un usuario borra sus sesiones activas (`src/server/access.ts`), bloquea nuevos inicios de sesión en `databaseHooks.session.create.before`, y `src/server/session.ts` verifica `disabledAt` devolviendo `null` (sin redirigir) para evitar bucles entre `/login` y `/dashboard`.
- **Memoización por request:** la lectura de sesión y ajustes en `src/server/session.ts` usa `React.cache` para no duplicar consultas entre el layout de `(app)` y cada página. Fuera de un render de React (tests), se ejecuta directamente sin caché.
