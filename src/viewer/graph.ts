import type { BufferGeometry, Object3D } from 'three'
import type { SceneNode } from './types'

export const TREE_CAP = 400
export const MAX_DEPTH = 6

/** Index the whole model. Only the UI is paged, so every node is searchable. */
export function flattenSceneGraph(root: Object3D): SceneNode[] {
  const out: SceneNode[] = []
  type Entry = { o: Object3D; parentId: number | null; depth: number; siblingIndex: number }
  const rootIsGroup = !('isMesh' in root) && root.children.length > 0
  const pending: Entry[] = rootIsGroup
    ? root.children
        .map((o, siblingIndex) => ({ o, parentId: null, depth: 1, siblingIndex }))
        .reverse()
    : [{ o: root, parentId: null, depth: 0, siblingIndex: -1 }]
  while (pending.length) {
    const { o, depth, parentId, siblingIndex } = pending.pop()!
    const isMesh = (o as { isMesh?: boolean }).isMesh === true
    const id = out.length
    out.push({
      id,
      parentId,
      siblingIndex,
      hasChildren: o.children.length > 0,
      name: o.name || (isMesh ? 'mesh' : o.type.toLowerCase()),
      depth: Math.min(depth, MAX_DEPTH),
      kind: isMesh ? 'mesh' : 'group',
      triangles: isMesh ? countTriangles((o as { geometry?: BufferGeometry }).geometry) : 0,
      object: o,
    })
    for (let i = o.children.length - 1; i >= 0; i--) {
      pending.push({ o: o.children[i]!, depth: depth + 1, parentId: id, siblingIndex: i })
    }
  }
  return out
}

export function nodeAncestors(tree: readonly SceneNode[], id: number | null): number[] {
  const ancestors: number[] = []
  while (id !== null) {
    const node: SceneNode | undefined = tree[id]
    if (!node) break
    ancestors.push(node.id)
    id = node.parentId
  }
  return ancestors.reverse()
}

/** A ready-to-use three.js expression even when siblings share a name. */
export function nodePath(tree: readonly SceneNode[], id: number): string {
  return nodeAncestors(tree, id).reduce((path, index) => {
    const child = tree[index]!.siblingIndex
    return child < 0 ? path : `${path}.children[${child}]`
  }, 'scene')
}

export function visibleTree(
  tree: readonly SceneNode[],
  search: string,
  collapsed: ReadonlySet<number>,
): SceneNode[] {
  const query = search.trim().toLowerCase()
  if (query) {
    const matching = new Set<number>()
    for (const node of tree) {
      if (!node.name.toLowerCase().includes(query)) continue
      let id: number | null = node.id
      while (id !== null && !matching.has(id)) {
        matching.add(id)
        id = tree[id]?.parentId ?? null
      }
    }
    return tree.filter((node) => matching.has(node.id))
  }
  const hidden = new Set<number>()
  return tree.filter(({ parentId, id }) => {
    if (parentId !== null && (hidden.has(parentId) || collapsed.has(parentId))) {
      hidden.add(id)
      return false
    }
    return true
  })
}

export function countTriangles(geo?: BufferGeometry): number {
  if (!geo) return 0
  const index = geo.getIndex()
  const pos = geo.getAttribute('position')
  if (index) return Math.round(index.count / 3)
  return pos ? Math.round(pos.count / 3) : 0
}

/**
 * Isolation (Story 6.4). Hides every mesh not under `keep`. When `null`,
 * restores visibility respecting per-node `_userHidden` so a node the user hid
 * manually stays hidden.
 */
export function isolateTo(root: Object3D, keep: Object3D | null): void {
  if (keep === null) {
    root.traverse((o) => {
      if ((o as { isMesh?: boolean }).isMesh) {
        o.visible = (o.userData._userHidden as boolean | undefined) ? false : true
      }
    })
    return
  }
  const keepSet = new Set<Object3D>()
  keep.traverse((o) => keepSet.add(o))
  root.traverse((o) => {
    if ((o as { isMesh?: boolean }).isMesh) {
      o.visible = keepSet.has(o)
    }
  })
}

/** Per-node visibility toggle (Story 6.5): flips the subtree and records intent. */
export function toggleNodeVisible(node: Object3D): boolean {
  const next = !node.visible
  node.visible = next
  node.userData._userHidden = !next
  return next
}

/** Show all (Story 6.6): clears every hide and isolation on the model. */
export function showAllIn(root: Object3D): void {
  root.traverse((o) => {
    o.visible = true
    o.userData._userHidden = false
  })
}
