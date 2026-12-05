import { createSignal, For, Show } from 'solid-js'
import { dataUrlToBytes } from '../../export/bytes'
import { reviewSize } from '../../export/presentation'
import { reviewBundle } from '../../export/reviewBundle'
import { chooseExportFile } from '../../platform/files'
import type { GlbStore } from '../../state/store'
import { modelStem } from '../../viewer/formats'
import type { Viewer } from '../../viewer/Viewer'
import { reviewHeight, ReviewSettings, type ReviewSettingsModel } from './ReviewSettings'

export function ReviewStill(props: { store: GlbStore; viewer?: Viewer }) {
  const s = () => props.store.state
  const [width, setWidth] = createSignal(1280)
  const [settings, setSettings] = createSignal<ReviewSettingsModel>({
    aspect: 'viewport',
    height: 720,
    overlays: false,
    background: 'rendered',
    bundle: false,
  })
  const [clip, setClip] = createSignal(-1)
  const [time, setTime] = createSignal(0)
  const [saving, setSaving] = createSignal(false)
  const run = async (button: HTMLButtonElement) => {
    const viewer = props.viewer
    if (!viewer || saving()) return
    setSaving(true)
    try {
      const options = settings()
      const px = reviewSize(width(), reviewHeight(width(), options.height, options.aspect, viewer))
      if (clip() >= 0 && (!Number.isFinite(time()) || time() < 0))
        throw new Error('Enter a clip time in seconds')
      const source = viewer.modelRoot
      const name = modelStem(s().fileName) + '-review'
      const write = await chooseExportFile(
        `${name}.${options.bundle ? 'zip' : 'png'}`,
        options.bundle ? 'zip' : 'png',
      )
      if (!write) return
      if (source !== viewer.modelRoot) throw new Error('Model changed before export')
      const sample =
        clip() >= 0 && clip() < s().clips.length ? { clip: clip(), time: time() } : undefined
      const view = viewer.reviewView
      const result = viewer.captureStill({
        ...px,
        background: options.background,
        overlays: options.overlays,
        sample,
      })
      await write(
        options.bundle
          ? reviewBundle(`${name}.png`, dataUrlToBytes(result.url), props.store.snapshot(), view, {
              kind: 'still',
              ...px,
              presentation: { background: options.background, overlays: options.overlays },
              sample: result.sample,
            })
          : result.url,
      )
      props.store.say(
        `exported review PNG at ${px.width}×${px.height}${options.bundle ? ' with JSON' : ''}`,
        'ok',
      )
    } catch (error) {
      props.store.say(
        `could not export review — ${error instanceof Error ? error.message : String(error)}`,
        'error',
      )
    } finally {
      setSaving(false)
      if (button.isConnected) button.focus({ preventScroll: true })
    }
  }
  return (
    <details class="node-inspector review-still">
      <summary>Review PNG</summary>
      <div class="node-inspector-body">
        <label class="project-environment-path">
          Width (px)
          <input
            type="number"
            min="2"
            max="4096"
            step="1"
            value={width()}
            onInput={(event) => setWidth(event.currentTarget.valueAsNumber)}
          />
        </label>
        <ReviewSettings value={settings()} onChange={setSettings} alpha={true} maxSize={4096} />
        <Show when={s().hasClips}>
          <label class="project-environment-path">
            Clip pose
            <select value={clip()} onChange={(event) => setClip(Number(event.currentTarget.value))}>
              <option value={-1}>Current pose</option>
              <For each={s().clips}>{(name, index) => <option value={index()}>{name}</option>}</For>
            </select>
          </label>
          <Show when={clip() >= 0}>
            <label class="project-environment-path">
              Clip time (seconds)
              <input
                type="number"
                min="0"
                step="0.001"
                value={time()}
                onInput={(event) => setTime(event.currentTarget.valueAsNumber)}
              />
            </label>
          </Show>
        </Show>
        <button
          type="button"
          disabled={!props.viewer || s().empty || s().loopBusy || saving()}
          onClick={(event) => void run(event.currentTarget)}
        >
          Save review PNG
        </button>
      </div>
    </details>
  )
}
