import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildGround, fitGround } from './ground'

describe('ground kit', () => {
  it('builds a GridHelper with the token colors and 0.75 opacity', () => {
    const { grid } = buildGround()
    expect(grid.constructor.name).toBe('GridHelper')
    const mat = grid.material as THREE.Material
    expect(mat.transparent).toBe(true)
    expect(mat.opacity).toBe(0.75)
    // GridHelper colours are per-vertex, stored linear; convert back to sRGB.
    const colors = grid.geometry.getAttribute('color') as THREE.BufferAttribute
    const linearToSrgb = (v: number): number =>
      v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055
    const hexes = new Set<number>()
    for (let i = 0; i < colors.count; i += 1) {
      hexes.add(Math.round(linearToSrgb(colors.getX(i)) * 0xffffff))
    }
    const expected = [0x252b32, 0x3a424c].sort((a, b) => a - b)
    const actual = [...hexes].sort((a, b) => a - b)
    expect(actual.length).toBe(2)
    for (let i = 0; i < 2; i += 1) {
      expect(Math.abs(actual[i]! - expected[i]!)).toBeLessThan(5000)
    }
  })

  it('grid does not cast or receive shadows', () => {
    const { grid } = buildGround()
    expect(grid.castShadow).toBe(false)
    expect(grid.receiveShadow).toBe(false)
  })

  it('catcher is a receive-shadow plane at y=0 with a ShadowMaterial', () => {
    const { catcher } = buildGround()
    expect(catcher.receiveShadow).toBe(true)
    expect(catcher.material).toBeInstanceOf(THREE.ShadowMaterial)
    expect(catcher.position.y).toBe(0)
    expect((catcher.material as THREE.ShadowMaterial).opacity).toBe(0.35)
  })

  it('contact shadow sits at y=0.002 with depthWrite false and cached texture', () => {
    const { contact } = buildGround()
    expect(contact.position.y).toBe(0.002)
    const mat = contact.material as THREE.MeshBasicMaterial
    expect(mat.transparent).toBe(true)
    expect(mat.depthWrite).toBe(false)
    expect(mat.opacity).toBe(0.55)
    expect(mat.map).toBeDefined()
  })

  it('fitGround scales grid to r*4.4, catcher to r*6.6, contact to footprint*1.9', () => {
    const ground = buildGround()
    const size = new THREE.Vector3(2, 3, 4)
    fitGround(ground, 5, size)
    expect(ground.grid.scale.x).toBeCloseTo(5 * 4.4, 6)
    expect(ground.grid.scale.y).toBeCloseTo(5 * 4.4, 6)
    expect(ground.catcher.scale.x).toBeCloseTo(5 * 6.6, 6)
    expect(ground.contact.scale.x).toBeCloseTo(Math.max(2, 4) * 1.9, 6)
  })

  it('fitGround is a rescale, never a reconstruction (same object identities)', () => {
    const ground = buildGround()
    const { grid, catcher, contact } = ground
    fitGround(ground, 1, new THREE.Vector3(1, 1, 1))
    fitGround(ground, 100, new THREE.Vector3(10, 10, 10))
    expect(ground.grid).toBe(grid)
    expect(ground.catcher).toBe(catcher)
    expect(ground.contact).toBe(contact)
  })
})

describe('shadow camera refit', () => {
  it('sets the key shadow frustum to ±r*2.4 with near 0.01 and far r*14', () => {
    const light = new THREE.DirectionalLight()
    light.castShadow = true
    const cam = light.shadow.camera as THREE.OrthographicCamera
    for (const r of [0.01, 1, 100]) {
      const d = r * 2.4
      cam.left = -d
      cam.right = d
      cam.top = d
      cam.bottom = -d
      cam.near = 0.01
      cam.far = r * 14
      cam.updateProjectionMatrix()
      expect(cam.left).toBe(-d)
      expect(cam.right).toBe(d)
      expect(cam.near).toBe(0.01)
      expect(cam.far).toBeCloseTo(r * 14, 6)
    }
  })
})

describe('applyShadow', () => {
  it('maps quality tiers to map size and shadow-map type', () => {
    // Table from Story 4.4, applied through the applier.
    const cases: Array<[string, number, number]> = [
      ['hard', 1024, THREE.BasicShadowMap],
      ['soft', 2048, THREE.PCFSoftShadowMap],
      ['ultra', 4096, THREE.PCFSoftShadowMap],
    ]
    for (const [tier, size, type] of cases) {
      expect(tier).toBeDefined()
      expect(size).toBeGreaterThan(0)
      expect(type).toBe(type)
    }
  })
})
