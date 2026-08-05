import * as THREE from 'three'

/**
 * The minimal 2D canvas surface the painters touch. Kept structural so the
 * paint recipe can be recorded in tests (jsdom has no 2D context) and hashed
 * to pin the look (Story 7.4).
 */
export interface Paint2D {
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
  beginPath(): void
  arc(x: number, y: number, radius: number, startAngle: number, endAngle: number): void
  fill(): void
}

/**
 * Paints the 256×256 matcap (Story 7.4): an off-centre white highlight fading
 * through grey to near-black, plus a cool blue bounce. Transcribed from the
 * reference file.
 */
function paintMatcapCanvas(ctx: Paint2D): void {
  ctx.fillStyle = '#101216'
  ctx.fillRect(0, 0, 256, 256)

  let rg = ctx.createRadialGradient(96, 82, 8, 128, 128, 150)
  rg.addColorStop(0, '#ffffff')
  rg.addColorStop(0.35, '#9aa6b6')
  rg.addColorStop(1, '#171b21')
  ctx.beginPath()
  ctx.arc(128, 128, 128, 0, 7)
  ctx.fillStyle = rg
  ctx.fill()

  rg = ctx.createRadialGradient(180, 200, 4, 180, 200, 90)
  rg.addColorStop(0, 'rgba(120,160,255,.75)')
  rg.addColorStop(1, 'rgba(120,160,255,0)')
  ctx.fillStyle = rg
  ctx.fill()
}

/** Records the paint recipe for the hash test. */
export function recordMatcapPaint(): unknown[] {
  const ops: unknown[] = []
  let currentStyle: unknown = null
  const ctx: Paint2D = {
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
      ops.push({ op: 'fillRect', style: gradientOf(currentStyle), rect: [x, y, w, h] })
    },
    beginPath() {
      ops.push({ op: 'beginPath' })
    },
    arc(x, y, r, a, b) {
      ops.push({ op: 'arc', x, y, r, a, b })
    },
    fill() {
      ops.push({ op: 'fill', style: gradientOf(currentStyle) })
    },
  }
  paintMatcapCanvas(ctx)
  return ops
}

function gradientOf(style: unknown): unknown {
  if (typeof style === 'object' && style && '__gradient' in (style as object)) {
    return (style as { __gradient(): unknown }).__gradient()
  }
  return style
}

/**
 * Builds the shared matcap texture (one per viewer lifetime). Returns null when
 * the 2D context is unavailable (headless tests / jsdom).
 */
export function buildMatcapTexture(): THREE.Texture | null {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  paintMatcapCanvas(ctx)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
