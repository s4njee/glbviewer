import * as THREE from 'three'
import { nodePath } from './graph'
import type { SceneNode } from './types'

interface ImageSize {
  width?: number
  height?: number
  depth?: number
}

/** Estimate texture payload only. The driver can use different storage or share allocations. */
export function estimateTexture(texture: THREE.Texture): { bytes: number | null; extent: number } {
  const images = (Array.isArray(texture.image) ? texture.image : [texture.image]) as (
    ImageSize | undefined
  )[]
  let bytes = 0
  let extent = 0
  for (const image of images) {
    if (!image?.width || !image.height) return { bytes: null, extent }
    extent = Math.max(extent, image.width, image.height)
    try {
      const mips = texture.mipmaps as ImageSize[] | undefined
      if (images.length === 1 && mips?.length && mips.every((mip) => mip.width && mip.height)) {
        for (const { width, height, depth } of mips) {
          bytes +=
            THREE.TextureUtils.getByteLength(width!, height!, texture.format, texture.type) *
            (depth ?? image.depth ?? 1)
        }
      } else {
        let { width, height, depth = 1 } = image
        const volume = (texture as THREE.Data3DTexture).isData3DTexture
        for (;;) {
          bytes +=
            THREE.TextureUtils.getByteLength(width, height, texture.format, texture.type) * depth
          if (!texture.generateMipmaps || Math.max(width, height, volume ? depth : 1) === 1) break
          width = Math.max(1, Math.floor(width / 2))
          height = Math.max(1, Math.floor(height / 2))
          if (volume) depth = Math.max(1, Math.floor(depth / 2))
        }
      }
    } catch {
      return { bytes: null, extent }
    }
  }
  return { bytes, extent }
}

export interface BudgetIssue {
  code: 'large-texture' | 'device-texture-limit' | 'no-positions'
  message: string
  target: string
  nodeId: number
}

export function assetBudget(
  tree: readonly SceneNode[],
  materialsFor: (id: number) => readonly THREE.Material[],
  deviceTextureLimit?: number,
) {
  const textures = new Set<THREE.Texture>()
  const buffers = new Set<THREE.BufferAttribute | THREE.InterleavedBuffer>()
  let estimatedTextureBytes = 0
  let unknownTextureCount = 0
  let geometryBytes = 0
  const issues: BudgetIssue[] = []
  for (const node of tree) {
    const mesh = node.object as THREE.Mesh
    if (!mesh.isMesh) continue
    const push = (code: BudgetIssue['code'], message: string) => {
      if (issues.length < 100)
        issues.push({ code, message, nodeId: node.id, target: nodePath(tree, node.id) })
    }
    const geometry = mesh.geometry
    if (!geometry.getAttribute('position')?.count) push('no-positions', 'Mesh has no position data')
    const attributes = [
      ...Object.values(geometry.attributes),
      ...Object.values(geometry.morphAttributes).flat(),
    ]
    const index = geometry.getIndex()
    if (index) attributes.push(index)
    for (const attribute of attributes) {
      if (!attribute) continue
      const interleaved = attribute as THREE.InterleavedBufferAttribute
      const buffer = interleaved.isInterleavedBufferAttribute
        ? interleaved.data
        : (attribute as THREE.BufferAttribute)
      if (!buffers.has(buffer)) {
        buffers.add(buffer)
        geometryBytes += buffer.array.byteLength
      }
    }
    for (const material of materialsFor(node.id)) {
      for (const [slot, value] of Object.entries(material)) {
        const texture = value as THREE.Texture | null
        if (!texture?.isTexture || textures.has(texture)) continue
        textures.add(texture)
        const { bytes, extent } = estimateTexture(texture)
        if (bytes === null) unknownTextureCount++
        else estimatedTextureBytes += bytes
        if (deviceTextureLimit && extent > deviceTextureLimit) {
          push(
            'device-texture-limit',
            `${slot} exceeds this GPU’s ${deviceTextureLimit}px texture limit`,
          )
        } else if (extent > 4096) {
          push(
            'large-texture',
            `${slot} exceeds 4096px; check the target platform’s texture budget`,
          )
        }
      }
    }
  }
  return { geometryBytes, estimatedTextureBytes, unknownTextureCount, issues }
}
