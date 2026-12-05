import type * as THREE from 'three'

/**
 * Imported scenes can share geometry, materials, textures and bitmaps. Detach
 * them first and release each owned allocation once, including authored
 * materials hidden behind the preview override.
 */
export function releaseModelResources(
  roots: readonly THREE.Object3D[],
  borrowedTextures: ReadonlySet<THREE.Texture> = new Set(),
): void {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  const images = new Set<ImageBitmap>()
  const skeletons = new Set<THREE.Skeleton>()
  const shadows = new Set<THREE.LightShadow>()
  const instances = new Set<THREE.InstancedMesh>()

  const addMaterial = (value: THREE.Material | THREE.Material[] | undefined) => {
    for (const material of Array.isArray(value) ? value : [value]) {
      if (material?.isMaterial) materials.add(material)
    }
  }

  for (const root of roots) {
    root.removeFromParent()
    root.traverse((object) => {
      const renderable = object as THREE.Mesh & THREE.SkinnedMesh & THREE.InstancedMesh
      if (renderable.geometry?.isBufferGeometry) geometries.add(renderable.geometry)
      addMaterial(renderable.material)
      addMaterial(renderable.userData._orig as THREE.Material | THREE.Material[] | undefined)
      const overrides = renderable.userData._ov as Record<string, THREE.Material> | undefined
      if (overrides) for (const material of Object.values(overrides)) addMaterial(material)
      if (renderable.isSkinnedMesh && renderable.skeleton) skeletons.add(renderable.skeleton)
      if (renderable.isInstancedMesh) instances.add(renderable)
      const shadow = (object as THREE.DirectionalLight).shadow
      if (shadow) shadows.add(shadow)
    })
  }

  for (const material of materials) {
    for (const property of Object.values(material)) {
      const texture = property as THREE.Texture | undefined
      if (texture?.isTexture && !borrowedTextures.has(texture)) textures.add(texture)
    }
    material.dispose()
  }
  const borrowedImages = new Set(Array.from(borrowedTextures, (texture) => texture.source.data))
  for (const texture of textures) {
    if (typeof ImageBitmap !== 'undefined') {
      const image: unknown = texture.source.data
      if (image instanceof ImageBitmap && !borrowedImages.has(image)) images.add(image)
    }
    texture.dispose()
  }
  for (const image of images) image.close()
  for (const geometry of geometries) geometry.dispose()
  for (const skeleton of skeletons) skeleton.dispose()
  for (const shadow of shadows) shadow.dispose()
  for (const instanced of instances) instanced.dispose()
}
