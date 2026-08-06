import { For, Show } from 'solid-js'
import type { GlbStore } from '../state/store'
import type { Viewer } from '../viewer/Viewer'
import { TREE_CAP } from '../viewer/graph'
import type { SceneNode } from '../viewer/types'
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

  // `selected` and `isolated` are written by the viewer's onGraphChange, which
  // is the single authority. The panel must not also toggle them: the viewer
  // has already updated the store by the time these return, so re-deriving the
  // next value from the store inverted the isolate state on every click.
  // `box` is not part of onGraphChange, so the panel does own that one.
  const select = (id: number) => {
    props.viewer.selectNode(id)
    props.store.set('box', true)
  }

  const isolate = (id: number) => {
    props.viewer.isolate(id)
  }

  const toggleVisible = (id: number) => {
    props.viewer.toggleNodeVisibility(id)
  }

  /**
   * Visibility is a three.js property, so reading it establishes no reactive
   * dependency. Touching `graphVersion` — bumped on every graph change — is
   * what makes a row re-render after its own visibility toggle.
   */
  const isVisible = (node: SceneNode): boolean => {
    void s().graphVersion
    return node.object.visible
  }

  const showAll = () => {
    props.viewer.showAll()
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
              visible={isVisible(node)}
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
