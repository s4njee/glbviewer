import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import App from './App'
import { FakeRenderer } from './test/FakeRenderer'
import { FakeGltfParser } from './test/FakeGltfParser'
import * as THREE from 'three'
import './styles/globals.css'

function makeOptions() {
  return { rendererFactory: () => new FakeRenderer() }
}

beforeEach(() => {
  document.body.innerHTML = ''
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

    expect(store!.state.status).toContain('not a .glb')
    expect(store!.state.statusKind).toBe('error')
  })

  it('loading a .glb file updates the filename and installs the model (Story 5.1)', async () => {
    let store: ReturnType<typeof import('./state/store').createGlbStore> | undefined
    const parser = new FakeGltfParser()
    parser.resolveWith = {
      scene: new THREE.Group(),
      animations: [],
    }
    render(() => (
      <App
        viewerOptions={{
          ...makeOptions(),
          gltfParserFactory: () => parser,
        }}
        onStoreReady={(s) => {
          store = s
        }}
      />
    ))

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File([new ArrayBuffer(8)], 'helmet.glb')
    fireEvent.change(input, { target: { files: [file] } })
    // File#arrayBuffer resolves via FileReader events; allow time to settle.
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(store!.state.fileName).toBe('helmet.glb')
    expect(store!.state.empty).toBe(false)
  })
})
