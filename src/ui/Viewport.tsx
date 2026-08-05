import { For, onCleanup, onMount } from 'solid-js'
import { Viewer, type ViewerOptions } from '../viewer/Viewer'
import { VIEW_DIRECTIONS, type ViewName } from '../viewer/cameras'
import { EmptyState } from './EmptyState'
import { DropOverlay } from './DropOverlay'
import type { GlbStore } from '../state/store'
import './Viewport.css'

export const VIEW_NAMES: ViewName[] = ['FRONT', 'BACK', 'LEFT', 'RIGHT', 'TOP', 'ISO']

interface ViewportProps {
  options?: ViewerOptions
  /** Fired once after boot so the header can reach the viewer (e.g. Frame). */
  onViewerReady?: (viewer: Viewer) => void
  store: GlbStore
}

/**
 * Owns the viewport host. The Viewer appends its canvas imperatively exactly
 * once in onMount; this component never re-renders the host (plan D6).
 */
export function Viewport(props: ViewportProps) {
  let hostRef: HTMLDivElement | undefined
  let viewer: Viewer | undefined

  onMount(() => {
    viewer = new Viewer(hostRef!, props.options ?? {})
    viewer.boot()
    viewer.loadDemoScene()
    props.onViewerReady?.(viewer)
  })

  onCleanup(() => {
    viewer?.dispose()
    viewer = undefined
  })

  const setView = (name: ViewName) => {
    viewer?.setView(name)
  }

  return (
    <div class="viewport">
      <div ref={hostRef} class="viewport-host" />
      <EmptyState store={props.store} />
      <DropOverlay store={props.store} />
      <div class="viewport-views" role="toolbar" aria-label="camera views">
        <For each={VIEW_NAMES}>
          {(name) => (
            <button type="button" class="view-btn" onClick={() => setView(name)}>
              {name}
            </button>
          )}
        </For>
        <button type="button" class="view-btn" onClick={() => viewer?.frame()}>
          FRAME
        </button>
      </div>
    </div>
  )
}

export { VIEW_DIRECTIONS }
