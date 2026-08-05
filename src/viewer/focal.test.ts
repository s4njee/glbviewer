import { describe, expect, it } from 'vitest'
import { fovToFocalLength, fmtFocal } from './focal'

describe('fovToFocalLength', () => {
  it('maps fov 12/38/85 to the reference formula 36 / (2 * tan(fov/2))', () => {
    // Hand-computed: 36 / (2*tan(fov/2)).
    expect(fovToFocalLength(12)).toBe(171)
    expect(fovToFocalLength(38)).toBe(52)
    expect(fovToFocalLength(85)).toBe(20)
  })

  it('decreases as fov increases', () => {
    expect(fovToFocalLength(12)).toBeGreaterThan(fovToFocalLength(38))
    expect(fovToFocalLength(38)).toBeGreaterThan(fovToFocalLength(85))
  })

  it('formats with the mm suffix', () => {
    expect(fmtFocal(38)).toBe('52mm')
  })
})
