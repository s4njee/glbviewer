import type { GlbStore } from '../state/store'
import './HeaderAB.css'

interface HeaderABProps {
  store: GlbStore
}

/**
 * The header's A/B compare and store-here controls (Story 9.3/9.4).
 */
export function HeaderAB(props: HeaderABProps) {
  const s = () => props.store.state
  return (
    <div class="header-ab" role="group" aria-label="A/B compare">
      <button
        type="button"
        class="ab-chip"
        classList={{ 'ab-active': s().slot === 'A' }}
        data-slot="A"
        onClick={() => props.store.setSlot('A')}
      >
        A
      </button>
      <button
        type="button"
        class="ab-chip"
        classList={{ 'ab-active': s().slot === 'B' }}
        data-slot="B"
        onClick={() => props.store.setSlot('B')}
      >
        B
      </button>
      <button type="button" class="ab-store" onClick={() => props.store.captureSlot()}>
        store here
      </button>
    </div>
  )
}
