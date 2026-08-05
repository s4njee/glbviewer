export interface HudSource {
  drawCalls: number
}

const WRITE_INTERVAL = 0.4

/**
 * Writes live HUD values (fps, draw calls) directly to DOM nodes selected by
 * `[data-hud="…"]`, bypassing Solid reactivity (plan decision D8). Node
 * references are cached once; writes are gated to ~2.5 Hz. `fps` is a smoothed
 * average over the accumulator window, not an instantaneous reciprocal.
 */
export class HudWriter {
  private readonly nodes = new Map<string, HTMLElement>()
  private accumulator = 0
  private frameCount = 0
  private windowFps = 60
  private flushes = 0

  constructor(
    root: ParentNode,
    private readonly getSource: () => HudSource,
  ) {
    root.querySelectorAll<HTMLElement>('[data-hud]').forEach((node) => {
      const key = node.dataset.hud
      if (key) this.nodes.set(key, node)
    })
  }

  /** Number of accumulator windows flushed (≈2.5 Hz) — used by the gating test. */
  get writeCount(): number {
    return this.flushes
  }

  tick(dt: number): void {
    this.accumulator += dt
    this.frameCount += 1
    if (this.accumulator < WRITE_INTERVAL) return
    // fps averaged over the window (frameCount / accumulated seconds), then
    // smoothed against the previous window so the readout does not jitter.
    const raw = this.frameCount / this.accumulator
    this.windowFps = this.windowFps * 0.5 + raw * 0.5
    this.write('fps', this.windowFps.toFixed(0))
    this.write('drawCalls', String(this.getSource().drawCalls))
    this.accumulator = 0
    this.frameCount = 0
    this.flushes += 1
  }

  private write(key: string, value: string): void {
    const node = this.nodes.get(key)
    if (node) node.textContent = value
  }

  dispose(): void {
    this.nodes.clear()
  }
}
