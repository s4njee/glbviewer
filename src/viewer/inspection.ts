import * as THREE from 'three'
import { nodePath } from './graph'
import type { SceneNode } from './types'

interface AuthoredNode {
  local: number[]
  world: number[]
  materials: readonly THREE.Material[]
}

export function authoredNode(object: THREE.Object3D): AuthoredNode {
  const mesh = object as THREE.Mesh
  const material = mesh.isMesh ? mesh.material : undefined
  return {
    local: object.matrix.toArray(),
    world: object.matrixWorld.toArray(),
    materials: Array.isArray(material) ? [...material] : material ? [material] : [],
  }
}

/** Refresh cache entries that depend on skinning before sampling the pose. */
export function measureNodeBounds(object: THREE.Object3D): THREE.Box3 {
  object.updateWorldMatrix(true, true)
  object.traverse((child) => {
    const mesh = child as THREE.SkinnedMesh
    if (mesh.isSkinnedMesh) mesh.computeBoundingBox()
  })
  return new THREE.Box3().setFromObject(object)
}

function transform(matrix: number[]) {
  const translation = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const scale = new THREE.Vector3()
  new THREE.Matrix4().fromArray(matrix).decompose(translation, rotation, scale)
  return {
    translation: translation.toArray(),
    rotation: rotation.toArray(),
    scale: scale.toArray(),
  }
}

function describeMaterial(material: THREE.Material) {
  const values = material as unknown as Record<string, unknown>
  const pbr = material as THREE.MeshStandardMaterial
  return {
    name: material.name || material.type,
    type: material.type,
    metalness: (pbr.userData._m0 as number | undefined) ?? pbr.metalness,
    roughness: (pbr.userData._r0 as number | undefined) ?? pbr.roughness,
    color: pbr.color ? `#${pbr.color.getHexString()}` : undefined,
    textures: Object.entries(values).flatMap(([slot, value]) => {
      const texture = value as THREE.Texture | null
      if (!texture?.isTexture) return []
      const image = Array.isArray(texture.image) ? texture.image[0] : texture.image
      return [
        {
          slot,
          name: texture.name,
          width: (image?.width ?? 0) as number,
          height: (image?.height ?? 0) as number,
          colorSpace: texture.colorSpace || 'No color space (data)',
          uv: texture.channel,
        },
      ]
    }),
  }
}

export function inspectNode(tree: readonly SceneNode[], node: SceneNode, authored: AuthoredNode) {
  const object = node.object
  const mesh = object as THREE.Mesh
  const geometry = mesh.isMesh ? mesh.geometry : undefined
  const box = measureNodeBounds(object)
  const size = box.getSize(new THREE.Vector3())
  const pivot = object.getWorldPosition(new THREE.Vector3())
  const summarizeAttribute = (
    name: string,
    attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  ) => ({
    name,
    count: attribute.count,
    itemSize: attribute.itemSize,
    storage: attribute.array.constructor.name,
    normalized: attribute.normalized,
  })
  const attributes = Object.entries(geometry?.attributes ?? {}).map(([name, attribute]) =>
    summarizeAttribute(name, attribute),
  )
  const index = geometry?.getIndex()
  if (index) attributes.push(summarizeAttribute('index', index))
  for (const [name, targets] of Object.entries(geometry?.morphAttributes ?? {})) {
    for (const [i, target] of (targets ?? []).entries()) {
      attributes.push(summarizeAttribute(`morph ${name} ${i + 1}`, target))
    }
  }
  return {
    name: object.name,
    displayName: node.name,
    path: nodePath(tree, node.id),
    type: object.type,
    local: transform(authored.local),
    world: transform(authored.world),
    // Matrix retains shear from rotated parents with nonuniform scale.
    worldMatrix: authored.world,
    pivot: pivot.toArray(),
    bounds: box.isEmpty()
      ? null
      : { min: box.min.toArray(), max: box.max.toArray(), size: size.toArray() },
    attributes,
    groups:
      geometry?.groups.map(({ start, count, materialIndex }) => ({
        start,
        count,
        materialIndex,
      })) ?? [],
    materials: authored.materials.map(describeMaterial),
  }
}

export type NodeInspection = ReturnType<typeof inspectNode>
