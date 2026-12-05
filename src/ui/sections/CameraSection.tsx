import { createMemo, createSignal, For, Show, untrack } from 'solid-js'
import type { GlbStore } from '../../state/store'
import type { ModelPlacement, Viewer } from '../../viewer/Viewer'
import { Segmented } from '../controls/Chip'
import { Toggle } from '../controls/Toggle'
import { SliderRow } from '../controls/SliderRow'
import { fmtMultiplier } from '../controls/formatters'
import { fmtFocal } from '../../viewer/focal'

interface CameraSectionProps {
  store: GlbStore
  viewer?: Viewer
  previewCamera?: number | null
}

/**
 * The Camera section (Story 7.9). Closed by default. Perspective/orthographic
 * projection, focal length displayed in millimetres, turntable speed, and the
 * axis-gizmo visibility toggle all route through `applyCam` (gizmo via its own
 * key mapped to the viewer).
 */
export function CameraSection(props: CameraSectionProps) {
  const s = () => props.store.state
  const [placement, setPlacement] = createSignal<ModelPlacement>(
    untrack(() => props.viewer?.modelPlacement ?? 'preview'),
  )
  const isPerspective = () => !s().ortho
  const [bookmarkName, setBookmarkName] = createSignal('')
  const [revision, update] = createSignal(0)
  const authored = createMemo(() => {
    void s().tree
    return props.viewer?.authoredCameras ?? []
  })
  const bookmarks = createMemo(() => {
    void revision()
    void s().tree
    void s().graphVersion
    return props.viewer?.cameraBookmarks ?? []
  })
  const isAuthored = () => props.previewCamera != null
  return (
    <>
      <Show when={authored().length}>
        <label class="project-environment-path">
          Preview camera
          <select
            value={props.previewCamera ?? ''}
            onChange={(event) => {
              const value = event.currentTarget.value
              props.viewer?.previewAuthoredCamera(value === '' ? null : Number(value))
            }}
          >
            <option value="">Viewer orbit camera</option>
            <For each={authored()}>
              {(camera) => (
                <option value={camera.id} title={camera.path}>
                  {camera.name}
                </option>
              )}
            </For>
          </select>
        </label>
        <Show when={isAuthored()}>
          <p class="section-stub">
            Previewing the model camera. Choose the orbit camera to adjust the lens or move freely.
          </p>
        </Show>
      </Show>
      <fieldset class="orbit-controls" disabled={isAuthored()}>
        <Segmented
          options={['perspective', 'orthographic'] as const}
          value={s().ortho ? 'orthographic' : 'perspective'}
          labelFor={(v) => (v === 'perspective' ? 'Perspective' : 'Orthographic')}
          onChange={(v) => props.store.set('ortho', v === 'orthographic')}
          ariaLabel="projection"
        />
        <Show when={props.viewer}>
          <Segmented
            options={['preview', 'original'] as const}
            value={placement()}
            labelFor={(value) => (value === 'preview' ? 'Fit for preview' : 'Original coordinates')}
            onChange={(value) => {
              props.viewer?.setModelPlacement(value)
              setPlacement(value)
            }}
            ariaLabel="model placement"
          />
        </Show>
        <div class="dim-group" classList={{ dimmed: !isPerspective() }}>
          <SliderRow
            label="Focal"
            exactLabel="Vertical field of view in degrees"
            value={s().fov}
            min={12}
            max={85}
            step={1}
            format={fmtFocal}
            onChange={(v) => props.store.set('fov', v)}
          />
        </div>
        <Toggle label="Turntable" checked={s().turn} onChange={(v) => props.store.set('turn', v)} />
        <SliderRow
          label="Speed"
          value={s().turnSpeed}
          min={0.2}
          max={8}
          step={0.1}
          format={fmtMultiplier}
          onChange={(v) => props.store.set('turnSpeed', v)}
        />
        <Toggle
          label="Axis gizmo"
          checked={s().gizmo}
          onChange={(v) => props.store.set('gizmo', v)}
        />
      </fieldset>
      <Show when={props.viewer && !s().empty}>
        <div class="camera-bookmarks">
          <h4>Camera bookmarks</h4>
          <label class="project-environment-path">
            Bookmark name
            <input
              type="text"
              value={bookmarkName()}
              maxLength={80}
              onInput={(event) => setBookmarkName(event.currentTarget.value)}
            />
          </label>
          <button
            type="button"
            class="header-btn"
            disabled={isAuthored() || !bookmarkName().trim()}
            onClick={() => {
              if (props.viewer?.saveCameraBookmark(bookmarkName())) {
                setBookmarkName('')
                update((n) => n + 1)
              } else props.store.say('Could not add camera bookmark (limit 20)', 'warning')
            }}
          >
            Save orbit view
          </button>
          <For each={bookmarks()}>
            {(bookmark) => (
              <div class="node-actions camera-bookmark">
                <button
                  type="button"
                  class="header-btn"
                  title={bookmark.name}
                  onClick={() => {
                    props.store.set('ortho', bookmark.view.mode === 'orthographic')
                    props.store.set('fov', bookmark.view.fov)
                    props.viewer?.restoreOrbitView(bookmark.view)
                  }}
                >
                  {bookmark.name}
                </button>
                <button
                  type="button"
                  class="header-btn"
                  aria-label={`Remove ${bookmark.name}`}
                  onClick={() => {
                    props.viewer?.removeCameraBookmark(bookmark.name)
                    update((n) => n + 1)
                  }}
                >
                  ×
                </button>
              </div>
            )}
          </For>
        </div>
      </Show>
    </>
  )
}
