import { createEffect, createSignal, For, onCleanup, onMount, Show } from 'solid-js'
import { Viewer, type ViewerOptions } from '../viewer/Viewer'
import { VIEW_DIRECTIONS, type ViewName } from '../viewer/cameras'
import { EmptyState } from './EmptyState'
import { DropOverlay } from './DropOverlay'
import { AnimationDock } from './AnimationDock'
import { SlotBadge } from './SlotBadge'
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
  const [viewer, setViewer] = createSignal<Viewer>()
  const [unavailable, setUnavailable] = createSignal(false)

  const bootViewer = () => {
    const v = new Viewer(hostRef!, props.options ?? {})
    try {
      v.boot()
    } catch (error) {
      v.dispose()
      console.error(error)
      setUnavailable(true)
      props.store.say('WebGL2 could not start — check graphics acceleration and retry', 'error')
      return
    }
    setUnavailable(false)
    setViewer(v)
    props.onViewerReady?.(v)
    void v.loadDemoScene()
  }

  onMount(bootViewer)

  onCleanup(() => {
    viewer()?.dispose()
  })

  const setView = (name: ViewName) => {
    viewer()?.setView(name)
  }

  // Lift the axis gizmo above the animation dock when clips are present, and
  // again above the keyframe filmstrip when a breakdown is on screen.
  createEffect(() => {
    const v = viewer()
    if (!v) return
    if (!props.store.state.hasClips) {
      v.setGizmoInset(10)
      return
    }
    v.setGizmoInset(props.store.state.keyframes.length > 0 ? 140 : 44)
  })

  return (
    <div class="viewport">
      <div ref={hostRef} class="viewport-host" />
      <Show when={unavailable()} fallback={<EmptyState store={props.store} />}>
        <div class="graphics-unavailable" role="alert">
          <span>WebGL2 could not start. Check graphics acceleration and try again.</span>
          <button type="button" class="view-btn" onClick={bootViewer}>
            Retry graphics
          </button>
        </div>
      </Show>
      <DropOverlay store={props.store} />
      <SlotBadge store={props.store} />
      <Show when={viewer() && props.store.state.hasClips}>
        <AnimationDock store={props.store} viewer={viewer()!} />
      </Show>
      <div class="viewport-views" role="toolbar" aria-label="camera views">
        <For each={VIEW_NAMES}>
          {(name) => (
            <button type="button" class="view-btn" onClick={() => setView(name)}>
              {name}
            </button>
          )}
        </For>
        <button type="button" class="view-btn" onClick={() => viewer()?.frame()}>
          FRAME
        </button>
      </div>
    </div>
  )
}

export { VIEW_DIRECTIONS }
