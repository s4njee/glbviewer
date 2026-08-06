import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { AxisGizmo } from './gizmo'
import { FakeRenderer } from '../test/FakeRenderer'

describe('AxisGizmo', () => {
  it('builds three shafts with tip spheres on the X, Y, and Z axes', () => {
    const gizmo = new AxisGizmo()
    expect(gizmo.scene.children.length).toBe(3)
    for (const group of gizmo.scene.children) {
      expect(group.children.length).toBe(2)
      expect((group.children[0] as THREE.Mesh).isMesh).toBe(true)
      expect((group.children[1] as THREE.Mesh).isMesh).toBe(true)
    }
  })

  it('renders into a 76×76 scissored viewport at devicePixelRatio 1', () => {
    const gizmo = new AxisGizmo()
    const renderer = new FakeRenderer()
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(0, 0, 4)

    gizmo.render(renderer, camera, 800, 600)
    // The scissor rect is the gizmo viewport; the last setViewport call
    // restores the full canvas.
    expect(renderer.scissorRect?.[2]).toBe(76)
    expect(renderer.scissorRect?.[3]).toBe(76)
    expect(renderer.scissorRect?.[0]).toBe(800 - 76 - 10)
    expect(renderer.scissorRect?.[1]).toBe(10)
    expect(renderer.scissorTestEnabled).toBe(false) // restored after the pass
    const last = renderer.viewports[renderer.viewports.length - 1]!
    expect(last[2]).toBe(800) // full viewport restored
    expect(last[3]).toBe(600)
  })

  it('passes CSS pixels at dpr 2 — the renderer scales them itself', () => {
    // WebGLRenderer.setViewport/setScissor multiply by the pixel ratio
    // internally, so scaling here too drew the gizmo at 152 CSS px on Retina.
    const gizmo = new AxisGizmo()
    const renderer = new FakeRenderer()
    renderer.setPixelRatio(2)
    const camera = new THREE.PerspectiveCamera()
    gizmo.render(renderer, camera, 800, 600)
    expect(renderer.scissorRect?.[2]).toBe(76)
    expect(renderer.scissorRect?.[3]).toBe(76)
    expect(renderer.scissorRect?.[0]).toBe(800 - 76 - 10)
  })

  it('keeps the gizmo against the right edge as the bottom inset grows', () => {
    const gizmo = new AxisGizmo()
    const renderer = new FakeRenderer()
    const camera = new THREE.PerspectiveCamera()

    gizmo.setBottomInset(10)
    gizmo.render(renderer, camera, 800, 600)
    const near = renderer.scissorRect!.slice()

    // 140 clears the keyframe filmstrip; it must not shift the gizmo inward.
    gizmo.setBottomInset(140)
    gizmo.render(renderer, camera, 800, 600)
    expect(renderer.scissorRect?.[0]).toBe(near[0])
    expect(renderer.scissorRect?.[1]).toBe(140)
  })

  it('copies the main camera quaternion and skips the pass entirely when disabled', () => {
    const gizmo = new AxisGizmo()
    const renderer = new FakeRenderer()
    const camera = new THREE.PerspectiveCamera()
    camera.quaternion.setFromEuler(new THREE.Euler(0.5, 0.2, 0.1))

    gizmo.render(renderer, camera, 800, 600)
    expect(gizmo.camera.quaternion.dot(camera.quaternion)).toBeCloseTo(1, 6)

    const viewportCountBefore = renderer.viewports.length
    gizmo.setEnabled(false)
    gizmo.render(renderer, camera, 800, 600)
    expect(renderer.viewports.length).toBe(viewportCountBefore)
  })
})

describe('AxisGizmo bottom inset', () => {
  it('lifts to a 44px inset when the dock is visible (Story 8.6)', () => {
    const gizmo = new AxisGizmo()
    const renderer = new FakeRenderer()
    const camera = new THREE.PerspectiveCamera()

    gizmo.setBottomInset(44)
    gizmo.render(renderer, camera, 800, 600)
    // 76px box, bottom inset 44px -> y = 44.
    expect(renderer.scissorRect?.[1]).toBe(44)

    gizmo.setBottomInset(10)
    gizmo.render(renderer, camera, 800, 600)
    expect(renderer.scissorRect?.[1]).toBe(10)
  })
})
