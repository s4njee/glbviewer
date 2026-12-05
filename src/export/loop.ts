import type { Viewer } from '../viewer/Viewer'
import { dataUrlToBytes } from './bytes'
import { buildPalette, GifWriter, sampleFrame } from './gif'
import { canEncodeWebp, muxAnimatedWebp } from './webp'
import { reviewSize, type ReviewPresentation } from './presentation'

export type LoopFormat = 'gif' | 'webp'

export const LOOP_FORMATS: readonly LoopFormat[] = ['gif', 'webp']

export const MIN_LOOP_FRAMES = 4
export const MAX_LOOP_FRAMES = 120
export const DEFAULT_LOOP_FRAMES = 30
export const DEFAULT_LOOP_FPS = 15
export const DEFAULT_LOOP_WIDTH = 640

export interface LoopExportOptions {
  format: LoopFormat
  frames: number
  fps: number
  /** Output width in pixels; height follows the viewport's aspect ratio. */
  width: number
  height?: number
  presentation?: ReviewPresentation
  /**
   * Colour composited under every frame. GIF has no real alpha channel, so a
   * background is required there; WebP keeps alpha when this is null.
   */
  background: string | null
  signal?: AbortSignal
  /** WebP quality, 0..1. Ignored for GIF. */
  quality?: number
  onProgress?: (phase: LoopPhase, done: number, total: number) => void
}

export type LoopPhase = 'palette' | 'encode'

export interface LoopExportResult {
  format: LoopFormat
  frames: number
  width: number
  height: number
  bytes: Uint8Array
  /** Whether the recorded loop was the clip rather than a turntable orbit. */
  clip: boolean
}

/** Lets the browser paint between frames so the status line actually updates. */
const yieldToUi = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/** Carry fractional delay across frames, so the encoded loop matches its length. */
export const frameDelay = (i: number, fps: number, unit: number) =>
  unit * (Math.round(((i + 1) * 1000) / fps / unit) - Math.round((i * 1000) / fps / unit))

/**
 * Records one loop of the model and returns an encoded animated GIF or WebP.
 *
 * GIF runs the capture twice: once to sample colours for a shared palette, and
 * once to quantise and compress. That costs a second render pass but keeps
 * memory flat — holding raw frames for a 120-frame export would run into the
 * hundreds of megabytes. WebP needs only one pass, because the browser's own
 * encoder hands back compressed stills that this just re-containers.
 */
export async function exportLoop(
  viewer: Viewer,
  options: LoopExportOptions,
): Promise<LoopExportResult> {
  const frames = Math.round(options.frames)
  const width = Math.round(options.width)
  const height = options.height ?? Math.max(2, Math.round(width / viewer.viewportAspect))
  reviewSize(width, height, 1920)
  if (frames < MIN_LOOP_FRAMES || frames > MAX_LOOP_FRAMES || !Number.isFinite(frames))
    throw new Error('Choose between 4 and 120 loop frames')
  const fps = Math.min(60, Math.max(5, options.fps))
  const delayMs = 1000 / fps
  const clip = viewer.loopIsClip
  const capture = {
    frames,
    width,
    height,
    background: options.background,
    signal: options.signal,
    presentation: options.presentation,
  }

  if (options.format === 'webp') {
    if (!canEncodeWebp()) {
      throw new Error('this browser cannot encode WebP from a canvas — try GIF')
    }
    const stills: Uint8Array[] = []
    await viewer.captureLoop(capture, async (canvas, i) => {
      stills.push(dataUrlToBytes(canvas.toDataURL('image/webp', options.quality ?? 0.85)))
      options.onProgress?.('encode', i + 1, frames)
      await yieldToUi()
    })
    const bytes = muxAnimatedWebp(stills, {
      width,
      height,
      delayMs,
      frameDelaysMs: stills.map((_, i) => frameDelay(i, fps, 1)),
    })
    return { format: 'webp', frames: stills.length, width, height, bytes, clip }
  }

  // Pass 1 — sample colours across the whole loop for one shared palette.
  const samples: Int32Array[] = []
  await viewer.captureLoop(capture, async (canvas, i) => {
    const ctx = canvas.getContext('2d')!
    samples.push(sampleFrame(ctx.getImageData(0, 0, width, height).data))
    options.onProgress?.('palette', i + 1, frames)
    await yieldToUi()
  })
  const total = samples.reduce((n, s) => n + s.length, 0)
  const merged = new Int32Array(total)
  let offset = 0
  for (const s of samples) {
    merged.set(s, offset)
    offset += s.length
  }

  // Pass 2 — quantise and compress each frame as it is rendered.
  const writer = new GifWriter({ width, height, delayMs }, buildPalette(merged))
  await viewer.captureLoop(capture, async (canvas, i) => {
    const ctx = canvas.getContext('2d')!
    writer.addFrame(ctx.getImageData(0, 0, width, height).data, frameDelay(i, fps, 10))
    options.onProgress?.('encode', i + 1, frames)
    await yieldToUi()
  })

  if (!writer.frameCount) throw new Error('could not capture frames')
  return { format: 'gif', frames: writer.frameCount, width, height, bytes: writer.finish(), clip }
}
