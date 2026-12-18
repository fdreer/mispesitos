"use client"

export type SoundName = "click" | "cancel" | "success"

const SRC: Record<SoundName, string> = {
  click: "/sounds/click-v1.m4a",
  cancel: "/sounds/cancel-v1.m4a",
  success: "/sounds/success-v1.m4a",
}

const DEFAULT_VOLUME: Record<SoundName, number> = {
  click: 0.18,
  cancel: 0.2,
  success: 0.32,
}

let ctx: AudioContext | null = null
const buffers = new Map<SoundName, AudioBuffer>()
const loading = new Map<SoundName, Promise<void>>()

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  ctx ??= new Ctor()
  return ctx
}

/** Descarga y decodifica un sonido una sola vez. Idempotente. */
export function preloadSound(name: SoundName): Promise<void> {
  const c = getCtx()
  if (!c) return Promise.resolve()
  let p = loading.get(name)
  if (!p) {
    p = fetch(SRC[name])
      .then((r) => r.arrayBuffer())
      .then((data) => c.decodeAudioData(data))
      .then((b) => {
        buffers.set(name, b)
      })
      .catch(() => {
        loading.delete(name)
      })
    loading.set(name, p)
  }
  return p
}

/** Reproduce un sonido. Falla en silencio si el audio no está disponible. */
export function playSound(name: SoundName, volume = DEFAULT_VOLUME[name]): void {
  const c = getCtx()
  if (!c) return
  if (c.state === "suspended") void c.resume()
  const buffer = buffers.get(name)
  if (!buffer) {
    // Aún no decodificado: lo cargamos y lo reproducimos apenas esté listo.
    void preloadSound(name).then(() => {
      if (buffers.has(name)) playSound(name, volume)
    })
    return
  }
  const src = c.createBufferSource()
  const gain = c.createGain()
  gain.gain.value = volume
  src.buffer = buffer
  src.connect(gain).connect(c.destination)
  src.start()
}

export const preloadClickSound = () => preloadSound("click")
export const playClick = (volume?: number) => playSound("click", volume)

let unlockInstalled = false

/**
 * Los navegadores bloquean el audio hasta que hay un gesto del usuario. Al
 * primer toque/tecla creamos el contexto, lo reanudamos y precargamos todo, así
 * los sonidos disparados después de una acción asíncrona (guardar) suenan.
 */
export function installSoundUnlock(): void {
  if (typeof window === "undefined" || unlockInstalled) return
  unlockInstalled = true
  const unlock = () => {
    const c = getCtx()
    if (c?.state === "suspended") void c.resume()
    for (const name of Object.keys(SRC) as SoundName[]) void preloadSound(name)
    window.removeEventListener("pointerdown", unlock)
    window.removeEventListener("keydown", unlock)
  }
  window.addEventListener("pointerdown", unlock)
  window.addEventListener("keydown", unlock)
}
