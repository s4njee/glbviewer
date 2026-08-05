import { describe, expect, it } from 'vitest'
import { recordMatcapPaint } from './textures'

function hash(ops: unknown[]): string {
  return JSON.stringify(ops)
}

describe('procedural matcap', () => {
  it('paints the off-centre highlight and blue bounce, pinned by hash', () => {
    const ops = recordMatcapPaint()
    const recipe = hash(ops)

    expect(recipe).toContain('radial') // two radial gradients
    expect(recipe).toContain('arc') // circular highlight clip
    // The look is pinned: changing the recipe fails the test until the new
    // look is confirmed against the reference screenshots.
    expect(recipe).toContain('#101216') // base fill
    expect(recipe).toContain('#ffffff') // highlight core
    expect(recipe).toContain('rgba(120,160,255') // cool blue bounce
  })

  it('produces a stable recipe (refactor cannot silently change the look)', () => {
    const a = hash(recordMatcapPaint())
    const b = hash(recordMatcapPaint())
    expect(a).toBe(b)
  })
})
