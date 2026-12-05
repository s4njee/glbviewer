import { createUniqueId, Show } from 'solid-js'
import type { SceneNode } from '../../viewer/types'
import { fmtCount } from '../../viewer/stats'
import './TreeRow.css'

interface TreeRowProps {
  node: SceneNode
  selected: boolean
  isolated: boolean
  /** Passed in rather than read off the object, which Solid cannot track. */
  visible: boolean
  collapsible: boolean
  expanded: boolean
  onToggleBranch: () => void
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
  const label = createUniqueId()
  return (
    <div
      class="tree-row"
      data-node-id={n().id}
      classList={{ 'tree-row-selected': props.selected }}
      style={{ 'padding-left': `${6 + n().depth * 11}px` }}
    >
      <Show when={props.collapsible} fallback={<span class="tree-branch-gap" aria-hidden="true" />}>
        <button
          type="button"
          class="tree-icon tree-branch"
          aria-label={`Toggle ${n().name} children`}
          aria-expanded={props.expanded}
          onClick={() => props.onToggleBranch()}
        >
          {props.expanded ? '▾' : '▸'}
        </button>
      </Show>
      <button
        type="button"
        class="tree-select"
        aria-labelledby={label}
        aria-pressed={props.selected}
        onClick={() => props.onSelect()}
      >
        <span
          class="tree-dot"
          classList={{ 'tree-dot-group': n().kind === 'group' }}
          aria-hidden="true"
        />
        <span id={label} class="tree-name" classList={{ 'tree-name-hidden': !visible() }}>
          {n().name}
        </span>
        <span class="tree-tris">{n().kind === 'mesh' ? fmtCount(n().triangles) : ''}</span>
      </button>
      <button
        type="button"
        class="tree-icon"
        classList={{ 'tree-icon-active': props.isolated }}
        aria-label="isolate"
        aria-describedby={label}
        aria-pressed={props.isolated}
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
        aria-describedby={label}
        aria-pressed={visible()}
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
