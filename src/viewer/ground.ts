import * as THREE from 'three'

export interface GroundKit {
  grid: THREE.GridHelper
  catcher: THREE.Mesh
  contact: THREE.Mesh
  boxHelper: THREE.LineSegments
}

/**
 * Builds the ground kit: a floor grid, a shadow-catching plane, an independent
 * contact shadow plane, and the bounding-box helper (Stories 4.1–4.3, 6.3).
 * The contact texture is painted procedurally once and cached for the page
 * lifetime.
 */
export function buildGround(): GroundKit {
  const catcher = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShadowMaterial({ opacity: 0.35 }),
  )
  catcher.rotation.x = -Math.PI / 2
  catcher.receiveShadow = true

  const contactTexture = makeContactTexture()
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: contactTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  )
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.002

  const grid = new THREE.GridHelper(1, 24, 0x3a424c, 0x252b32)
  const gridMat = grid.material as THREE.Material
  gridMat.transparent = true
  gridMat.opacity = 0.75

  const boxHelper = new THREE.Box3Helper(new THREE.Box3(), 0x6ea8fe)
  boxHelper.visible = false

  return { grid, catcher, contact, boxHelper }
}

/**
 * Rescales the ground kit to a freshly installed model (Story 4.1–4.3):
 * the grid spans `r * 4.4`, the catcher spans `r * 6.6`, and the contact
 * shadow is keyed to the model's horizontal footprint `max(size.x, size.z) * 1.9`.
 * Runs on every model install; the kit is never reconstructed.
 */
export function fitGround(ground: GroundKit, r: number, size: THREE.Vector3): void {
  ground.grid.scale.setScalar(r * 4.4)
  ground.catcher.scale.set(r * 6.6, r * 6.6, 1)
  const footprint = Math.max(size.x, size.z)
  ground.contact.scale.set(footprint * 1.9, footprint * 1.9, 1)
}

function makeContactTexture(): THREE.Texture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const g = canvas.getContext('2d')
  if (g) {
    const rg = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    rg.addColorStop(0, 'rgba(0,0,0,.85)')
    rg.addColorStop(0.45, 'rgba(0,0,0,.35)')
    rg.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = rg
    g.fillRect(0, 0, size, size)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}
