import { describe, expect, it } from 'vitest'
import {
  decodeProjectEnvironment,
  isProjectEnvironmentUrl,
  readEnvironmentDimensions,
} from './projectEnvironment'

const radiance = (size: string) =>
  new TextEncoder().encode(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n${size}\n`)

describe('project environments', () => {
  it('only accepts explicit project-relative URLs for generated setup', () => {
    expect(isProjectEnvironmentUrl('../lighting/overcast%20sky.hdr')).toBe(true)
    expect(isProjectEnvironmentUrl('./lighting/demo.exr')).toBe(true)
    for (const path of [
      'https://cdn.test/studio.hdr',
      '/home/studio.hdr',
      'C:/studio.hdr',
      '%2Fprivate.exr',
      'studio.hdr?key=abc',
    ]) {
      expect(isProjectEnvironmentUrl(path)).toBe(false)
    }
  })

  it('reads HDR sizes before decoding and keeps half-float linear pixels', async () => {
    const header = radiance('-Y 1 +X 2')
    const data = new Uint8Array(header.length + 8)
    data.set(header)
    data.set([128, 64, 32, 129, 16, 64, 128, 128], header.length)
    expect(readEnvironmentDimensions(data.buffer, 'hdr')).toEqual({ width: 2, height: 1 })
    const texture = await decodeProjectEnvironment('probe.hdr', data.buffer)
    expect(texture.colorSpace).toBe('srgb-linear')
    expect(texture.image.data).toBeInstanceOf(Uint16Array)
    texture.dispose()
    expect(() => readEnvironmentDimensions(radiance('-Y 800000 +X 1').buffer, 'hdr')).toThrow(
      /limit/i,
    )
  })

  it('validates EXR data windows before invoking the decoder', () => {
    const bytes = new Uint8Array(128)
    const view = new DataView(bytes.buffer)
    view.setUint32(0, 20000630, true)
    view.setUint32(4, 2, true)
    const attr = new TextEncoder().encode('dataWindow\0box2i\0')
    bytes.set(attr, 8)
    const offset = 8 + attr.length
    view.setUint32(offset, 16, true)
    view.setInt32(offset + 4, -5, true)
    view.setInt32(offset + 12, 4, true)
    view.setInt32(offset + 16, 4, true)
    expect(readEnvironmentDimensions(bytes.buffer, 'exr')).toEqual({ width: 10, height: 5 })
    view.setUint32(4, 0x1002, true)
    expect(() => readEnvironmentDimensions(bytes.buffer, 'exr')).toThrow(/single-part/)
  })
})
