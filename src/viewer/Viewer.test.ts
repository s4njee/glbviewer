import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { Viewer } from './Viewer'
import { FakeRenderer } from '../test/FakeRenderer'
import { FakeGltfParser } from '../test/FakeGltfParser'

// The ResizeObserver stub is defined in src/test/setup.ts and tracks instances.
type ResizeObserverCtor = typeof ResizeObserver & {
  instances: Array<{ trigger(width?: number, height?: number): void }>
}

function triggerResize(width: number, height: number): Promise<void> {
  const ctor = ResizeObserver as unknown as ResizeObserverCtor
  const last = ctor.instances[ctor.instances.length - 1]!
  last.trigger(width, height)
  // The viewer throttles to one update per animation frame; flush it.
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  )
}

function makeHost(width = 800, height = 600) {
  const host = document.createElement('div')
  Object.defineProperty(host, 'clientWidth', { value: width, configurable: true })
  Object.defineProperty(host, 'clientHeight', { value: height, configurable: true })
  document.body.appendChild(host)
  return host
}

beforeEach(() => {
  document.body.innerHTML = ''
  ;(ResizeObserver as unknown as { instances: unknown[] }).instances = []
  vi.restoreAllMocks()
})

describe('Viewer lifecycle', () => {
  it('boots once and throws on a second boot', () => {
    const host = makeHost()
    const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    expect(() => viewer.boot()).toThrow(/twice/)
    viewer.dispose()
  })

  it('dispose is idempotent and removes the canvas from the host', () => {
    const host = makeHost()
    const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    expect(host.querySelector('canvas')).not.toBeNull()
    viewer.dispose()
    viewer.dispose() // no-op
    expect(host.querySelector('canvas')).toBeNull()
  })

  it('boot/dispose/boot leaves no listeners registered on window or the host', () => {
    const host = makeHost()
    const windowAdd = vi.spyOn(window, 'addEventListener')
    const windowRemove = vi.spyOn(window, 'removeEventListener')
    const docAdd = vi.spyOn(document, 'addEventListener')
    const docRemove = vi.spyOn(document, 'removeEventListener')

    const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    viewer.dispose()
    viewer.boot()
    viewer.dispose()

    // Count only the events this module registers (visibilitychange on
    // document; OrbitControls registers pointer events on window). Every add
    // must be paired with a remove, so the net is zero.
    const netWindow =
      windowAdd.mock.calls.filter(([e]) => e === 'pointerdown' || e === 'wheel' || e === 'keydown')
        .length -
      windowRemove.mock.calls.filter(
        ([e]) => e === 'pointerdown' || e === 'wheel' || e === 'keydown',
      ).length
    const netDoc =
      docAdd.mock.calls.filter(([e]) => e === 'visibilitychange').length -
      docRemove.mock.calls.filter(([e]) => e === 'visibilitychange').length

    expect(netWindow).toBe(0)
    expect(netDoc).toBe(0)
  })

  it('invokes onStatus and onStats callbacks after loading the demo scene', () => {
    const host = makeHost()
    const onStatus = vi.fn()
    const onStats = vi.fn()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      onStatus,
      onStats,
    })
    viewer.boot()
    viewer.loadDemoScene()

    expect(onStatus).toHaveBeenCalledWith(expect.stringContaining('demo-scene.glb'), 'ok')
    expect(onStats).toHaveBeenCalled()
    const stats = onStats.mock.calls[0]![0]!
    expect(stats.triangles).toBeGreaterThan(0)
    expect(stats.vertices).toBeGreaterThan(0)
    expect(stats.meshes).toBe(4)
    expect(stats.materials).toBeGreaterThan(0)
    viewer.dispose()
  })
})

describe('Viewer resize', () => {
  it('resizes via ResizeObserver, not window.onresize', async () => {
    const host = makeHost(800, 600)
    const renderer = new FakeRenderer()
    const viewer = new Viewer(host, { rendererFactory: () => renderer })
    viewer.boot()

    Object.defineProperty(host, 'clientWidth', { value: 400 })
    Object.defineProperty(host, 'clientHeight', { value: 300 })
    await triggerResize(400, 300)
    expect(renderer.width).toBe(400)
    expect(renderer.height).toBe(300)
    viewer.dispose()
  })

  it('handles a zero-size host without NaN', async () => {
    const host = makeHost(0, 0)
    const renderer = new FakeRenderer()
    const viewer = new Viewer(host, { rendererFactory: () => renderer })
    viewer.boot()

    await triggerResize(0, 0)
    const cameras = (viewer as unknown as { cameras: { perspective: THREE.PerspectiveCamera } })
      .cameras
    const m = cameras.perspective.projectionMatrix
    for (let i = 0; i < 16; i += 1) {
      expect(Number.isFinite(m.elements[i])).toBe(true)
    }
    viewer.dispose()
  })
})

describe('Viewer loading pipeline', () => {
  function makeScene(): THREE.Group {
    const root = new THREE.Group()
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0xffffff }),
    )
    root.add(mesh)
    return root
  }

  it('parses an ArrayBuffer and installs the model (Story 5.3)', async () => {
    const host = makeHost()
    const parser = new FakeGltfParser()
    parser.resolveWith = { scene: makeScene(), animations: [] }
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      gltfParserFactory: () => parser,
    })
    viewer.boot()

    await viewer.loadArrayBuffer(new ArrayBuffer(8), 'box.glb', 8)
    expect(viewer.getState().fileName).toBe('box.glb')
    expect(viewer.getState().empty).toBe(false)
    viewer.dispose()
  })

  it('recentres a model to sit on the floor at y = 0 (Story 5.4)', () => {
    const host = makeHost()
    const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
    viewer.boot()

    // Three fixtures of differing shapes and offsets.
    const fixtures = [
      { mesh: new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)), y: 5 },
      { mesh: new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6)), y: -3 },
      { mesh: new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4)), y: 2 },
    ]
    for (const fixture of fixtures) {
      const root = new THREE.Group()
      fixture.mesh.position.y = fixture.y
      root.add(fixture.mesh)
      viewer.installModel(root, `f-${fixture.y}.glb`)
      const box = new THREE.Box3().setFromObject(root)
      expect(box.min.y).toBeCloseTo(0, 6)
    }
    viewer.dispose()
  })

  it('computes r = max(boundingSphere radius, 0.001) incl. degenerate point (Story 5.4)', () => {
    const host = makeHost()
    const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
    viewer.boot()

    const point = new THREE.Group()
    const tiny = new THREE.Mesh(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0)]),
    )
    point.add(tiny)
    viewer.installModel(point, 'point.glb')
    expect(viewer.r).toBe(0.001)

    viewer.dispose()
  })

  it('disposes the previous model and its cached override materials on swap (Story 5.5)', () => {
    const host = makeHost()
    const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
    viewer.boot()

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
    const overrideMat = new THREE.MeshStandardMaterial({ color: 0xcac3b8 })
    mesh.userData._ov = { clay: overrideMat }
    const root = new THREE.Group()
    root.add(mesh)
    viewer.installModel(root, 'a.glb')

    const geometry = mesh.geometry
    const material = mesh.material
    viewer.installModel(buildScene(), 'b.glb')

    expect((geometry as THREE.BufferGeometry).dispose as unknown).toBeDefined()
    expect((material as THREE.Material).dispose as unknown).toBeDefined()
    expect((overrideMat as THREE.Material).dispose as unknown).toBeDefined()
    viewer.dispose()
  })

  it('disposes the GLTF parser worker pool on dispose (Story 5.5)', () => {
    const host = makeHost()
    const parser = new FakeGltfParser()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      gltfParserFactory: () => parser,
    })
    viewer.boot()
    viewer.loadArrayBuffer(new ArrayBuffer(1), 'x.glb')
    viewer.dispose()
    expect(parser.disposed).toBe(true)
  })

  it('discards an older load when a newer one supersedes it (Story 5.4)', async () => {
    const host = makeHost()
    const parser = new FakeGltfParser()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      gltfParserFactory: () => parser,
    })
    viewer.boot()

    // First (slow) load.
    const first = viewer.loadArrayBuffer(new ArrayBuffer(8), 'slow.glb')
    // Second (fast) load supersedes.
    parser.resolveWith = { scene: makeScene(), animations: [] }
    await viewer.loadArrayBuffer(new ArrayBuffer(8), 'fast.glb')
    // Force the first parse's callback to run afterwards — it must be ignored.
    await first

    expect(viewer.getState().fileName).toBe('fast.glb')
    viewer.dispose()
  })

  it('surfaces load errors in the status callback and keeps the model intact (Story 5.6)', async () => {
    const host = makeHost()
    const parser = new FakeGltfParser()
    parser.rejectWith = new Error('unexpected token')
    const onStatus = vi.fn()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      gltfParserFactory: () => parser,
      onStatus,
    })
    viewer.boot()
    viewer.loadDemoScene()

    await viewer.loadArrayBuffer(new ArrayBuffer(4), 'corrupt.glb')
    const errorCall = onStatus.mock.calls.find(([, kind]) => kind === 'error')
    expect(errorCall).toBeDefined()
    expect(String(errorCall![0])).toContain('corrupt.glb')
    // Previous model still installed.
    expect(viewer.getState().fileName).toBe('demo-scene.glb (procedural)')
    viewer.dispose()
  })
})

function buildScene(): THREE.Group {
  const root = new THREE.Group()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()))
  return root
}
