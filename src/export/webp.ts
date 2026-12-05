/**
 * An animated-WebP muxer.
 *
 * Browsers ship a WebP *encoder* (via `canvas.toBlob('image/webp')`) but no way
 * to animate one. Each still it produces is a RIFF container wrapping a VP8 or
 * VP8L bitstream — exactly the payload an ANMF frame chunk expects. So this
 * file does no image compression at all: it unwraps each still and rewraps the
 * bitstreams in an animated container.
 *
 * Layout per the WebP container spec:
 *
 *   RIFF....WEBP
 *     VP8X  flags + canvas size
 *     ANIM  background colour + loop count
 *     ANMF  offset, size, duration, then the frame's own image chunks
 *     ANMF  …
 */

/** A chunk lifted out of a still WebP file. */
interface Chunk {
  fourCC: string
  payload: Uint8Array
}

const ASCII = (text: string): Uint8Array => Uint8Array.from(text, (c) => c.charCodeAt(0) & 255)

function readFourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset]!,
    bytes[offset + 1]!,
    bytes[offset + 2]!,
    bytes[offset + 3]!,
  )
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]! |
      (bytes[offset + 1]! << 8) |
      (bytes[offset + 2]! << 16) |
      (bytes[offset + 3]! << 24)) >>>
    0
  )
}

/** Walks the RIFF chunk list of a still WebP file. */
function readChunks(file: Uint8Array): Chunk[] {
  if (file.length < 12 || readFourCC(file, 0) !== 'RIFF' || readFourCC(file, 8) !== 'WEBP') {
    throw new Error('not a WebP file')
  }
  const chunks: Chunk[] = []
  let offset = 12
  while (offset + 8 <= file.length) {
    const fourCC = readFourCC(file, offset)
    const size = readU32LE(file, offset + 4)
    const start = offset + 8
    const end = Math.min(start + size, file.length)
    chunks.push({ fourCC, payload: file.subarray(start, end) })
    // Chunks are padded to an even length; the pad byte is not counted in size.
    offset = start + size + (size & 1)
  }
  return chunks
}

/**
 * The image payload of a still: the VP8/VP8L bitstream, preceded by its ALPH
 * chunk when the encoder split alpha out into one. Anything else the still
 * carries (VP8X, EXIF, ICCP) is container metadata the animation replaces.
 */
function imageChunksOf(file: Uint8Array): Chunk[] {
  const chunks = readChunks(file).filter(
    (c) => c.fourCC === 'ALPH' || c.fourCC === 'VP8 ' || c.fourCC === 'VP8L',
  )
  if (!chunks.some((c) => c.fourCC === 'VP8 ' || c.fourCC === 'VP8L')) {
    throw new Error('WebP frame has no image data')
  }
  return chunks
}

function hasAlpha(file: Uint8Array): boolean {
  // Lossy alpha lives in its own chunk; VP8L always carries an alpha channel.
  return readChunks(file).some((c) => c.fourCC === 'ALPH' || c.fourCC === 'VP8L')
}

/** Little-endian 24-bit, the width of most fields in the animation chunks. */
function u24(value: number): number[] {
  return [value & 255, (value >> 8) & 255, (value >> 16) & 255]
}

function chunk(fourCC: string, payload: Uint8Array): Uint8Array {
  const size = payload.length
  const padded = size + (size & 1)
  const out = new Uint8Array(8 + padded)
  out.set(ASCII(fourCC), 0)
  out.set([size & 255, (size >> 8) & 255, (size >> 16) & 255, (size >>> 24) & 255], 4)
  out.set(payload, 8)
  return out
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

export interface WebpOptions {
  width: number
  height: number
  /** Per-frame duration in milliseconds. */
  delayMs: number
  frameDelaysMs?: readonly number[]
  /** 0 loops forever. */
  loops?: number
}

/**
 * Muxes still WebP files — one per frame, all the same size — into a single
 * animated WebP. Frames must come from the same encoder settings; mixing
 * lossy and lossless stills is allowed by the format and works here.
 */
export function muxAnimatedWebp(stills: Uint8Array[], options: WebpOptions): Uint8Array {
  if (stills.length === 0) throw new Error('no frames to mux')
  const { width, height, delayMs } = options

  const anmfChunks = stills.map((still, index) => {
    const payload = concat([
      Uint8Array.from([
        ...u24(0), // frame x/2
        ...u24(0), // frame y/2
        ...u24(width - 1),
        ...u24(height - 1),
        ...u24(Math.max(0, Math.round(options.frameDelaysMs?.[index] ?? delayMs))),
        // Bit 1 = blending method, bit 0 = disposal. Every frame here is a
        // complete full-canvas image, so it must *overwrite* the previous one
        // (blend off). Left blending on, a model exported with alpha would
        // composite over its own previous frames and smear into a trail.
        0x02,
      ]),
      ...imageChunksOf(still).map((c) => chunk(c.fourCC, c.payload)),
    ])
    return chunk('ANMF', payload)
  })

  const alpha = stills.some(hasAlpha)
  const vp8x = chunk(
    'VP8X',
    Uint8Array.from([
      // bit 1 = animation, bit 4 = alpha.
      0x02 | (alpha ? 0x10 : 0x00),
      0,
      0,
      0,
      ...u24(width - 1),
      ...u24(height - 1),
    ]),
  )

  const loops = options.loops ?? 0
  const anim = chunk('ANIM', Uint8Array.from([0, 0, 0, 0, loops & 255, (loops >> 8) & 255]))

  const body = concat([ASCII('WEBP'), vp8x, anim, ...anmfChunks])
  const riffSize = body.length
  return concat([
    ASCII('RIFF'),
    Uint8Array.from([
      riffSize & 255,
      (riffSize >> 8) & 255,
      (riffSize >> 16) & 255,
      (riffSize >>> 24) & 255,
    ]),
    body,
  ])
}

/**
 * Whether this browser's canvas can encode WebP at all. Safari only gained
 * canvas WebP output recently, and silently hands back a PNG data URL when it
 * cannot — so this checks the returned MIME type rather than trusting the call.
 */
export function canEncodeWebp(): boolean {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 1
    canvas.height = 1
    return canvas.toDataURL('image/webp').startsWith('data:image/webp')
  } catch {
    return false
  }
}
