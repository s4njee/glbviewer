import { describe, expect, it } from 'vitest'
import { unzipSync } from '../viewer/bundledZip'
import { frameDelay } from './loop'
import { reviewSize } from './presentation'
import { reviewBundle } from './reviewBundle'
import { snapshot } from '../state/look'
import { defaultState } from '../state/defaults'

describe('reproducible review exports', () => {
  it('checks exact pixel dimensions and bounds memory use', () => {
    expect(reviewSize(173, 149)).toEqual({ width: 173, height: 149 })
    for (const [width, height] of [
      [173.5, 149],
      [4096, 4096],
      [-1, 400],
    ]) {
      expect(() => reviewSize(width!, height!)).toThrow(/integer dimensions/)
    }
  })

  it('carries frame rounding rather than accumulating duration drift', () => {
    for (const [fps, unit] of [
      [60, 10],
      [24, 1],
      [15, 10],
    ]) {
      const delays = Array.from({ length: fps! }, (_, i) => frameDelay(i, fps!, unit!))
      expect(delays.reduce((a, b) => a + b)).toBe(1000)
      expect(Math.min(...delays)).toBeGreaterThan(0)
    }
  })

  it('packs untouched media with machine-readable look and view metadata', () => {
    const media = Uint8Array.of(1, 2, 3)
    const view = {
      orbit: {
        mode: 'perspective',
        eye: [1, 2, 3],
        target: [0, 0, 0],
        zoom: 1,
        fov: 38,
        orthoHeight: 1,
      },
      activeCamera: {
        path: null,
        eye: [1, 2, 3],
        quaternion: [0, 0, 0, 1],
        near: 0.1,
        far: 100,
        lens: { fov: 38, zoom: 1 },
      },
      placement: 'preview',
      lights: { count: 0, studio: true, authored: false },
      environmentURL: null,
    } as const
    const packed = unzipSync(
      reviewBundle(
        'review.png',
        media,
        snapshot(defaultState()),
        view as unknown as Parameters<typeof reviewBundle>[3],
        { width: 173, height: 149 },
      ),
    )
    expect(packed['review.png']).toEqual(media)
    expect(JSON.parse(new TextDecoder().decode(packed['review.json']))).toMatchObject({
      version: 1,
      media: 'review.png',
      capture: { width: 173, height: 149 },
      view,
    })
  })
})
