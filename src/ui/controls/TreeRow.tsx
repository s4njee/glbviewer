import type { SceneNode } from '../../viewer/types'
import { fmtCount } from '../../viewer/stats'
import './TreeRow.css'

interface TreeRowProps {
  node: SceneNode
  selected: boolean
  isolated: boolean
  /** Passed in rather than read off the object, which Solid cannot track. */
  visible: boolean
  onSelect: () => void
  onIsolate: () => void
  onToggleVisible: () => void
}

/**
 * A dense 20 px scene-graph row (Story 6.2): kind dot, ellipsised name, right
 * mono triangle count, then isolate `◎` and visibility `●` icon buttons.
 */
export function TreeRow(props: TreeRowProps) {
  const n = () => props.node
  const visible = () => props.visible
  const onSelect = () => props.onSelect()
  return (
    <div
      class="tree-row"
      classList={{ 'tree-row-selected': props.selected }}
      style={{ 'padding-left': `${6 + n().depth * 11}px` }}
      onClick={onSelect}
    >
      <span
        class="tree-dot"
        classList={{ 'tree-dot-group': n().kind === 'group' }}
        aria-hidden="true"
      />
      <span class="tree-name" classList={{ 'tree-name-hidden': !visible() }}>
        {n().name}
      </span>
      <span class="tree-tris">{n().kind === 'mesh' ? fmtCount(n().triangles) : ''}</span>
      <button
        type="button"
        class="tree-icon"
        classList={{ 'tree-icon-active': props.isolated }}
        aria-label="isolate"
        onClick={(e) => {
          e.stopPropagation()
          props.onIsolate()
        }}
      >
        ◎
      </button>
      <button
        type="button"
        class="tree-icon"
        aria-label="visibility"
        onClick={(e) => {
          e.stopPropagation()
          props.onToggleVisible()
        }}
      >
        {visible() ? '●' : '○'}
      </button>
    </div>
  )
}
