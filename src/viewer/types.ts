import type { Camera, Object3D, Scene } from 'three'

export type StatusKind = 'dim' | 'ok' | 'warning' | 'error'

/** Minimal snapshot the viewer reports to the UI; the flat store supersedes this in Epic 2. */
export interface ViewerState {
  fileName: string
  r: number
  empty: boolean
}

export interface SceneNode {
  id: number
  parentId: number | null
  siblingIndex: number
  hasChildren: boolean
  name: string
  depth: number
  kind: 'mesh' | 'group'
  triangles: number
  /** The three.js object this row represents (for isolate / visibility / selection). */
  object: Object3D
}

export interface Stats {
  triangles: number
  vertices: number
  meshes: number
  materials: number
  textures: number
  fileSize: number | null
}

/**
 * The minimal renderer surface the viewer core touches. `THREE.WebGLRenderer`
 * satisfies it structurally; tests inject a fake. Keeps the core testable
 * without a GPU (plan decision D12).
 */
export interface ViewerRenderer {
  readonly domElement: HTMLCanvasElement
  outputColorSpace: string
  shadowMap: {
    enabled: boolean
    type: number
    needsUpdate: boolean
  }
  info: { render: { calls: number } }
  toneMapping: number
  toneMappingExposure: number
  setPixelRatio(value: number): void
  getPixelRatio(): number
  setSize(width: number, height: number, updateStyle?: boolean): void
  setAnimationLoop(callback: ((time: number) => void) | null): void
  render(scene: Scene, camera: Camera): void
  setScissorTest(enabled: boolean): void
  setViewport(x: number, y: number, width: number, height: number): void
  setScissor(x: number, y: number, width: number, height: number): void
  clearDepth(): void
  dispose(): void
}
