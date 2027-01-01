// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type MockCtxState = "suspended" | "running" | "interrupted" | "closed"

class MockAudioContext {
  static instances: MockAudioContext[] = []
  static lastOptions: AudioContextOptions | undefined
  static decodeImpl: (buf: ArrayBuffer) => Promise<AudioBuffer> = async () =>
    ({ duration: 0.25 }) as AudioBuffer

  state: MockCtxState = "suspended"
  sampleRate = 44100
  destination = {} as AudioDestinationNode
  resume = vi.fn(async () => {
    this.state = "running"
  })
  decodeAudioData = vi.fn((buf: ArrayBuffer) => MockAudioContext.decodeImpl(buf))
  startedSources: Array<{ buffer: AudioBuffer | null; startArg: number | undefined; volume?: number }> = []
  private lastGainValue = 1

  constructor(options?: AudioContextOptions) {
    MockAudioContext.instances.push(this)
    MockAudioContext.lastOptions = options
  }

  createBuffer(channels: number, length: number, sampleRate: number): AudioBuffer {
    return { numberOfChannels: channels, length, sampleRate } as AudioBuffer
  }

  createGain(): GainNode {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const gainRef = this
    const node = {
      gain: {
        set value(v: number) {
          gainRef.lastGainValue = v
        },
        get value() {
          return gainRef.lastGainValue
        },
      },
      connect: vi.fn((target: unknown) => target),
    }
    return node as unknown as GainNode
  }

  createBufferSource(): AudioBufferSourceNode {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this
    const node = {
      buffer: null as AudioBuffer | null,
      connect: vi.fn((target: unknown) => target),
      start: vi.fn((when?: number) => {
        self.startedSources.push({
          buffer: node.buffer,
          startArg: when,
          volume: self.lastGainValue,
        })
      }),
    }
    return node as unknown as AudioBufferSourceNode
  }
}

async function loadFreshModule() {
  vi.resetModules()
  return import("./click-sound")
}

async function flushPromises() {
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
}

describe("click-sound", () => {
  beforeEach(() => {
    MockAudioContext.instances = []
    MockAudioContext.lastOptions = undefined
    MockAudioContext.decodeImpl = async () => ({ duration: 0.25 }) as AudioBuffer
    vi.stubGlobal("AudioContext", MockAudioContext)
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(16),
      })),
    )
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("uses interactive latencyHint when creating AudioContext", async () => {
    const { preloadSound } = await loadFreshModule()
    await preloadSound("click")
    expect(MockAudioContext.lastOptions).toEqual({ latencyHint: "interactive" })
  })

  it("prefetches and decodes all sounds immediately on installSoundUnlock", async () => {
    const { installSoundUnlock } = await loadFreshModule()
    installSoundUnlock()
    await flushPromises()

    expect(fetch).toHaveBeenCalledTimes(3)
    expect(fetch).toHaveBeenCalledWith("/sounds/click-v1.m4a")
    expect(fetch).toHaveBeenCalledWith("/sounds/cancel-v1.m4a")
    expect(fetch).toHaveBeenCalledWith("/sounds/success-v1.m4a")

    const ctx = MockAudioContext.instances[0]
    expect(ctx.decodeAudioData).toHaveBeenCalledTimes(3)
  })

  it("plays immediately with start(0) once preloaded", async () => {
    const { installSoundUnlock, playSound } = await loadFreshModule()
    installSoundUnlock()
    await flushPromises()

    const ctx = MockAudioContext.instances[0]
    playSound("click")
    expect(ctx.startedSources).toHaveLength(1)
    expect(ctx.startedSources[0].startArg).toBe(0)
    expect(ctx.startedSources[0].volume).toBe(0.18)
  })

  it("re-resumes AudioContext when interrupted or suspended on subsequent gestures and visibilitychange", async () => {
    const { installSoundUnlock } = await loadFreshModule()
    installSoundUnlock()
    await flushPromises()

    const ctx = MockAudioContext.instances[0]

    // First tap unlocks and primes
    window.dispatchEvent(new Event("pointerdown"))
    expect(ctx.resume).toHaveBeenCalledTimes(1)
    expect(ctx.startedSources).toHaveLength(1) // 1-sample silent prime buffer

    // Simulate iOS interrupting audio after backgrounding
    ctx.state = "interrupted"
    window.dispatchEvent(new Event("touchend"))
    expect(ctx.resume).toHaveBeenCalledTimes(2)

    // Simulate suspended when returning to foreground
    ctx.state = "suspended"
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true })
    document.dispatchEvent(new Event("visibilitychange"))
    expect(ctx.resume).toHaveBeenCalledTimes(3)
  })

  it("reuses cached raw bytes when decodeAudioData fails before unlock", async () => {
    MockAudioContext.decodeImpl = async () => {
      throw new Error("decode blocked before gesture")
    }
    const { preloadSound } = await loadFreshModule()
    await preloadSound("click")
    expect(fetch).toHaveBeenCalledTimes(1)

    MockAudioContext.decodeImpl = async () => ({ duration: 0.25 }) as AudioBuffer
    await preloadSound("click")
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it("drops stale async playback if decoding takes longer than 500ms", async () => {
    let resolveDecode!: (buf: AudioBuffer) => void
    MockAudioContext.decodeImpl = () =>
      new Promise<AudioBuffer>((resolve) => {
        resolveDecode = resolve
      })

    const { playSound } = await loadFreshModule()
    playSound("click")
    await flushPromises()

    vi.advanceTimersByTime(600)
    resolveDecode({ duration: 0.25 } as AudioBuffer)
    await flushPromises()

    const ctx = MockAudioContext.instances[0]
    expect(ctx.startedSources).toHaveLength(0)
  })
})
