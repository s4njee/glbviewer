import * as THREE from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export type CameraMode = 'perspective' | 'orthographic'

export interface CameraView {
  mode: CameraMode
  eye: [number, number, number]
  target: [number, number, number]
  fov: number
  zoom: number
  orthoHeight: number
}

export interface CameraBookmark {
  name: string
  view: CameraView
}

export type ViewName = 'FRONT' | 'BACK' | 'LEFT' | 'RIGHT' | 'TOP' | 'ISO'

export const VIEW_DIRECTIONS: Record<ViewName, readonly [number, number, number]> = {
  FRONT: [0, 0, 1],
  BACK: [0, 0, -1],
  LEFT: [-1, 0, 0],
  RIGHT: [1, 0, 0],
  // Epsilon avoids a degenerate up-vector when the camera looks straight down.
  TOP: [0, 1, 0.001],
  ISO: [0.82, 0.52, 1],
}

const scratchDir = new THREE.Vector3()

/**
 * A perspective / orthographic camera pair kept in sync for the page lifetime.
 * Switching copies position and quaternion from the outgoing camera into the
 * incoming one and reassigns `controls.object`.
 */
export class CameraPair {
  readonly perspective = new THREE.PerspectiveCamera(38, 1, 1 / 400, 400)
  readonly orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 4000)
  private _mode: CameraMode = 'perspective'
  private controls: OrbitControls | null = null
  private aspect = 1

  get mode(): CameraMode {
    return this._mode
  }

  get active(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    return this._mode === 'perspective' ? this.perspective : this.orthographic
  }

  attachControls(controls: OrbitControls): void {
    this.controls = controls
  }

  snapshot(): CameraView {
    return {
      mode: this.mode,
      eye: this.active.position.toArray(),
      target: this.controls?.target.toArray() ?? [0, 0, 0],
      fov: this.perspective.fov,
      zoom: this.active.zoom,
      orthoHeight: (this.orthographic.top - this.orthographic.bottom) / this.orthographic.zoom,
    }
  }

  restore(view: CameraView, radius: number): void {
    this.switchTo(view.mode, radius)
    this.active.position.fromArray(view.eye)
    this.controls?.target.fromArray(view.target)
    this.perspective.fov = view.fov
    this.active.zoom = view.zoom
    this.controls?.update()
    this.refit(radius)
    if (this.active instanceof THREE.OrthographicCamera)
      this.active.zoom = (this.active.top - this.active.bottom) / view.orthoHeight
    this.active.updateProjectionMatrix()
  }

  switchTo(mode: CameraMode, r: number): void {
    if (mode === this._mode) return
    const from = this.active
    const to = mode === 'perspective' ? this.perspective : this.orthographic
    to.position.copy(from.position)
    to.quaternion.copy(from.quaternion)
    to.updateProjectionMatrix()
    if (this.controls) {
      this.controls.object = to
      this.controls.update()
    }
    this._mode = mode
    this.refit(r)
  }

  /** Updates aspect on both cameras and refits near/far. Guarded against zero size. */
  setSize(width: number, height: number, r: number): void {
    const aspect = width > 0 && height > 0 ? width / height : 1
    this.aspect = aspect
    this.perspective.aspect = aspect
    this.perspective.updateProjectionMatrix()
    this.refit(r)
  }

  /** Refits near/far (and the ortho frustum) whenever `r` changes. */
  refit(r: number): void {
    const dist = this.controls ? this.controls.target.distanceTo(this.active.position) : 4 * r
    this.perspective.near = r / 400
    this.perspective.far = r * 400
    this.perspective.updateProjectionMatrix()

    const half = Math.max(dist * 0.42, r * 1.1)
    const aspect = this.aspect || 1
    this.orthographic.top = half
    this.orthographic.bottom = -half
    this.orthographic.left = -half * aspect
    this.orthographic.right = half * aspect
    this.orthographic.near = -2000
    this.orthographic.far = 4000
    this.orthographic.updateProjectionMatrix()
  }

  /**
   * Repositions the active camera along `dir` at the current distance from the
   * target, preserving zoom. Returns the pre-move distance for assertion.
   */
  setView(dir: readonly [number, number, number]): number {
    const active = this.active
    const dist = this.controls ? this.controls.target.distanceTo(active.position) : 4
    scratchDir.set(dir[0], dir[1], dir[2]).normalize()
    const target = this.controls ? this.controls.target : scratchDir
    const tx = target.x
    const ty = target.y
    const tz = target.z
    active.position.set(
      tx + scratchDir.x * dist,
      ty + scratchDir.y * dist,
      tz + scratchDir.z * dist,
    )
    active.lookAt(tx, ty, tz)
    return dist
  }

  /**
   * Frames the model: `dist = r / sin(fov/2) * 0.95` along the iso direction,
   * target at the bbox centre. Works identically in ortho by refitting the
   * frustum (refit reads distance, which frame just set).
   */
  frame(r: number): void {
    const active = this.active
    const target = this.controls ? this.controls.target : new THREE.Vector3()
    const dist = (r / Math.sin(((this.perspective.fov / 2) * Math.PI) / 180)) * 0.95
    scratchDir.set(0.82, 0.52, 1).normalize()
    const tx = target.x
    const ty = target.y
    const tz = target.z
    active.position.set(
      tx + scratchDir.x * dist,
      ty + scratchDir.y * dist,
      tz + scratchDir.z * dist,
    )
    active.lookAt(tx, ty, tz)
    this.refit(r)
  }

  /** Frame a subset without changing the user's viewing direction. */
  frameRegion(center: THREE.Vector3, radius: number): void {
    if (!this.controls) return
    const camera = this.active
    const direction = new THREE.Vector3().subVectors(camera.position, this.controls.target)
    if (direction.lengthSq() < 1e-12) direction.set(0.82, 0.52, 1)
    direction.normalize()
    if (camera instanceof THREE.PerspectiveCamera) {
      const vertical = THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2)
      const horizontal = Math.atan(Math.tan(vertical) * this.aspect)
      const distance = (radius * 1.12) / Math.sin(Math.min(vertical, horizontal))
      camera.position
        .copy(center)
        .addScaledVector(direction, Math.max(distance, radius + camera.near))
    } else {
      const width = (radius * 1.12) / Math.min(1, this.aspect)
      camera.zoom = camera.top / width
      camera.updateProjectionMatrix()
      camera.position.copy(center).addScaledVector(direction, Math.max(radius * 2, 0.001))
    }
    this.controls.target.copy(center)
    this.controls.update()
  }

  dispose(): void {
    this.controls = null
  }
}
