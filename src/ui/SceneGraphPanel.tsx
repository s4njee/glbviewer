import { For, Show } from 'solid-js'
import type { GlbStore } from '../state/store'
import type { Viewer } from '../viewer/Viewer'
import { TREE_CAP } from '../viewer/graph'
import { TreeRow } from './controls/TreeRow'
import './SceneGraphPanel.css'

interface SceneGraphPanelProps {
  store: GlbStore
  viewer: Viewer
}

/**
 * The left-hand scene-graph panel (Epic 6): a flattened tree with isolate,
 * per-node visibility, and a show-all header control.
 */
export function SceneGraphPanel(props: SceneGraphPanelProps) {
  const s = () => props.store.state
  const tree = () => props.store.state.tree
  const truncated = () => tree().length >= TREE_CAP

  const select = (id: number) => {
    props.viewer.selectNode(id)
    props.store.set('selected', id)
    props.store.set('box', true)
  }

  const isolate = (id: number) => {
    props.viewer.isolate(id)
    props.store.set('isolated', props.store.state.isolated === id ? null : id)
  }

  const toggleVisible = (id: number) => {
    props.viewer.toggleNodeVisibility(id)
  }

  const showAll = () => {
    props.viewer.showAll()
    props.store.set('isolated', null)
    props.store.set('selected', null)
    props.store.set('box', false)
  }

  return (
    <div class="scene-graph">
      <div class="panel-title-row">
        <span class="panel-title">SCENE GRAPH</span>
        <button type="button" class="show-all" onClick={showAll}>
          show all
        </button>
      </div>
      <div class="tree-scroll">
        <For each={tree()}>
          {(node) => (
            <TreeRow
              node={node}
              selected={s().selected === node.id}
              isolated={s().isolated === node.id}
              onSelect={() => select(node.id)}
              onIsolate={() => isolate(node.id)}
              onToggleVisible={() => toggleVisible(node.id)}
            />
          )}
        </For>
        <Show when={truncated()}>
          <div class="tree-cap">list capped at {TREE_CAP} rows</div>
        </Show>
      </div>
    </div>
  )
}
