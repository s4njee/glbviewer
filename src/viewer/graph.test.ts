import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import {
  flattenSceneGraph,
  nodePath,
  visibleTree,
  isolateTo,
  toggleNodeVisible,
  showAllIn,
  MAX_DEPTH,
} from './graph'

function makeModel(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'root'
  const a = new THREE.Group()
  a.name = 'groupA'
  const aMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
  aMesh.name = 'aMesh'
  a.add(aMesh)
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
  b.name = 'bMesh'
  const emptyGroup = new THREE.Group()
  emptyGroup.name = 'empty'
  root.add(a, b, emptyGroup)
  return root
}

describe('flattenSceneGraph', () => {
  it('skips the containing scene and keeps authored leaves as well as meshes', () => {
    const tree = flattenSceneGraph(makeModel())
    const names = tree.map((n) => n.name)
    expect(names).toEqual(['groupA', 'aMesh', 'bMesh', 'empty'])
  })

  it('records depth capped at 6', () => {
    const root = new THREE.Group()
    let cur: THREE.Object3D = root
    for (let i = 0; i < 10; i += 1) {
      const child = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
      cur.add(child)
      cur = child
    }
    const tree = flattenSceneGraph(root)
    const maxDepth = Math.max(...tree.map((n) => n.depth))
    expect(maxDepth).toBe(MAX_DEPTH)
  })

  it('falls back to a stable synthetic name for unnamed nodes', () => {
    const root = new THREE.Group()
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)))
    const group = new THREE.Group()
    group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)))
    root.add(group)
    const tree = flattenSceneGraph(root)
    expect(tree.map((n) => n.name)).toEqual(['mesh', 'group', 'mesh'])
  })

  it('carries object references and searches beyond the first visible page', () => {
    const root = new THREE.Group()
    for (let i = 0; i < 600; i += 1) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
      mesh.name = `mesh ${i}`
      root.add(mesh)
    }
    const tree = flattenSceneGraph(root)
    expect(tree.length).toBe(600)
    expect(tree[0]!.object).toBeDefined()
    expect(visibleTree(tree, 'MESH 599', new Set()).map((n) => n.id)).toEqual([599])
  })

  it('preserves ancestry in searches and copies an unambiguous three.js path', () => {
    const tree = flattenSceneGraph(makeModel())
    expect(nodePath(tree, 1)).toBe('scene.children[0].children[0]')
    expect(visibleTree(tree, '', new Set([0])).map((n) => n.name)).toEqual([
      'groupA',
      'bMesh',
      'empty',
    ])
    expect(visibleTree(tree, 'amesh', new Set([0])).map((n) => n.name)).toEqual(['groupA', 'aMesh'])
  })

  it('flattens a 5,000-node fixture quickly', () => {
    const root = new THREE.Group()
    for (let i = 0; i < 5000; i += 1) {
      const g = new THREE.Group()
      g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)))
      root.add(g)
    }
    const t0 = performance.now()
    flattenSceneGraph(root)
    const elapsed = performance.now() - t0
    expect(elapsed).toBeLessThan(50)
  })
})

describe('isolate / visibility / show all', () => {
  it('isolates a subtree, hiding every mesh not under it', () => {
    const root = makeModel()
    const tree = flattenSceneGraph(root)
    const groupA = tree.find((n) => n.name === 'groupA')!
    isolateTo(root, groupA.object)
    const aMesh = root.getObjectByName('aMesh')!
    const bMesh = root.getObjectByName('bMesh')!
    expect(aMesh.visible).toBe(true)
    expect(bMesh.visible).toBe(false)
  })

  it('restoring from isolation respects _userHidden (four-way test)', () => {
    const root = makeModel()
    const bMesh = root.getObjectByName('bMesh')!
    const aMesh = root.getObjectByName('aMesh')!

    // hide node A
    toggleNodeVisible(aMesh)
    expect(aMesh.visible).toBe(false)
    // isolate B
    isolateTo(root, bMesh)
    expect(aMesh.visible).toBe(false)
    expect(bMesh.visible).toBe(true)
    // clear isolation
    isolateTo(root, null)
    // A still hidden, everything else visible
    expect(aMesh.visible).toBe(false)
    expect(bMesh.visible).toBe(true)
  })

  it('toggleNodeVisible flips a subtree and records _userHidden', () => {
    const root = makeModel()
    const bMesh = root.getObjectByName('bMesh')!
    toggleNodeVisible(bMesh)
    expect(bMesh.visible).toBe(false)
    expect(bMesh.userData._userHidden).toBe(true)
    toggleNodeVisible(bMesh)
    expect(bMesh.visible).toBe(true)
    expect(bMesh.userData._userHidden).toBe(false)
  })

  it('showAll clears every hide and isolation', () => {
    const root = makeModel()
    const aMesh = root.getObjectByName('aMesh')!
    const bMesh = root.getObjectByName('bMesh')!
    toggleNodeVisible(aMesh)
    isolateTo(root, bMesh)
    expect(aMesh.visible).toBe(false)

    showAllIn(root)
    expect(aMesh.visible).toBe(true)
    expect(aMesh.userData._userHidden).toBe(false)
    expect(bMesh.visible).toBe(true)
  })
})
