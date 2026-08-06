/**
 * Keyframe breakdown: turning an animated clip into N evenly spaced poses.
 * Pure sampling maths plus one canvas helper — no three.js, no framework, so
 * the sampling rules are testable without a GPU (plan decision D12).
 */

export const MIN_KEYFRAMES = 2
export const MAX_KEYFRAMES = 64
export const DEFAULT_KEYFRAMES = 8

/** Width in CSS pixels of the filmstrip thumbnails. */
export const THUMBNAIL_WIDTH = 192

export interface Keyframe {
  index: number
  /** Seconds into the clip this pose was sampled at. */
  time: number
  /** PNG data URL of the rendered pose; empty when the capture failed. */
  url: string
}

/** Coerces any user input to a usable frame count. */
export function clampKeyframeCount(count: number): number {
  if (!Number.isFinite(count)) return DEFAULT_KEYFRAMES
  return Math.min(MAX_KEYFRAMES, Math.max(MIN_KEYFRAMES, Math.round(count)))
}

/**
 * N evenly spaced sample times across a clip. The last sample lands one step
 * short of `duration`: a looping clip's end pose is its start pose, so
 * including both endpoints would spend a frame on a duplicate.
 */
export function sampleTimes(duration: number, count: number): number[] {
  const n = clampKeyframeCount(count)
  if (!(duration > 0)) return new Array<number>(n).fill(0)
  const step = duration / n
  return Array.from({ length: n }, (_, i) => i * step)
}

/**
 * Downscales a rendered canvas to a thumbnail data URL. Returns null when the
 * source is already small enough or a 2D context is unavailable (jsdom), which
 * tells the caller to fall back to the full-size capture.
 */
export function thumbnailFrom(source: HTMLCanvasElement, maxWidth: number): string | null {
  const sw = source.width
  const sh = source.height
  if (!sw || !sh || sw <= maxWidth) return null
  const scale = maxWidth / sw
  const canvas = document.createElement('canvas')
  canvas.width = maxWidth
  canvas.height = Math.max(1, Math.round(sh * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

/** Zero-padded frame file name, e.g. `helmet-frame-003.png`. */
export function keyframeFileName(base: string, index: number): string {
  const name = (base || 'view').replace(/\.(glb|gltf).*$/i, '')
  return `${name}-frame-${String(index + 1).padStart(3, '0')}.png`
}
