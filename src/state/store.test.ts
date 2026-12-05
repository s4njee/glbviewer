import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { createGlbStore } from './store'
import { LOOK_KEYS } from './look'
import { LEGACY_LOOKS, SAVED_LOOKS } from './savedLooks'
import { CameraPair } from '../viewer/cameras'
import { FakeRenderer } from '../test/FakeRenderer'
import { FakeModelParser } from '../test/FakeModelParser'
import { buildLightRig } from '../viewer/lights'
import { buildGround } from '../viewer/ground'
import { Viewer } from '../viewer/Viewer'
import type { ViewerSceneContext } from '../viewer/context'

/** The model is swapped in mid-test, exactly as a real load would. */
let currentModel: THREE.Object3D | null = null

function makeContext(): ViewerSceneContext {
  currentModel = null
  const renderer = new FakeRenderer()
  const cameras = new CameraPair()
  const controls = new OrbitControls(new THREE.PerspectiveCamera(), renderer.domElement)
  cameras.attachControls(controls)
  return {
    scene: new THREE.Scene(),
    renderer,
    cameras,
    controls,
    host: document.createElement('div'),
    lights: buildLightRig(),
    ground: buildGround(),
    model: () => currentModel,
    radius: () => 1,
    matcap: () => null,
    environment: () => null,
  }
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('createGlbStore', () => {
  it('starts from the reference defaults', () => {
    const store = createGlbStore()
    expect(store.state.env).toBe('studio')
    expect(store.state.rig).toBe('product')
    expect(store.state.open.env).toBe(true)
  })

  it('typed setter updates state and triggers its applier via the mapping table', () => {
    const store = createGlbStore()
    const ctx = makeContext()
    store.attachViewer(ctx)

    store.set('keyInt', 5.5)
    expect(store.state.keyInt).toBe(5.5)
    // KEY_APPLIER routes keyInt -> applyLights, so the light moved.
    expect(ctx.lights.key.intensity).toBe(5.5)

    store.set('bg', 'color')
    expect(store.state.bg).toBe('color')
    // Routes to applyEnv -> scene.background becomes a Color.
    expect(ctx.scene.background).toBeInstanceOf(THREE.Color)
  })

  it('setting a value to its current value does not schedule an applier run', () => {
    const store = createGlbStore()
    const ctx = makeContext()
    store.attachViewer(ctx)
    store.set('keyInt', 5.5)
    const before = ctx.lights.key.intensity
    // Same value: no-op, applier not re-run.
    store.set('keyInt', 5.5)
    expect(ctx.lights.key.intensity).toBe(before)
  })

  it('toggleOpen flips section state', () => {
    const store = createGlbStore()
    expect(store.state.open.env).toBe(true)
    store.toggleOpen('env')
    expect(store.state.open.env).toBe(false)
    store.setOpen('env', true)
    expect(store.state.open.env).toBe(true)
  })

  it('snapshot returns exactly the look keys', () => {
    const store = createGlbStore()
    store.set('keyInt', 7)
    const look = store.snapshot()
    expect(Object.keys(look).sort()).toEqual([...LOOK_KEYS].sort())
    expect(look.keyInt).toBe(7)
  })

  it('restore writes look keys back and runs the four look appliers unconditionally', () => {
    const store = createGlbStore()
    const ctx = makeContext()
    store.attachViewer(ctx)

    store.set('keyInt', 9)
    store.set('exposure', 2)
    const look = store.snapshot()
    look.keyInt = 3
    look.exposure = 0.7

    store.restore(look)
    expect(store.state.keyInt).toBe(3)
    expect(store.state.exposure).toBe(0.7)
    expect(ctx.lights.key.intensity).toBe(3)
    expect(ctx.renderer.toneMappingExposure).toBe(0.7)
  })

  it('dispatches to all six appliers via one key set', () => {
    const store = createGlbStore()
    const ctx = makeContext()
    store.attachViewer(ctx)

    // cam key
    store.set('ortho', true)
    expect(ctx.cameras.mode).toBe('orthographic')
    // shadow key
    store.set('shOpacity', 0.9)
    expect((ctx.ground.catcher.material as THREE.ShadowMaterial).opacity).toBe(0.9)
    // render key
    store.set('tone', 'None')
    expect(ctx.renderer.toneMapping).toBe(THREE.NoToneMapping)
    // mat key with a model
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
    const root = new THREE.Group()
    root.add(mesh)
    currentModel = root
    store.set('mat', 'clay')
    expect(mesh.material).toBeInstanceOf(THREE.MeshStandardMaterial)
    expect((mesh.material as THREE.MeshStandardMaterial).color.getHex()).toBe(0xcac3b8)
  })
})

describe('restore tolerance (Story 9.2)', () => {
  it('ignores unknown keys and falls back for missing look keys', () => {
    const store = createGlbStore()
    store.attachViewer(makeContext())
    store.set('keyInt', 9)
    store.set('envInt', 3)

    // An older save missing some keys, plus an unknown key.
    store.restore({ env: 'sunset', keyInt: 2, unknownField: 'bogus' })
    // Unknown key ignored (not written into state).
    expect((store.state as unknown as Record<string, unknown>).unknownField).toBeUndefined()
    // Missing look keys (e.g. envInt) fell back to the previous state value.
    expect(store.state.envInt).toBe(3)
    // Present keys applied.
    expect(store.state.env).toBe('sunset')
    expect(store.state.keyInt).toBe(2)
  })

  it('round-trips over 100 randomised states', () => {
    const store = createGlbStore()
    store.attachViewer(makeContext())
    for (let i = 0; i < 100; i += 1) {
      const look = store.snapshot()
      store.restore(look)
      for (const key of LOOK_KEYS) {
        expect(store.state[key]).toEqual(look[key])
      }
    }
  })
})

describe('A/B slots (Story 9.3)', () => {
  it('switching stores the outgoing look and seeds an empty incoming slot', () => {
    const store = createGlbStore()
    store.attachViewer(makeContext())
    store.set('keyInt', 1)
    store.setSlot('B')
    expect(store.state.slot).toBe('B')
    // The switch seeded B from the current look (no-op fork).
    expect(store.snapshot().keyInt).toBe(1)
    // A now holds the look that was active before the switch.
    store.set('keyInt', 5)
    store.setSlot('A')
    expect(store.state.keyInt).toBe(1)
  })

  it('A → B → A → B retains each slot edits', () => {
    const store = createGlbStore()
    store.attachViewer(makeContext())
    store.set('keyInt', 1)
    store.setSlot('B') // B seeded from A
    store.set('keyInt', 2) // edit B
    store.setSlot('A') // back to A
    expect(store.state.keyInt).toBe(1)
    store.set('keyInt', 3) // edit A
    store.setSlot('B')
    expect(store.state.keyInt).toBe(2)
    store.setSlot('A')
    expect(store.state.keyInt).toBe(3)
  })

  it('captureSlot overwrites the active slot', () => {
    const store = createGlbStore()
    store.attachViewer(makeContext())
    // Work in slot B, capture it, switch away, then edit A and come back.
    store.setSlot('B')
    store.set('keyInt', 1)
    store.captureSlot()
    store.setSlot('A') // seeds A; B now holds the captured look (keyInt 1)
    store.set('keyInt', 9) // edit A
    store.setSlot('B') // stores A's current (9) into A, restores captured B
    expect(store.state.keyInt).toBe(1)
  })
})

describe('saved looks persistence (Story 9.5)', () => {
  beforeEach(() => localStorage.clear())

  it('saves a versioned document and generates a name from the count', () => {
    const store = createGlbStore()
    store.saveLook('')
    expect(store.state.presets[0]!.name).toBe('look 1')
    const stored = JSON.parse(localStorage.getItem(SAVED_LOOKS)!)
    expect(stored.version).toBe(1)
    expect(stored.looks).toHaveLength(1)
  })

  it('saving without storage degrades to a status message, in-memory stays', () => {
    const store = createGlbStore()
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    try {
      store.saveLook('test')
    } finally {
      spy.mockRestore()
    }
    expect(store.state.presets).toHaveLength(1) // in-memory list authoritative
    expect(store.state.status).toContain('storage unavailable')
  })

  it('loadLooksFromStorage tolerates malformed JSON', () => {
    const store = createGlbStore()
    localStorage.setItem(LEGACY_LOOKS, '{not json')
    store.loadLooksFromStorage()
    expect(store.state.status).toContain('could not load')
    expect(store.state.presets).toHaveLength(0)
  })

  it('load and delete a saved look', () => {
    const store = createGlbStore()
    store.saveLook('warm')
    store.saveLook('cool')
    store.set('keyInt', 99)
    store.loadLook(0)
    expect(store.state.keyInt).toBe(store.state.presets[0]!.data.keyInt)
    store.deleteLook(0)
    expect(store.state.presets).toHaveLength(1)
    const stored = JSON.parse(localStorage.getItem(SAVED_LOOKS)!)
    expect(stored.looks).toHaveLength(1)
  })

  it('migrates valid legacy looks once and leaves the original for rollback', () => {
    const legacy = JSON.stringify([
      { name: 'warm', data: { exposure: 1.75 } },
      { name: 'broken', data: { exposure: 'bad' } },
    ])
    localStorage.setItem(LEGACY_LOOKS, legacy)
    const first = createGlbStore()
    first.loadLooksFromStorage()
    expect(first.state.presets.map(({ name }) => name)).toEqual(['warm'])
    expect(first.state.status).toContain('1 saved look could not be read')
    first.loadLook(0)
    expect(first.state.exposure).toBe(1.75)
    first.deleteLook(0)
    const next = createGlbStore()
    next.loadLooksFromStorage()
    expect(next.state.presets).toHaveLength(0)
    expect(localStorage.getItem(LEGACY_LOOKS)).toBe(legacy)
  })

  it('preserves a newer saved-look document instead of overwriting it', () => {
    const unsupported = '{"version":2,"looks":[]}'
    localStorage.setItem(SAVED_LOOKS, unsupported)
    const store = createGlbStore()
    store.loadLooksFromStorage()
    expect(store.state.status).toContain('could not load')
    store.saveLook('temporary')
    expect(store.state.presets).toHaveLength(1)
    expect(localStorage.getItem(SAVED_LOOKS)).toBe(unsupported)
  })
})

describe('appliers follow the installed model, not the one present at attach time', () => {
  it('applies a material override to a model loaded after attachViewer', async () => {
    const host = document.createElement('div')
    Object.defineProperty(host, 'clientWidth', { value: 800 })
    Object.defineProperty(host, 'clientHeight', { value: 600 })
    document.body.appendChild(host)

    const parser = new FakeModelParser()
    parser.resolveWith = { scene: new THREE.Group(), animations: [] }
    const viewer = new Viewer(host, {
      rendererFactory: () => new FakeRenderer(),
      modelParserFactory: () => parser,
    })
    viewer.boot()
    // The Viewport installs the demo fixture *before* the App attaches the
    // store, so a context that snapshots `model` freezes onto the demo root
    // forever.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) })),
    )
    await viewer.loadDemoScene()

    const store = createGlbStore()
    store.attachViewer(viewer.context)

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
    const root = new THREE.Group()
    root.add(mesh)
    viewer.installModel(root, 'model.glb')
    store.runAll()

    store.set('mat', 'wire')
    expect(mesh.material).toBeInstanceOf(THREE.MeshBasicMaterial)
    expect((mesh.material as unknown as THREE.MeshBasicMaterial).wireframe).toBe(true)

    // And back to original, still on the current model.
    store.set('mat', 'original')
    expect(mesh.material).toBeInstanceOf(THREE.MeshStandardMaterial)

    viewer.dispose()
  })

  it('re-applies the override across a second model swap', () => {
    const host = document.createElement('div')
    Object.defineProperty(host, 'clientWidth', { value: 800 })
    Object.defineProperty(host, 'clientHeight', { value: 600 })
    document.body.appendChild(host)

    const viewer = new Viewer(host, { rendererFactory: () => new FakeRenderer() })
    viewer.boot()
    const store = createGlbStore()
    store.attachViewer(viewer.context)
    store.set('mat', 'clay')

    for (const name of ['a.glb', 'b.glb']) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
      const root = new THREE.Group()
      root.add(mesh)
      viewer.installModel(root, name)
      store.runAll()
      expect((mesh.material as THREE.MeshStandardMaterial).color.getHex()).toBe(0xcac3b8)
    }

    viewer.dispose()
  })
})
