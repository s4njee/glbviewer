import { Show } from 'solid-js'
import type { GlbStore } from '../../state/store'
import type { Viewer } from '../../viewer/Viewer'
import { Segmented } from '../controls/Chip'
import { SliderRow } from '../controls/SliderRow'
import { exportLoop, MAX_LOOP_FRAMES, MIN_LOOP_FRAMES, type LoopFormat } from '../../export/loop'
import { canEncodeWebp } from '../../export/webp'
import { readToken } from '../tokens'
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

  const run = async () => {
    const viewer = props.viewer
    if (!viewer || s().loopBusy) return
    props.store.set('loopBusy', true)
    // GIF has no alpha channel, so it must be composited over something: the
    // chosen flat background, or the viewport token behind the canvas. The
    // studio cyc is a CSS backdrop the canvas cannot see, same as PNG export.
    const background = s().bg === 'color' ? s().bgCol : readToken('--viewport')
    if (s().bg === 'grad') {
      props.store.say('note: studio cyc backdrop is not captured in the export', 'dim')
    }
    try {
      const result = await exportLoop(viewer, {
        format: s().loopFormat,
        frames: s().loopFrames,
        fps: s().loopFps,
        width: s().loopWidth,
        background: s().loopFormat === 'gif' ? background : null,
        fileName: s().fileName,
        onProgress: (phase, done, total) => {
          const label = phase === 'palette' ? 'sampling colours' : 'encoding'
          props.store.say(`${label} ${done}/${total}…`, 'dim')
        },
      })
      const kb = Math.round(result.bytes / 1024)
      props.store.say(
        `exported ${result.frames}-frame ${FORMAT_LABEL[result.format]} ` +
          `(${result.clip ? 'clip' : 'turntable'}) at ${result.width}×${result.height} · ${kb} kB`,
        'ok',
      )
    } catch (err) {
      props.store.say(
        `could not export — ${err instanceof Error ? err.message : String(err)}`,
        'error',
      )
    } finally {
      props.store.set('loopBusy', false)
    }
  }

  const duration = () => (s().loopFrames / Math.max(1, s().loopFps)).toFixed(1)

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
        step={20}
        format={(v) => `${v}px`}
        onChange={(v) => props.store.set('loopWidth', v)}
      />
      <p class="loop-note">
        {/* Reads the store rather than `viewer.loopIsClip`: a plain getter is
            not reactive, so the note would keep describing the previous model. */}
        {s().hasClips ? 'records the active clip' : 'records a 360° turntable'} · {duration()}s loop
      </p>
      <button
        type="button"
        class="loop-export-btn"
        disabled={s().loopBusy || !props.viewer}
        onClick={() => void run()}
      >
        {s().loopBusy ? 'exporting…' : `Export ${FORMAT_LABEL[s().loopFormat]}`}
      </button>
    </>
  )
}
