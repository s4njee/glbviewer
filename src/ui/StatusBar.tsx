import { Show } from 'solid-js'
import type { GlbStore } from '../state/store'
import './StatusBar.css'

interface StatusBarProps {
  store: GlbStore
}

/**
 * The 24 px status bar (Story 9.9): message on the left in semantic color, and
 * a permanent shortcut legend on the right. The message is written only via
 * `store.say()`; it does not queue or auto-clear.
 */
export function StatusBar(props: StatusBarProps) {
  const s = () => props.store.state
  return (
    <footer class="shell-footer">
      <span class="footer-msg" data-kind={s().statusKind}>
        {s().status}
      </span>
      <span class="footer-legend">
        drag orbit · scroll zoom · right-drag pan
        <span class="legend-pipe" aria-hidden="true">
          {' '}
          ·{' '}
        </span>
        space play · x swap A/B · g grid · f frame · s png
        <Show when={s().keyframes.length > 0}> · ←/→ keyframe</Show>
      </span>
    </footer>
  )
}
