import { For } from 'solid-js'
import type { GlbStore } from '../state/store'
import type { Viewer } from '../viewer/Viewer'
import './AnimationDock.css'

interface AnimationDockProps {
  store: GlbStore
  viewer: Viewer
}

/**
 * The animation dock (Story 8.2). Renders only when `hasClips` is true, with
 * play/pause, clip select, scrub, time readout, and speed — in that order.
 * The only blurred surface in the app (`backdrop-filter: blur(6px)`).
 */
export function AnimationDock(props: AnimationDockProps) {
  const s = () => props.store.state
  const v = () => props.viewer

  const togglePlay = () => {
    const next = !s().playing
    props.store.set('playing', next)
    v().setPlaying(next)
  }

  const selectClip = (index: number) => {
    props.store.set('clip', index)
    v().selectClip(index)
  }

  const onScrub = (progress: number) => {
    v().scrub(progress)
  }

  return (
    <div class="anim-dock">
      <button
        type="button"
        class="anim-btn"
        aria-label={s().playing ? 'pause' : 'play'}
        onClick={togglePlay}
      >
        {s().playing ? '❚❚' : '▶'}
      </button>
      <select
        class="anim-clip"
        value={s().clip}
        onChange={(e) => selectClip(parseInt(e.currentTarget.value, 10))}
      >
        <For each={s().clips}>{(name, i) => <option value={i()}>{name}</option>}</For>
      </select>
      <input
        type="range"
        class="anim-scrub"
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
    </div>
  )
}
