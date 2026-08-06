export interface HudSource {
  drawCalls: number
  tris: string
  verts: string
  meshes: string
  mats: string
  texs: string
  size: string
  fps: string
  dx: string
  dy: string
  dz: string
  diag: string
  atime: string
  scrub: string
}

const WRITE_INTERVAL = 0.4

/**
 * Writes HUD values directly to DOM nodes selected by `[data-hud="…"]`,
 * bypassing Solid reactivity (plan decision D8). Writes are gated to ~2.5 Hz.
 * `fps` is a smoothed average over the accumulator window, not an
 * instantaneous reciprocal. Static stats and the bounding-box readout are
 * carried on the source and re-emitted each window, so they update the moment
 * the source changes (e.g. after an install).
 *
 * Node references are cached, but resolved lazily and revalidated: the writer
 * is constructed inside `Viewer.boot()`, while the panels that own the target
 * nodes mount afterwards (they render only once `viewer()` is set), and the
 * animation dock mounts and unmounts as models with and without clips load.
 * Binding once in the constructor would leave every readout permanently
 * unwritten, and re-binding blindly would keep writing to a detached node.
 */
export class HudWriter {
  private readonly nodes = new Map<string, HTMLElement>()
  private accumulator = 0
  private frameCount = 0
  private windowFps = 60
  private flushes = 0

  constructor(
    private readonly root: ParentNode,
    private readonly getSource: () => HudSource,
  ) {}

  /** Number of accumulator windows flushed (≈2.5 Hz) — used by the gating test. */
  get writeCount(): number {
    return this.flushes
  }

  tick(dt: number): void {
    this.accumulator += dt
    this.frameCount += 1
    if (this.accumulator < WRITE_INTERVAL) return
    const source = this.getSource()
    // fps averaged over the window (frameCount / accumulated seconds), then
    // smoothed against the previous window so the readout does not jitter.
    const raw = this.frameCount / this.accumulator
    this.windowFps = this.windowFps * 0.5 + raw * 0.5
    this.write('fps', this.windowFps.toFixed(0))
    this.write('calls', String(source.drawCalls))
    this.write('tris', source.tris)
    this.write('verts', source.verts)
    this.write('meshes', source.meshes)
    this.write('mats', source.mats)
    this.write('texs', source.texs)
    this.write('size', source.size)
    this.write('dx', source.dx)
    this.write('dy', source.dy)
    this.write('dz', source.dz)
    this.write('diag', source.diag)
    this.write('atime', source.atime)
    this.write('scrub', source.scrub)
    this.accumulator = 0
    this.frameCount = 0
    this.flushes += 1
  }

  private write(key: string, value: string): void {
    const node = this.resolve(key)
    if (!node) return
    // The scrub target is a range input: its position is `value`, and writing
    // textContent to it would silently do nothing.
    if (node instanceof HTMLInputElement) {
      if (node.value !== value) node.value = value
      return
    }
    node.textContent = value
  }

  /** Cached lookup that re-queries when the node is absent or detached. */
  private resolve(key: string): HTMLElement | null {
    const cached = this.nodes.get(key)
    if (cached?.isConnected) return cached
    const node = this.root.querySelector<HTMLElement>(`[data-hud="${key}"]`)
    if (node) this.nodes.set(key, node)
    else this.nodes.delete(key)
    return node
  }

  dispose(): void {
    this.nodes.clear()
  }
}
