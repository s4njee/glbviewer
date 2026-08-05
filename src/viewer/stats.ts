import * as THREE from 'three'
import type { Stats } from './types'

/** Formats big counts: `999` stays, `1000` → `1.0k`, `3450000` → `3.45M`. */
export function fmtCount(n: number): string {
  const v = Math.round(n)
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}k`
  return String(v)
}

/**
 * Collects static counts from a loaded model. Textures are found by walking
 * every material property for `isTexture`, and materials/textures are
 * deduplicated by object identity.
 */
export function collectStats(root: THREE.Object3D, fileSize: number | null): Stats {
  let triangles = 0
  let vertices = 0
  let meshes = 0
  const materialSet = new Set<THREE.Material>()
  const textureSet = new Set<THREE.Texture>()

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.isMesh) {
      meshes += 1
      const geo = mesh.geometry
      const position = geo.getAttribute('position')
      if (position) vertices += position.count
      const index = geo.getIndex()
      if (index) {
        triangles += index.count / 3
      } else if (position) {
        triangles += position.count / 3
      }
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mat of materials) {
        materialSet.add(mat)
        for (const key of Object.keys(mat)) {
          const value = (mat as unknown as Record<string, unknown>)[key]
          if (value && (value as THREE.Texture).isTexture) {
            textureSet.add(value as THREE.Texture)
          }
        }
      }
    }
  })

  return {
    triangles: Math.round(triangles),
    vertices,
    meshes,
    materials: materialSet.size,
    textures: textureSet.size,
    fileSize,
  }
}
