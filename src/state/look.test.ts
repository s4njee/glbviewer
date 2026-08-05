import { describe, expect, it } from 'vitest'
import { LOOK_KEYS, applyLook, snapshot } from './look'
import { defaultState } from './defaults'
import type { State } from './types'

const ABSENT = [
  'camera',
  'model',
  'mat',
  'metal',
  'rough',
  'ortho',
  'fov',
  'turn',
  'turnSpeed',
  'helpers',
  'gizmo',
]

describe('LOOK_KEYS', () => {
  it('contains exactly the 32 keys from §9 of the handoff', () => {
    expect(LOOK_KEYS.length).toBe(32)
    expect(LOOK_KEYS).toEqual([
      'env',
      'envInt',
      'envRot',
      'bg',
      'bgCol',
      'bgBlur',
      'tone',
      'exposure',
      'rig',
      'keyOn',
      'keyInt',
      'keyAz',
      'keyEl',
      'keyCol',
      'fillOn',
      'fillInt',
      'fillAz',
      'fillEl',
      'fillCol',
      'rimOn',
      'rimInt',
      'rimAz',
      'rimEl',
      'rimCol',
      'ambInt',
      'shadow',
      'shQuality',
      'shOpacity',
      'shRadius',
      'shBias',
      'contact',
      'grid',
    ])
  })

  it('provably excludes camera/model/material/camera-adjacent keys', () => {
    const lookKeys = new Set<string>(LOOK_KEYS)
    for (const key of ABSENT) {
      expect(lookKeys.has(key)).toBe(false)
    }
  })
})

describe('snapshot / applyLook', () => {
  it('snapshot picks exactly the look keys', () => {
    const s = defaultState()
    const look = snapshot(s)
    const keys = Object.keys(look).sort()
    expect(keys).toEqual([...LOOK_KEYS].sort())
  })

  it('applyLook overlays a look onto a state object', () => {
    const s = defaultState()
    const look = snapshot(s)
    look.keyInt = 9.9
    look.tone = 'ACESFilmic'
    const next = applyLook(s, look)
    expect(next.keyInt).toBe(9.9)
    expect(next.tone).toBe('ACESFilmic')
  })

  it('round-trips restore(snapshot()) as a no-op across randomised state', () => {
    let s: State = defaultState()
    for (let i = 0; i < 50; i += 1) {
      const look = snapshot(s)
      const next = applyLook(s, look)
      for (const key of LOOK_KEYS) {
        expect(next[key]).toEqual(s[key])
      }
      // Randomise some look keys and some non-look keys.
      s = { ...s, keyInt: Math.random() * 12, envRot: Math.random() * 360, helpers: !s.helpers }
    }
  })
})
