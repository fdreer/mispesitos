"use client"

export type SoundName = "click" | "cancel" | "success"

const SRC: Record<SoundName, string> = {
  click: "/sounds/click-v1.m4a",
  cancel: "/sounds/cancel-v1.m4a",
  success: "/sounds/success-v1.m4a",
}

const SOUND_NAMES = Object.keys(SRC) as SoundName[]

const DEFAULT_VOLUME: Record<SoundName, number> = {
  click: 0.18,
  cancel: 0.2,
  success: 0.32,
}

const MAX_PLAY_DELAY_MS = 500

let ctx: AudioContext | null = null
const rawBuffers = new Map<SoundName, ArrayBuffer>()
const rawLoading = new Map<SoundName, Promise<ArrayBuffer | null>>()
const buffers = new Map<SoundName, AudioBuffer>()
const loading = new Map<SoundName, Promise<void>>()

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null
  if (ctx) return ctx
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  try {
    ctx = new Ctor({ latencyHint: "interactive" })
  } catch {
    ctx = new Ctor()
  }
  return ctx
}

function resumeContext(c: AudioContext): void {
  if (c.state === "running") return
  try {
    const p = c.resume()
    if (p && typeof p.catch === "function") p.catch(() => {})
  } catch {
    // Algunos navegadores lanzan si se llama fuera de un gesto.
  }
}

/**
 * En iOS Safari, reproducir un buffer silencioso de 1 muestra dentro del gesto
 * del usuario despierta el hardware de audio y evita el retraso del primer sonido.
 */
function primeContext(c: AudioContext): void {
  try {
    const silent = c.createBuffer(1, 1, c.sampleRate)
    const src = c.createBufferSource()
    src.buffer = silent
    src.connect(c.destination)
    src.start(0)
  } catch {
    // Ignorar si el navegador bloquea la reproducción todavía.
  }
}

function fetchRaw(name: SoundName): Promise<ArrayBuffer | null> {
  const cached = rawBuffers.get(name)
  if (cached) return Promise.resolve(cached)
  let p = rawLoading.get(name)
  if (!p) {
    p = fetch(SRC[name])
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((data) => {
        if (data) rawBuffers.set(name, data)
        else rawLoading.delete(name)
        return data
      })
      .catch(() => {
        rawLoading.delete(name)
        return null
      })
    rawLoading.set(name, p)
  }
  return p
}

function startBuffer(c: AudioContext, buffer: AudioBuffer, volume: number): void {
  const src = c.createBufferSource()
  const gain = c.createGain()
  gain.gain.value = volume
  src.buffer = buffer
  src.connect(gain).connect(c.destination)
  src.start(0)
}

/** Descarga y decodifica un sonido una sola vez. Idempotente. */
export function preloadSound(name: SoundName): Promise<void> {
  if (buffers.has(name)) return Promise.resolve()
  const c = getCtx()
  if (!c) return fetchRaw(name).then(() => undefined)
  let p = loading.get(name)
  if (!p) {
    p = fetchRaw(name)
      .then((data) => {
        if (!data) {
          loading.delete(name)
          return
        }
        // slice(0) porque decodeAudioData desvincula el ArrayBuffer original:
        // si falla antes del primer gesto, conservamos los bytes para reintentar.
        return c.decodeAudioData(data.slice(0)).then((b) => {
          buffers.set(name, b)
          rawBuffers.delete(name)
          rawLoading.delete(name)
        })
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
  resumeContext(c)
  const buffer = buffers.get(name)
  if (!buffer) {
    const requestedAt = Date.now()
    void preloadSound(name).then(() => {
      if (Date.now() - requestedAt > MAX_PLAY_DELAY_MS) return
      const decoded = buffers.get(name)
      if (!decoded) return
      resumeContext(c)
      startBuffer(c, decoded, volume)
    })
    return
  }
  startBuffer(c, buffer, volume)
}

export const preloadClickSound = () => preloadSound("click")
export const playClick = (volume?: number) => playSound("click", volume)

let unlockInstalled = false
let primed = false

/**
 * Los navegadores móviles bloquean la reproducción hasta un gesto del usuario y
 * vuelven a suspender (o interrumpir en iOS) el AudioContext al pasar la app a
 * segundo plano. Precargamos y decodificamos apenas monta la app y mantenemos
 * listeners livianos para reactivar el contexto al instante en cada gesto.
 */
export function installSoundUnlock(): void {
  if (typeof window === "undefined" || unlockInstalled) return
  unlockInstalled = true

  for (const name of SOUND_NAMES) void preloadSound(name)

  const unlock = () => {
    const c = getCtx()
    if (!c) return
    if (c.state !== "running") {
      resumeContext(c)
      primeContext(c)
      primed = true
    } else if (!primed) {
      primeContext(c)
      primed = true
    }
    if (buffers.size < SOUND_NAMES.length) {
      for (const name of SOUND_NAMES) void preloadSound(name)
    }
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === "visible" && ctx && ctx.state !== "running") {
      resumeContext(ctx)
    }
  }

  window.addEventListener("pointerdown", unlock, { capture: true, passive: true })
  window.addEventListener("touchend", unlock, { capture: true, passive: true })
  window.addEventListener("keydown", unlock, { capture: true, passive: true })
  document.addEventListener("visibilitychange", onVisibilityChange)
}
