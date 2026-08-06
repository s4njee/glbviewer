import { describe, expect, it } from 'vitest'
import { RIG_PRESETS, applyRigPreset } from './rigs'
import { defaultState } from '../state/defaults'

describe('rig presets', () => {
  it('defines six presets', () => {
    expect(Object.keys(RIG_PRESETS)).toEqual(['three', 'product', 'tech', 'day', 'night', 'drama'])
  })

  it('three-point: studio IBL, warm 4.2 key at 42°/40°, cool fill, strong 5.0 rim', () => {
    const s = applyRigPreset(defaultState(), 'three')
    expect(s.env).toBe('studio')
    expect(s.envInt).toBe(0.55)
    expect(s.keyInt).toBe(4.2)
    expect(s.keyAz).toBe(42)
    expect(s.keyEl).toBe(40)
    expect(s.keyCol).toBe('#fff4e8')
    expect(s.fillCol).toBe('#d5e3ff')
    expect(s.rimInt).toBe(5)
  })

  it('product (default): softbox IBL, gentle 2.1 key, rim off, 0.22 shadow', () => {
    const s = applyRigPreset(defaultState(), 'product')
    expect(s.env).toBe('softbox')
    expect(s.envInt).toBe(1.35)
    expect(s.keyInt).toBe(2.1)
    expect(s.rimOn).toBe(false)
    expect(s.shOpacity).toBe(0.22)
  })

  it('tech: no IBL, None tone, ambient 1.1, minimal shadow', () => {
    const s = applyRigPreset(defaultState(), 'tech')
    expect(s.env).toBe('none')
    expect(s.tone).toBe('None')
    expect(s.ambInt).toBe(1.1)
    expect(s.shOpacity).toBe(0.12)
  })

  it('daylight: sunset IBL, hot 5.5 warm key, cool fill, 0.45 shadow', () => {
    const s = applyRigPreset(defaultState(), 'day')
    expect(s.env).toBe('sunset')
    expect(s.keyInt).toBe(5.5)
    expect(s.keyCol).toBe('#ffdcb0')
    expect(s.fillCol).toBe('#bcd4ff')
    expect(s.shOpacity).toBe(0.45)
  })

  it('night rim: night IBL, dim blue key, fill off, 9.0 cool rim', () => {
    const s = applyRigPreset(defaultState(), 'night')
    expect(s.env).toBe('night')
    expect(s.keyInt).toBe(0.9)
    expect(s.keyCol).toBe('#7f95c8')
    expect(s.fillOn).toBe(false)
    expect(s.rimInt).toBe(9)
    expect(s.rimCol).toBe('#bcd8ff')
  })

  it('dramatic: no IBL, single 8.0 key high at 55°, ambient 0.03, 0.6 shadow', () => {
    const s = applyRigPreset(defaultState(), 'drama')
    expect(s.env).toBe('none')
    expect(s.keyInt).toBe(8)
    expect(s.keyEl).toBe(55)
    expect(s.ambInt).toBe(0.03)
    expect(s.shOpacity).toBe(0.6)
  })

  it('applying a preset twice is a no-op', () => {
    const once = applyRigPreset(defaultState(), 'product')
    const twice = applyRigPreset(once, 'product')
    expect(twice).toEqual(once)
  })
})
