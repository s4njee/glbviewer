import * as THREE from 'three'
import type { ViewerRenderer } from './types'

const GIZMO_SIZE = 76
const GIZMO_INSET = 10

// Axis colors from the design tokens (X / Y / Z).
const AXIS_X = 0xe0554f
const AXIS_Y = 0x7cc36a
const AXIS_Z = 0x5b8ff9

const scratchQuat = new THREE.Quaternion()
const scratchVec = new THREE.Vector3()

/**
 * A small XYZ axis indicator rendered in a scissored 76×76 corner of the
 * canvas. Uses its own mini scene and camera that copies the main camera's
 * quaternion. The pass allocates nothing per frame.
 */
export class AxisGizmo {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 10)
  private enabled = true
  private bottomInset = GIZMO_INSET

  constructor() {
    this.camera.position.set(0, 0, 3.4)
    this.buildAxis([1, 0, 0], AXIS_X)
    this.buildAxis([0, 1, 0], AXIS_Y)
    this.buildAxis([0, 0, 1], AXIS_Z)
  }

  private buildAxis(dir: readonly [number, number, number], color: number): void {
    const group = new THREE.Group()
    const material = new THREE.MeshBasicMaterial({ color })

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2, 12), material)
    shaft.position.set(dir[0], dir[1], dir[2])
    if (dir[0] === 1) shaft.rotation.z = Math.PI / 2
    else if (dir[2] === 1) shaft.rotation.x = Math.PI / 2
    group.add(shaft)

    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), material)
    tip.position.set(dir[0] * 1.1, dir[1] * 1.1, dir[2] * 1.1)
    group.add(tip)

    this.scene.add(group)
  }

  get isEnabled(): boolean {
    return this.enabled
  }

  setEnabled(value: boolean): void {
    this.enabled = value
  }

  /** Bottom inset in CSS pixels: 10 normally, 44 when the dock is visible. */
  setBottomInset(px: number): void {
    this.bottomInset = px
  }

  contains(x: number, y: number, width: number, height: number): boolean {
    const right = width - GIZMO_INSET
    const bottom = height - this.bottomInset
    return (
      this.enabled &&
      x >= right - GIZMO_SIZE &&
      x <= right &&
      y >= bottom - GIZMO_SIZE &&
      y <= bottom
    )
  }

  /**
   * Renders the gizmo into the bottom-right scissored viewport. Copies the
   * main camera's quaternion, clears depth, and restores the full viewport.
   * Skipped entirely (no transparent render) when disabled.
   */
  render(
    renderer: ViewerRenderer,
    mainCamera: THREE.Camera,
    canvasWidth: number,
    canvasHeight: number,
  ): void {
    if (!this.enabled) return
    // All four values are CSS pixels: `setViewport` and `setScissor` multiply
    // by the renderer's pixel ratio internally, so scaling here would apply it
    // twice and draw the gizmo at double size on a HiDPI display.
    const size = GIZMO_SIZE
    // Only the *bottom* inset varies (to clear the dock and the keyframe
    // strip); the gizmo stays a fixed distance from the right edge.
    const x = canvasWidth - size - GIZMO_INSET
    const y = this.bottomInset

    // (0,0,3.4) rotated by the main camera's quaternion.
    scratchQuat.copy(mainCamera.quaternion)
    scratchVec.set(0, 0, 3.4).applyQuaternion(scratchQuat)
    this.camera.position.copy(scratchVec)
    this.camera.quaternion.copy(scratchQuat)
    this.camera.updateMatrixWorld()

    renderer.setScissorTest(true)
    renderer.setViewport(x, y, size, size)
    renderer.setScissor(x, y, size, size)
    renderer.clearDepth()
    renderer.render(this.scene, this.camera)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, canvasWidth, canvasHeight)
  }
}
