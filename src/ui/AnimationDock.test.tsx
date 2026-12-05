import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { createGlbStore } from '../state/store'
import { MAX_KEYFRAMES, MIN_KEYFRAMES } from '../viewer/keyframes'
import { AnimationDock } from './AnimationDock'
import { FakeRenderer } from '../test/FakeRenderer'
import { Viewer } from '../viewer/Viewer'

function makeViewerWithClips() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
  viewer.boot()
  const root = new THREE.Group()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)))
  const track = new THREE.VectorKeyframeTrack('.position', [0, 2], [0, 0, 0, 1, 1, 1])
  const clip = new THREE.AnimationClip('walk', 2, [track])
  viewer.installModel(root, 'anim.glb', null, [clip])
  return viewer
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('AnimationDock', () => {
  it('renders the dock controls in order when hasClips (Story 8.2)', () => {
    const viewer = makeViewerWithClips()
    const store = createGlbStore()
    store.set('clips', viewer.animationInfo.clips)
    store.set('hasClips', true)
    store.set('playing', true)
    store.set('duration', 2)
    const { container } = render(() => <AnimationDock store={store} viewer={viewer} />)

    expect(container.querySelector('.anim-dock')).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Pause animation', pressed: false }),
    ).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Animation clip' })).toHaveValue('0')
    expect(container.querySelector('.anim-scrub')).toBeInTheDocument()
    expect(container.querySelector('[data-hud="atime"]')).toBeInTheDocument()
    expect(container.querySelector('.anim-speed')).toBeInTheDocument()
  })

  it('play/pause toggles the button icon and viewer state (Story 8.3)', () => {
    const viewer = makeViewerWithClips()
    const store = createGlbStore()
    store.set('clips', ['walk'])
    store.set('hasClips', true)
    store.set('playing', true)
    render(() => <AnimationDock store={store} viewer={viewer} />)

    fireEvent.click(screen.getByRole('button', { name: 'Pause animation', pressed: false }))
    expect(store.state.playing).toBe(false)
    expect(
      screen.getByRole('button', { name: 'Pause animation', pressed: true }),
    ).toBeInTheDocument()
  })

  it('breaks the clip into the configured number of keyframes', () => {
    const viewer = makeViewerWithClips()
    const store = createGlbStore()
    store.set('clips', ['walk'])
    store.set('hasClips', true)
    store.set('duration', 2)
    const toDataURL = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,x')
    const { container } = render(() => <AnimationDock store={store} viewer={viewer} />)

    // No strip until a breakdown is requested.
    expect(container.querySelector('.anim-strip')).toBeNull()

    const frames = container.querySelector('.anim-frames') as HTMLInputElement
    fireEvent.change(frames, { target: { value: '4' } })
    expect(store.state.frameCount).toBe(4)

    fireEvent.click(screen.getByText('break down'))
    expect(store.state.keyframes.map((f) => f.time)).toEqual([0, 0.5, 1, 1.5])
    expect(container.querySelectorAll('.anim-frame')).toHaveLength(4)
    expect(screen.getByText('1.50s')).toBeInTheDocument()

    toDataURL.mockRestore()
  })

  it('clamps an out-of-range frame count', () => {
    const viewer = makeViewerWithClips()
    const store = createGlbStore()
    store.set('clips', ['walk'])
    store.set('hasClips', true)
    const { container } = render(() => <AnimationDock store={store} viewer={viewer} />)

    const frames = container.querySelector('.anim-frames') as HTMLInputElement
    fireEvent.change(frames, { target: { value: '0' } })
    expect(store.state.frameCount).toBe(MIN_KEYFRAMES)
    fireEvent.change(frames, { target: { value: '9999' } })
    expect(store.state.frameCount).toBe(MAX_KEYFRAMES)
  })

  it('clicking a keyframe thumbnail pauses and seeks to that pose', () => {
    const viewer = makeViewerWithClips()
    const store = createGlbStore()
    store.set('clips', ['walk'])
    store.set('hasClips', true)
    store.set('playing', true)
    store.set('frameCount', 4)
    const toDataURL = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,x')
    const seek = vi.spyOn(viewer, 'seek')
    render(() => <AnimationDock store={store} viewer={viewer} />)

    fireEvent.click(screen.getByText('break down'))
    fireEvent.click(screen.getByLabelText('keyframe 3 at 1.00s'))

    expect(store.state.playing).toBe(false)
    expect(seek).toHaveBeenLastCalledWith(1)

    seek.mockRestore()
    toDataURL.mockRestore()
  })

  it('drops a stale breakdown when the clip changes', () => {
    const viewer = makeViewerWithClips()
    const store = createGlbStore()
    store.set('clips', ['walk'])
    store.set('hasClips', true)
    const toDataURL = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,x')
    const { container } = render(() => <AnimationDock store={store} viewer={viewer} />)

    fireEvent.click(screen.getByText('break down'))
    expect(store.state.keyframes.length).toBeGreaterThan(0)

    fireEvent.change(container.querySelector('.anim-clip') as HTMLSelectElement, {
      target: { value: '0' },
    })
    expect(store.state.keyframes).toEqual([])

    toDataURL.mockRestore()
  })

  it('speed slider formats with one decimal and the × suffix (Story 8.3)', () => {
    const viewer = makeViewerWithClips()
    const store = createGlbStore()
    store.set('clips', ['walk'])
    store.set('hasClips', true)
    store.set('speed', 1)
    const { container } = render(() => <AnimationDock store={store} viewer={viewer} />)

    const speed = container.querySelector('.anim-speed') as HTMLInputElement
    fireEvent.input(speed, { target: { value: '1.4' } })
    expect(store.state.speed).toBe(1.4)
    expect(screen.getByText('1.4×')).toBeInTheDocument()
  })
})
