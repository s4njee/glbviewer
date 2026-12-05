import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import App from './App'
import { FakeRenderer } from './test/FakeRenderer'
import { FakeModelParser } from './test/FakeModelParser'
import { Viewer } from './viewer/Viewer'
import * as THREE from 'three'
import './styles/globals.css'

function makeOptions() {
  return { rendererFactory: () => new FakeRenderer() }
}

beforeEach(() => {
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  // Every App render boots a Viewer whose demo-fixture fetch is unstubbed
  // here, so the procedural fallback's console.warn would otherwise spam output.
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('App shell', () => {
  it('renders the three-pane layout with header, panels, and footer', () => {
    render(() => <App viewerOptions={makeOptions()} />)

    expect(screen.getByText('GLB·VIEW')).toBeInTheDocument()
    expect(screen.getByText('SCENE GRAPH')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /environment/i })).toBeInTheDocument()
    // The status bar is present.
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
  })

  it('renders the root grid with the specified track sizes', () => {
    const { container } = render(() => (
      <div id="root">
        <App viewerOptions={makeOptions()} />
      </div>
    ))

    const root = container.querySelector('#root')
    expect(root).toBeInTheDocument()
    const styles = getComputedStyle(root!)
    expect(styles.position).toBe('fixed')
    expect(styles.display).toBe('grid')
    expect(styles.gridTemplateRows).toContain('38px')
    expect(styles.gridTemplateRows).toContain('24px')
  })

  it('styles the middle row with the fixed side column widths', () => {
    render(() => <App viewerOptions={makeOptions()} />)

    const middle = document.querySelector('.shell-middle')
    expect(middle).toBeInTheDocument()
    const styles = getComputedStyle(middle!)
    expect(styles.display).toBe('grid')
    expect(styles.gridTemplateColumns).toContain('238px')
    expect(styles.gridTemplateColumns).toContain('292px')
  })

  it('exposes a hidden .glb/.gltf file input triggered by the Open button (Story 5.1)', () => {
    render(() => <App viewerOptions={makeOptions()} />)
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(input).not.toBeNull()
    expect(input.accept).toContain('.glb')
    expect(input.accept).toContain('.gltf')
    expect(getComputedStyle(input).display).toBe('none')
  })

  it('shows the drop overlay while dragging over the app root (Story 5.2)', () => {
    const { container } = render(() => <App viewerOptions={makeOptions()} />)
    const middle = container.querySelector('.shell-middle')!

    expect(container.querySelector('.drop-overlay')).toBeNull()
    fireEvent.dragOver(middle)
    expect(container.querySelector('.drop-overlay')).toBeInTheDocument()
    fireEvent.dragLeave(middle)
    expect(container.querySelector('.drop-overlay')).toBeNull()
  })

  it('dropping a non-model file reports an error and leaves the model intact (Story 5.2/5.6)', async () => {
    let store: ReturnType<typeof import('./state/store').createGlbStore> | undefined
    render(() => (
      <App
        viewerOptions={makeOptions()}
        onStoreReady={(s) => {
          store = s
        }}
      />
    ))
    const middle = document.querySelector('.shell-middle')!

    const bad = new File(['nope'], 'notes.txt', { type: 'text/plain' })
    const dataTransfer = { files: [bad] }
    fireEvent.drop(middle, { dataTransfer })

    expect(store!.state.status).toContain('not a model file')
    expect(store!.state.statusKind).toBe('error')
  })

  it('loading a .glb file updates the filename and installs the model (Story 5.1)', async () => {
    let store: ReturnType<typeof import('./state/store').createGlbStore> | undefined
    const parser = new FakeModelParser()
    parser.resolveWith = {
      scene: new THREE.Group(),
      animations: [],
    }
    render(() => (
      <App
        viewerOptions={{
          ...makeOptions(),
          modelParserFactory: () => parser,
        }}
        onStoreReady={(s) => {
          store = s
        }}
      />
    ))

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File([new ArrayBuffer(8)], 'helmet.glb')
    fireEvent.change(input, { target: { files: [file] } })
    // File#arrayBuffer resolves via a FileReader event, then the parser
    // resolves on a microtask. Poll for the result rather than sleeping a
    // fixed 20ms, which loses the race under a loaded parallel run.
    await vi.waitFor(() => expect(store!.state.fileName).toBe('helmet.glb'))
    expect(store!.state.empty).toBe(false)
  })
})

describe('keyboard shortcuts (Story 9.8)', () => {
  it('f frames, g toggles the grid, x swaps A/B', () => {
    let store: ReturnType<typeof import('./state/store').createGlbStore> | undefined
    render(() => (
      <App
        viewerOptions={makeOptions()}
        onStoreReady={(s) => {
          store = s
        }}
      />
    ))

    fireEvent.keyDown(window, { key: 'g' })
    expect(store!.state.grid).toBe(false)

    fireEvent.keyDown(window, { key: 'g' })
    expect(store!.state.grid).toBe(true)

    store!.setSlot('A')
    fireEvent.keyDown(window, { key: 'x' })
    expect(store!.state.slot).toBe('B')
  })

  it('left/right arrows step through the keyframe strip', () => {
    let store: ReturnType<typeof import('./state/store').createGlbStore> | undefined
    render(() => (
      <App
        viewerOptions={makeOptions()}
        onStoreReady={(s) => {
          store = s
        }}
      />
    ))

    // Without a breakdown on screen the arrows are inert.
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(store!.state.frame).toBe(-1)

    store!.setKeyframes([
      { index: 0, time: 0, url: '' },
      { index: 1, time: 0.5, url: '' },
      { index: 2, time: 1, url: '' },
    ])

    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(store!.state.frame).toBe(0)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(store!.state.frame).toBe(1)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(store!.state.frame).toBe(0)
    // Wraps off the front to the last frame.
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(store!.state.frame).toBe(2)
  })

  it('ignores shortcuts when the target is an input', () => {
    let store: ReturnType<typeof import('./state/store').createGlbStore> | undefined
    render(() => (
      <App
        viewerOptions={makeOptions()}
        onStoreReady={(s) => {
          store = s
        }}
      />
    ))

    const input = document.createElement('input')
    document.body.appendChild(input)
    store!.set('grid', true)
    fireEvent.keyDown(input, { key: 'g' })
    expect(store!.state.grid).toBe(true)
  })

  it('ignores shortcuts when a modifier is held (meta+s preserved)', () => {
    let store: ReturnType<typeof import('./state/store').createGlbStore> | undefined
    render(() => (
      <App
        viewerOptions={makeOptions()}
        onStoreReady={(s) => {
          store = s
        }}
      />
    ))

    // meta+s must not trigger PNG export (browser save preserved).
    const before = store!.state.status
    fireEvent.keyDown(window, { key: 's', metaKey: true })
    expect(store!.state.status).toBe(before)
  })

  it('space does not scroll and toggles play only with clips', () => {
    render(() => <App viewerOptions={makeOptions()} />)

    const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true })
    const prevented = vi.spyOn(event, 'preventDefault')
    window.dispatchEvent(event)
    expect(prevented).toHaveBeenCalled()
  })

  it('space pauses and resumes the viewer without swallowing focused button activation', async () => {
    const parser = new FakeModelParser()
    parser.resolveWith = {
      scene: new THREE.Group(),
      animations: [new THREE.AnimationClip('anim', 2, [])],
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })),
    )
    const setPlaying = vi.spyOn(Viewer.prototype, 'setPlaying')
    render(() => <App viewerOptions={{ ...makeOptions(), modelParserFactory: () => parser }} />)
    const pause = await screen.findByRole('button', { name: 'Pause animation', pressed: false })

    expect(fireEvent.keyDown(pause, { key: ' ', cancelable: true })).toBe(true)
    expect(setPlaying).not.toHaveBeenCalled()
    fireEvent.keyDown(window, { key: ' ' })
    expect(setPlaying).toHaveBeenLastCalledWith(false)
    expect(
      screen.getByRole('button', { name: 'Pause animation', pressed: true }),
    ).toBeInTheDocument()
    fireEvent.keyDown(window, { key: ' ' })
    expect(setPlaying).toHaveBeenLastCalledWith(true)
    expect(
      screen.getByRole('button', { name: 'Pause animation', pressed: false }),
    ).toBeInTheDocument()
  })
})

describe('sidebar readouts (Stories 6.8, 6.9)', () => {
  it('writes live statistics and the bounding box into the left panel', async () => {
    const renderer = new FakeRenderer()
    const parser = new FakeModelParser()
    parser.resolveWith = {
      scene: new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))),
      animations: [],
    }
    let store: ReturnType<typeof import('./state/store').createGlbStore> | undefined
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })),
    )
    const { container } = render(() => (
      <App
        viewerOptions={{
          rendererFactory: () => renderer,
          modelParserFactory: () => parser,
        }}
        onStoreReady={(s) => {
          store = s
        }}
      />
    ))

    // The demo fixture installs asynchronously at boot; wait until the store
    // sees the model before driving the render loop, so the readouts are real.
    await vi.waitFor(() => expect(store!.state.empty).toBe(false))

    // The panels mount only once `viewer()` is set, which is after the HUD
    // writer is constructed inside boot(); binding once there wrote nothing.
    for (let t = 0; t <= 2000; t += 100) renderer.step(t)

    const read = (key: string) => container.querySelector(`[data-hud="${key}"]`)?.textContent
    expect(read('tris')).not.toBe('—')
    expect(read('verts')).not.toBe('—')
    expect(read('meshes')).not.toBe('—')
    expect(read('fps')).toMatch(/^\d+$/)
    expect(read('dx')).toMatch(/^\d+\.\d{3}$/)
    expect(read('diag')).toMatch(/^\d+\.\d{3}$/)
  })

  it('gives every inspector slider a unique id so its label points at it', () => {
    const { container } = render(() => (
      <App viewerOptions={{ rendererFactory: () => new FakeRenderer() }} />
    ))
    const sliders = [...container.querySelectorAll<HTMLInputElement>('input[type=range][id]')]
    const ids = sliders.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)

    // And each label resolves to the control sitting next to it.
    for (const label of container.querySelectorAll<HTMLLabelElement>('label.slider-label')) {
      const target = container.querySelector(`#${CSS.escape(label.htmlFor)}`)
      expect(target).toBe(label.parentElement!.querySelector('input[type=range]'))
    }
  })
})
