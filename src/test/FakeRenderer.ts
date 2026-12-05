import type { ViewerRenderer } from '../viewer/types'

/**
 * A fake ViewerRenderer for tests that run without a GPU (plan decision D12).
 * Implements the minimal surface the viewer core touches, recording calls that
 * assertions inspect. `new THREE.WebGLRenderer()` throws in jsdom, so tests
 * inject this via `ViewerOptions.rendererFactory`.
 */
export class FakeRenderer implements ViewerRenderer {
  domElement: HTMLCanvasElement
  outputColorSpace = ''
  shadowMap = { enabled: false, type: 0, needsUpdate: false }
  info = { render: { calls: 0 } }
  toneMapping = 0
  toneMappingExposure = 1
  pixelRatio = 1
  width = 1
  height = 1
  frameCallback: ((time: number) => void) | null = null
  scissorTestEnabled = false
  viewports: Array<[number, number, number, number]> = []
  scissorRect: [number, number, number, number] | null = null
  disposed = false

  constructor() {
    this.domElement = document.createElement('canvas')
    this.domElement.width = 1
    this.domElement.height = 1
  }

  setPixelRatio(value: number): void {
    this.pixelRatio = value
  }

  getPixelRatio(): number {
    return this.pixelRatio
  }

  setSize(width: number, height: number): void {
    this.width = width
    this.height = height
    this.domElement.width = Math.floor(width * this.pixelRatio)
    this.domElement.height = Math.floor(height * this.pixelRatio)
  }

  setAnimationLoop(callback: ((time: number) => void) | null): void {
    this.frameCallback = callback
  }

  /** Drives a single frame in tests. */
  step(time: number): void {
    this.frameCallback?.(time)
  }

  render(): void {}

  setScissorTest(enabled: boolean): void {
    this.scissorTestEnabled = enabled
  }

  setViewport(x: number, y: number, width: number, height: number): void {
    this.viewports.push([x, y, width, height])
  }

  setScissor(x: number, y: number, width: number, height: number): void {
    this.scissorRect = [x, y, width, height]
  }

  clearDepth(): void {}

  dispose(): void {
    this.disposed = true
  }
}
