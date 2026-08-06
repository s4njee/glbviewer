import type { Viewer } from '../viewer/Viewer'
import { buildPalette, GifWriter, sampleFrame } from './gif'
import { canEncodeWebp, muxAnimatedWebp } from './webp'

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
  /**
   * Colour composited under every frame. GIF has no real alpha channel, so a
   * background is required there; WebP keeps alpha when this is null.
   */
  background: string | null
  /** Base name for the download, typically the model's file name. */
  fileName: string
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
  bytes: number
  /** Whether the recorded loop was the clip rather than a turntable orbit. */
  clip: boolean
}

/** Lets the browser paint between frames so the status line actually updates. */
const yieldToUi = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

function download(bytes: Uint8Array, fileName: string, mime: string): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  // Revoking immediately can race the download in some browsers; one turn is
  // enough for the click to have been handed off.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function baseName(fileName: string): string {
  return (fileName || 'view').replace(/\.(glb|gltf|fbx|obj|stl|usdz).*$/i, '')
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const comma = dataUrl.indexOf(',')
  const binary = atob(dataUrl.slice(comma + 1))
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out
}

/**
 * Records one loop of the model and downloads it as an animated GIF or WebP.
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
  const height = Math.max(2, Math.round(width / viewer.viewportAspect))
  const delayMs = 1000 / Math.max(1, options.fps)
  const clip = viewer.loopIsClip
  const capture = { frames, width, height, background: options.background }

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
    const bytes = muxAnimatedWebp(stills, { width, height, delayMs })
    download(bytes, `${baseName(options.fileName)}-loop.webp`, 'image/webp')
    return { format: 'webp', frames: stills.length, width, height, bytes: bytes.length, clip }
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
    writer.addFrame(ctx.getImageData(0, 0, width, height).data)
    options.onProgress?.('encode', i + 1, frames)
    await yieldToUi()
  })

  const bytes = writer.finish()
  download(bytes, `${baseName(options.fileName)}-loop.gif`, 'image/gif')
  return { format: 'gif', frames: writer.frameCount, width, height, bytes: bytes.length, clip }
}
