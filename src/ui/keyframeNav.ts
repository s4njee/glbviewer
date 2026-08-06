import type { GlbStore } from '../state/store'
import type { Viewer } from '../viewer/Viewer'

/**
 * Selecting a keyframe parks the animation on that pose, so it always pauses
 * first — a running mixer would otherwise walk straight off the frame.
 */
export function selectKeyframe(store: GlbStore, viewer: Viewer, index: number): void {
  const frame = store.state.keyframes[index]
  if (!frame) return
  store.set('playing', false)
  viewer.setPlaying(false)
  store.set('frame', index)
  viewer.seek(frame.time)
  scrollFrameIntoView(index)
}

/**
 * Steps the selection by `delta`, wrapping at both ends — a clip loops, so its
 * strip does too. With nothing selected yet, a forward step lands on the first
 * frame and a backward step on the last.
 */
export function stepKeyframe(store: GlbStore, viewer: Viewer, delta: number): void {
  const count = store.state.keyframes.length
  if (count === 0) return
  const current = store.state.frame
  const next = current < 0 ? (delta > 0 ? 0 : count - 1) : (current + delta + count) % count
  selectKeyframe(store, viewer, next)
}

/** Keeps the selection visible when stepping past the edge of the scroller. */
function scrollFrameIntoView(index: number): void {
  const el = document.querySelector(`.anim-frame[data-frame="${index}"]`)
  el?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
