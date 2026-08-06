import * as THREE from 'three'
import type { ModelParseResult, ModelParser } from './loader'
import { toStandardMaterials } from './materials'

/**
 * Adapts a synchronous three.js loader to the async `ModelParser` seam.
 *
 * Unlike the Draco-backed glTF path, these loaders decode on the main thread,
 * so a large FBX does stall the render loop for the length of the parse. That
 * is a property of the upstream loaders, not something this wrapper hides —
 * the wrapper exists to funnel throws into `onError` so a malformed file
 * surfaces as a status message instead of an unhandled exception.
 */
function syncParser(parse: (buffer: ArrayBuffer) => ModelParseResult): ModelParser {
  return {
    parse(buffer, onLoad, onError) {
      try {
        onLoad(parse(buffer))
      } catch (err) {
        onError(err)
      }
    },
    // No worker pool to release; only the glTF/Draco parser owns one.
    dispose() {},
  }
}

/**
 * OBJ — text geometry with no embedded materials. A sidecar `.mtl` is not
 * read: that is the same multi-file problem as backlog F-2, so a single-file
 * OBJ arrives with the default material and the inspector drives it from there.
 */
export async function createObjParser(): Promise<ModelParser> {
  const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js')
  const loader = new OBJLoader()
  return syncParser((buffer) => {
    const scene = loader.parse(new TextDecoder().decode(buffer))
    toStandardMaterials(scene)
    return { scene, animations: [] }
  })
}

/** FBX — binary or ASCII, and the only added format that carries clips. */
export async function createFbxParser(): Promise<ModelParser> {
  const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
  const loader = new FBXLoader()
  return syncParser((buffer) => {
    const scene = loader.parse(buffer, '')
    toStandardMaterials(scene)
    return { scene, animations: scene.animations ?? [] }
  })
}

/** STL — bare geometry: no materials, no hierarchy, often no normals. */
export async function createStlParser(): Promise<ModelParser> {
  const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js')
  const loader = new STLLoader()
  return syncParser((buffer) => {
    const geometry = loader.parse(buffer)
    if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
    const scene = new THREE.Group()
    scene.add(
      new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({ color: 0xb8bcc4, roughness: 0.55, metalness: 0 }),
      ),
    )
    return { scene, animations: [] }
  })
}

/**
 * USDZ — zipped USD. `USDZLoader` is deprecated upstream in favour of
 * `USDLoader`, which reads the same payload.
 */
export async function createUsdzParser(): Promise<ModelParser> {
  const { USDLoader } = await import('three/examples/jsm/loaders/USDLoader.js')
  const loader = new USDLoader()
  return syncParser((buffer) => {
    const scene = loader.parse(buffer)
    toStandardMaterials(scene)
    return { scene, animations: [] }
  })
}
