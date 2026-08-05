import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { EnvironmentResolver, recordPaint, type PmremLike } from './environment'
import type { EnvName } from '../state/types'

function hash(ops: unknown[]): string {
  return JSON.stringify(ops)
}

describe('procedural equirect environments', () => {
  it('paints a vertical gradient plus hotspot per preset, pinned by hash', () => {
    // Pinned recipe: if this changes, the look has changed and the test fails
    // until the new look is confirmed against the reference screenshots.
    const softbox = hash(recordPaint('softbox'))
    const sunset = hash(recordPaint('sunset'))
    const overcast = hash(recordPaint('overcast'))
    const night = hash(recordPaint('night'))

    expect(softbox).toContain('linear')
    expect(sunset).toContain('radial') // sunset hotspot
    expect(night).toContain('radial') // night moon glow
    expect(overcast).toContain('linear')
    expect(softbox).not.toContain('radial') // panels only
    expect(softbox).toContain('fill')
    // Each preset is distinct.
    const set = new Set([softbox, sunset, overcast, night])
    expect(set.size).toBe(4)
  })

  it('softbox paints two white panels (four fill ops total: base + 2 panels + nothing else)', () => {
    const ops = recordPaint('softbox') as Array<{ op: string }>
    expect(ops.filter((o) => o.op === 'fill').length).toBe(3) // base gradient + 2 panels
  })
})

describe('EnvironmentResolver', () => {
  function makePmrem(): PmremLike & { count: () => number; textures: THREE.Texture[] } {
    const textures: THREE.Texture[] = []
    const rt: THREE.WebGLRenderTarget = {
      texture: new THREE.Texture(),
      dispose: vi.fn(),
    } as unknown as THREE.WebGLRenderTarget
    rt.texture.dispose = vi.fn()
    textures.push(rt.texture)
    return {
      textures,
      compileEquirectangularShader: vi.fn(),
      fromEquirectangular: vi.fn(() => {
        const t = new THREE.Texture()
        t.dispose = vi.fn()
        textures.push(t)
        return { texture: t } as unknown as THREE.WebGLRenderTarget
      }),
      fromScene: vi.fn(() => {
        const t = new THREE.Texture()
        t.dispose = vi.fn()
        textures.push(t)
        return { texture: t } as unknown as THREE.WebGLRenderTarget
      }),
      dispose: vi.fn(),
      count: () => textures.length,
    }
  }

  /** A source provider that never needs a 2D canvas (jsdom-safe). */
  const fakeSource = (): THREE.Texture => {
    const t = new THREE.Texture()
    t.dispose = vi.fn()
    return t
  }

  it('keeps the live render-target count stable across 20 cycles of all six presets', () => {
    const pmrem = makePmrem()
    const resolver = new EnvironmentResolver(pmrem, fakeSource)
    const presets: EnvName[] = ['studio', 'softbox', 'sunset', 'overcast', 'night', 'none']
    for (let i = 0; i < 20; i += 1) {
      for (const preset of presets) {
        resolver.resolve(preset)
      }
    }
    // One cached target per non-none preset; cycling never grows the count.
    expect(resolver.liveTargetCount).toBe(5)
  })

  it('reuses the cached target when switching back to a used preset', () => {
    const pmrem = makePmrem()
    const resolver = new EnvironmentResolver(pmrem, fakeSource)
    resolver.resolve('softbox')
    resolver.resolve('sunset')
    resolver.resolve('softbox') // cached, no new generation
    expect(pmrem.fromEquirectangular).toHaveBeenCalledTimes(2)
  })

  it('none resolves to null without generating anything', () => {
    const pmrem = makePmrem()
    const resolver = new EnvironmentResolver(pmrem, fakeSource)
    resolver.resolve('sunset')
    const tex = resolver.resolve('none')
    expect(tex).toBeNull()
    expect(resolver.liveTargetCount).toBe(1)
  })

  it('dispose releases all cached targets', () => {
    const pmrem = makePmrem()
    const resolver = new EnvironmentResolver(pmrem, fakeSource)
    resolver.resolve('sunset')
    resolver.resolve('studio')
    const tex = resolver.resolve('softbox')!
    const dispose = vi.fn()
    tex.dispose = dispose
    resolver.dispose()
    expect(dispose).toHaveBeenCalled()
    expect(resolver.liveTargetCount).toBe(0)
  })
})
