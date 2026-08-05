import * as THREE from 'three'

/**
 * Creates the single long-lived `WebGLRenderer` (plan decision D6).
 * `preserveDrawingBuffer: true` is required for PNG export (Story 9.7);
 * `alpha: true` lets the viewport background token show through the canvas.
 */
export function createRenderer(): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = true
  return renderer
}
