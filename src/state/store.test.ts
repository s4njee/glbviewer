import { beforeEach, describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { createGlbStore } from './store'
import { LOOK_KEYS } from './look'
import { CameraPair } from '../viewer/cameras'
import { FakeRenderer } from '../test/FakeRenderer'
import { buildLightRig } from '../viewer/lights'
import { buildGround } from '../viewer/ground'
import type { ViewerSceneContext } from '../viewer/context'

function makeContext(): ViewerSceneContext {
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
    model: null,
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
    ;(ctx as { model: THREE.Object3D | null }).model = root
    store.set('mat', 'clay')
    expect(mesh.material).toBeInstanceOf(THREE.MeshStandardMaterial)
    expect((mesh.material as THREE.MeshStandardMaterial).color.getHex()).toBe(0xcac3b8)
  })
})
