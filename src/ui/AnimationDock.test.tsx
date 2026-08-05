import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { createGlbStore } from '../state/store'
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
    expect(screen.getByLabelText('pause')).toBeInTheDocument()
    expect(container.querySelector('.anim-clip')).toBeInTheDocument()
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

    fireEvent.click(screen.getByLabelText('pause'))
    expect(store.state.playing).toBe(false)
    expect(screen.getByLabelText('play')).toBeInTheDocument()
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
