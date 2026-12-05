/**
 * A GIF89a encoder, written here rather than pulled in as a dependency.
 *
 * GIF needs three things the platform does not provide: a ≤256-colour palette
 * (median cut), an error-diffused mapping onto it (Floyd–Steinberg), and LZW
 * compression. Each is small on its own; together they are the whole file.
 *
 * The API is streaming — `GifWriter.addFrame` compresses immediately and keeps
 * only the compressed bytes — because holding raw RGBA for a long export runs
 * to hundreds of megabytes. The cost is that the palette must be known up
 * front, so callers sample the animation first (`buildPalette`) and render it
 * twice. Rendering is cheap next to quantising.
 */

const MAX_COLORS = 256

export interface GifOptions {
  width: number
  height: number
  /** Per-frame delay in milliseconds. GIF stores hundredths, so this rounds. */
  delayMs: number
  /** 0 loops forever, which is what a turntable wants. */
  loops?: number
  /** Floyd–Steinberg error diffusion; on by default. */
  dither?: boolean
}

/* ---------------------------------------------------------------- palette */

interface Box {
  pixels: Int32Array
  span: number
  shift: number
}

function analyse(pixels: Int32Array): Box {
  let rMin = 255
  let rMax = 0
  let gMin = 255
  let gMax = 0
  let bMin = 255
  let bMax = 0
  for (let i = 0; i < pixels.length; i++) {
    const p = pixels[i]!
    const r = (p >> 16) & 255
    const g = (p >> 8) & 255
    const b = p & 255
    if (r < rMin) rMin = r
    if (r > rMax) rMax = r
    if (g < gMin) gMin = g
    if (g > gMax) gMax = g
    if (b < bMin) bMin = b
    if (b > bMax) bMax = b
  }
  const rSpan = rMax - rMin
  const gSpan = gMax - gMin
  const bSpan = bMax - bMin
  const span = Math.max(rSpan, gSpan, bSpan)
  const shift = rSpan >= gSpan && rSpan >= bSpan ? 16 : gSpan >= bSpan ? 8 : 0
  return { pixels, span, shift }
}

/**
 * Median cut: repeatedly split the box with the widest colour spread along its
 * longest axis. Splitting the *widest* box first is what keeps a gradient from
 * banding while a handful of near-identical greys hog palette entries.
 */
export function buildPalette(samples: Int32Array, maxColors = MAX_COLORS): number[][] {
  if (samples.length === 0) return [[0, 0, 0]]
  const boxes = [analyse(samples)]

  while (boxes.length < maxColors) {
    let target = -1
    let widest = 0
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i]!
      if (box.pixels.length < 2 || box.span <= widest) continue
      widest = box.span
      target = i
    }
    if (target < 0) break

    const box = boxes[target]!
    const shift = box.shift
    const sorted = Int32Array.from(box.pixels).sort(
      (a, b) => ((a >> shift) & 255) - ((b >> shift) & 255),
    )
    const mid = sorted.length >> 1
    boxes.splice(target, 1, analyse(sorted.subarray(0, mid)), analyse(sorted.subarray(mid)))
  }

  return boxes.map((box) => {
    let r = 0
    let g = 0
    let b = 0
    for (let i = 0; i < box.pixels.length; i++) {
      const p = box.pixels[i]!
      r += (p >> 16) & 255
      g += (p >> 8) & 255
      b += p & 255
    }
    const n = Math.max(box.pixels.length, 1)
    return [Math.round(r / n), Math.round(g / n), Math.round(b / n)]
  })
}

/** Sparse RGB samples from one frame, for `buildPalette`. */
export function sampleFrame(rgba: Uint8ClampedArray, maxSamples = 4096): Int32Array {
  const pixels = rgba.length / 4
  const step = Math.max(1, Math.floor(pixels / maxSamples))
  const out = new Int32Array(Math.ceil(pixels / step))
  let n = 0
  for (let p = 0; p < pixels; p += step) {
    const i = p * 4
    out[n++] = (rgba[i]! << 16) | (rgba[i + 1]! << 8) | rgba[i + 2]!
  }
  return out.subarray(0, n)
}

/**
 * Palette lookup with a 15-bit RGB cache.
 *
 * The exact search is O(palette) per pixel, which at 256 colours and a
 * half-megapixel frame is tens of millions of comparisons *per frame*. Caching
 * by the top 5 bits of each channel makes every repeat a single array read, so
 * the exact search runs at most 32768 times for the whole export.
 */
export class PaletteIndex {
  readonly palette: number[][]
  private readonly cache = new Int16Array(32768).fill(-1)

  constructor(palette: number[][]) {
    this.palette = palette
  }

  indexOf(r: number, g: number, b: number): number {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
    const hit = this.cache[key]!
    if (hit >= 0) return hit
    let best = 0
    let bestDist = Infinity
    for (let i = 0; i < this.palette.length; i++) {
      const entry = this.palette[i]!
      const dr = r - entry[0]!
      const dg = g - entry[1]!
      const db = b - entry[2]!
      const dist = dr * dr + dg * dg + db * db
      if (dist < bestDist) {
        bestDist = dist
        best = i
      }
    }
    this.cache[key] = best
    return best
  }
}

/**
 * Maps a frame onto the palette, pushing each pixel's quantisation error into
 * its neighbours (Floyd–Steinberg). Without this, soft shadows and the studio
 * backdrop band badly at 256 colours.
 */
export function quantizeFrame(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  index: PaletteIndex,
  dither = true,
): Uint8Array {
  const indices = new Uint8Array(width * height)
  if (!dither) {
    for (let p = 0, i = 0; p < indices.length; p++, i += 4) {
      indices[p] = index.indexOf(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!)
    }
    return indices
  }

  // Signed working copy so diffused error can overshoot 0..255.
  const buf = new Int16Array(width * height * 3)
  for (let i = 0, j = 0; j < buf.length; i += 4, j += 3) {
    buf[j] = rgba[i]!
    buf[j + 1] = rgba[i + 1]!
    buf[j + 2] = rgba[i + 2]!
  }

  const spread = (x: number, y: number, er: number, eg: number, eb: number, w: number): void => {
    if (x < 0 || x >= width || y >= height) return
    const j = (y * width + x) * 3
    buf[j] = buf[j]! + ((er * w) >> 4)
    buf[j + 1] = buf[j + 1]! + ((eg * w) >> 4)
    buf[j + 2] = buf[j + 2]! + ((eb * w) >> 4)
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x
      const j = p * 3
      const r = clamp255(buf[j]!)
      const g = clamp255(buf[j + 1]!)
      const b = clamp255(buf[j + 2]!)
      const i = index.indexOf(r, g, b)
      indices[p] = i
      const entry = index.palette[i]!
      const er = r - entry[0]!
      const eg = g - entry[1]!
      const eb = b - entry[2]!
      spread(x + 1, y, er, eg, eb, 7)
      spread(x - 1, y + 1, er, eg, eb, 3)
      spread(x, y + 1, er, eg, eb, 5)
      spread(x + 1, y + 1, er, eg, eb, 1)
    }
  }
  return indices
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v
}

/* ------------------------------------------------------------------ bytes */

/** Growable byte sink. GIF is written front to back, so it never back-patches. */
class ByteSink {
  private buf = new Uint8Array(1 << 16)
  private length = 0

  private ensure(extra: number): void {
    if (this.length + extra <= this.buf.length) return
    let size = this.buf.length * 2
    while (size < this.length + extra) size *= 2
    const next = new Uint8Array(size)
    next.set(this.buf.subarray(0, this.length))
    this.buf = next
  }

  byte(value: number): void {
    this.ensure(1)
    this.buf[this.length++] = value & 255
  }

  short(value: number): void {
    this.byte(value)
    this.byte(value >> 8)
  }

  ascii(text: string): void {
    for (let i = 0; i < text.length; i++) this.byte(text.charCodeAt(i))
  }

  block(data: Uint8Array, start: number, count: number): void {
    this.ensure(count)
    this.buf.set(data.subarray(start, start + count), this.length)
    this.length += count
  }

  toUint8Array(): Uint8Array {
    return this.buf.slice(0, this.length)
  }
}

/**
 * GIF's variable-width LZW. Codes start one bit wider than the palette index
 * size and grow as the dictionary fills; a clear code resets it when full.
 * Output goes straight out as ≤255-byte sub-blocks.
 */
function writeLzw(sink: ByteSink, indices: Uint8Array, minCodeSize: number): void {
  const clearCode = 1 << minCodeSize
  const endCode = clearCode + 1
  let codeSize = minCodeSize + 1
  let next = endCode + 1
  let dict = new Map<number, number>()

  const block = new Uint8Array(255)
  let blockLength = 0
  let bitBuffer = 0
  let bitCount = 0

  const flushBlock = (): void => {
    if (blockLength === 0) return
    sink.byte(blockLength)
    sink.block(block, 0, blockLength)
    blockLength = 0
  }
  const pushByte = (value: number): void => {
    block[blockLength++] = value
    if (blockLength === 255) flushBlock()
  }
  const emit = (code: number): void => {
    bitBuffer |= code << bitCount
    bitCount += codeSize
    while (bitCount >= 8) {
      pushByte(bitBuffer & 255)
      bitBuffer >>= 8
      bitCount -= 8
    }
  }

  sink.byte(minCodeSize)
  emit(clearCode)
  let prefix = indices[0] ?? 0
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i]!
    const key = (prefix << 8) | k
    const found = dict.get(key)
    if (found !== undefined) {
      prefix = found
      continue
    }
    emit(prefix)
    dict.set(key, next)
    next++
    if (next > 1 << codeSize) {
      if (codeSize < 12) {
        codeSize++
      } else {
        emit(clearCode)
        dict = new Map()
        codeSize = minCodeSize + 1
        next = endCode + 1
      }
    }
    prefix = k
  }
  emit(prefix)
  emit(endCode)
  if (bitCount > 0) pushByte(bitBuffer & 255)
  flushBlock()
  sink.byte(0) // block terminator
}

/* ----------------------------------------------------------------- writer */

/**
 * Streaming GIF89a writer. Construct with a palette, push RGBA frames (alpha
 * ignored — callers composite over a background first), then `finish`.
 */
export class GifWriter {
  private readonly sink = new ByteSink()
  private readonly index: PaletteIndex
  private readonly options: GifOptions
  private readonly minCodeSize: number
  private frames = 0

  constructor(options: GifOptions, palette: number[][]) {
    this.options = options
    this.index = new PaletteIndex(palette.length ? palette : [[0, 0, 0]])

    let tableBits = 1
    while (1 << tableBits < this.index.palette.length) tableBits++
    this.minCodeSize = Math.max(2, tableBits)
    this.writeHeader(tableBits)
  }

  private writeHeader(tableBits: number): void {
    const w = this.sink
    w.ascii('GIF89a')
    w.short(this.options.width)
    w.short(this.options.height)
    // Global colour table present, 8-bit colour resolution, size exponent.
    w.byte(0x80 | 0x70 | (tableBits - 1))
    w.byte(0) // background colour index
    w.byte(0) // default pixel aspect ratio
    const tableSize = 1 << tableBits
    for (let i = 0; i < tableSize; i++) {
      const entry = this.index.palette[i] ?? [0, 0, 0]
      w.byte(entry[0]!)
      w.byte(entry[1]!)
      w.byte(entry[2]!)
    }
    // NETSCAPE2.0 application extension — the only way to say "loop".
    w.byte(0x21)
    w.byte(0xff)
    w.byte(11)
    w.ascii('NETSCAPE2.0')
    w.byte(3)
    w.byte(1)
    w.short(this.options.loops ?? 0)
    w.byte(0)
  }

  addFrame(rgba: Uint8ClampedArray, delayMs = this.options.delayMs): void {
    const { width, height } = this.options
    const w = this.sink
    w.byte(0x21) // graphic control extension
    w.byte(0xf9)
    w.byte(4)
    w.byte(0x04) // no transparency, restore-to-background disposal
    w.short(Math.max(1, Math.round(delayMs / 10)))
    w.byte(0)
    w.byte(0)

    w.byte(0x2c) // image descriptor
    w.short(0)
    w.short(0)
    w.short(width)
    w.short(height)
    w.byte(0) // no local colour table, not interlaced

    const indices = quantizeFrame(rgba, width, height, this.index, this.options.dither ?? true)
    writeLzw(w, indices, this.minCodeSize)
    this.frames++
  }

  get frameCount(): number {
    return this.frames
  }

  finish(): Uint8Array {
    this.sink.byte(0x3b) // trailer
    return this.sink.toUint8Array()
  }
}
