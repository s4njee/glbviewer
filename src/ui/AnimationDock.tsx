import { createSignal, For, onCleanup, Show } from 'solid-js'
import type { GlbStore } from '../state/store'
import type { Viewer } from '../viewer/Viewer'
import {
  clampKeyframeCount,
  keyframeFileName,
  MAX_KEYFRAMES,
  MIN_KEYFRAMES,
} from '../viewer/keyframes'
import { chooseKeyframeFolder } from '../platform/files'
import { selectKeyframe } from './keyframeNav'
import './AnimationDock.css'

interface AnimationDockProps {
  store: GlbStore
  viewer: Viewer
}

/**
 * The animation dock (Story 8.2). Renders only when `hasClips` is true, with
 * play/pause, clip select, scrub, time readout, speed, and the keyframe
 * breakdown — in that order. The only blurred surface in the app
 * (`backdrop-filter: blur(6px)`).
 */
export function AnimationDock(props: AnimationDockProps) {
  const s = () => props.store.state
  const v = () => props.viewer
  const [exporting, setExporting] = createSignal(false)
  const [cancellation, setCancellation] = createSignal<AbortController>()
  onCleanup(() => cancellation()?.abort())

  const togglePlay = () => {
    const next = !s().playing
    props.store.set('playing', next)
    v().setPlaying(next)
    props.store.say(next ? 'animation playing' : 'animation paused', 'ok')
  }

  const selectClip = (index: number) => {
    props.store.set('clip', index)
    // The strip belongs to the clip it was swept from, so it goes with it.
    props.store.setKeyframes([])
    v().selectClip(index)
  }

  const onScrub = (progress: number) => {
    v().scrub(progress)
  }

  const setFrameCount = (raw: string) => {
    props.store.set('frameCount', clampKeyframeCount(parseInt(raw, 10)))
  }

  const breakDown = () => {
    const frames = v().extractKeyframes(s().frameCount)
    props.store.setKeyframes(frames)
    if (frames.length) {
      props.store.say(
        `broke ${s().clips[s().clip] ?? 'clip'} into ${frames.length} keyframes`,
        'ok',
      )
    } else {
      props.store.say('no clip to break down', 'error')
    }
  }

  const exportFrames = async () => {
    if (exporting()) return
    setExporting(true)
    const controller = new AbortController()
    const { fileName, keyframes } = s()
    let saved = 0
    try {
      const write = await chooseKeyframeFolder()
      if (!write) return
      setCancellation(controller)
      const written = await v().captureKeyframePngs(
        keyframes.length,
        async (url, index) => {
          await write(keyframeFileName(fileName, index), url)
          saved++
        },
        controller.signal,
      )
      if (!written) throw new Error('no keyframes captured')
      props.store.say(`exported ${written} keyframe PNGs`, 'ok')
    } catch (err) {
      const partial = saved ? ` after saving ${saved}` : ''
      if (controller.signal.aborted) props.store.say(`keyframe export cancelled${partial}`)
      else props.store.say(`keyframe export stopped${partial} — ${String(err)}`, 'error')
    } finally {
      setCancellation(undefined)
      setExporting(false)
    }
  }

  const gotoFrame = (index: number) => {
    selectKeyframe(props.store, v(), index)
  }

  return (
    <>
      <Show when={s().keyframes.length > 0}>
        <div class="anim-strip" aria-label="keyframes">
          <div class="anim-strip-frames">
            <For each={s().keyframes}>
              {(frame) => (
                <button
                  type="button"
                  class="anim-frame"
                  classList={{ 'is-active': s().frame === frame.index }}
                  data-frame={frame.index}
                  aria-label={`keyframe ${frame.index + 1} at ${frame.time.toFixed(2)}s`}
                  aria-current={s().frame === frame.index ? 'true' : undefined}
                  onClick={() => gotoFrame(frame.index)}
                >
                  <Show when={frame.url} fallback={<span class="anim-frame-blank" />}>
                    <img class="anim-frame-img" src={frame.url} alt="" />
                  </Show>
                  <span class="anim-frame-time">{frame.time.toFixed(2)}s</span>
                </button>
              )}
            </For>
          </div>
          <div class="anim-strip-actions">
            <button
              type="button"
              class="anim-text-btn"
              disabled={exporting()}
              onClick={() => void exportFrames()}
            >
              {exporting() ? 'exporting…' : 'export PNGs'}
            </button>
            <Show when={cancellation()}>
              <button type="button" class="anim-text-btn" onClick={() => cancellation()?.abort()}>
                Cancel export
              </button>
            </Show>
            <button
              type="button"
              class="anim-text-btn"
              onClick={() => props.store.setKeyframes([])}
            >
              clear
            </button>
          </div>
        </div>
      </Show>

      <div class="anim-dock">
        <button
          type="button"
          class="anim-btn"
          aria-label="Pause animation"
          aria-pressed={!s().playing}
          onClick={togglePlay}
        >
          <span aria-hidden="true">{s().playing ? '❚❚' : '▶'}</span>
        </button>
        <select
          class="anim-clip"
          aria-label="Animation clip"
          value={s().clip}
          onChange={(e) => selectClip(parseInt(e.currentTarget.value, 10))}
        >
          <For each={s().clips}>{(name, i) => <option value={i()}>{name}</option>}</For>
        </select>
        <input
          type="range"
          class="anim-scrub"
          data-hud="scrub"
          aria-label="scrub"
          min="0"
          max="1000"
          step="1"
          onInput={(e) => onScrub(parseFloat(e.currentTarget.value) / 1000)}
          onPointerDown={() => v().setScrubSuppressed(true)}
          onPointerUp={() => v().setScrubSuppressed(false)}
          onPointerCancel={() => v().setScrubSuppressed(false)}
        />
        <span class="anim-time" data-hud="atime">
          0.00 / 0.00s
        </span>
        <span class="anim-speed-label">speed</span>
        <input
          type="range"
          class="anim-speed"
          min="0"
          max="2"
          step="0.05"
          value={s().speed}
          onInput={(e) => {
            const speed = parseFloat(e.currentTarget.value)
            props.store.set('speed', speed)
            v().setSpeed(speed)
          }}
        />
        <span class="anim-speed-value">{s().speed.toFixed(1)}×</span>
        <span class="anim-frames-label">frames</span>
        <input
          type="number"
          class="anim-frames"
          aria-label="keyframe count"
          min={MIN_KEYFRAMES}
          max={MAX_KEYFRAMES}
          step="1"
          value={s().frameCount}
          onChange={(e) => setFrameCount(e.currentTarget.value)}
        />
        <button type="button" class="anim-btn anim-breakdown" onClick={breakDown}>
          break down
        </button>
      </div>
    </>
  )
}
