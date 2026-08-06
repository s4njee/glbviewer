import { describe, expect, it } from 'vitest'
import { muxAnimatedWebp } from './webp'

const ascii = (bytes: Uint8Array, start: number, length = 4): string =>
  String.fromCharCode(...bytes.subarray(start, start + length))

function u32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]! |
      (bytes[offset + 1]! << 8) |
      (bytes[offset + 2]! << 16) |
      (bytes[offset + 3]! << 24)) >>>
    0
  )
}

function u24(bytes: Uint8Array, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16)
}

/** Builds a still WebP with the given image chunks, as a canvas would. */
function still(chunks: Array<[string, number[]]>): Uint8Array {
  const parts: number[] = []
  for (const [fourCC, payload] of chunks) {
    const size = payload.length
    parts.push(...Array.from(fourCC, (c) => c.charCodeAt(0)))
    parts.push(size & 255, (size >> 8) & 255, (size >> 16) & 255, (size >>> 24) & 255)
    parts.push(...payload)
    if (size & 1) parts.push(0) // pad to even
  }
  const body = [...Array.from('WEBP', (c) => c.charCodeAt(0)), ...parts]
  return Uint8Array.from([
    ...Array.from('RIFF', (c) => c.charCodeAt(0)),
    body.length & 255,
    (body.length >> 8) & 255,
    (body.length >> 16) & 255,
    (body.length >>> 24) & 255,
    ...body,
  ])
}

const LOSSY = still([['VP8 ', [1, 2, 3, 4, 5, 6]]])
const LOSSY_ALPHA = still([
  ['ALPH', [9, 9]],
  ['VP8 ', [1, 2, 3, 4]],
])
const LOSSLESS = still([['VP8L', [7, 7, 7, 7]]])

/** Walks the chunk list of the muxed result. */
function chunksOf(file: Uint8Array): Array<{ fourCC: string; start: number; size: number }> {
  const out = []
  let offset = 12
  while (offset + 8 <= file.length) {
    const fourCC = ascii(file, offset)
    const size = u32(file, offset + 4)
    out.push({ fourCC, start: offset + 8, size })
    offset += 8 + size + (size & 1)
  }
  return out
}

describe('muxAnimatedWebp', () => {
  it('produces a RIFF/WEBP container whose declared size matches the payload', () => {
    const bytes = muxAnimatedWebp([LOSSY, LOSSY], { width: 40, height: 30, delayMs: 100 })
    expect(ascii(bytes, 0)).toBe('RIFF')
    expect(ascii(bytes, 8)).toBe('WEBP')
    expect(u32(bytes, 4)).toBe(bytes.length - 8)
  })

  it('emits VP8X then ANIM then one ANMF per frame, in that order', () => {
    const bytes = muxAnimatedWebp([LOSSY, LOSSY, LOSSY], { width: 8, height: 8, delayMs: 40 })
    const order = chunksOf(bytes).map((c) => c.fourCC)
    expect(order).toEqual(['VP8X', 'ANIM', 'ANMF', 'ANMF', 'ANMF'])
  })

  it('writes canvas size as width-1 / height-1, per the spec', () => {
    const bytes = muxAnimatedWebp([LOSSY], { width: 320, height: 240, delayMs: 100 })
    const vp8x = chunksOf(bytes).find((c) => c.fourCC === 'VP8X')!
    expect(u24(bytes, vp8x.start + 4)).toBe(319)
    expect(u24(bytes, vp8x.start + 7)).toBe(239)
  })

  it('sets the animation flag, and the alpha flag only when a frame has alpha', () => {
    const opaque = muxAnimatedWebp([LOSSY], { width: 8, height: 8, delayMs: 100 })
    const withAlpha = muxAnimatedWebp([LOSSY_ALPHA], { width: 8, height: 8, delayMs: 100 })
    const flagsOf = (bytes: Uint8Array) =>
      bytes[chunksOf(bytes).find((c) => c.fourCC === 'VP8X')!.start]!
    expect(flagsOf(opaque) & 0x02).toBe(0x02)
    expect(flagsOf(opaque) & 0x10).toBe(0)
    expect(flagsOf(withAlpha) & 0x10).toBe(0x10)
  })

  it('defaults to looping forever', () => {
    const bytes = muxAnimatedWebp([LOSSY], { width: 8, height: 8, delayMs: 100 })
    const anim = chunksOf(bytes).find((c) => c.fourCC === 'ANIM')!
    expect(bytes[anim.start + 4]! | (bytes[anim.start + 5]! << 8)).toBe(0)
  })

  it('carries the per-frame duration into each ANMF', () => {
    const bytes = muxAnimatedWebp([LOSSY, LOSSY], { width: 8, height: 8, delayMs: 66 })
    for (const anmf of chunksOf(bytes).filter((c) => c.fourCC === 'ANMF')) {
      expect(u24(bytes, anmf.start + 12)).toBe(66)
    }
  })

  it('disables blending, so an alpha frame overwrites rather than smearing', () => {
    const bytes = muxAnimatedWebp([LOSSY_ALPHA, LOSSY_ALPHA], {
      width: 8,
      height: 8,
      delayMs: 100,
    })
    for (const anmf of chunksOf(bytes).filter((c) => c.fourCC === 'ANMF')) {
      // Bit 1 set = do not blend; bit 0 clear = do not dispose.
      expect(bytes[anmf.start + 15]! & 0x02).toBe(0x02)
      expect(bytes[anmf.start + 15]! & 0x01).toBe(0)
    }
  })

  it('copies the alpha chunk alongside the bitstream', () => {
    const bytes = muxAnimatedWebp([LOSSY_ALPHA], { width: 8, height: 8, delayMs: 100 })
    const anmf = chunksOf(bytes).find((c) => c.fourCC === 'ANMF')!
    // Frame header is 16 bytes, then the frame's own chunks.
    expect(ascii(bytes, anmf.start + 16)).toBe('ALPH')
  })

  it('accepts lossless frames', () => {
    const bytes = muxAnimatedWebp([LOSSLESS], { width: 8, height: 8, delayMs: 100 })
    const anmf = chunksOf(bytes).find((c) => c.fourCC === 'ANMF')!
    expect(ascii(bytes, anmf.start + 16)).toBe('VP8L')
  })

  it('rejects input that is not a WebP, and empty input', () => {
    expect(() => muxAnimatedWebp([], { width: 8, height: 8, delayMs: 100 })).toThrow(/no frames/)
    const junk = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(() => muxAnimatedWebp([junk], { width: 8, height: 8, delayMs: 100 })).toThrow(
      /not a WebP/,
    )
    const empty = still([['EXIF', [1, 2]]])
    expect(() => muxAnimatedWebp([empty], { width: 8, height: 8, delayMs: 100 })).toThrow(
      /no image data/,
    )
  })
})
