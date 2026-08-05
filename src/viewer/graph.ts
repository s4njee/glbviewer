import type { Object3D } from 'three'
import type { SceneNode } from './types'

export const TREE_CAP = 400
export const MAX_DEPTH = 6

/**
 * Flattens a model's hierarchy depth-first into a readable list (Story 6.1):
 * the root is skipped; meshes and any node with children are included; empty
 * leaf groups are excluded; depth is capped at 6 for indentation; unnamed
 * nodes fall back to a stable synthetic name. Capped at ~400 rows.
 */
export function flattenSceneGraph(root: Object3D): SceneNode[] {
  const out: SceneNode[] = []
  const walk = (o: Object3D, depth: number): void => {
    if (out.length >= TREE_CAP) return
    const isMesh = (o as { isMesh?: boolean }).isMesh === true
    if (depth > 0 && (isMesh || o.children.length > 0)) {
      out.push({
        id: out.length,
        name: o.name || (isMesh ? 'mesh' : 'group'),
        depth: Math.min(depth, MAX_DEPTH),
        kind: isMesh ? 'mesh' : 'group',
        triangles: isMesh ? countTriangles(o as { geometry: { index: { count: number } | null; attributes: { position: { count: number } } } }) : 0,
        object: o,
      })
    }
    for (const child of o.children) walk(child, depth + 1)
  }
  walk(root, 0)
  return out
}

export function countTriangles(geo: {
  index?: { count: number } | null
  attributes: { position?: { count: number } }
}): number {
  if (geo.index) return Math.round(geo.index.count / 3)
  const pos = geo.attributes.position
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
