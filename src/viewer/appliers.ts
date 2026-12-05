import * as THREE from 'three'
import { STUDIO_CYC_CSS } from '../export/presentation'
import { LIGHT_RANGES, placeLight } from './lights'
import type { State } from '../state/types'
import type { ViewerSceneContext } from './context'

/**
 * The six idempotent appliers (plan decision D7). Every scene mutation in the
 * app must flow through one of these; nothing else may assign to a three.js
 * object outside the construction/install code. Applying the same state twice
 * produces a scene identical to applying it once.
 */

const TONE_MAP = {
  None: THREE.NoToneMapping,
  Linear: THREE.LinearToneMapping,
  Reinhard: THREE.ReinhardToneMapping,
  Cineon: THREE.CineonToneMapping,
  ACESFilmic: THREE.ACESFilmicToneMapping,
  AgX: THREE.AgXToneMapping,
  Neutral: THREE.NeutralToneMapping,
} as const

function clamp(v: number, [min, max]: readonly [number, number]): number {
  return Math.max(min, Math.min(max, v))
}

/** Owns environment, intensity, rotation, blur, and the background mode. */
export function applyEnv(state: State, ctx: ViewerSceneContext): void {
  const { scene, host } = ctx
  scene.environment = ctx.projectEnvironment?.() ?? ctx.environment(state.env)
  scene.environmentIntensity = state.envInt
  // Mutated, never replaced: three.js caches a *reference* to this Euler on
  // each material when its program is built (`materialProperties.envMapRotation`),
  // so assigning a new Euler leaves every material pointing at the old one and
  // the environment lighting never rotates — only the background, which is read
  // fresh each frame. Mutating in place also stops allocating per slider tick.
  const yaw = (state.envRot * Math.PI) / 180
  scene.environmentRotation.set(0, yaw, 0)
  scene.backgroundRotation.set(0, yaw, 0)
  scene.backgroundBlurriness = state.bgBlur
  scene.backgroundIntensity = Math.max(0.15, state.envInt)

  // Background mode (Story 3.8).
  if (state.bg === 'env' && scene.environment) {
    scene.background = scene.environment
    host.style.background = 'transparent'
  } else if (state.bg === 'color') {
    scene.background = new THREE.Color(state.bgCol)
    host.style.background = 'transparent'
  } else {
    scene.background = null
    // Studio cyc: CSS radial gradient behind the transparent canvas.
    host.style.background = STUDIO_CYC_CSS
  }
}

/** Owns the whole light rig: visibility, intensity, color, and az/el placement. */
export function applyLights(state: State, ctx: ViewerSceneContext): void {
  const r = ctx.radius()
  const { key, fill, rim, ambient, helpers } = ctx.lights

  const [kiMin, kiMax] = LIGHT_RANGES.keyFillIntensity
  const [riMin, riMax] = LIGHT_RANGES.rimIntensity
  const [aiMin, aiMax] = LIGHT_RANGES.ambientIntensity
  const [azMin, azMax] = LIGHT_RANGES.azimuth
  const [elMin, elMax] = LIGHT_RANGES.elevation

  const keyAz = clamp(state.keyAz, [azMin, azMax])
  const keyEl = clamp(state.keyEl, [elMin, elMax])
  const fillAz = clamp(state.fillAz, [azMin, azMax])
  const fillEl = clamp(state.fillEl, [elMin, elMax])
  const rimAz = clamp(state.rimAz, [azMin, azMax])
  const rimEl = clamp(state.rimEl, [elMin, elMax])

  key.visible = state.keyOn
  key.intensity = clamp(state.keyInt, [kiMin, kiMax])
  key.color.set(state.keyCol)
  placeLight(key, keyAz, keyEl, r)

  fill.visible = state.fillOn
  fill.intensity = clamp(state.fillInt, [kiMin, kiMax])
  fill.color.set(state.fillCol)
  placeLight(fill, fillAz, fillEl, r)

  rim.visible = state.rimOn
  rim.intensity = clamp(state.rimInt, [riMin, riMax])
  rim.color.set(state.rimCol)
  placeLight(rim, rimAz, rimEl, r)

  ambient.intensity = clamp(state.ambInt, [aiMin, aiMax])

  helpers.visible = state.helpers
  helpers.children.forEach((mesh) => {
    const light = mesh.userData.light as THREE.DirectionalLight | undefined
    if (!light) return
    mesh.position.copy(light.position)
    mesh.scale.setScalar(r * 0.09)
    mesh.visible = light.visible
  })

  // Shadow camera refit (Story 4.5).
  const sc = key.shadow.camera
  const d = r * 2.4
  sc.left = -d
  sc.right = d
  sc.top = d
  sc.bottom = -d
  sc.near = 0.01
  sc.far = r * 14
  sc.updateProjectionMatrix()
}

/** Owns shadow quality, opacity, radius, bias, contact, grid, and the bbox helper. */
export function applyShadow(state: State, ctx: ViewerSceneContext): void {
  const { renderer, lights, ground } = ctx
  renderer.shadowMap.enabled = state.shadow
  const shadowType = state.shQuality === 'hard' ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap
  const size = state.shQuality === 'ultra' ? 4096 : state.shQuality === 'soft' ? 2048 : 1024
  const key = lights.key
  if (key.shadow.mapSize.x !== size) {
    key.shadow.mapSize.set(size, size)
    if (key.shadow.map) {
      key.shadow.map.dispose()
      key.shadow.map = null
    }
  }
  key.castShadow = state.shadow
  key.shadow.radius = state.shRadius
  key.shadow.bias = state.shBias

  ground.catcher.visible = state.shadow
  const catcherMat = ground.catcher.material as THREE.ShadowMaterial
  // Opacity 0 must leave no visible artefact; hide the catcher entirely too.
  catcherMat.opacity = state.shOpacity
  if (state.shOpacity === 0) ground.catcher.visible = false
  ground.contact.visible = state.contact
  ground.grid.visible = state.grid
  ground.boxHelper.visible = state.box && ctx.model() !== null

  renderer.shadowMap.needsUpdate = true
  // Materials only need recompiling when the shadow-map type actually changed.
  if (renderer.shadowMap.type !== shadowType) {
    renderer.shadowMap.type = shadowType
    ctx.scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh && mesh.material) {
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          m.needsUpdate = true
        }
      }
    })
  }
}

/** Owns tone mapping and exposure. */
export function applyRender(state: State, ctx: ViewerSceneContext): void {
  const { renderer, scene } = ctx
  const tone = TONE_MAP[state.tone] ?? THREE.AgXToneMapping
  const curveChanged = renderer.toneMapping !== tone
  renderer.toneMapping = tone
  renderer.toneMappingExposure = state.exposure
  // Exposure is a uniform; only a curve change needs material recompilation.
  if (curveChanged) {
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (mesh.isMesh && mesh.material) {
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
          m.needsUpdate = true
        }
      }
    })
  }
}

/** Owns the material override modes with per-mesh caching (Story 7.1–7.3). */
export function applyMat(state: State, ctx: ViewerSceneContext): void {
  const model = ctx.model()
  if (!model) return
  model.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return

    // Cache the authored material(s) on first touch.
    let orig = mesh.userData._orig as THREE.Material | THREE.Material[] | undefined
    if (!orig) {
      orig = mesh.material
      mesh.userData._orig = orig
    }
    const list = Array.isArray(orig) ? orig : [orig]

    if (state.mat === 'original') {
      mesh.material = orig
      // The authored values are cached on the *material*, not the mesh. glTF
      // routinely shares one material across many meshes: a per-mesh cache
      // reads back an already-offset value on the second mesh and compounds
      // the offset once per mesh, and on a multi-material mesh it applies the
      // first material's base to all of them.
      list.forEach((m) => {
        const mstd = m as THREE.MeshStandardMaterial
        if (mstd.metalness != null) {
          const base =
            (mstd.userData._m0 as number | undefined) ?? (mstd.userData._m0 = mstd.metalness)
          mstd.metalness = clamp01(base + state.metal)
        }
        if (mstd.roughness != null) {
          const base =
            (mstd.userData._r0 as number | undefined) ?? (mstd.userData._r0 = mstd.roughness)
          mstd.roughness = clamp01(base + state.rough)
        }
      })
      return
    }

    // Cache each override material per mesh per mode (allocation-free on repeat).
    const cache = (mesh.userData._ov as Record<string, THREE.Material> | undefined) ?? {}
    mesh.userData._ov = cache
    if (!cache[state.mat]) {
      const base = list[0] as THREE.MeshStandardMaterial | undefined
      cache[state.mat] = buildOverride(state.mat, base, ctx)
    }
    mesh.material = cache[state.mat]!
  })
}

function buildOverride(
  mode: string,
  base: THREE.MeshStandardMaterial | undefined,
  ctx: ViewerSceneContext,
): THREE.Material {
  switch (mode) {
    case 'clay':
      return new THREE.MeshStandardMaterial({ color: 0xcac3b8, roughness: 0.85, metalness: 0 })
    case 'wire':
      return new THREE.MeshBasicMaterial({ color: 0x6ea8fe, wireframe: true })
    case 'matcap':
      return new THREE.MeshMatcapMaterial({ matcap: ctx.matcap() ?? undefined })
    case 'normal':
      return new THREE.MeshNormalMaterial()
    default:
      // unlit reuses the original color and map.
      return new THREE.MeshBasicMaterial({
        color: base?.color?.clone() ?? new THREE.Color(0xffffff),
        map: base?.map ?? null,
      })
  }
}

/** Owns projection selection, fov, and turntable settings. */
export function applyCam(state: State, ctx: ViewerSceneContext): void {
  const { cameras, controls } = ctx
  cameras.perspective.fov = state.fov
  cameras.perspective.updateProjectionMatrix()
  const want = state.ortho ? 'orthographic' : 'perspective'
  cameras.switchTo(want, ctx.radius())
  controls.autoRotate = state.turn
  controls.autoRotateSpeed = state.turnSpeed
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}
