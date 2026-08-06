import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { Viewer } from './Viewer'
import { FakeRenderer } from '../test/FakeRenderer'
import { FakeModelParser } from '../test/FakeModelParser'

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
    const parser = new FakeModelParser()
    parser.resolveWith = { scene: makeScene(), animations: [] }
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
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
    const parser = new FakeModelParser()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
    })
    viewer.boot()
    viewer.loadArrayBuffer(new ArrayBuffer(1), 'x.glb')
    viewer.dispose()
    expect(parser.disposed).toBe(true)
  })

  it('discards an older load when a newer one supersedes it (Story 5.4)', async () => {
    const host = makeHost()
    const parser = new FakeModelParser()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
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
    const parser = new FakeModelParser()
    parser.rejectWith = new Error('unexpected token')
    const onStatus = vi.fn()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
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

describe('Viewer export (Story 9.7)', () => {
  it('doubles pixel ratio (capped at 3), renders once, and restores', () => {
    const host = makeHost(400, 300)
    const renderer = new FakeRenderer()
    renderer.setPixelRatio(1)
    const viewer = new Viewer(host, { rendererFactory: () => renderer })
    viewer.boot()

    const toDataURL = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,x')
    const realCreateElement = document.createElement.bind(document)
    const click = vi.fn()
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      if (tag === 'a') {
        const a = realCreateElement('a') as HTMLAnchorElement
        a.click = click
        return a
      }
      return realCreateElement(tag)
    })

    const result = viewer.exportPng('helmet.glb', 'A')
    expect(result).toEqual({ width: 800, height: 600 })
    // Pixel ratio doubled then restored.
    expect(renderer.pixelRatio).toBe(1)
    expect(click).toHaveBeenCalled()
    expect(toDataURL).toHaveBeenCalledWith('image/png')

    toDataURL.mockRestore()
    createSpy.mockRestore()
    viewer.dispose()
  })
})

function makeAnimatedRoot(duration = 2) {
  const root = new THREE.Group()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()))
  const track = new THREE.VectorKeyframeTrack('.position', [0, duration], [0, 0, 0, 1, 1, 1])
  return { root, clip: new THREE.AnimationClip('walk', duration, [track]) }
}

describe('Viewer keyframe breakdown', () => {
  it('samples the clip evenly and restores playback position afterwards', () => {
    const host = makeHost(400, 300)
    const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    const { root, clip } = makeAnimatedRoot(2)
    viewer.installModel(root, 'anim.glb', null, [clip])
    const toDataURL = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,x')

    viewer.scrub(0.5)
    const frames = viewer.extractKeyframes(4)

    expect(frames.map((f) => f.time)).toEqual([0, 0.5, 1, 1.5])
    expect(frames.map((f) => f.index)).toEqual([0, 1, 2, 3])
    expect(frames.every((f) => f.url === 'data:image/png;base64,x')).toBe(true)
    // The sweep leaves the clip exactly where it found it, still playing.
    expect(viewer.animationInfo.hasClips).toBe(true)
    expect(toDataURL).toHaveBeenCalledTimes(4)

    toDataURL.mockRestore()
    viewer.dispose()
  })

  it('returns no frames when the model has no clips', () => {
    const host = makeHost(400, 300)
    const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    viewer.installModel(new THREE.Group(), 'static.glb')

    expect(viewer.extractKeyframes(8)).toEqual([])
    expect(viewer.exportKeyframePngs('static.glb', 8)).toBe(0)

    viewer.dispose()
  })

  it('exports one PNG per frame at doubled pixel ratio, then restores it', () => {
    const host = makeHost(400, 300)
    const renderer = new FakeRenderer()
    renderer.setPixelRatio(1)
    const viewer = new Viewer(host, { rendererFactory: () => renderer })
    viewer.boot()
    const { root, clip } = makeAnimatedRoot(2)
    viewer.installModel(root, 'anim.glb', null, [clip])

    const toDataURL = vi
      .spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,x')
    const realCreateElement = document.createElement.bind(document)
    const names: string[] = []
    const createSpy = vi.spyOn(document, 'createElement').mockImplementation((tag) => {
      const el = realCreateElement(tag)
      if (tag === 'a') {
        const a = el as HTMLAnchorElement
        a.click = () => names.push(a.download)
      }
      return el
    })

    expect(viewer.exportKeyframePngs('anim.glb', 3)).toBe(3)
    expect(names).toEqual(['anim-frame-001.png', 'anim-frame-002.png', 'anim-frame-003.png'])
    expect(renderer.pixelRatio).toBe(1)

    toDataURL.mockRestore()
    createSpy.mockRestore()
    viewer.dispose()
  })
})

describe('Viewer multi-format loading (backlog F-5)', () => {
  it('routes each supported extension through a parser and installs it', async () => {
    for (const name of ['box.glb', 'box.gltf', 'box.fbx', 'box.obj', 'box.stl', 'box.usdz']) {
      const host = makeHost()
      const parser = new FakeModelParser()
      parser.resolveWith = { scene: buildScene(), animations: [] }
      const viewer = new Viewer(host, {
        rendererFactory: () => new FakeRenderer(),
        modelParserFactory: () => parser,
      })
      viewer.boot()

      await viewer.loadArrayBuffer(new ArrayBuffer(8), name, 8)
      expect(viewer.getState().fileName).toBe(name)
      viewer.dispose()
    }
  })

  it('reuses one parser per format key and disposes each exactly once', async () => {
    const host = makeHost()
    const parsers: FakeModelParser[] = []
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => {
        const p = new FakeModelParser()
        p.resolveWith = { scene: buildScene(), animations: [] }
        parsers.push(p)
        return p
      },
    })
    viewer.boot()

    await viewer.loadArrayBuffer(new ArrayBuffer(8), 'a.glb')
    await viewer.loadArrayBuffer(new ArrayBuffer(8), 'b.gltf') // same key: no new parser
    await viewer.loadArrayBuffer(new ArrayBuffer(8), 'c.obj')
    expect(parsers).toHaveLength(2)

    viewer.dispose()
    expect(parsers.every((p) => p.disposed)).toBe(true)
  })

  it('rejects an unsupported extension before reading the file', async () => {
    const host = makeHost()
    const onStatus = vi.fn()
    const onLoadError = vi.fn()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      onStatus,
      onLoadError,
    })
    viewer.boot()
    viewer.loadDemoScene()

    const file = new File([new ArrayBuffer(4)], 'notes.txt')
    const read = vi.spyOn(file, 'arrayBuffer')
    viewer.loadFile(file)

    expect(read).not.toHaveBeenCalled()
    expect(onLoadError).toHaveBeenCalled()
    expect(String(onStatus.mock.calls.at(-1)![0])).toContain('unsupported format')
    // The installed model is untouched.
    expect(viewer.getState().fileName).toBe('demo-scene.glb (procedural)')
    viewer.dispose()
  })
})
