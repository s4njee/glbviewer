import { describe, expect, it } from 'vitest'
import { defaultState } from './defaults'
import { DEFAULT_OPEN } from './defaults'

describe('defaults', () => {
  it('reproduces the reference initState() field-for-field', () => {
    const s = defaultState()
    expect(s.env).toBe('studio')
    expect(s.envInt).toBe(1)
    expect(s.bg).toBe('grad')
    expect(s.bgCol).toBe('#12151a')
    expect(s.bgBlur).toBe(0.35)
    expect(s.tone).toBe('AgX')
    expect(s.exposure).toBe(1.1)
    expect(s.rig).toBe('product')
  })

  it('matches the light defaults', () => {
    const s = defaultState()
    expect(s.keyOn).toBe(true)
    expect(s.keyInt).toBe(3.2)
    expect(s.keyAz).toBe(40)
    expect(s.keyEl).toBe(42)
    expect(s.keyCol).toBe('#ffffff')
    expect(s.fillOn).toBe(true)
    expect(s.fillInt).toBe(1.1)
    expect(s.fillAz).toBe(300)
    expect(s.fillEl).toBe(18)
    expect(s.fillCol).toBe('#cfe0ff')
    expect(s.rimOn).toBe(true)
    expect(s.rimInt).toBe(4)
    expect(s.rimAz).toBe(195)
    expect(s.rimEl).toBe(32)
    expect(s.rimCol).toBe('#ffffff')
    expect(s.ambInt).toBe(0.25)
  })

  it('matches the shadow and ground defaults', () => {
    const s = defaultState()
    expect(s.shadow).toBe(true)
    expect(s.shQuality).toBe('soft')
    expect(s.shOpacity).toBe(0.35)
    expect(s.shRadius).toBe(4)
    expect(s.shBias).toBe(-0.0008)
    expect(s.contact).toBe(true)
    expect(s.grid).toBe(true)
  })

  it('matches the camera and material defaults', () => {
    const s = defaultState()
    expect(s.mat).toBe('original')
    expect(s.metal).toBe(0)
    expect(s.rough).toBe(0)
    expect(s.ortho).toBe(false)
    expect(s.fov).toBe(38)
    expect(s.turn).toBe(false)
    expect(s.turnSpeed).toBe(1.4)
  })

  it('defaults section open state to env/light/shadow/render open', () => {
    const s = defaultState()
    expect(s.open).toEqual({ ...DEFAULT_OPEN })
    expect(s.open.env).toBe(true)
    expect(s.open.light).toBe(true)
    expect(s.open.shadow).toBe(true)
    expect(s.open.render).toBe(true)
    expect(s.open.mat).toBe(false)
    expect(s.open.cam).toBe(false)
    expect(s.open.pre).toBe(false)
  })
})
