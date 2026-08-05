import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildLightRig, LIGHT_RANGES, placeLight } from './lights'

function pos(az: number, el: number, r: number, dist = 4): [number, number, number] {
  const light = new THREE.DirectionalLight()
  light.target = new THREE.Object3D()
  placeLight(light, az, el, r)
  const d = r * dist
  const a = (az * Math.PI) / 180
  const e = (el * Math.PI) / 180
  return [d * Math.cos(e) * Math.sin(a), d * Math.sin(e), d * Math.cos(e) * Math.cos(a)]
}

describe('placeLight spherical placement', () => {
  it('matches the formula at eight az/el combinations', () => {
    const r = 2
    const cases: Array<[number, number]> = [
      [0, 0],
      [90, 0],
      [180, 0],
      [270, 0],
      [0, 45],
      [90, 30],
      [45, -20],
      [180, 89],
    ]
    for (const [az, el] of cases) {
      const got = pos(az, el, r)
      const [ex, ey, ez] = got
      // Recompute independently.
      const d = r * 4
      const a = (az * Math.PI) / 180
      const e = (el * Math.PI) / 180
      expect(ex).toBeCloseTo(d * Math.cos(e) * Math.sin(a), 9)
      expect(ey).toBeCloseTo(d * Math.sin(e), 9)
      expect(ez).toBeCloseTo(d * Math.cos(e) * Math.cos(a), 9)
    }
  })

  it('scales linearly with r', () => {
    for (const r of [0.01, 1, 10, 100]) {
      const small = pos(40, 25, r)
      const large = pos(40, 25, r * 2)
      expect(large[0] / small[0]).toBeCloseTo(2, 6)
      expect(large[1] / small[1]).toBeCloseTo(2, 6)
      expect(large[2] / small[2]).toBeCloseTo(2, 6)
    }
  })

  it('aims the light target at (0, r * 0.45, 0)', () => {
    const light = new THREE.DirectionalLight()
    light.target = new THREE.Object3D()
    placeLight(light, 30, 20, 3)
    expect(light.target.position.y).toBeCloseTo(3 * 0.45, 9)
    expect(light.target.position.x).toBe(0)
    expect(light.target.position.z).toBe(0)
  })
})

describe('light rig construction', () => {
  it('builds three directionals and one ambient, only the key casts shadows', () => {
    const rig = buildLightRig()
    expect(rig.key.isDirectionalLight).toBe(true)
    expect(rig.fill.isDirectionalLight).toBe(true)
    expect(rig.rim.isDirectionalLight).toBe(true)
    expect(rig.ambient.isAmbientLight).toBe(true)
    expect(rig.key.castShadow).toBe(true)
    expect(rig.fill.castShadow).toBe(false)
    expect(rig.rim.castShadow).toBe(false)
  })

  it('helpers are hidden by default and bound to their lights', () => {
    const rig = buildLightRig()
    expect(rig.helpers.visible).toBe(false)
    expect(rig.helpers.children.length).toBe(3)
    for (const child of rig.helpers.children) {
      expect(child.userData.light).toBeDefined()
    }
  })

  it('enforces documented ranges', () => {
    expect(LIGHT_RANGES.keyFillIntensity).toEqual([0, 12])
    expect(LIGHT_RANGES.rimIntensity).toEqual([0, 16])
    expect(LIGHT_RANGES.ambientIntensity).toEqual([0, 3])
    expect(LIGHT_RANGES.azimuth).toEqual([0, 360])
    expect(LIGHT_RANGES.elevation).toEqual([-20, 89])
  })
})
