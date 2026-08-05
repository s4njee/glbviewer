import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { collectStats, fmtCount } from './stats'

describe('fmtCount', () => {
  it('formats the 1.2k / 3.45M boundaries', () => {
    expect(fmtCount(999)).toBe('999')
    expect(fmtCount(1000)).toBe('1.0k')
    expect(fmtCount(3450000)).toBe('3.45M')
  })

  it('covers the boundary values 999 / 1000 / 999999 / 1000000', () => {
    expect(fmtCount(999)).toBe('999')
    expect(fmtCount(1000)).toBe('1.0k')
    expect(fmtCount(999999)).toBe('1000.0k')
    expect(fmtCount(1000000)).toBe('1.00M')
  })
})

describe('collectStats', () => {
  it('collects triangles, vertices, meshes, materials, and textures', () => {
    const root = new THREE.Group()
    const shared = new THREE.MeshStandardMaterial()
    shared.map = new THREE.Texture()
    const m1 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared)
    const m2 = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), shared)
    root.add(m1, m2)

    const stats = collectStats(root, 1024 * 1024)
    expect(stats.meshes).toBe(2)
    // Shared material counts once.
    expect(stats.materials).toBe(1)
    expect(stats.textures).toBe(1)
    expect(stats.triangles).toBeGreaterThan(0)
    expect(stats.vertices).toBeGreaterThan(0)
  })

  it('walks every material property for isTexture, not fixed slots', () => {
    const root = new THREE.Group()
    const mat = new THREE.MeshStandardMaterial()
    ;(mat as unknown as Record<string, unknown>).customTex = new THREE.Texture()
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat))
    const stats = collectStats(root, null)
    expect(stats.textures).toBe(1)
  })

  it('deduplicates by object identity so a shared texture counts once', () => {
    const root = new THREE.Group()
    const tex = new THREE.Texture()
    const m1 = new THREE.MeshStandardMaterial()
    const m2 = new THREE.MeshStandardMaterial()
    m1.map = tex
    m2.map = tex
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m1))
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m2))
    const stats = collectStats(root, null)
    expect(stats.textures).toBe(1)
  })
})
