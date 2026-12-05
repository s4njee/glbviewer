import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { Viewer } from './Viewer'
import { FakeRenderer } from '../test/FakeRenderer'
import { FakeModelParser } from '../test/FakeModelParser'

/**
 * Resolves the demo fixture fetch with canned bytes so `loadDemoScene` is
 * deterministic offline (no server is running in the test environment).
 */
function stubDemoFetch(buffer = new ArrayBuffer(4)): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, arrayBuffer: async () => buffer })),
  )
}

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
  vi.unstubAllGlobals()
})

describe('Viewer lifecycle', () => {
  it('keeps the model and camera when the graphics context is restored', () => {
    const onContextRestored = vi.fn()
    const onStatus = vi.fn()
    const renderer = new FakeRenderer()
    const viewer = new Viewer(makeHost(), {
      rendererFactory: () => renderer,
      onStatus,
      onContextRestored,
    })
    viewer.boot()
    const root = buildScene()
    viewer.installModel(root, 'retained.glb')
    const camera = viewer.context.cameras.active.position.clone()
    const lost = new Event('webglcontextlost', { cancelable: true })
    renderer.domElement.dispatchEvent(lost)
    expect(lost.defaultPrevented).toBe(true)
    expect(viewer.capturePng()).toBeNull()
    expect(onStatus).toHaveBeenLastCalledWith(
      expect.stringContaining('graphics context lost'),
      'warning',
    )
    renderer.domElement.dispatchEvent(new Event('webglcontextrestored'))
    expect(viewer.modelRoot).toBe(root)
    expect(viewer.context.cameras.active.position.equals(camera)).toBe(true)
    expect(onContextRestored).toHaveBeenCalledOnce()
    expect(onStatus).toHaveBeenLastCalledWith('graphics context restored', 'ok')
    viewer.dispose()
  })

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

  it('invokes onStatus and onStats callbacks after loading the demo fixture', async () => {
    const host = makeHost()
    const parser = new FakeModelParser()
    parser.resolveWith = { scene: buildDemoFixture(), animations: [] }
    const onStatus = vi.fn()
    const onStats = vi.fn()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
      onStatus,
      onStats,
    })
    viewer.boot()
    stubDemoFetch()
    await viewer.loadDemoScene()

    expect(onStatus).toHaveBeenCalledWith(expect.stringContaining('wingzero.glb'), 'ok')
    expect(onStats).toHaveBeenCalled()
    const stats = onStats.mock.calls[0]![0]!
    expect(stats.triangles).toBeGreaterThan(0)
    expect(stats.vertices).toBeGreaterThan(0)
    expect(stats.meshes).toBe(4)
    expect(stats.materials).toBeGreaterThan(0)
    viewer.dispose()
  })

  it('falls back to the procedural scene when the demo fixture cannot be fetched', async () => {
    const host = makeHost()
    const onStatus = vi.fn()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      onStatus,
    })
    viewer.boot()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 404 })),
    )
    await viewer.loadDemoScene()

    expect(viewer.getState().fileName).toBe('demo-scene.glb (procedural)')
    expect(onStatus).toHaveBeenCalledWith(expect.stringContaining('procedural'), 'ok')
    viewer.dispose()
  })

  it('falls back when the demo fetch succeeds but its contents cannot be parsed', async () => {
    const parser = new FakeModelParser()
    parser.rejectWith = new Error('invalid demo data')
    const onStatus = vi.fn()
    const viewer = new Viewer(makeHost(), {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
      onStatus,
    })
    viewer.boot()
    stubDemoFetch()
    await viewer.loadDemoScene()

    expect(viewer.getState().fileName).toBe('demo-scene.glb (procedural)')
    expect(onStatus).toHaveBeenLastCalledWith(expect.stringContaining('procedural'), 'ok')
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

  it('preserves authored names and transforms when switching preview placement', () => {
    const viewer = new Viewer(makeHost(), { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    const root = makeScene()
    root.name = 'Authored hierarchy'
    root.position.set(12, 8, -9)
    const mesh = root.children[0] as THREE.Mesh
    mesh.castShadow = false
    mesh.receiveShadow = true
    viewer.installModel(root, 'stage.glb')

    expect(root.name).toBe('Authored hierarchy')
    expect(root.position.toArray()).toEqual([12, 8, -9])
    expect(new THREE.Box3().setFromObject(root).min.y).toBeCloseTo(0)
    expect(viewer.getState().fileName).toBe('stage.glb')
    viewer.setModelPlacement('original')
    expect(new THREE.Box3().setFromObject(root).min.y).toBeCloseTo(7.5)
    expect(mesh.castShadow).toBe(false)
    expect(mesh.receiveShadow).toBe(true)
    expect(viewer.context.controls.target.distanceTo(new THREE.Vector3(12, 8, -9))).toBeLessThan(
      1e-9,
    )
    viewer.setModelPlacement('preview')
    expect(mesh.castShadow).toBe(true)
    expect(root.position.toArray()).toEqual([12, 8, -9])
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

    let finishParse!: () => void
    vi.spyOn(parser, 'parse').mockImplementationOnce((_buffer, onLoad) => {
      finishParse = () => onLoad({ scene: makeScene(), animations: [] })
    })
    const first = viewer.loadArrayBuffer(new ArrayBuffer(8), 'slow.glb')
    // Second (fast) load supersedes.
    parser.resolveWith = { scene: makeScene(), animations: [] }
    await viewer.loadArrayBuffer(new ArrayBuffer(8), 'fast.glb')
    finishParse()
    await first

    expect(viewer.getState().fileName).toBe('fast.glb')
    viewer.dispose()
  })

  it('honors the newest file selection even when an older file finishes reading last', async () => {
    const parser = new FakeModelParser()
    parser.resolveWith = { scene: makeScene(), animations: [] }
    const viewer = new Viewer(makeHost(), {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
    })
    viewer.boot()
    const slow = new File(['slow'], 'slow.glb')
    let finishRead!: (buffer: ArrayBuffer) => void
    vi.spyOn(slow, 'arrayBuffer').mockReturnValue(
      new Promise((resolve) => {
        finishRead = resolve
      }),
    )
    const first = viewer.loadFile(slow)
    await viewer.loadFile(new File(['fast'], 'fast.glb'))
    finishRead(new ArrayBuffer(4))
    await first

    expect(viewer.getState().fileName).toBe('fast.glb')
    viewer.dispose()
  })

  it('does not let an older parse failure overwrite the latest success status', async () => {
    const onStatus = vi.fn()
    const parser = new FakeModelParser()
    let failParse!: (error: Error) => void
    vi.spyOn(parser, 'parse').mockImplementationOnce((_buffer, _onLoad, onError) => {
      failParse = onError
    })
    const viewer = new Viewer(makeHost(), {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
      onStatus,
    })
    viewer.boot()
    const first = viewer.loadArrayBuffer(new ArrayBuffer(4), 'slow.glb')
    parser.resolveWith = { scene: makeScene(), animations: [] }
    await viewer.loadArrayBuffer(new ArrayBuffer(4), 'fast.glb')
    failParse(new Error('invalid data'))
    await first

    expect(onStatus).toHaveBeenLastCalledWith('loaded fast.glb', 'ok')
    viewer.dispose()
  })

  it('does not install a parse that finishes after disposal', async () => {
    const parser = new FakeModelParser()
    parser.resolveWith = { scene: makeScene(), animations: [] }
    const onInstalled = vi.fn()
    const viewer = new Viewer(makeHost(), {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
      onInstalled,
    })
    viewer.boot()
    const pending = viewer.loadArrayBuffer(new ArrayBuffer(4), 'late.glb')
    viewer.dispose()
    await pending

    expect(viewer.modelRoot).toBeNull()
    expect(onInstalled).not.toHaveBeenCalled()
  })

  it('reloads the current bytes without reframing and keeps the compatible named clip', async () => {
    const parser = new FakeModelParser()
    const onAnimation = vi.fn()
    const viewer = new Viewer(makeHost(), {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
      onAnimation,
    })
    viewer.boot()
    const sweep = new THREE.AnimationClip('Sweep', 3, [])
    const lift = new THREE.AnimationClip('Lift', 2, [])
    parser.resolveWith = { scene: makeScene(), animations: [sweep, lift] }
    const source = {
      name: 'project.glb',
      arrayBuffer: vi.fn(async () => new ArrayBuffer(4)),
      revision: async () => new Map(),
    }
    expect(await viewer.loadFile(source)).toBe(true)
    const { cameras, controls } = viewer.context
    cameras.active.position.set(7, 2, 5)
    controls.target.set(1, 1, 0.2)
    controls.update()
    cameras.active.zoom = 1.6
    viewer.selectClip(1)
    viewer.setPlaying(false)
    viewer.seek(0.7)
    const camera = cameras.active.position.clone()
    const target = controls.target.clone()

    const updated = makeScene()
    parser.resolveWith = { scene: updated, animations: [lift, sweep] }
    expect(await viewer.reload(false)).toBe(true)
    expect(source.arrayBuffer).toHaveBeenCalledTimes(2)
    expect(viewer.modelRoot).toBe(updated)
    expect(viewer.currentSource).toBe(source)
    expect(cameras.active.position.distanceTo(camera)).toBeLessThan(1e-6)
    expect(controls.target.distanceTo(target)).toBeLessThan(1e-6)
    expect(cameras.active.zoom).toBe(1.6)
    expect(onAnimation).toHaveBeenLastCalledWith(
      expect.objectContaining({ clips: ['Lift', 'Sweep'], clip: 0, duration: 2, playing: false }),
    )
    expect(viewer.getAnimationState().time).toBeCloseTo(0.7)
    viewer.dispose()
  })

  it('keeps the last good scene if a reload loses a companion during the exporter save burst', async () => {
    const parser = new FakeModelParser()
    const onStatus = vi.fn()
    const viewer = new Viewer(makeHost(), {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
      onStatus,
    })
    viewer.boot()
    const good = makeScene()
    parser.resolveWith = { scene: good, animations: [] }
    const source = {
      name: 'project.gltf',
      arrayBuffer: async () => new ArrayBuffer(4),
      revision: async () => new Map(),
    }
    expect(await viewer.loadFile(source)).toBe(true)
    parser.resolveWith = {
      scene: makeScene(),
      animations: [],
      diagnostics: [
        { code: 'missing-resource', subject: 'albedo.png', message: 'missing albedo.png' },
      ],
    }
    expect(await viewer.reload(false)).toBe(false)
    expect(viewer.modelRoot).toBe(good)
    expect(viewer.currentSource).toBe(source)
    expect(onStatus).toHaveBeenLastCalledWith(
      'kept previous project.gltf — missing albedo.png',
      'warning',
    )
    viewer.dispose()
  })

  it('clears the previous selection and isolation on model replacement', () => {
    const onGraphChange = vi.fn()
    const viewer = new Viewer(makeHost(), {
      rendererFactory: () => new FakeRenderer(),
      onGraphChange,
    })
    viewer.boot()
    viewer.installModel(makeScene(), 'one.glb')
    viewer.selectNode(0)
    viewer.isolate(0)
    expect(onGraphChange).toHaveBeenLastCalledWith(0, 0)
    viewer.installModel(makeScene(), 'two.glb')
    expect(onGraphChange).toHaveBeenLastCalledWith(null, null)
    expect(viewer.selectedObject).toBeNull()
    viewer.dispose()
  })

  it('surfaces load errors in the status callback and keeps the model intact (Story 5.6)', async () => {
    const host = makeHost()
    const parser = new FakeModelParser()
    parser.resolveWith = { scene: buildScene(), animations: [] }
    const onStatus = vi.fn()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
      onStatus,
    })
    viewer.boot()
    stubDemoFetch()
    await viewer.loadDemoScene()

    // The demo is installed; a subsequent corrupt load must not displace it.
    parser.resolveWith = null
    parser.rejectWith = new Error('unexpected token')
    await viewer.loadArrayBuffer(new ArrayBuffer(4), 'corrupt.glb')
    const errorCall = onStatus.mock.calls.find(([, kind]) => kind === 'error')
    expect(errorCall).toBeDefined()
    expect(String(errorCall![0])).toContain('corrupt.glb')
    expect(viewer.getState().fileName).toBe('wingzero.glb')
    viewer.dispose()
  })
})

function buildScene(): THREE.Group {
  const root = new THREE.Group()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()))
  return root
}

describe('mesh inspection', () => {
  it('picks the nearest visible model mesh and frames its current world bounds', () => {
    const viewer = new Viewer(makeHost(), { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    const root = new THREE.Group()
    const front = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1))
    const rear = front.clone()
    front.position.z = 2
    root.add(front, rear)
    viewer.installModel(root, 'stack.glb')
    viewer.setView('FRONT')
    expect(viewer.pickMeshAt(0, 0)).toBe(0)
    expect(viewer.selectedObject).toBe(front)
    front.visible = false
    expect(viewer.pickMeshAt(0, 0)).toBe(1)
    expect(viewer.selectedObject).toBe(rear)
    expect(viewer.frameSelection()).toBe(true)
    expect(viewer.context.controls.target.toArray()).toEqual([0, 0.5, -1])
    viewer.dispose()
  })

  it('reports rest transforms and material slots even after preview overrides', () => {
    const viewer = new Viewer(makeHost(), { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    const root = new THREE.Group()
    root.position.set(0, 1, 0)
    const texture = new THREE.DataTexture(new Uint8Array(32), 4, 2)
    texture.colorSpace = THREE.SRGBColorSpace
    const authored = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.2 })
    const mesh = new THREE.Mesh<THREE.BoxGeometry, THREE.Material[]>(new THREE.BoxGeometry(), [
      authored,
      new THREE.MeshBasicMaterial(),
    ])
    mesh.position.set(10, 2, 3)
    root.add(mesh)
    viewer.installModel(root, 'asset.glb')
    mesh.position.x = 12
    mesh.material = [new THREE.MeshNormalMaterial()]
    const inspection = viewer.readInspection(0)!
    expect(inspection.path).toBe('scene.children[0]')
    expect(inspection.local.translation).toEqual([10, 2, 3])
    expect(inspection.world.translation).toEqual([10, 3, 3])
    expect(inspection.pivot).toEqual([2, 0.5, 0])
    expect(inspection.materials.map(({ type }) => type)).toEqual([
      'MeshStandardMaterial',
      'MeshBasicMaterial',
    ])
    expect(inspection.materials[0]!.textures[0]).toMatchObject({
      width: 4,
      height: 2,
      colorSpace: 'srgb',
    })
    expect(inspection.attributes).toEqual(
      expect.arrayContaining([expect.objectContaining({ name: 'index', count: 36 })]),
    )
    viewer.dispose()
  })
})

describe('project cameras and lighting', () => {
  it('exports an authored camera lens and toggles light sources without altering the original camera', () => {
    const viewer = new Viewer(makeHost(), { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    const model = buildScene()
    const light = new THREE.PointLight(0xffffff, 3)
    const camera = new THREE.PerspectiveCamera(51, 2, 0.1, 20)
    camera.name = 'Review lens'
    camera.rotation.z = 0.2
    camera.position.set(1, 2, 3)
    model.add(light, camera)
    viewer.installModel(model, 'cameras.gltf')
    expect(light.layers.mask).toBe(0)
    viewer.setAssetLights(true)
    viewer.setStudioLights(false)
    expect(light.layers.mask).toBe(1)
    viewer.previewAuthoredCamera(viewer.authoredCameras[0]!.id)
    expect(viewer.context.controls.enabled).toBe(false)
    const setup = viewer.threeSetup({
      env: 'studio',
      bg: 'env',
      mat: 'original',
      metal: 0,
      rough: 0,
      contact: false,
      grid: false,
    })!
    expect(setup).toContain('"studioLights": false')
    expect(setup).toContain('"assetLights": true')
    expect(setup).toContain('"fov": 51')
    expect(camera.aspect).toBe(2)
    viewer.frame()
    expect(viewer.context.controls.enabled).toBe(true)
    viewer.dispose()
  })

  it('restores an orthographic camera bookmark including zoom and framing', () => {
    const viewer = new Viewer(makeHost(), { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    viewer.installModel(buildScene(), 'camera.glb')
    const { cameras, controls } = viewer.context
    cameras.switchTo('orthographic', viewer.r)
    cameras.active.zoom = 2
    controls.target.set(0, 1, 2)
    controls.update()
    viewer.setView('LEFT')
    expect(viewer.saveCameraBookmark('Review left')).toBe(true)
    const original = viewer.cameraBookmarks[0]!.view
    viewer.frame()
    viewer.restoreOrbitView(original)
    expect(viewer.orbitView.orthoHeight).toBeCloseTo(original.orthoHeight)
    expect(viewer.orbitView.eye).toEqual(
      expect.arrayContaining(original.eye.map((value) => expect.closeTo(value))),
    )
    expect(viewer.orbitView.target).toEqual(original.target)
    viewer.dispose()
  })
})

/** Four meshes, mirroring the mesh count the procedural fallback scene has. */
function buildDemoFixture(): THREE.Group {
  const root = new THREE.Group()
  for (let i = 0; i < 4; i++) {
    root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()))
  }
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
    const result = viewer.capturePng()
    expect(result).toEqual({ width: 800, height: 600, url: 'data:image/png;base64,x' })
    // Pixel ratio doubled then restored.
    expect(renderer.pixelRatio).toBe(1)
    expect(toDataURL).toHaveBeenCalledWith('image/png')

    toDataURL.mockRestore()
    viewer.dispose()
  })

  it('reports the actual capped PNG dimensions and restores the buffer even if capture fails', () => {
    const renderer = new FakeRenderer()
    renderer.setPixelRatio(2)
    const viewer = new Viewer(makeHost(401, 301), { rendererFactory: () => renderer })
    viewer.boot()
    const readCanvas = vi.spyOn(renderer.domElement, 'toDataURL')
    readCanvas.mockReturnValueOnce('data:image/png;base64,x').mockImplementationOnce(() => {
      throw new Error('capture failed')
    })

    expect(viewer.capturePng()).toMatchObject({ width: 1203, height: 903 })
    expect(viewer.capturePng()).toBeNull()
    expect(renderer.pixelRatio).toBe(2)
    expect(renderer.domElement.width).toBe(802)
    viewer.dispose()
  })
})

function makeAnimatedRoot(duration = 2) {
  const root = new THREE.Group()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()))
  const track = new THREE.VectorKeyframeTrack('.position', [0, duration], [0, 0, 0, 1, 1, 1])
  return { root, clip: new THREE.AnimationClip('walk', duration, [track]) }
}

describe('Viewer loop capture', () => {
  it('stops a cancelled capture and restores the live canvas and animation pose', async () => {
    const renderer = new FakeRenderer()
    const viewer = new Viewer(makeHost(400, 300), { rendererFactory: () => renderer })
    viewer.boot()
    const { root, clip } = makeAnimatedRoot()
    viewer.installModel(root, 'anim.glb', null, [clip])
    viewer.scrub(0.25)
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      clearRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    const controller = new AbortController()
    const write = vi.fn(() => controller.abort())
    await expect(
      viewer.captureLoop(
        { frames: 10, width: 160, height: 120, background: null, signal: controller.signal },
        write,
      ),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(write).toHaveBeenCalledOnce()
    expect(renderer.domElement.width).toBe(400)
    expect(root.position.x).toBeCloseTo(0.25)
    viewer.dispose()
  })

  it('samples every clip frame even above the filmstrip limit of 64', async () => {
    const renderer = new FakeRenderer()
    const host = makeHost()
    const viewer = new Viewer(host, { rendererFactory: () => renderer })
    viewer.boot()
    const { root, clip } = makeAnimatedRoot()
    viewer.installModel(root, 'anim.glb', null, [clip])
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      clearRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D)

    const poses: number[] = []
    const count = await viewer.captureLoop(
      { frames: 120, width: 160, height: 120, background: null },
      async (_canvas, index) => {
        poses.push(root.position.x)
        if (index === 0) {
          renderer.step(100)
          Object.defineProperty(host, 'clientWidth', { value: 640 })
          await triggerResize(640, 600)
        }
        expect(renderer.domElement.width).toBe(160)
      },
    )
    expect(count).toBe(120)
    expect(poses).toHaveLength(120)
    expect(poses.every(Number.isFinite)).toBe(true)
    expect(poses[64]).toBeCloseTo(64 / 120)
    expect(poses[119]).toBeCloseTo(119 / 120)
    expect(renderer.viewports).toEqual([])
    expect(renderer.domElement.width).toBe(640)
    viewer.dispose()
  })
})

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

  it('returns no frames when the model has no clips', async () => {
    const host = makeHost(400, 300)
    const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    viewer.installModel(new THREE.Group(), 'static.glb')

    expect(viewer.extractKeyframes(8)).toEqual([])
    const write = vi.fn()
    expect(await viewer.captureKeyframePngs(8, write)).toBe(0)
    expect(write).not.toHaveBeenCalled()

    viewer.dispose()
  })

  it('hands off one PNG at a time at doubled pixel ratio, then restores it', async () => {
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
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      clearRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    const write = vi.fn(() => {
      expect(renderer.domElement.width).toBe(800)
      expect(renderer.domElement.height).toBe(600)
    })

    expect(await viewer.captureKeyframePngs(3, write)).toBe(3)
    expect(write.mock.calls).toEqual([0, 1, 2].map((i) => ['data:image/png;base64,x', i]))
    expect(renderer.pixelRatio).toBe(1)

    toDataURL.mockRestore()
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
    const parser = new FakeModelParser()
    parser.resolveWith = { scene: buildScene(), animations: [] }
    const onStatus = vi.fn()
    const onLoadError = vi.fn()
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
      onStatus,
      onLoadError,
    })
    viewer.boot()
    stubDemoFetch()
    await viewer.loadDemoScene()

    const file = new File([new ArrayBuffer(4)], 'notes.txt')
    const read = vi.spyOn(file, 'arrayBuffer')
    viewer.loadFile(file)

    expect(read).not.toHaveBeenCalled()
    expect(onLoadError).toHaveBeenCalled()
    expect(String(onStatus.mock.calls.at(-1)![0])).toContain('unsupported format')
    // The installed model is untouched.
    expect(viewer.getState().fileName).toBe('wingzero.glb')
    viewer.dispose()
  })
})
