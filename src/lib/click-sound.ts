"use client"

const SRC = "/sounds/click-v1.m4a"

let ctx: AudioContext | null = null
let buffer: AudioBuffer | null = null
let loading: Promise<void> | null = null

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  ctx ??= new Ctor()
  return ctx
}

/** Descarga y decodifica el sonido una sola vez. Idempotente. */
export function preloadClickSound(): Promise<void> {
  const c = getCtx()
  if (!c) return Promise.resolve()
  loading ??= fetch(SRC)
    .then((r) => r.arrayBuffer())
    .then((data) => c.decodeAudioData(data))
    .then((b) => {
      buffer = b
    })
    .catch(() => {
      loading = null
    })
  return loading
}

/** Reproduce el click. Falla en silencio si el audio no está disponible. */
export function playClick(volume = 0.6): void {
  const c = getCtx()
  if (!c) return
  if (c.state === "suspended") void c.resume()
  if (!buffer) {
    void preloadClickSound()
    return
  }
  const src = c.createBufferSource()
  const gain = c.createGain()
  gain.gain.value = volume
  src.buffer = buffer
  src.connect(gain).connect(c.destination)
  src.start()
}
