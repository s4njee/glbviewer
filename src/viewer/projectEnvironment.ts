import * as THREE from 'three'

export const MAX_ENVIRONMENT_BYTES = 96 * 1024 * 1024
const MAX_HEADER_BYTES = 256 * 1024
const maxPixels = 16 * 1024 * 1024

export function projectEnvironmentFormat(name: string): 'hdr' | 'exr' | undefined {
  const extension = /\.(hdr|exr)$/i.exec(name)?.[1]?.toLowerCase()
  return extension === 'hdr' || extension === 'exr' ? extension : undefined
}

/** The only HDR location carried into generated code or a portable session. */
export function isProjectEnvironmentUrl(value: string): boolean {
  if (!projectEnvironmentFormat(value) || !value || value.length > 1024) return false
  try {
    const decoded = decodeURIComponent(value)
    return !decoded.startsWith('/') && !/[\\?#:%\p{Cc}]/u.test(decoded)
  } catch {
    return false
  }
}

/** Reject oversized or unsupported layouts before the loader allocates pixel arrays. */
export function readEnvironmentDimensions(input: ArrayBuffer, format: 'hdr' | 'exr') {
  let width = 0
  let height = 0
  if (format === 'hdr') {
    const header = new TextDecoder().decode(input.slice(0, MAX_HEADER_BYTES))
    if (!/^#\?(?:RADIANCE|RGBE)\r?\n/.test(header)) throw new Error('Invalid Radiance HDR header')
    const size = /(?:^|\n)-Y\s+(\d+)\s+\+X\s+(\d+)\r?\n/.exec(header)
    height = Number(size?.[1] ?? 0)
    width = Number(size?.[2] ?? 0)
  } else {
    const bytes = new Uint8Array(input, 0, Math.min(input.byteLength, MAX_HEADER_BYTES))
    const view = new DataView(bytes.buffer, 0, bytes.byteLength)
    if (bytes.length < 9 || view.getUint32(0, true) !== 20000630)
      throw new Error('Invalid OpenEXR header')
    const flags = view.getUint32(4, true)
    if (flags & 0x1800) throw new Error('Choose a flat, single-part OpenEXR image')
    const decoder = new TextDecoder()
    let cursor = 8
    const string = () => {
      const end = bytes.indexOf(0, cursor)
      if (end < 0 || end - cursor > 255) throw new Error('Invalid OpenEXR attribute')
      const field = decoder.decode(bytes.subarray(cursor, end))
      cursor = end + 1
      return field
    }
    while (cursor < bytes.length) {
      const name = string()
      if (!name) break
      const type = string()
      if (cursor + 4 > bytes.length) throw new Error('Incomplete OpenEXR header')
      const length = view.getUint32(cursor, true)
      cursor += 4
      if (cursor + length > bytes.length) throw new Error('Incomplete or oversized OpenEXR header')
      if (name === 'dataWindow') {
        if (width || height || type !== 'box2i' || length !== 16)
          throw new Error('Invalid OpenEXR data window')
        width = view.getInt32(cursor + 8, true) - view.getInt32(cursor, true) + 1
        height = view.getInt32(cursor + 12, true) - view.getInt32(cursor + 4, true) + 1
      }
      cursor += length
    }
  }
  if (width <= 0 || height <= 0) throw new Error('Environment image has invalid dimensions')
  if (width > 8192 || height > 4096 || width * height > maxPixels)
    throw new Error('Environment image exceeds the 16-megapixel limit')
  return { width, height }
}

export async function decodeProjectEnvironment(
  name: string,
  bytes: ArrayBuffer,
): Promise<THREE.DataTexture> {
  const format = projectEnvironmentFormat(name)
  if (!format) throw new Error('Choose a .hdr or .exr image')
  if (bytes.byteLength > MAX_ENVIRONMENT_BYTES) throw new Error('Environment file exceeds 96 MiB')
  readEnvironmentDimensions(bytes, format)
  const result =
    format === 'exr'
      ? new (await import('three/addons/loaders/EXRLoader.js')).EXRLoader().parse(bytes)
      : new (await import('three/addons/loaders/HDRLoader.js')).HDRLoader().parse(bytes)
  const texture = new THREE.DataTexture(
    result.data,
    result.width,
    result.height,
    'format' in result ? result.format : THREE.RGBAFormat,
    result.type,
  )
  texture.colorSpace = 'colorSpace' in result ? result.colorSpace : THREE.LinearSRGBColorSpace
  texture.flipY = format === 'hdr'
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}
