import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { toStandardMaterials } from './materials'

function meshWith(material: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material)
}

describe('toStandardMaterials', () => {
  it('converts Phong to Standard so the metal/rough sliders reach it', () => {
    const root = new THREE.Group()
    const mesh = meshWith(new THREE.MeshPhongMaterial({ color: 0x336699, shininess: 30 }))
    root.add(mesh)

    toStandardMaterials(root)

    const mat = mesh.material as THREE.MeshStandardMaterial
    expect(mat.isMeshStandardMaterial).toBe(true)
    expect(mat.metalness).toBe(0)
    expect(mat.roughness).toBeGreaterThan(0)
    expect(mat.roughness).toBeLessThan(1)
    expect(mat.color.getHex()).toBe(0x336699)
  })

  it('carries maps, transparency, and sidedness across', () => {
    const map = new THREE.Texture()
    const normalMap = new THREE.Texture()
    const root = new THREE.Group()
    const mesh = meshWith(
      new THREE.MeshPhongMaterial({
        map,
        normalMap,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide,
      }),
    )
    root.add(mesh)

    toStandardMaterials(root)

    const mat = mesh.material as THREE.MeshStandardMaterial
    expect(mat.map).toBe(map)
    expect(mat.normalMap).toBe(normalMap)
    expect(mat.transparent).toBe(true)
    expect(mat.opacity).toBe(0.4)
    expect(mat.side).toBe(THREE.DoubleSide)
  })

  it('converts a shared material once and disposes the original once', () => {
    const shared = new THREE.MeshLambertMaterial({ color: 0xff0000 })
    const dispose = vi.spyOn(shared, 'dispose')
    const root = new THREE.Group()
    const a = meshWith(shared)
    const b = meshWith(shared)
    root.add(a, b)

    toStandardMaterials(root)

    expect(a.material).toBe(b.material)
    expect(dispose).toHaveBeenCalledTimes(1)
  })

  it('leaves Standard and Physical materials untouched', () => {
    const standard = new THREE.MeshStandardMaterial({ metalness: 0.8 })
    const physical = new THREE.MeshPhysicalMaterial({ clearcoat: 1 })
    const root = new THREE.Group()
    const a = meshWith(standard)
    const b = meshWith(physical)
    root.add(a, b)

    toStandardMaterials(root)

    expect(a.material).toBe(standard)
    expect(b.material).toBe(physical)
  })

  it('handles multi-material meshes', () => {
    const root = new THREE.Group()
    const mesh = meshWith(new THREE.MeshStandardMaterial())
    mesh.material = [new THREE.MeshPhongMaterial(), new THREE.MeshStandardMaterial()]
    root.add(mesh)

    toStandardMaterials(root)

    const mats = mesh.material as THREE.Material[]
    expect(mats).toHaveLength(2)
    expect((mats[0] as THREE.MeshStandardMaterial).isMeshStandardMaterial).toBe(true)
  })
})
