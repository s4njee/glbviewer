import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

export interface GltfParseResult {
  scene: THREE.Group
  animations: THREE.AnimationClip[]
}

export interface GltfParser {
  parse(
    buffer: ArrayBuffer,
    onLoad: (result: GltfParseResult) => void,
    onError: (error: unknown) => void,
  ): void
  dispose(): void
}

/**
 * GLTF/GLB parser with the vendored Draco decoder attached (Stories 0.5, 5.3).
 * `parse` never blocks — it decodes asynchronously so the render loop keeps
 * running. `dispose` releases the Draco worker pool.
 */
export function createGltfParser(): GltfParser {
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
