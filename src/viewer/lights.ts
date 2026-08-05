import * as THREE from 'three'

export interface LightRig {
  key: THREE.DirectionalLight
  fill: THREE.DirectionalLight
  rim: THREE.DirectionalLight
  ambient: THREE.AmbientLight
  helpers: THREE.Group
}

/** Range bounds per control (Story 3.1). */
export const LIGHT_RANGES = {
  keyFillIntensity: [0, 12] as const,
  rimIntensity: [0, 16] as const,
  ambientIntensity: [0, 3] as const,
  azimuth: [0, 360] as const,
  elevation: [-20, 89] as const,
} as const

const DISTANCE_MULTIPLIER = 4

/**
 * Spherical placement of a directional light in units of `r` (plan §7). The
 * formula is pure so it can be table-tested without a scene.
 */
export function placeLight(light: THREE.DirectionalLight, az: number, el: number, r: number): void {
  const a = (az * Math.PI) / 180
  const e = (el * Math.PI) / 180
  const d = r * DISTANCE_MULTIPLIER
  light.position.set(d * Math.cos(e) * Math.sin(a), d * Math.sin(e), d * Math.cos(e) * Math.cos(a))
  light.target.position.set(0, r * 0.45, 0)
  light.target.updateMatrixWorld()
}

/**
 * Constructs the three-light rig plus ambient, built once for the page
 * lifetime (Story 3.1). Only the key light casts shadows. Helper wireframe
 * spheres live in a hidden group toggled by `state.helpers`, each bound to its
 * light via `userData.light`.
 */
export function buildLightRig(): LightRig {
  const makeDirectional = (color: number): THREE.DirectionalLight => {
    const light = new THREE.DirectionalLight(color, 1)
    light.castShadow = false
    return light
  }

  const key = makeDirectional(0xffffff)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.radius = 4

  const fill = makeDirectional(0xcfe0ff)
  const rim = makeDirectional(0xffffff)
  const ambient = new THREE.AmbientLight(0xffffff, 0.25)

  const helpers = new THREE.Group()
  helpers.visible = false
  const specs: Array<{ color: number; light: THREE.DirectionalLight }> = [
    { color: 0xffd27a, light: key },
    { color: 0x8fb6ff, light: fill },
    { color: 0xffffff, light: rim },
  ]
  for (const spec of specs) {
    const sphere = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 12),
      new THREE.MeshBasicMaterial({ color: spec.color, wireframe: true }),
    )
    sphere.userData.light = spec.light
    helpers.add(sphere)
  }

  return { key, fill, rim, ambient, helpers }
}
