import { createSignal, onCleanup, Show } from 'solid-js'
import type { GlbStore } from '../../state/store'
import type { Viewer } from '../../viewer/Viewer'
import { Segmented } from '../controls/Chip'
import { SliderRow } from '../controls/SliderRow'
import { exportLoop, MAX_LOOP_FRAMES, MIN_LOOP_FRAMES, type LoopFormat } from '../../export/loop'
import { canEncodeWebp } from '../../export/webp'
import { chooseExportFile } from '../../platform/files'
import { modelStem } from '../../viewer/formats'
import { readToken } from '../tokens'
import { reviewBundle } from '../../export/reviewBundle'
import { reviewHeight, ReviewSettings, type ReviewSettingsModel } from './ReviewSettings'
import './LoopExportSection.css'

interface LoopExportSectionProps {
  store: GlbStore
  viewer: Viewer | undefined
}

const FORMAT_LABEL: Record<LoopFormat, string> = { gif: 'GIF', webp: 'WebP' }

/**
 * Animated loop export (backlog C-4). Records the active clip when the model
 * has one and a 360° turntable otherwise, then encodes it in the browser —
 * see `src/export/` for why both encoders are hand-written.
 *
 * Lives in the inspector rather than the animation dock because the turntable
 * path has to be reachable for a model with no clips at all.
 */
export function LoopExportSection(props: LoopExportSectionProps) {
  const s = () => props.store.state
  const webpSupported = canEncodeWebp()
  const [cancellation, setCancellation] = createSignal<AbortController>()
  const [settings, setSettings] = createSignal<ReviewSettingsModel>({
    aspect: 'viewport',
    height: 360,
    overlays: false,
    background: 'rendered',
    bundle: false,
  })
  onCleanup(() => cancellation()?.abort())

  const run = async () => {
    const viewer = props.viewer
    if (!viewer || s().loopBusy) return
    const format = s().loopFormat
    if (format === 'webp' && !webpSupported) return
    const controller = new AbortController()
    const source = viewer.modelRoot
    props.store.set('loopBusy', true)
    const media = `${modelStem(s().fileName)}-loop.${format}`
    const options = settings()
    const background = format === 'gif' ? readToken('--viewport') : null
    const presentation = {
      background: format === 'gif' ? ('rendered' as const) : options.background,
      overlays: options.overlays,
    }
    const { loopWidth: width, loopFrames: frames, loopFps: fps } = s()
    const height = reviewHeight(width, options.height, options.aspect, viewer)
    try {
      const write = await chooseExportFile(
        options.bundle ? `${modelStem(s().fileName)}-loop.zip` : media,
        options.bundle ? 'zip' : format,
      )
      if (!write) return
      if (source !== viewer.modelRoot) throw new Error('Model changed before export')
      const look = props.store.snapshot()
      const view = viewer.reviewView
      const clip = s().clips[s().clip] ?? null
      setCancellation(controller)
      const result = await exportLoop(viewer, {
        format,
        frames,
        fps,
        width,
        height,
        background,
        presentation,
        signal: controller.signal,
        onProgress: (phase, done, total) => {
          const label = phase === 'palette' ? 'sampling colours' : 'encoding'
          props.store.say(`${label} ${done}/${total}…`, 'dim')
        },
      })
      controller.signal.throwIfAborted()
      setCancellation(undefined)
      await write(
        options.bundle
          ? reviewBundle(media, result.bytes, look, view, {
              kind: result.clip ? 'clip' : 'turntable',
              clip,
              format,
              width,
              height,
              frames: result.frames,
              fps,
              durationSeconds: result.frames / fps,
              presentation,
            })
          : result.bytes,
      )
      const kb = Math.round(result.bytes.length / 1024)
      props.store.say(
        `exported ${result.frames}-frame ${FORMAT_LABEL[result.format]} ` +
          `(${result.clip ? 'clip' : 'turntable'}) at ${result.width}×${result.height} · ${kb} kB`,
        'ok',
      )
    } catch (err) {
      if (controller.signal.aborted) {
        props.store.say('loop export cancelled')
        return
      }
      props.store.say(
        `could not export — ${err instanceof Error ? err.message : String(err)}`,
        'error',
      )
    } finally {
      setCancellation(undefined)
      props.store.set('loopBusy', false)
    }
  }

  const duration = () => s().loopFrames / Math.max(1, s().loopFps)

  return (
    <>
      <Segmented
        options={['gif', 'webp'] as const}
        value={s().loopFormat}
        labelFor={(v) => FORMAT_LABEL[v]}
        onChange={(v) => props.store.set('loopFormat', v)}
        ariaLabel="loop format"
      />
      <Show when={s().loopFormat === 'webp' && !webpSupported}>
        <p class="loop-note loop-note-warn">
          this browser cannot encode WebP from a canvas — use GIF
        </p>
      </Show>
      <SliderRow
        label="Frames"
        value={s().loopFrames}
        min={MIN_LOOP_FRAMES}
        max={MAX_LOOP_FRAMES}
        step={1}
        format={(v) => String(v)}
        onChange={(v) => props.store.set('loopFrames', v)}
      />
      <SliderRow
        label="FPS"
        value={s().loopFps}
        min={5}
        max={60}
        step={1}
        format={(v) => String(v)}
        onChange={(v) => props.store.set('loopFps', v)}
      />
      <SliderRow
        label="Width"
        value={s().loopWidth}
        min={160}
        max={1280}
        step={1}
        format={(v) => `${v}px`}
        onChange={(v) => props.store.set('loopWidth', v)}
      />
      <label class="project-environment-path">
        Duration (seconds, rounded to frames)
        <input
          type="number"
          min={MIN_LOOP_FRAMES / s().loopFps}
          max={MAX_LOOP_FRAMES / s().loopFps}
          step="any"
          value={duration().toFixed(3)}
          onChange={(event) => {
            const value = event.currentTarget.valueAsNumber
            if (Number.isFinite(value))
              props.store.set(
                'loopFrames',
                Math.max(
                  MIN_LOOP_FRAMES,
                  Math.min(MAX_LOOP_FRAMES, Math.round(value * s().loopFps)),
                ),
              )
            event.currentTarget.value = duration().toFixed(3)
          }}
        />
      </label>
      <ReviewSettings
        value={settings()}
        onChange={setSettings}
        alpha={s().loopFormat === 'webp'}
        maxSize={1920}
      />
      <p class="loop-note">
        {/* Reads the store rather than `viewer.loopIsClip`: a plain getter is
            not reactive, so the note would keep describing the previous model. */}
        {s().hasClips ? 'records the active clip' : 'records a 360° turntable'} ·{' '}
        {duration().toFixed(1)}s loop
      </p>
      <button
        type="button"
        class="loop-export-btn"
        disabled={s().loopBusy || !props.viewer || (s().loopFormat === 'webp' && !webpSupported)}
        onClick={() => void run()}
      >
        {s().loopBusy ? 'exporting…' : `Export ${FORMAT_LABEL[s().loopFormat]}`}
      </button>
      <Show when={cancellation()}>
        <button type="button" class="loop-export-btn" onClick={() => cancellation()?.abort()}>
          Cancel export
        </button>
      </Show>
    </>
  )
}
