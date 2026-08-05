import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CameraPair } from './cameras'
import { FakeRenderer } from '../test/FakeRenderer'

function makePair() {
  const renderer = new FakeRenderer()
  const controls = new OrbitControls(new THREE.PerspectiveCamera(), renderer.domElement)
  const pair = new CameraPair()
  pair.attachControls(controls)
  return { pair, controls, renderer }
}

describe('CameraPair', () => {
  it('refits orthographic frustum half-height as max(distanceToTarget * 0.42, r * 1.1)', () => {
    for (const r of [0.01, 0.1, 1, 10, 100]) {
      const { pair, controls } = makePair()
      controls.target.set(0, 0, 0)
      pair.perspective.position.set(0, 0, 4)
      pair.refit(r)
      const dist = 4
      const half = Math.max(dist * 0.42, r * 1.1)
      expect(pair.orthographic.top).toBeCloseTo(half, 6)
      expect(pair.orthographic.bottom).toBeCloseTo(-half, 6)
      expect(pair.orthographic.near).toBe(-2000)
      expect(pair.orthographic.far).toBe(4000)
    }
  })

  it('sets perspective near/far as r/400 and r*400', () => {
    for (const r of [0.01, 1, 100]) {
      const { pair } = makePair()
      pair.refit(r)
      expect(pair.perspective.near).toBeCloseTo(r / 400, 10)
      expect(pair.perspective.far).toBeCloseTo(r * 400, 10)
    }
  })

  it('switches between cameras, copying position and quaternion', () => {
    const { pair, controls } = makePair()
    pair.perspective.position.set(2, 3, 5)
    pair.perspective.lookAt(0, 0, 0)

    pair.switchTo('orthographic', 1)
    expect(pair.mode).toBe('orthographic')
    expect(controls.object).toBe(pair.orthographic)
    expect(pair.orthographic.position.distanceTo(pair.perspective.position)).toBeLessThan(1e-9)
    expect(pair.orthographic.quaternion.dot(pair.perspective.quaternion)).toBeCloseTo(1, 6)

    pair.switchTo('perspective', 1)
    expect(pair.mode).toBe('perspective')
    expect(controls.object).toBe(pair.perspective)
  })

  it('keeps a canned view at the current distance from the target (within 0.5%)', () => {
    for (const dir of [
      [0, 0, 1],
      [-1, 0, 0],
      [0.82, 0.52, 1],
    ] as const) {
      const { pair, controls } = makePair()
      controls.target.set(1, 0.5, -2)
      pair.perspective.position.set(3, 2, 1)
      pair.perspective.lookAt(controls.target.x, controls.target.y, controls.target.z)
      const before = controls.target.distanceTo(pair.perspective.position)

      pair.setView(dir)
      const after = controls.target.distanceTo(pair.perspective.position)
      expect(Math.abs(after - before) / before).toBeLessThan(0.005)
    }
  })

  it('frames to dist = r / sin(fov/2) * 0.95 along the iso direction', () => {
    const { pair, controls } = makePair()
    controls.target.set(0, 0.5, 0)
    pair.perspective.fov = 38
    pair.frame(2)
    const dist = controls.target.distanceTo(pair.perspective.position)
    const expected = (2 / Math.sin(((38 / 2) * Math.PI) / 180)) * 0.95
    expect(dist).toBeCloseTo(expected, 6)
  })

  it('keeps the model centre visually fixed across a camera switch (< 2% of viewport height)', () => {
    const { pair, controls } = makePair()
    // Model recentred so its centre sits at the controls target.
    const centre = new THREE.Vector3(0, 0.5, 0)
    controls.target.copy(centre)
    pair.perspective.position.set(3, 2.5, 5)
    pair.perspective.lookAt(centre)
    pair.perspective.updateMatrixWorld()

    const proj = new THREE.Vector3()

    proj.copy(centre).project(pair.perspective)
    const beforeY = proj.y

    pair.switchTo('orthographic', 1)
    pair.orthographic.updateMatrixWorld()
    proj.copy(centre).project(pair.orthographic)
    const afterY = proj.y

    // NDC spans [-1, 1] over the viewport height; 2% of height in NDC is 0.02.
    expect(Math.abs(afterY - beforeY)).toBeLessThan(0.02)
  })

  it('handles zero-size viewport without NaN in the projection matrix', () => {
    const { pair } = makePair()
    pair.setSize(0, 0, 1)
    const m = pair.perspective.projectionMatrix
    for (let i = 0; i < 16; i += 1) {
      expect(Number.isFinite(m.elements[i])).toBe(true)
    }
  })
})
