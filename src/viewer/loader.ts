import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

export interface ModelParseResult {
  scene: THREE.Group
  animations: THREE.AnimationClip[]
}

/**
 * The one seam every model format plugs into. Formats differ wildly in how
 * they parse — text vs binary, sync vs worker-backed — but all of them reduce
 * to a scene plus clips, so nothing downstream of here knows the file type.
 */
export interface ModelParser {
  parse(
    buffer: ArrayBuffer,
    onLoad: (result: ModelParseResult) => void,
    onError: (error: unknown) => void,
  ): void
  dispose(): void
}

/**
 * GLTF/GLB parser with the vendored Draco decoder attached (Stories 0.5, 5.3).
 * `parse` never blocks — it decodes asynchronously so the render loop keeps
 * running. `dispose` releases the Draco worker pool.
 */
export function createGltfParser(): ModelParser {
  const loader = new GLTFLoader()
  const draco = new DRACOLoader()
  draco.setDecoderPath('/draco/')
  loader.setDRACOLoader(draco)

  return {
    parse(buffer, onLoad, onError) {
      loader.parse(
        buffer,
        '',
        (gltf) => {
          onLoad({ scene: gltf.scene, animations: gltf.animations })
        },
        onError,
      )
    },
    dispose() {
      draco.dispose()
    },
  }
}
