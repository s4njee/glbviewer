import { createSignal, onCleanup, Show } from 'solid-js'
import { invoke } from '@tauri-apps/api/core'
import type { Update } from '@tauri-apps/plugin-updater'

export function DesktopUpdates() {
  const [state, setState] = createSignal<
    'ready' | 'checking' | 'unsupported' | 'installing' | 'restart'
  >('ready')
  const [update, setUpdate] = createSignal<Update>()
  const [message, setMessage] = createSignal('')
  let disposed = false
  onCleanup(() => {
    disposed = true
    void update()
      ?.close()
      .catch(() => {})
  })

  const check = async () => {
    setState('checking')
    setMessage('Checking for a signed update…')
    try {
      if (!(await invoke<boolean>('signed_updates_available'))) {
        setState('unsupported')
        setMessage('This build uses manual updates.')
        return
      }
      await update()
        ?.close()
        .catch(() => {})
      setUpdate(undefined)
      const next = await (await import('@tauri-apps/plugin-updater')).check({ timeout: 20_000 })
      if (disposed) {
        await next?.close().catch(() => {})
        return
      }
      if (next) {
        setUpdate(next)
        setMessage('An update is available. Review the notes before installing.')
      } else setMessage('You’re on the latest available release.')
    } catch {
      setMessage('Could not check for updates. Try again later or use a manual installer.')
    } finally {
      if (state() === 'checking') setState('ready')
    }
  }

  const install = async () => {
    const next = update()
    if (!next || state() !== 'ready') return
    setState('installing')
    setMessage('Downloading and verifying the signed update…')
    try {
      await next.downloadAndInstall((event) => {
        if (event.event === 'Finished')
          setMessage('Download complete. Checking its signature and installing…')
      })
      await next.close().catch(() => {})
      setUpdate(undefined)
      setState('restart')
      setMessage('Update installed. Close and reopen GLB Viewer to use it.')
    } catch {
      setState('ready')
      setMessage(
        'Update failed verification or installation. Keep using this build or install a trusted package manually.',
      )
    }
  }

  return (
    <details class="node-inspector desktop-updates">
      <summary>Desktop updates</summary>
      <div class="node-inspector-body">
        <Show when={state() !== 'unsupported' && state() !== 'restart'}>
          <button type="button" onClick={() => void check()} disabled={state() !== 'ready'}>
            Check for updates
          </button>
        </Show>
        <Show when={message()}>
          <p role="status">{message()}</p>
        </Show>
        <Show when={update()}>
          {(next) => (
            <>
              <h4>Version {next().version}</h4>
              <p class="update-notes">{next().body || 'No release notes were supplied.'}</p>
              <p>
                Save any review session you want to keep. Installation does not restart this app
                automatically.
              </p>
              <button type="button" onClick={() => void install()} disabled={state() !== 'ready'}>
                Install signed update
              </button>
            </>
          )}
        </Show>
        <details>
          <summary>Manual update and recovery</summary>
          <p>
            For system packages, install an official package through your OS package manager. For
            AppImage, quit the app and replace it with an official verified copy. Keep the previous
            verified installer in case you need to go back.
          </p>
        </details>
      </div>
    </details>
  )
}
