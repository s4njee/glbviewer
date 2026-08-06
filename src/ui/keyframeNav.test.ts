import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createGlbStore } from '../state/store'
import { FakeRenderer } from '../test/FakeRenderer'
import { Viewer } from '../viewer/Viewer'
import { selectKeyframe, stepKeyframe } from './keyframeNav'

function setup(frameCount = 4) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
  viewer.boot()
  const root = new THREE.Group()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)))
  const track = new THREE.VectorKeyframeTrack('.position', [0, 2], [0, 0, 0, 1, 1, 1])
  viewer.installModel(root, 'anim.glb', null, [new THREE.AnimationClip('walk', 2, [track])])

  const store = createGlbStore()
  store.set('hasClips', true)
  store.set('playing', true)
  store.setKeyframes(
    Array.from({ length: frameCount }, (_, i) => ({
      index: i,
      time: (i * 2) / frameCount,
      url: '',
    })),
  )
  return { store, viewer, seek: vi.spyOn(viewer, 'seek') }
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('stepKeyframe', () => {
  it('starts at the first frame going forward and the last going back', () => {
    const a = setup(4)
    expect(a.store.state.frame).toBe(-1)
    stepKeyframe(a.store, a.viewer, 1)
    expect(a.store.state.frame).toBe(0)

    const b = setup(4)
    stepKeyframe(b.store, b.viewer, -1)
    expect(b.store.state.frame).toBe(3)
  })

  it('advances and rewinds one frame at a time, seeking to each pose', () => {
    const { store, viewer, seek } = setup(4)
    stepKeyframe(store, viewer, 1)
    stepKeyframe(store, viewer, 1)
    expect(store.state.frame).toBe(1)
    expect(seek).toHaveBeenLastCalledWith(0.5)

    stepKeyframe(store, viewer, -1)
    expect(store.state.frame).toBe(0)
    expect(seek).toHaveBeenLastCalledWith(0)
  })

  it('wraps at both ends, because the clip loops', () => {
    const { store, viewer } = setup(3)
    selectKeyframe(store, viewer, 2)
    stepKeyframe(store, viewer, 1)
    expect(store.state.frame).toBe(0)
    stepKeyframe(store, viewer, -1)
    expect(store.state.frame).toBe(2)
  })

  it('pauses playback so the pose holds', () => {
    const { store, viewer } = setup(4)
    expect(store.state.playing).toBe(true)
    stepKeyframe(store, viewer, 1)
    expect(store.state.playing).toBe(false)
  })

  it('does nothing without a breakdown on screen', () => {
    const { store, viewer, seek } = setup(4)
    store.setKeyframes([])
    stepKeyframe(store, viewer, 1)
    expect(store.state.frame).toBe(-1)
    expect(seek).not.toHaveBeenCalled()
  })

  it('drops the selection whenever the strip is replaced', () => {
    const { store, viewer } = setup(4)
    selectKeyframe(store, viewer, 2)
    expect(store.state.frame).toBe(2)
    store.setKeyframes([{ index: 0, time: 0, url: '' }])
    expect(store.state.frame).toBe(-1)
  })
})
