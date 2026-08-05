import { Show } from 'solid-js'
import type { GlbStore } from '../state/store'
import './DropOverlay.css'

interface DropOverlayProps {
  store: GlbStore
}

/** The dashed accent overlay shown while a file is dragged over the app. */
export function DropOverlay(props: DropOverlayProps) {
  const s = () => props.store.state
  return (
    <Show when={s().dragging}>
      <div class="drop-overlay" aria-hidden="true">
        Drop .glb / .gltf to load
      </div>
    </Show>
  )
}
