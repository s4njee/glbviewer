import type * as THREE from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { CameraPair } from './cameras'
import type { ViewerRenderer } from './types'
import type { LightRig } from './lights'
import type { GroundKit } from './ground'
import type { EnvName } from '../state/types'

/**
 * The scene surface the six appliers mutate. The `Viewer` implements this once
 * its scene kit is constructed (Epic 3+ adds environment, lights, ground);
 * tests build a minimal context with real three.js objects and no GPU.
 */
export interface ViewerSceneContext {
  scene: THREE.Scene
  renderer: ViewerRenderer
  cameras: CameraPair
  controls: OrbitControls
  host: HTMLElement
  lights: LightRig
  ground: GroundKit
  /**
   * Current model root, if one is installed. A function, not a value: the
   * context object is built once and held for the app's lifetime, but the
   * model is replaced on every load. A plain field would freeze the appliers
   * onto whichever model happened to be installed at attach time.
   */
  model: () => THREE.Object3D | null
  /** The `r` invariant: max(boundingSphere radius, 0.001). */
  radius: () => number
  /** Current material override matcap texture, if built (Story 7.4). */
  matcap: () => THREE.Texture | null
  /**
   * Resolves an environment preset to a PMREM texture (or null for `none`),
   * reusing the cached render target. Owned by the viewer's PMREM pipeline
   * (Story 3.6). Returns null when the pipeline is unavailable (no GPU).
   */
  environment: (env: EnvName) => THREE.Texture | null
  projectEnvironment?: () => THREE.Texture | null
}
