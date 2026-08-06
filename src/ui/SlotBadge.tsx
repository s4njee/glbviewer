import type { GlbStore } from '../state/store'
import './SlotBadge.css'

interface SlotBadgeProps {
  store: GlbStore
}

/**
 * The `SLOT A` / `SLOT B` badge in the top-right of the viewport (Story 9.4).
 * A DOM overlay, so it is absent from PNG exports.
 */
export function SlotBadge(props: SlotBadgeProps) {
  const s = () => props.store.state
  return (
    <div class="slot-badge" data-slot={s().slot}>
      SLOT {s().slot}
    </div>
  )
}
