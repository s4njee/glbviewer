import { createEffect, createSignal, For, onCleanup, Show } from 'solid-js'
import type { GlbStore } from '../state/store'
import type { ModelDiagnostic } from '../viewer/modelSource'
import { announceDesktopStatus } from '../platform/accessibility'
import './StatusBar.css'

interface StatusBarProps {
  store: GlbStore
  diagnostics?: readonly ModelDiagnostic[]
}

/**
 * The 24 px status bar (Story 9.9): message on the left in semantic color, and
 * a permanent shortcut legend on the right. The message is written only via
 * `store.say()`; it does not queue or auto-clear.
 */
export function StatusBar(props: StatusBarProps) {
  const s = () => props.store.state
  const [share, setShare] = createSignal(false)
  const [announcement, setAnnouncement] = createSignal('')
  createEffect(() => {
    const message = s().status
    const important = s().statusKind === 'error'
    let timer: ReturnType<typeof setTimeout> | undefined
    let disposed = false
    // Native dialogs temporarily take focus out of the webview. Keep the
    // visible message immediate but publish speech after focus returns.
    const queue = () => {
      clearTimeout(timer)
      timer = setTimeout(async () => {
        if (!message || !document.hasFocus()) return
        if (!(await announceDesktopStatus(message, important)) && !disposed)
          setAnnouncement(message)
      }, 250)
    }
    window.addEventListener('focus', queue)
    queue()
    onCleanup(() => {
      disposed = true
      window.removeEventListener('focus', queue)
      clearTimeout(timer)
    })
  })
  const report = () => {
    // Do not include message, subject, or model name. They can contain private
    // project paths, arbitrary asset strings, or user names.
    const counts = new Map<ModelDiagnostic['code'], number>()
    for (const { code } of props.diagnostics ?? []) counts.set(code, (counts.get(code) ?? 0) + 1)
    return [
      'GLB Viewer import summary',
      ...Array.from(counts, ([key, count]) => `${key}: ${count}`),
    ].join('\n')
  }
  return (
    <footer class="shell-footer">
      <span class="footer-msg" data-kind={s().statusKind} aria-live="off">
        {s().status}
      </span>
      <div class="footer-announcement" role="status" aria-live="polite" aria-atomic="true">
        <Show when={announcement()} keyed>
          {(message) => <span>{message}</span>}
        </Show>
      </div>
      <Show when={props.diagnostics?.length}>
        <details class="import-details">
          <summary>Import details ({props.diagnostics?.length})</summary>
          <div class="import-details-body">
            <ul>
              <For each={props.diagnostics}>{(item) => <li>{item.message}</li>}</For>
            </ul>
            <button
              type="button"
              class="header-btn"
              aria-expanded={share()}
              onClick={() => setShare(!share())}
            >
              Shareable summary (no file paths)
            </button>
            <Show when={share()}>
              <textarea
                readOnly
                aria-label="Shareable import summary"
                value={report()}
                rows={5}
                onFocus={(event) => event.currentTarget.select()}
              />
            </Show>
          </div>
        </details>
      </Show>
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
