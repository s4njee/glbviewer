import { Show } from 'solid-js'
import type { GlbStore } from '../state/store'
import './EmptyState.css'

interface EmptyStateProps {
  store: GlbStore
}

/**
 * The empty viewport prompt (Story 5.7). Renders only when there is genuinely
 * no model — not while loading, and not when the demo scene is present. It is
 * non-interactive and does not block drops.
 */
export function EmptyState(props: EmptyStateProps) {
  const s = () => props.store.state
  return (
    <Show when={s().empty}>
      <div class="empty-state" aria-hidden="true">
        <div class="empty-rect" />
        <div class="empty-text">drop a model here — or load the demo scene</div>
      </div>
    </Show>
  )
}
