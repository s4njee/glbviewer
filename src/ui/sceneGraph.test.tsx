import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { createGlbStore } from '../state/store'
import { SceneGraphPanel } from './SceneGraphPanel'
import { StatsPanel } from './StatsPanel'
import { FakeRenderer } from '../test/FakeRenderer'
import { Viewer } from '../viewer/Viewer'

function makeTree(): THREE.Group {
  const root = new THREE.Group()
  const a = new THREE.Group()
  a.name = 'groupA'
  const aMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  aMesh.name = 'aMesh'
  a.add(aMesh)
  const b = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
  b.name = 'bMesh'
  root.add(a, b)
  return root
}

/**
 * Wires `onGraphChange` exactly as App.tsx does. Without it the panel looks
 * self-consistent while the real app double-writes `selected` / `isolated`.
 */
function makeViewer(store?: ReturnType<typeof createGlbStore>) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const viewer = new Viewer(host, {
    rendererFactory: () => new FakeRenderer(),
    onGraphChange: (selected, isolated) => store?.noteGraphChange(selected, isolated),
  })
  viewer.boot()
  viewer.installModel(makeTree(), 'tree.glb')
  return viewer
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('SceneGraphPanel', () => {
  it('renders the flattened tree with show-all in the header', () => {
    const store = createGlbStore()
    const viewer = makeViewer(store)
    store.set('tree', viewer.treeNodes)
    render(() => <SceneGraphPanel store={store} viewer={viewer} />)

    expect(screen.getByText('SCENE GRAPH')).toBeInTheDocument()
    expect(screen.getByText('groupA')).toBeInTheDocument()
    expect(screen.getByText('aMesh')).toBeInTheDocument()
    expect(screen.getByText('bMesh')).toBeInTheDocument()
    expect(screen.getByText('show all')).toBeInTheDocument()
  })

  it('selecting a row sets selected and forces the box helper on', () => {
    const store = createGlbStore()
    const viewer = makeViewer(store)
    store.set('tree', viewer.treeNodes)
    render(() => <SceneGraphPanel store={store} viewer={viewer} />)

    fireEvent.click(screen.getByText('groupA'))
    expect(store.state.selected).toBe(0)
    expect(store.state.box).toBe(true)
  })

  it('isolate button hides meshes not under the node', () => {
    const store = createGlbStore()
    const viewer = makeViewer(store)
    store.set('tree', viewer.treeNodes)
    render(() => <SceneGraphPanel store={store} viewer={viewer} />)

    const isolateButtons = screen.getAllByLabelText('isolate')
    fireEvent.click(isolateButtons[0]!)
    expect(store.state.isolated).toBe(0)
    const bMesh = viewer.modelRoot?.getObjectByName('bMesh')
    expect(bMesh!.visible).toBe(false)
  })

  it('isolate toggles off on a second click, and stays in step with the viewer', () => {
    const store = createGlbStore()
    const viewer = makeViewer(store)
    store.set('tree', viewer.treeNodes)
    render(() => <SceneGraphPanel store={store} viewer={viewer} />)

    const isolate = screen.getAllByLabelText('isolate')[0]!
    fireEvent.click(isolate)
    expect(store.state.isolated).toBe(0)
    expect(viewer.modelRoot?.getObjectByName('bMesh')!.visible).toBe(false)

    fireEvent.click(isolate)
    expect(store.state.isolated).toBeNull()
    expect(viewer.modelRoot?.getObjectByName('bMesh')!.visible).toBe(true)
  })

  it('show all clears isolation, selection, and the box', () => {
    const store = createGlbStore()
    const viewer = makeViewer(store)
    store.set('tree', viewer.treeNodes)
    render(() => <SceneGraphPanel store={store} viewer={viewer} />)

    fireEvent.click(screen.getAllByLabelText('isolate')[0]!)
    fireEvent.click(screen.getByText('show all'))
    expect(store.state.isolated).toBeNull()
    expect(store.state.selected).toBeNull()
    expect(store.state.box).toBe(false)
  })
})

describe('StatsPanel', () => {
  it('renders the stats and bounding-box rows with data-hud attributes', () => {
    const store = createGlbStore()
    const { container } = render(() => <StatsPanel store={store} />)

    expect(screen.getByText('STATISTICS')).toBeInTheDocument()
    expect(screen.getByText('BOUNDING BOX')).toBeInTheDocument()
    expect(container.querySelector('[data-hud="tris"]')).toBeInTheDocument()
    expect(container.querySelector('[data-hud="calls"]')).toBeInTheDocument()
    expect(container.querySelector('[data-hud="dx"]')).toBeInTheDocument()
    expect(container.querySelector('[data-hud="diag"]')).toBeInTheDocument()
  })
})

describe('per-node visibility feedback (Story 6.5)', () => {
  it('flips the glyph and dims the name when a node is hidden', () => {
    const store = createGlbStore()
    const viewer = makeViewer(store)
    store.set('tree', viewer.treeNodes)
    const { container } = render(() => <SceneGraphPanel store={store} viewer={viewer} />)

    const row = container.querySelectorAll('.tree-row')[2]! // bMesh
    const button = row.querySelector<HTMLElement>('[aria-label="visibility"]')!
    const name = row.querySelector('.tree-name')!
    expect(button.textContent).toBe('●')

    fireEvent.click(button)
    // Visibility lives on the three.js object, so the row needs the graph
    // version signal to notice; without it the glyph never changed.
    expect(viewer.modelRoot?.getObjectByName('bMesh')!.visible).toBe(false)
    expect(button.textContent).toBe('○')
    expect(name.className).toContain('tree-name-hidden')

    fireEvent.click(button)
    expect(button.textContent).toBe('●')
    expect(name.className).not.toContain('tree-name-hidden')
  })
})
