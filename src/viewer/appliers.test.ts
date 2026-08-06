import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { applyEnv, applyLights, applyShadow, applyRender, applyMat, applyCam } from './appliers'
import { buildLightRig } from './lights'
import { buildGround } from './ground'
import { CameraPair } from './cameras'
import { FakeRenderer } from '../test/FakeRenderer'
import type { ViewerSceneContext } from './context'
import type { State } from '../state/types'
import { defaultState } from '../state/defaults'

function makeContext(model: THREE.Object3D | null = null): ViewerSceneContext {
  const renderer = new FakeRenderer()
  const cameras = new CameraPair()
  const controls = new OrbitControls(new THREE.PerspectiveCamera(), renderer.domElement)
  cameras.attachControls(controls)
  const ctx: ViewerSceneContext = {
    scene: new THREE.Scene(),
    renderer,
    cameras,
    controls,
    host: document.createElement('div'),
    lights: buildLightRig(),
    ground: buildGround(),
    model: () => model,
    radius: () => 1,
    matcap: () => null,
    environment: () => null,
  }
  ctx.scene.add(
    ctx.lights.key,
    ctx.lights.fill,
    ctx.lights.rim,
    ctx.lights.ambient,
    ctx.lights.helpers,
  )
  ctx.scene.add(ctx.ground.grid, ctx.ground.catcher, ctx.ground.contact, ctx.ground.boxHelper)
  if (model) ctx.scene.add(model)
  return ctx
}

/** Serialises the scene surface the appliers touch for equality comparison. */
function serialise(ctx: ViewerSceneContext): unknown {
  const { scene, renderer, lights, ground, controls, cameras } = ctx
  const model = ctx.model()
  const mesh = model ? (model.children[0] as THREE.Mesh | undefined) : undefined
  const mat = mesh?.material
  return {
    bg: scene.background ? (scene.background as THREE.Color).getHexString() : null,
    bgCol: scene.background ? String(scene.background) : null,
    keyVisible: lights.key.visible,
    keyInt: lights.key.intensity,
    keyPos: lights.key.position.toArray(),
    fillInt: lights.fill.intensity,
    fillVisible: lights.fill.visible,
    rimInt: lights.rim.intensity,
    ambInt: lights.ambient.intensity,
    helpers: lights.helpers.visible,
    shadowEnabled: renderer.shadowMap.enabled,
    shadowType: renderer.shadowMap.type,
    shadowRadius: lights.key.shadow.radius,
    shadowBias: lights.key.shadow.bias,
    catcherVisible: ground.catcher.visible,
    contactVisible: ground.contact.visible,
    gridVisible: ground.grid.visible,
    toneMapping: renderer.toneMapping,
    exposure: renderer.toneMappingExposure,
    ortho: cameras.mode,
    autoRotate: controls.autoRotate,
    fov: cameras.perspective.fov,
    material: mat ? (Array.isArray(mat) ? (mat[0]?.type ?? null) : mat.type) : null,
    metalness:
      mat instanceof THREE.MeshStandardMaterial
        ? mat.metalness
        : Array.isArray(mat)
          ? ((mat[0] as THREE.MeshStandardMaterial | undefined)?.metalness ?? null)
          : null,
  }
}

function seededState(): State {
  return {
    ...defaultState(),
    keyInt: 2.5,
    keyAz: 120,
    keyEl: 20,
    shOpacity: 0.5,
    envRot: 90,
    bg: 'color',
    exposure: 1.4,
    fov: 45,
  }
}

describe('appliers are idempotent', () => {
  const cases: Array<[string, (s: State, ctx: ViewerSceneContext) => void]> = [
    ['applyEnv', applyEnv],
    ['applyLights', applyLights],
    ['applyShadow', applyShadow],
    ['applyRender', applyRender],
    ['applyMat', applyMat],
    ['applyCam', applyCam],
  ]

  it.each(cases)('%s: applying twice equals applying once', (_name, applier) => {
    const state = seededState()
    const ctx = makeContext()
    applier(state, ctx)
    const once = serialise(ctx)
    applier(state, ctx)
    const twice = serialise(ctx)
    expect(twice).toEqual(once)
  })
})

describe('applyShadow quality tiers', () => {
  it('maps hard/soft/ultra to map size and shadow-map type', () => {
    const ctx = makeContext()
    const table: Array<[string, number, number]> = [
      ['hard', 1024, THREE.BasicShadowMap],
      ['soft', 2048, THREE.PCFSoftShadowMap],
      ['ultra', 4096, THREE.PCFSoftShadowMap],
    ]
    for (const [tier, size, type] of table) {
      const state = { ...defaultState(), shQuality: tier as never }
      applyShadow(state, ctx)
      expect(ctx.lights.key.shadow.mapSize.x).toBe(size)
      expect(ctx.renderer.shadowMap.type).toBe(type)
    }
  })

  it('disposes the shadow map only when the tier actually changed', () => {
    const ctx = makeContext()
    const key = ctx.lights.key
    // Seed a fake existing map so we can observe disposal.
    const fakeMap = { dispose: vi.fn() } as unknown as THREE.WebGLRenderTarget
    key.shadow.map = fakeMap

    applyShadow({ ...defaultState(), shQuality: 'hard' }, ctx)
    expect(fakeMap.dispose).toHaveBeenCalledTimes(1)

    // Same tier again: no disposal.
    key.shadow.map = fakeMap
    applyShadow({ ...defaultState(), shQuality: 'hard' }, ctx)
    expect(fakeMap.dispose).toHaveBeenCalledTimes(1)
  })

  it('sets radius and bias on the key shadow', () => {
    const ctx = makeContext()
    applyShadow({ ...defaultState(), shRadius: 6, shBias: -0.002 }, ctx)
    expect(ctx.lights.key.shadow.radius).toBe(6)
    expect(ctx.lights.key.shadow.bias).toBe(-0.002)
  })

  it('shOpacity 0 leaves no visible catcher artefact', () => {
    const ctx = makeContext()
    applyShadow({ ...defaultState(), shadow: true, shOpacity: 0 }, ctx)
    expect(ctx.ground.catcher.visible).toBe(false)
    expect((ctx.ground.catcher.material as THREE.ShadowMaterial).opacity).toBe(0)
  })

  it('drives grid, contact, and box helper visibility', () => {
    const ctx = makeContext()
    applyShadow({ ...defaultState(), grid: false, contact: false, box: true }, ctx)
    expect(ctx.ground.grid.visible).toBe(false)
    expect(ctx.ground.contact.visible).toBe(false)
    expect(ctx.ground.boxHelper.visible).toBe(false) // no model in ctx
  })
})

describe('applyRender tone mapping', () => {
  it('maps tone names to the three.js constants', () => {
    const ctx = makeContext()
    const table: Array<[string, number]> = [
      ['AgX', THREE.AgXToneMapping],
      ['ACESFilmic', THREE.ACESFilmicToneMapping],
      ['Neutral', THREE.NeutralToneMapping],
      ['Reinhard', THREE.ReinhardToneMapping],
      ['Cineon', THREE.CineonToneMapping],
      ['Linear', THREE.LinearToneMapping],
      ['None', THREE.NoToneMapping],
    ]
    for (const [tone, constant] of table) {
      applyRender({ ...defaultState(), tone: tone as never }, ctx)
      expect(ctx.renderer.toneMapping).toBe(constant)
    }
  })
  it('flags material.needsUpdate on a curve change but not on exposure-only', () => {
    const ctx = makeContext()
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial())
    ctx.scene.add(mesh)
    // `needsUpdate` is a setter that bumps Material#version (three 0.184).

    applyRender({ ...defaultState(), tone: 'AgX' }, ctx)
    const versionAfterCurve = mesh.material.version

    // Exposure-only change: no needsUpdate, version unchanged.
    applyRender({ ...defaultState(), tone: 'AgX', exposure: 2 }, ctx)
    expect(mesh.material.version).toBe(versionAfterCurve)

    // Curve change: needsUpdate flagged, version bumped.
    applyRender({ ...defaultState(), tone: 'Neutral' }, ctx)
    expect(mesh.material.version).toBeGreaterThan(versionAfterCurve)
  })
})

describe('applyEnv background modes', () => {
  it('routes env resolution through the context environment resolver', () => {
    const ctx = makeContext()
    const resolve = vi.fn(() => new THREE.Texture())
    ;(ctx as { environment: unknown }).environment = resolve as never
    const state = defaultState()
    applyEnv(state, ctx)
    expect(resolve).toHaveBeenCalledWith('studio')
  })

  it('sets intensity, rotation, and blur on the scene', () => {
    const ctx = makeContext()
    const state = { ...defaultState(), envInt: 2.5, envRot: 90, bgBlur: 0.7 }
    applyEnv(state, ctx)
    expect(ctx.scene.environmentIntensity).toBe(2.5)
    expect(ctx.scene.environmentRotation.y).toBeCloseTo(Math.PI / 2, 9)
    expect(ctx.scene.backgroundRotation.y).toBeCloseTo(Math.PI / 2, 9)
    expect(ctx.scene.backgroundBlurriness).toBe(0.7)
  })

  it('color mode sets a solid background and clears the host gradient', () => {
    const ctx = makeContext()
    const state = { ...defaultState(), bg: 'color' as const, bgCol: '#123456' }
    applyEnv(state, ctx)
    expect(ctx.scene.background).toBeInstanceOf(THREE.Color)
    expect((ctx.scene.background as THREE.Color).getHexString()).toBe('123456')
    expect(ctx.host.style.background).toBe('transparent')
  })

  it('studio cyc mode nulls the background and paints the host gradient', () => {
    const ctx = makeContext()
    const state = { ...defaultState(), bg: 'grad' as const }
    applyEnv(state, ctx)
    expect(ctx.scene.background).toBeNull()
    expect(ctx.host.style.background).toContain('radial-gradient')
  })

  it('env mode uses the environment map as background', () => {
    const ctx = makeContext()
    const tex = new THREE.Texture()
    ;(ctx as { environment: unknown }).environment = (() => tex) as never
    const state = { ...defaultState(), bg: 'env' as const }
    applyEnv(state, ctx)
    expect(ctx.scene.background).toBe(tex)
  })

  it('leaving studio cyc clears the gradient (no residue)', () => {
    const ctx = makeContext()
    applyEnv({ ...defaultState(), bg: 'grad' as const }, ctx)
    expect(ctx.host.style.background).toContain('radial-gradient')
    applyEnv({ ...defaultState(), bg: 'color' as const, bgCol: '#ffffff' }, ctx)
    expect(ctx.host.style.background).toBe('transparent')
  })
})

describe('applyMat with a model', () => {
  it('applies overrides idempotently across all modes', () => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.5, roughness: 0.4 }),
    )
    const root = new THREE.Group()
    root.add(mesh)
    const ctx = makeContext(root)

    const state = defaultState()
    for (const mode of ['original', 'clay', 'wire', 'matcap', 'normal', 'unlit'] as const) {
      state.mat = mode
      state.metal = mode === 'original' ? 0.3 : 0
      state.rough = mode === 'original' ? -0.2 : 0
      applyMat(state, ctx)
      const once = serialise(ctx)
      applyMat(state, ctx)
      expect(serialise(ctx)).toEqual(once)
    }
  })
})

describe('applyMat caching and restore', () => {
  function meshWith(init: () => THREE.Material): { mesh: THREE.Mesh; ctx: ViewerSceneContext } {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), init())
    const root = new THREE.Group()
    root.add(mesh)
    return { mesh, ctx: makeContext(root) }
  }

  it('caches the authored material as _orig and restores it exactly', () => {
    const { mesh, ctx } = meshWith(
      () => new THREE.MeshStandardMaterial({ color: 0x335577, metalness: 0.6, roughness: 0.2 }),
    )
    const state = defaultState()
    applyMat({ ...state, mat: 'clay' }, ctx)
    expect((mesh.material as THREE.MeshStandardMaterial).color.getHex()).toBe(0xcac3b8)
    applyMat({ ...state, mat: 'original' }, ctx)
    expect(mesh.material).toBe(mesh.userData._orig)
    expect((mesh.material as THREE.MeshStandardMaterial).color.getHex()).toBe(0x335577)
  })

  it('caches each override per mesh per mode (no allocation on repeat)', () => {
    const { mesh, ctx } = meshWith(() => new THREE.MeshStandardMaterial())
    const state = defaultState()
    applyMat({ ...state, mat: 'clay' }, ctx)
    const clayCache = mesh.userData._ov.clay
    expect(clayCache).toBeDefined()
    applyMat({ ...state, mat: 'wire' }, ctx)
    applyMat({ ...state, mat: 'clay' }, ctx)
    expect(mesh.userData._ov.clay).toBe(clayCache)
    expect(mesh.material).toBe(clayCache)
  })

  it('handles a mesh whose material is an array, caching each slot', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), [
      new THREE.MeshStandardMaterial({ color: 0x111111 }),
      new THREE.MeshStandardMaterial({ color: 0x222222 }),
    ])
    const root = new THREE.Group()
    root.add(mesh)
    const ctx = makeContext(root)
    const state = defaultState()
    applyMat({ ...state, mat: 'clay' }, ctx)
    expect(Array.isArray(mesh.userData._orig)).toBe(true)
    applyMat({ ...state, mat: 'original' }, ctx)
    expect(mesh.material).toBe(mesh.userData._orig)
  })

  it('offsets apply on cached baselines and are never cumulative', () => {
    const { mesh, ctx } = meshWith(
      () => new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.4 }),
    )
    const state = defaultState()
    // Drag offset through 100 intermediate values.
    let value = 0
    for (let i = 0; i < 100; i += 1) {
      value = (i / 99) * 0.6 // 0 → 0.6
      applyMat({ ...state, mat: 'original', metal: value }, ctx)
    }
    applyMat({ ...state, mat: 'original', metal: 0 }, ctx)
    // Back at offset 0, metalness returns bit-for-bit to the cached baseline —
    // which is held on the material, so shared materials do not compound.
    const material = mesh.material as THREE.MeshStandardMaterial
    expect(material.metalness).toBe(material.userData._m0 as number)
    expect(material.userData._m0).toBe(0.5)
  })

  it('skips materials without metalness/roughness without error', () => {
    const { mesh, ctx } = meshWith(() => new THREE.MeshBasicMaterial({ color: 0xffffff }))
    const state = defaultState()
    expect(() => applyMat({ ...state, mat: 'original', metal: 0.5 }, ctx)).not.toThrow()
    expect(mesh.material).toBeInstanceOf(THREE.MeshBasicMaterial)
  })

  it('builds the documented mode materials', () => {
    const { mesh, ctx } = meshWith(() => new THREE.MeshStandardMaterial({ color: 0xff8800 }))
    const state = defaultState()
    applyMat({ ...state, mat: 'clay' }, ctx)
    const clay = mesh.material as THREE.MeshStandardMaterial
    expect(clay.roughness).toBe(0.85)
    expect(clay.metalness).toBe(0)

    applyMat({ ...state, mat: 'wire' }, ctx)
    const wire = mesh.material as THREE.MeshBasicMaterial
    expect(wire.wireframe).toBe(true)
    expect(wire.color.getHex()).toBe(0x6ea8fe)

    applyMat({ ...state, mat: 'normal' }, ctx)
    expect(mesh.material).toBeInstanceOf(THREE.MeshNormalMaterial)

    applyMat({ ...state, mat: 'unlit' }, ctx)
    const unlit = mesh.material as THREE.MeshBasicMaterial
    expect((unlit.color as THREE.Color).getHex()).toBe(0xff8800)
  })
})

describe('metalness / roughness offsets are per-material (Story 7.5)', () => {
  it('does not compound the offset across meshes sharing one material', () => {
    // glTF routinely reuses one material across many meshes.
    const shared = new THREE.MeshStandardMaterial({ metalness: 0.2, roughness: 0.5 })
    const root = new THREE.Group()
    for (let i = 0; i < 5; i++) root.add(new THREE.Mesh(new THREE.BoxGeometry(), shared))

    const state = { ...defaultState(), mat: 'original' as const, metal: 0.1, rough: 0.1 }
    applyMat(state, makeContext(root))

    expect(shared.metalness).toBeCloseTo(0.3, 5)
    expect(shared.roughness).toBeCloseTo(0.6, 5)
  })

  it('stays idempotent when applied repeatedly', () => {
    const mat = new THREE.MeshStandardMaterial({ metalness: 0.2, roughness: 0.5 })
    const root = new THREE.Group()
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), mat))
    const ctx = makeContext(root)
    const state = { ...defaultState(), mat: 'original' as const, metal: 0.3, rough: -0.2 }

    applyMat(state, ctx)
    applyMat(state, ctx)
    applyMat(state, ctx)

    expect(mat.metalness).toBeCloseTo(0.5, 5)
    expect(mat.roughness).toBeCloseTo(0.3, 5)
  })

  it('offsets each material of a multi-material mesh from its own authored value', () => {
    const a = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.1 })
    const b = new THREE.MeshStandardMaterial({ metalness: 0.8, roughness: 0.9 })
    const root = new THREE.Group()
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), [a, b]))

    applyMat(
      { ...defaultState(), mat: 'original' as const, metal: 0.1, rough: 0 },
      makeContext(root),
    )

    expect(a.metalness).toBeCloseTo(0.1, 5)
    expect(b.metalness).toBeCloseTo(0.9, 5)
  })

  it('tracks the slider back down rather than drifting', () => {
    const mat = new THREE.MeshStandardMaterial({ metalness: 0.4, roughness: 0.4 })
    const root = new THREE.Group()
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), mat))
    const ctx = makeContext(root)
    const base = { ...defaultState(), mat: 'original' as const, rough: 0 }

    applyMat({ ...base, metal: 0.5 }, ctx)
    expect(mat.metalness).toBeCloseTo(0.9, 5)
    applyMat({ ...base, metal: 0 }, ctx)
    expect(mat.metalness).toBeCloseTo(0.4, 5)
    applyMat({ ...base, metal: -0.3 }, ctx)
    expect(mat.metalness).toBeCloseTo(0.1, 5)
  })
})

describe('environment rotation reaches the materials (Story 3.9)', () => {
  it('mutates the rotation Eulers instead of replacing them', () => {
    // three.js caches a reference to `scene.environmentRotation` on each
    // material when its program is built. Assigning a new Euler orphans that
    // reference and the lighting stops rotating — only the background moves.
    const ctx = makeContext()
    const state = defaultState()

    const env = ctx.scene.environmentRotation
    const bg = ctx.scene.backgroundRotation

    applyEnv({ ...state, envRot: 90 }, ctx)
    expect(ctx.scene.environmentRotation).toBe(env)
    expect(ctx.scene.backgroundRotation).toBe(bg)
    expect(env.y).toBeCloseTo(Math.PI / 2, 6)

    applyEnv({ ...state, envRot: 270 }, ctx)
    expect(ctx.scene.environmentRotation).toBe(env)
    expect(env.y).toBeCloseTo((3 * Math.PI) / 2, 6)

    applyEnv({ ...state, envRot: 0 }, ctx)
    expect(env.y).toBe(0)
    expect(bg.y).toBe(0)
  })
})
