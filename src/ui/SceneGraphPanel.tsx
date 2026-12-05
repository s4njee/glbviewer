import { createEffect, createMemo, createSignal, For, on, Show } from 'solid-js'
import type { GlbStore } from '../state/store'
import type { Viewer } from '../viewer/Viewer'
import { nodeAncestors, TREE_CAP, visibleTree } from '../viewer/graph'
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
  const [search, setSearch] = createSignal('')
  const [collapsed, setCollapsed] = createSignal<ReadonlySet<number>>(new Set())
  const [limit, setLimit] = createSignal(TREE_CAP)
  const visibleNodes = createMemo(() => visibleTree(tree(), search(), collapsed()))
  const rows = createMemo(() => {
    const matches = visibleNodes()
    const slice = matches.slice(0, limit())
    if (s().selected === null || !matches.some(({ id }) => id === s().selected)) return slice
    const include = new Set(nodeAncestors(tree(), s().selected))
    for (const { id } of slice) include.delete(id)
    if (include.size === 0) return slice
    return [...slice, ...matches.filter(({ id }) => include.has(id))].sort((a, b) => a.id - b.id)
  })
  let scroll: HTMLDivElement | undefined
  createEffect(
    on(tree, () => {
      setCollapsed(new Set<number>())
      setLimit(TREE_CAP)
      if (scroll) scroll.scrollTop = 0
    }),
  )
  createEffect(
    on(
      () => s().selected,
      (selected) => {
        if (selected === null) return
        if (search().trim() && !visibleNodes().some(({ id }) => id === selected)) setSearch('')
        const ancestors = nodeAncestors(tree(), selected).slice(0, -1)
        setCollapsed((previous) => new Set([...previous].filter((id) => !ancestors.includes(id))))
        queueMicrotask(() => {
          const row = scroll?.querySelector<HTMLElement>(`[data-node-id="${selected}"]`)
          row?.scrollIntoView?.({ block: 'nearest' })
        })
      },
    ),
  )

  const toggleBranch = (id: number) => {
    const updated = new Set(collapsed())
    if (!updated.delete(id)) updated.add(id)
    setCollapsed(updated)
  }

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
      <div class="tree-tools">
        <input
          type="search"
          aria-label="Search scene nodes"
          placeholder="Find a node…"
          value={search()}
          onInput={(event) => {
            setSearch(event.currentTarget.value)
            setLimit(TREE_CAP)
          }}
        />
      </div>
      <div class="tree-scroll" ref={scroll}>
        <For each={rows()}>
          {(node) => (
            <TreeRow
              node={node}
              selected={s().selected === node.id}
              isolated={s().isolated === node.id}
              visible={isVisible(node)}
              collapsible={node.hasChildren && !search().trim()}
              expanded={!collapsed().has(node.id)}
              onToggleBranch={() => toggleBranch(node.id)}
              onSelect={() => select(node.id)}
              onIsolate={() => isolate(node.id)}
              onToggleVisible={() => toggleVisible(node.id)}
            />
          )}
        </For>
        <Show when={search().trim() && rows().length === 0}>
          <div class="tree-cap">No matching nodes</div>
        </Show>
        <Show when={limit() < visibleNodes().length}>
          <button
            type="button"
            class="show-all tree-more"
            onClick={() => setLimit(limit() + TREE_CAP)}
          >
            Show more ({visibleNodes().length.toLocaleString()} nodes)
          </button>
        </Show>
      </div>
    </div>
  )
}
