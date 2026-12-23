// Genera, una sola vez por instalación, las contraseñas de Postgres que
// necesitan `db`, `migrate` y `app`, y las deja en SECRETS_DIR (un volumen
// compartido sólo por esos servicios). Así `docker compose up -d` no exige
// ningún secreto y no existe una contraseña por defecto conocida.
//
// - Si POSTGRES_PASSWORD / APP_USER_PASSWORD llegan por entorno, mandan y se
//   escriben en el archivo.
// - Si el archivo ya existe, se conserva (correr esto en cada `up` no cambia nada).
// - Si no, se genera una al azar (hex: viaja en URLs sin escapar nada).
//
// Corre como root sólo para dejar los dueños correctos: el archivo de Postgres
// lo lee el usuario `postgres` (gid 70) de la imagen oficial y el `node`
// (uid 1000) de esta; el de app_user sólo `node`.

import { randomBytes } from "node:crypto"
import { chmodSync, chownSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

const NODE_UID = 1000
const NODE_GID = 1000
const POSTGRES_GID = 70

export const APP_USER_PASSWORD_PATTERN = /^[A-Za-z0-9_-]{16,}$/

export function validateAppUserPassword(password) {
  if (!APP_USER_PASSWORD_PATTERN.test(password)) {
    throw new Error(
      "APP_USER_PASSWORD tiene que tener al menos 16 caracteres y sólo letras, números, '-' o '_'. Generá una con: openssl rand -hex 24",
    )
  }
}

const DEFAULT_SECRETS = [
  { file: "postgres-password", env: "POSTGRES_PASSWORD", gid: POSTGRES_GID, validate: null },
  {
    file: "app-user-password",
    env: "APP_USER_PASSWORD",
    gid: NODE_GID,
    validate: validateAppUserPassword,
  },
]

function readExisting(path) {
  try {
    return readFileSync(path, "utf8").trim()
  } catch {
    return ""
  }
}

export function initSecrets({
  dir = process.env.SECRETS_DIR || "/secrets",
  env = process.env,
  applyOwnership = true,
  log = console.log,
} = {}) {
  const prevUmask = process.umask(0o077)
  try {
    mkdirSync(dir, { recursive: true, mode: 0o750 })

    for (const { file, env: envName, gid, validate } of DEFAULT_SECRETS) {
      const path = join(dir, file)
      const fromEnv = env[envName]?.trim() ?? ""
      const existing = readExisting(path)

      let value = existing
      let origin = "existente, sin cambios"
      if (fromEnv) {
        value = fromEnv
        origin = fromEnv === existing ? "de la variable, sin cambios" : `tomada de ${envName}`
      } else if (!existing) {
        value = randomBytes(24).toString("hex")
        origin = "generada"
      }

      if (validate) validate(value)

      if (value !== existing) {
        writeFileSync(path, value, { mode: 0o440 })
      }
      if (applyOwnership) chownSync(path, NODE_UID, gid)
      chmodSync(path, 0o440)
      log(`✓ ${file}: ${origin}`)
    }

    if (applyOwnership) chownSync(dir, NODE_UID, POSTGRES_GID)
    chmodSync(dir, 0o750)
  } finally {
    process.umask(prevUmask)
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  try {
    initSecrets()
  } catch (error) {
    console.error("✗ No se pudieron preparar los secretos:", error)
    process.exit(1)
  }
}
