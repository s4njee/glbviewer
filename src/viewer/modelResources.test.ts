import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { releaseModelResources } from './modelResources'

describe('import resource lifetime', () => {
  it('releases shared authored resources once while preserving a borrowed override texture', () => {
    const geometry = new THREE.BoxGeometry(1, 1, 1)
    const map = new THREE.Texture()
    const authored = new THREE.MeshBasicMaterial({ map })
    const matcap = new THREE.Texture()
    const override = new THREE.MeshMatcapMaterial({ matcap })
    const first = new THREE.Mesh(geometry, override)
    first.userData._orig = authored
    first.userData._ov = { matcap: override }
    const second = new THREE.Mesh(geometry, authored)
    const scene = new THREE.Group().add(first, second)
    const parent = new THREE.Scene()
    parent.add(scene)
    const dispose = [geometry, map, authored, override].map((object) => vi.spyOn(object, 'dispose'))
    const borrowed = vi.spyOn(matcap, 'dispose')

    releaseModelResources([scene], new Set([matcap]))

    expect(parent.children).toHaveLength(0)
    dispose.forEach((spy) => expect(spy).toHaveBeenCalledOnce())
    expect(borrowed).not.toHaveBeenCalled()
  })
})
