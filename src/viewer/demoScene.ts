import * as THREE from 'three'

/**
 * Procedural fallback scene, installed only when the packaged `wingzero.glb`
 * demo fixture cannot be fetched, so an empty viewport never reads as a broken
 * tool. Four objects chosen to read lighting: a metal torus knot, a glossy
 * dielectric sphere, a matte cube, and a shadow-receiving plinth.
 */
export function buildDemoScene(): THREE.Group {
  const root = new THREE.Group()
  root.name = 'demo-scene'

  // Plinth: low cylinder, matte, shadow-receiving base.
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.5, 0.3, 48),
    new THREE.MeshStandardMaterial({ color: 0x3a414b, roughness: 0.9, metalness: 0.1 }),
  )
  plinth.position.y = -1.2
  plinth.castShadow = true
  plinth.receiveShadow = true
  root.add(plinth)

  // Metal torus knot.
  const knot = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.7, 0.22, 160, 24),
    new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.25, metalness: 1 }),
  )
  knot.position.y = 0.2
  knot.castShadow = true
  knot.receiveShadow = true
  root.add(knot)

  // Glossy dielectric sphere.
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.6, 48, 32),
    new THREE.MeshStandardMaterial({ color: 0xc9382e, roughness: 0.08, metalness: 0 }),
  )
  sphere.position.set(-1.7, 0.1, 0.2)
  sphere.castShadow = true
  sphere.receiveShadow = true
  root.add(sphere)

  // Matte cube.
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.9, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x6f7880, roughness: 1, metalness: 0 }),
  )
  cube.position.set(1.6, 0.1, -0.3)
  cube.castShadow = true
  cube.receiveShadow = true
  root.add(cube)

  return root
}
