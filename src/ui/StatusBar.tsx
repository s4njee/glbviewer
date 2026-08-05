import type { GlbStore } from '../state/store'
import './StatusBar.css'

interface StatusBarProps {
  store: GlbStore
}

/**
 * The 24 px status bar: message on the left in semantic color, shortcut legend
 * on the right. The full messaging rules land in Story 9.9.
 */
export function StatusBar(props: StatusBarProps) {
  const s = () => props.store.state
  return (
    <footer class="shell-footer">
      <span class="footer-msg" data-kind={s().statusKind}>
        {s().status}
      </span>
      <span class="footer-legend">drag orbit · scroll zoom · right-drag pan</span>
    </footer>
  )
}
