import { describe, expect, it } from 'vitest'
import { buildPalette, GifWriter, PaletteIndex, quantizeFrame, sampleFrame } from './gif'

function solidFrame(width: number, height: number, rgb: [number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgb[0]
    data[i + 1] = rgb[1]
    data[i + 2] = rgb[2]
    data[i + 3] = 255
  }
  return data
}

function gradientFrame(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      data[i] = Math.round((x / (width - 1)) * 255)
      data[i + 1] = Math.round((y / (height - 1)) * 255)
      data[i + 2] = 128
      data[i + 3] = 255
    }
  }
  return data
}

const ascii = (bytes: Uint8Array, start: number, length: number): string =>
  String.fromCharCode(...bytes.subarray(start, start + length))

describe('buildPalette', () => {
  it('collapses a single colour to one entry', () => {
    const palette = buildPalette(sampleFrame(solidFrame(16, 16, [10, 20, 30])))
    expect(palette).toHaveLength(1)
    expect(palette[0]).toEqual([10, 20, 30])
  })

  it('never exceeds the requested colour count', () => {
    const palette = buildPalette(sampleFrame(gradientFrame(64, 64)), 16)
    expect(palette.length).toBeLessThanOrEqual(16)
    expect(palette.length).toBeGreaterThan(1)
  })

  it('splits the widest box first, so a spread channel gets the entries', () => {
    // Red varies across the full range; green and blue are constant.
    const data = new Uint8ClampedArray(256 * 4)
    for (let i = 0; i < 256; i++) {
      data[i * 4] = i
      data[i * 4 + 1] = 7
      data[i * 4 + 2] = 7
      data[i * 4 + 3] = 255
    }
    const palette = buildPalette(sampleFrame(data), 8)
    const reds = palette.map((p) => p[0]!).sort((a, b) => a - b)
    expect(new Set(reds).size).toBeGreaterThan(4)
    expect(palette.every((p) => p[1] === 7 && p[2] === 7)).toBe(true)
  })
})

describe('PaletteIndex', () => {
  it('finds the nearest entry', () => {
    const index = new PaletteIndex([
      [0, 0, 0],
      [255, 255, 255],
      [255, 0, 0],
    ])
    expect(index.indexOf(10, 10, 10)).toBe(0)
    expect(index.indexOf(240, 240, 240)).toBe(1)
    expect(index.indexOf(200, 20, 20)).toBe(2)
  })

  it('returns cached and uncached lookups identically', () => {
    const index = new PaletteIndex([
      [0, 0, 0],
      [128, 128, 128],
      [255, 255, 255],
    ])
    const first = index.indexOf(130, 130, 130)
    expect(index.indexOf(130, 130, 130)).toBe(first)
    expect(first).toBe(1)
  })
})

describe('quantizeFrame', () => {
  it('maps every pixel of a flat frame to its exact palette entry', () => {
    const index = new PaletteIndex([
      [10, 20, 30],
      [200, 200, 200],
    ])
    const indices = quantizeFrame(solidFrame(8, 8, [10, 20, 30]), 8, 8, index)
    expect(indices).toHaveLength(64)
    expect([...indices].every((i) => i === 0)).toBe(true)
  })

  it('dithers a two-colour palette into a mix rather than one flat block', () => {
    const index = new PaletteIndex([
      [0, 0, 0],
      [255, 255, 255],
    ])
    const mid = solidFrame(16, 16, [128, 128, 128])
    const dithered = quantizeFrame(mid, 16, 16, index, true)
    const flat = quantizeFrame(mid, 16, 16, index, false)
    expect(new Set(dithered).size).toBe(2)
    expect(new Set(flat).size).toBe(1)
  })
})

describe('GifWriter', () => {
  it('writes a GIF89a header, a looping extension, and a trailer', () => {
    const frame = gradientFrame(8, 8)
    const writer = new GifWriter(
      { width: 8, height: 8, delayMs: 100 },
      buildPalette(sampleFrame(frame)),
    )
    writer.addFrame(frame)
    writer.addFrame(frame)
    const bytes = writer.finish()

    expect(ascii(bytes, 0, 6)).toBe('GIF89a')
    // Logical screen size, little-endian.
    expect(bytes[6]! | (bytes[7]! << 8)).toBe(8)
    expect(bytes[8]! | (bytes[9]! << 8)).toBe(8)
    expect(bytes.at(-1)).toBe(0x3b)
    expect(writer.frameCount).toBe(2)

    // NETSCAPE2.0 application extension must be present for looping. It sits
    // after the global colour table, which is up to 768 bytes on its own.
    const text = String.fromCharCode(...bytes)
    expect(text).toContain('NETSCAPE2.0')
  })

  it('emits one image descriptor per frame', () => {
    const frame = solidFrame(4, 4, [1, 2, 3])
    const writer = new GifWriter(
      { width: 4, height: 4, delayMs: 50 },
      buildPalette(sampleFrame(frame)),
    )
    for (let i = 0; i < 3; i++) writer.addFrame(frame)
    const bytes = writer.finish()

    // Graphic control extensions: 0x21 0xF9, one per frame.
    let gce = 0
    for (let i = 0; i < bytes.length - 1; i++) {
      if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9) gce++
    }
    expect(gce).toBe(3)
  })

  it('stores the frame delay in hundredths, never rounding to zero', () => {
    const frame = solidFrame(4, 4, [9, 9, 9])
    const writer = new GifWriter({ width: 4, height: 4, delayMs: 4 }, [[9, 9, 9]])
    writer.addFrame(frame)
    const bytes = writer.finish()
    let gce = -1
    for (let i = 0; i < bytes.length - 1; i++) {
      if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9) {
        gce = i
        break
      }
    }
    expect(gce).toBeGreaterThan(-1)
    // 4ms rounds to 0 centiseconds, which most decoders treat as "as fast as
    // possible"; the writer floors it at 1 instead.
    expect(bytes[gce + 4]! | (bytes[gce + 5]! << 8)).toBe(1)
  })

  it('compresses a flat frame far below its raw index size', () => {
    const frame = solidFrame(64, 64, [30, 40, 50])
    const writer = new GifWriter({ width: 64, height: 64, delayMs: 100 }, [[30, 40, 50]])
    writer.addFrame(frame)
    expect(writer.finish().length).toBeLessThan(64 * 64)
  })
})
