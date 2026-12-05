import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { EnvName } from '../state/types'

export type { EnvName }

export interface PmremLike {
  compileEquirectangularShader(): void
  fromEquirectangular(texture: THREE.Texture): THREE.WebGLRenderTarget
  fromScene(scene: THREE.Scene, sigma?: number): THREE.WebGLRenderTarget
  dispose(): void
}

/**
 * Painters for the four procedural equirect environments (Story 3.5),
 * transcribed from the reference file. Each paints a 1024×512 canvas: a
 * vertical gradient plus a hot spot (Softbox also paints two white panels).
 */
/**
 * The minimal 2D canvas surface the painters touch. Kept structural so the
 * paint recipe can be recorded in tests (jsdom has no 2D context) and hashed
 * to pin the look (Story 3.5).
 */
export interface Paint2D {
  createLinearGradient(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): {
    addColorStop(offset: number, color: string): void
  }
  createRadialGradient(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
  ): {
    addColorStop(offset: number, color: string): void
  }
  fillStyle: unknown
  fillRect(x: number, y: number, w: number, h: number): void
}

function paintCanvas(name: EnvName, ctx2d: Paint2D): void {
  const stops: Record<string, Array<[number, string]>> = {
    softbox: [
      [0, '#f2f4f7'],
      [0.42, '#d9dee6'],
      [0.5, '#b9c1cc'],
      [1, '#4a5058'],
    ],
    sunset: [
      [0, '#0d1c3d'],
      [0.4, '#3a4a78'],
      [0.52, '#d96a38'],
      [0.6, '#f2a95e'],
      [1, '#20160f'],
    ],
    overcast: [
      [0, '#e8ebef'],
      [0.5, '#c3c9d1'],
      [1, '#6d737b'],
    ],
    night: [
      [0, '#05070d'],
      [0.45, '#0d1424'],
      [0.55, '#18223a'],
      [1, '#04050a'],
    ],
  }
  const list = stops[name] ?? [
    [0, '#8d949c'],
    [1, '#41464c'],
  ]
  const lg = ctx2d.createLinearGradient(0, 0, 0, 512)
  list.forEach(([o, col]) => lg.addColorStop(o, col))
  ctx2d.fillStyle = lg
  ctx2d.fillRect(0, 0, 1024, 512)

  if (name === 'sunset') {
    const rg = ctx2d.createRadialGradient(300, 262, 0, 300, 262, 170)
    rg.addColorStop(0, '#fff6dd')
    rg.addColorStop(1, 'rgba(255,200,130,0)')
    ctx2d.fillStyle = rg
    ctx2d.fillRect(0, 0, 1024, 512)
  }
  if (name === 'softbox') {
    ctx2d.fillStyle = 'rgba(255,255,255,.95)'
    ctx2d.fillRect(120, 40, 300, 150)
    ctx2d.fillRect(640, 60, 220, 120)
  }
  if (name === 'night') {
    const rg = ctx2d.createRadialGradient(760, 200, 0, 760, 200, 200)
    rg.addColorStop(0, 'rgba(150,190,255,.55)')
    rg.addColorStop(1, 'rgba(120,160,255,0)')
    ctx2d.fillStyle = rg
    ctx2d.fillRect(0, 0, 1024, 512)
  }
}

/**
 * Paints a 1024×512 equirect canvas for a preset and returns the canvas.
 * Returns null when the 2D context is unavailable (headless tests / jsdom).
 */
export function paintEnvironment(name: EnvName): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 512
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  paintCanvas(name, ctx)
  return canvas
}

/**
 * Records the paint recipe for a preset into a plain object — used by the hash
 * test to pin the look so future refactors cannot silently change it.
 */
export function recordPaint(name: EnvName): unknown[] {
  const ops: unknown[] = []
  let currentStyle: unknown = null
  const ctx: Paint2D = {
    createLinearGradient(x0, y0, x1, y1) {
      const stops: Array<[number, string]> = []
      return {
        addColorStop(o, col) {
          stops.push([o, col])
        },
        __gradient: (): unknown => ({ kind: 'linear', x0, y0, x1, y1, stops }),
      }
    },
    createRadialGradient(x0, y0, r0, x1, y1, r1) {
      const stops: Array<[number, string]> = []
      return {
        addColorStop(o, col) {
          stops.push([o, col])
        },
        __gradient: (): unknown => ({ kind: 'radial', x0, y0, r0, x1, y1, r1, stops }),
      }
    },
    set fillStyle(v: unknown) {
      currentStyle = v
    },
    get fillStyle(): unknown {
      return currentStyle
    },
    fillRect(x, y, w, h) {
      const style =
        typeof currentStyle === 'object' && currentStyle && '__gradient' in (currentStyle as object)
          ? (currentStyle as { __gradient(): unknown }).__gradient()
          : currentStyle
      ops.push({ op: 'fill', style, rect: [x, y, w, h] })
    },
  }
  paintCanvas(name, ctx)
  return ops
}

/**
 * Resolves an environment preset to a PMREM texture through a shared pipeline.
 * Generated targets are cached per preset so switching back to an
 * already-generated preset reuses the cached target and generates nothing
 * (Stories 3.5, 3.7); the live target count therefore stays stable and never
 * grows (Story 3.6). Everything is released on `dispose()`.
 */
export class EnvironmentResolver {
  private readonly cache = new Map<EnvName, THREE.Texture>()
  private readonly paintSource: (env: EnvName) => THREE.Texture | null

  constructor(
    private readonly pmrem: PmremLike,
    paintSource?: (env: EnvName) => THREE.Texture | null,
  ) {
    this.paintSource = paintSource ?? paintSourceTexture
  }

  /** Number of live cached render-target textures — used by the stability test. */
  get liveTargetCount(): number {
    return this.cache.size
  }

  resolve(env: EnvName): THREE.Texture | null {
    if (env === 'none') return null
    const cached = this.cache.get(env)
    if (cached) return cached
    const texture = env === 'studio' ? this.studio() : this.procedural(env)
    if (!texture) return null
    this.cache.set(env, texture)
    return texture
  }

  generateProjectTarget(source: THREE.DataTexture): THREE.WebGLRenderTarget {
    return this.pmrem.fromEquirectangular(source)
  }

  private studio(): THREE.Texture | null {
    const room = new RoomEnvironment()
    try {
      return this.pmrem.fromScene(room, 0.04).texture
    } finally {
      room.dispose()
    }
  }

  private procedural(env: EnvName): THREE.Texture | null {
    const src = this.paintSource(env)
    if (!src) return null
    src.mapping = THREE.EquirectangularReflectionMapping
    src.colorSpace = THREE.SRGBColorSpace
    const rt = this.pmrem.fromEquirectangular(src)
    src.dispose()
    return rt.texture
  }

  /** Releases all cached render targets (viewer disposal). */
  dispose(): void {
    for (const texture of this.cache.values()) {
      texture.dispose()
    }
    this.cache.clear()
  }
}

/** Default source: paint the 1024×512 equirect canvas, or null if no 2D context. */
function paintSourceTexture(env: EnvName): THREE.Texture | null {
  const canvas = paintEnvironment(env)
  if (!canvas) return null
  return new THREE.CanvasTexture(canvas)
}
