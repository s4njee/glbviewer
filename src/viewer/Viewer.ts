import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CameraPair, VIEW_DIRECTIONS, type ViewName } from './cameras'
import { AxisGizmo } from './gizmo'
import { HudWriter } from './hud'
import { createRenderer } from './renderer'
import { buildDemoScene } from './demoScene'
import { collectStats, fmtCount } from './stats'
import { buildLightRig, type LightRig } from './lights'
import { buildGround, fitGround, type GroundKit } from './ground'
import { EnvironmentResolver } from './environment'
import type { ModelParser } from './loader'
import { formatFor, MODEL_FORMATS, SUPPORTED_LIST, type ModelFormat } from './formats'
import { flattenSceneGraph, isolateTo, showAllIn, toggleNodeVisible } from './graph'
import { buildMatcapTexture } from './textures'
import { AnimationController } from './animation'
import {
  keyframeFileName,
  sampleTimes,
  thumbnailFrom,
  THUMBNAIL_WIDTH,
  type Keyframe,
} from './keyframes'
import type { ViewerSceneContext } from './context'
import type { SceneNode, StatusKind, ViewerRenderer, ViewerState } from './types'

export interface ViewerOptions {
  /** Defaults to the real WebGL renderer; injectable for tests (D12). */
  rendererFactory?: () => ViewerRenderer
  /** Enable the axis gizmo; defaults to true. */
  gizmo?: boolean
  /**
   * Model parser; injectable for tests. When set it serves every format,
   * bypassing the per-format registry. Defaults to the registry's own parser
   * for the file's extension.
   */
  modelParserFactory?: () => ModelParser
  onStatus?: (message: string, kind: StatusKind) => void
  onStats?: (stats: ReturnType<typeof collectStats>) => void
  onFileName?: (fileName: string) => void
  onLoadError?: (message: string) => void
  /** Fired after a model install so the store can re-run all appliers. */
  onInstalled?: (fileName: string) => void
  /** Fired with the flattened scene graph after each install. */
  onTree?: (tree: SceneNode[]) => void
  /** Fired when selection or isolation changes: (selectedId, isolatedId). */
  onGraphChange?: (selectedId: number | null, isolatedId: number | null) => void
  /** Fired with animation info after install (clip names, hasClips, duration). */
  onAnimation?: (info: { clips: string[]; hasClips: boolean; duration: number }) => void
}

// Module-level scratch instances so the render loop allocates nothing.
const scratchVec = new THREE.Vector3()
const WORLD_UP = new THREE.Vector3(0, 1, 0)

export interface LoopCaptureOptions {
  frames: number
  width: number
  height: number
  /** CSS colour composited under each frame, or null to keep the alpha. */
  background: string | null
}

const DEMO_FILE_NAME = 'demo-scene.glb (procedural)'

/**
 * Framework-free viewer core (plan decisions D2, D6, D7). Owns the single
 * WebGLRenderer for the page lifetime: boot creates it, dispose tears it down.
 */
export class Viewer {
  private readonly host: HTMLElement
  private readonly options: ViewerOptions
  private renderer!: ViewerRenderer
  private readonly scene = new THREE.Scene()
  private readonly cameras = new CameraPair()
  private controls!: OrbitControls
  private readonly gizmo: AxisGizmo
  private hud!: HudWriter
  private resizeObserver: ResizeObserver | null = null

  private booted = false
  private disposed = false
  private model: THREE.Object3D | null = null
  private _r = 1
  private lights!: LightRig
  private ground!: GroundKit
  private envResolver: EnvironmentResolver | null = null
  private matcapTexture: THREE.Texture | null = null
  private readonly parsers = new Map<string, ModelParser>()
  private loadSeq = 0
  private tree: SceneNode[] = []
  private selectedId: number | null = null
  private isolatedId: number | null = null
  private readonly animation = new AnimationController()
  private scrubSuppressed = false
  private lastScrubValue = '0'
  private lastStats: ReturnType<typeof collectStats> | null = null
  private lastSize = new THREE.Vector3()

  constructor(host: HTMLElement, options: ViewerOptions = {}) {
    this.host = host
    this.options = options
    this.gizmo = new AxisGizmo()
    this.gizmo.setEnabled(options.gizmo ?? true)
    // Transparent canvas: scene.background stays null so the host's CSS
    // background (--viewport token) shows through (alpha: true).
    this.scene.background = null
  }

  get r(): number {
    return this._r
  }

  getState(): ViewerState {
    return {
      fileName: this.model ? this.model.name || '' : '',
      r: this._r,
      empty: this.model === null,
    }
  }

  /** The scene surface the appliers mutate (plan D7). */
  get context(): ViewerSceneContext {
    return {
      scene: this.scene,
      renderer: this.renderer,
      cameras: this.cameras,
      controls: this.controls,
      host: this.host,
      lights: this.lights,
      ground: this.ground,
      model: () => this.model,
      radius: () => this._r,
      matcap: () => this.matcapTexture,
      environment: (env) => this.envResolver?.resolve(env) ?? null,
    }
  }

  boot(): void {
    if (this.booted) throw new Error('Viewer.boot called twice')
    this.booted = true
    this.disposed = false

    this.renderer = this.options.rendererFactory ? this.options.rendererFactory() : createRenderer()
    this.host.appendChild(this.renderer.domElement)

    this.cameras.attachControls((this.controls = this.createControls()))
    this.cameras.perspective.position.set(0, 0, 4)

    this.lights = buildLightRig()
    this.scene.add(this.lights.key, this.lights.fill, this.lights.rim, this.lights.ambient)
    this.scene.add(this.lights.helpers)
    this.ground = buildGround()
    this.scene.add(
      this.ground.grid,
      this.ground.catcher,
      this.ground.contact,
      this.ground.boxHelper,
    )

    this.matcapTexture = buildMatcapTexture()

    // PMREM requires a real WebGL renderer; tests inject a fake renderer so the
    // resolver stays absent there (decision D12) and applyEnv degrades to null.
    if (this.renderer instanceof THREE.WebGLRenderer) {
      this.envResolver = new EnvironmentResolver(new THREE.PMREMGenerator(this.renderer))
    }

    this.hud = new HudWriter(document, () => {
      const s = this.lastStats
      const size = this.lastSize
      const diag = Math.sqrt(size.x * size.x + size.y * size.y + size.z * size.z)
      const fmt = (n: number | null): string => (n == null ? '–' : fmtCount(n))
      return {
        drawCalls: this.renderer.info.render.calls,
        tris: fmt(s?.triangles ?? null),
        verts: fmt(s?.vertices ?? null),
        meshes: s ? String(s.meshes) : '–',
        mats: s ? String(s.materials) : '–',
        texs: s ? String(s.textures) : '–',
        size: s?.fileSize != null ? `${(s.fileSize / 1e6).toFixed(2)}MB` : '–',
        fps: '–',
        dx: this.lastStats ? size.x.toFixed(3) : '–',
        dy: this.lastStats ? size.y.toFixed(3) : '–',
        dz: this.lastStats ? size.z.toFixed(3) : '–',
        diag: this.lastStats ? diag.toFixed(3) : '–',
        atime: this.animation.hasClips ? this.formatAnimationTime() : '',
        scrub: this.animation.hasClips ? this.formatScrubPosition() : '',
      }
    })

    this.resizeObserver = new ResizeObserver(() => this.scheduleResize())
    this.resizeObserver.observe(this.host)
    this.scheduleResize()

    document.addEventListener('visibilitychange', this.onVisibilityChange)
    this.renderer.setAnimationLoop(this.frameLoop)
  }

  private createControls(): OrbitControls {
    const controls = new OrbitControls(this.cameras.perspective, this.renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.075
    controls.rotateSpeed = 0.85
    return controls
  }

  /** Loads the procedural demo scene through the same install path as a model. */
  loadDemoScene(): void {
    this.installModel(buildDemoScene(), DEMO_FILE_NAME)
  }

  /** Loads a `File` from the picker or a drop. */
  loadFile(file: File): void {
    const name = file.name || 'model'
    if (!formatFor(name)) {
      const message = `unsupported format — expected ${SUPPORTED_LIST}`
      this.options.onStatus?.(`could not open ${name} — ${message}`, 'error')
      this.options.onLoadError?.(message)
      return
    }
    this.options.onStatus?.(`loading ${name}…`, 'dim')
    file
      .arrayBuffer()
      .then((buffer) => this.loadArrayBuffer(buffer, name, file.size))
      .catch((err) => this.handleLoadError(err, name))
  }

  /**
   * Parses an ArrayBuffer with the parser its extension maps to, and installs
   * the result. Uses a monotonic load sequence so a slower, older load is
   * discarded when a newer one lands — including one that lost the race only
   * because its parser chunk was still downloading.
   */
  loadArrayBuffer(buffer: ArrayBuffer, fileName: string, fileSize: number | null = null): void {
    const seq = ++this.loadSeq
    const format = formatFor(fileName) ?? MODEL_FORMATS[0]!
    const parser = this.resolveParser(format)
    if (parser instanceof Promise) {
      parser
        .then((resolved) => {
          if (seq !== this.loadSeq) return
          this.runParse(resolved, buffer, fileName, fileSize, seq)
        })
        .catch((err) => this.handleLoadError(err, fileName))
      return
    }
    this.runParse(parser, buffer, fileName, fileSize, seq)
  }

  private runParse(
    parser: ModelParser,
    buffer: ArrayBuffer,
    fileName: string,
    fileSize: number | null,
    seq: number,
  ): void {
    parser.parse(
      buffer,
      (result) => {
        if (seq !== this.loadSeq) return // a newer load superseded this one
        this.installModel(result.scene, fileName, fileSize, result.animations)
      },
      (err) => this.handleLoadError(err, fileName),
    )
  }

  /**
   * One parser per format key, created on first use. Synchronous for glTF and
   * for an injected test factory, so the common path adds no microtask hop.
   */
  private resolveParser(format: ModelFormat): ModelParser | Promise<ModelParser> {
    const cached = this.parsers.get(format.key)
    if (cached) return cached
    if (this.options.modelParserFactory) {
      const injected = this.options.modelParserFactory()
      this.parsers.set(format.key, injected)
      return injected
    }
    const created = format.createParser()
    if (!(created instanceof Promise)) {
      this.parsers.set(format.key, created)
      return created
    }
    return created.then((parser) => {
      // A concurrent load of the same format may have won the race; keep one.
      const existing = this.parsers.get(format.key)
      if (existing) {
        parser.dispose()
        return existing
      }
      this.parsers.set(format.key, parser)
      return parser
    })
  }

  private handleLoadError(err: unknown, fileName: string): void {
    console.error(err)
    const message = extractErrorMessage(err)
    this.options.onStatus?.(`could not parse ${fileName} — ${message}`, 'error')
    this.options.onLoadError?.(message)
  }

  /**
   * Installs a model root through the full pipeline (plan §7, Story 5.4):
   * dispose previous → enable shadows → recentre → recompute r → rebuild
   * ground scale → stats → re-run appliers → frame.
   */
  installModel(
    root: THREE.Object3D,
    fileName: string,
    fileSize: number | null = null,
    animations: THREE.AnimationClip[] = [],
  ): void {
    this.disposeModel()

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (mesh.isMesh) {
        mesh.castShadow = true
        mesh.receiveShadow = true
      }
    })

    // Recentre: subtract bbox centre, then lift by size.y/2 so the model sits
    // on the floor at y = 0.
    const box = new THREE.Box3().setFromObject(root)
    const size = box.getSize(scratchVec)
    const centre = box.getCenter(new THREE.Vector3())
    root.position.x -= centre.x
    root.position.z -= centre.z
    root.position.y -= centre.y - size.y / 2
    root.updateMatrixWorld()

    const sphere = new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere())
    this._r = Math.max(sphere.radius, 0.001)
    root.name = fileName

    this.scene.add(root)
    this.model = root
    this.controls.target.set(0, size.y / 2, 0)
    this.controls.update()
    this.cameras.refit(this._r)
    fitGround(this.ground, this._r, size)

    const stats = collectStats(root, fileSize)
    this.lastStats = stats
    this.lastSize.copy(size)
    this.options.onStats?.(stats)
    this.options.onFileName?.(fileName)
    this.options.onInstalled?.(fileName)
    this.options.onStatus?.(`loaded ${fileName}`, 'ok')
    this.tree = flattenSceneGraph(root)
    this.selectedId = null
    this.isolatedId = null
    this.options.onTree?.(this.tree)
    const animInfo = this.animation.install(root, animations)
    this.options.onAnimation?.(animInfo)
    this.frame()
  }

  /** Animation playback controls (Epic 8). */
  setPlaying(playing: boolean): void {
    this.animation.setPlaying(playing)
  }

  selectClip(index: number): void {
    this.animation.selectClip(index)
  }

  setSpeed(speed: number): void {
    this.animation.setSpeed(speed)
  }

  scrub(progress: number): void {
    this.animation.scrub(progress)
  }

  /** Seeks the active clip to an absolute time (filmstrip thumbnail clicks). */
  seek(seconds: number): void {
    this.animation.seek(seconds)
  }

  /** Suppresses HUD scrub write-back while the user drags the scrub. */
  setScrubSuppressed(suppressed: boolean): void {
    this.scrubSuppressed = suppressed
  }

  private formatAnimationTime(): string {
    const t = this.animation.currentTime()
    const d = this.animation.duration()
    return `${t.toFixed(2)} / ${d.toFixed(2)}s`
  }

  private formatScrubPosition(): string {
    if (this.scrubSuppressed) return this.lastScrubValue
    const d = this.animation.duration()
    const t = this.animation.currentTime()
    this.lastScrubValue = d > 0 ? String(Math.round((t / d) * 1000)) : '0'
    return this.lastScrubValue
  }

  /** Animation state for the dock (clips, hasClips, duration). */
  get animationInfo(): { clips: string[]; hasClips: boolean; duration: number } {
    const controller = this.animation
    return {
      clips: controller.clipNames,
      hasClips: controller.hasClips,
      duration: controller.duration(),
    }
  }

  /**
   * Exports a PNG at 2× pixel ratio (capped at 3×) and triggers the download
   * (Story 9.7). Relies on `preserveDrawingBuffer: true` set at construction —
   * that flag is why `toDataURL` works after a render. Returns the output
   * resolution in pixels, or null if the renderer is unavailable.
   */
  exportPng(modelName: string, slot: string): { width: number; height: number } | null {
    if (!this.renderer) return null
    const host = this.host
    const w = host.clientWidth
    const h = host.clientHeight
    const pr = this.renderer.getPixelRatio()
    // preserveDrawingBuffer: true (set in createRenderer) is required here.
    this.renderer.setPixelRatio(Math.min(3, pr * 2))
    this.renderer.setSize(w, h, false)
    this.renderer.render(this.scene, this.cameras.active)
    const url = this.renderer.domElement.toDataURL('image/png')
    this.renderer.setPixelRatio(pr)
    this.renderer.setSize(w, h, false)

    const a = document.createElement('a')
    a.href = url
    a.download = `${(modelName || 'view').replace(/\.(glb|gltf).*$/i, '')}-${slot}.png`
    a.click()
    return { width: w * 2, height: h * 2 }
  }

  /**
   * Breaks the active clip into `count` evenly spaced poses and returns a
   * thumbnail per pose for the filmstrip. Playback is frozen for the sweep and
   * the clip is left exactly where it was, so a running animation is unaffected.
   */
  extractKeyframes(count: number, thumbWidth = THUMBNAIL_WIDTH): Keyframe[] {
    return this.sweepKeyframes(count, (time, index) => ({
      index,
      time,
      url: this.captureFrameAt(time, thumbWidth),
    }))
  }

  /**
   * Same breakdown at export resolution (2× pixel ratio, capped at 3×), with
   * one PNG download per frame. Each capture is handed to the browser before
   * the next render so only one full-size image is ever held in memory.
   * Returns the number of frames written.
   */
  exportKeyframePngs(modelName: string, count: number): number {
    if (!this.renderer || !this.animation.hasClips) return 0
    const w = this.host.clientWidth
    const h = this.host.clientHeight
    const pr = this.renderer.getPixelRatio()
    this.renderer.setPixelRatio(Math.min(3, pr * 2))
    this.renderer.setSize(w, h, false)
    const written = this.sweepKeyframes(count, (time, index) => {
      const url = this.captureFrameAt(time, null)
      if (!url) return false
      const a = document.createElement('a')
      a.href = url
      a.download = keyframeFileName(modelName, index)
      a.click()
      return true
    })
    this.renderer.setPixelRatio(pr)
    this.renderer.setSize(w, h, false)
    return written.filter(Boolean).length
  }

  /**
   * Renders one loop of the model into `onFrame`, a frame at a time.
   *
   * The loop is the active animation clip when there is one, and a full 360°
   * turntable orbit otherwise — so a static model still exports something. The
   * same scratch canvas is handed to every call and reused, so memory stays
   * flat no matter how many frames are requested; a caller that needs to keep
   * a frame must copy it before returning.
   *
   * Awaits between frames so the encoder can yield to the UI, which is why
   * this is async even though every render inside it is synchronous.
   */
  async captureLoop(
    options: LoopCaptureOptions,
    onFrame: (canvas: HTMLCanvasElement, index: number) => void | Promise<void>,
  ): Promise<number> {
    if (!this.renderer) return 0
    const { frames, width, height, background } = options
    const scratch = document.createElement('canvas')
    scratch.width = width
    scratch.height = height
    const ctx = scratch.getContext('2d')
    if (!ctx) return 0

    const useClip = this.animation.hasClips
    const times = useClip ? sampleTimes(this.animation.duration(), frames) : []
    const wasPlaying = this.animation.isPlaying()
    const resumeAt = this.animation.currentTime()
    if (useClip) this.animation.setPlaying(false)

    // Render at the export size, then restore the on-screen sizing exactly.
    const hostW = this.host.clientWidth
    const hostH = this.host.clientHeight
    const pixelRatio = this.renderer.getPixelRatio()
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(width, height, false)
    this.cameras.setSize(width, height, this._r)

    const camera = this.cameras.active
    const startPosition = camera.position.clone()

    try {
      for (let i = 0; i < frames; i++) {
        if (useClip) {
          this.animation.seek(times[i]!)
        } else {
          // Orbit the camera about the controls target, preserving its
          // distance and elevation — the same motion `autoRotate` produces.
          const angle = (i / frames) * Math.PI * 2
          const target = this.controls.target
          camera.position.copy(startPosition).sub(target)
          camera.position.applyAxisAngle(WORLD_UP, angle)
          camera.position.add(target)
          camera.lookAt(target)
        }
        this.renderer.render(this.scene, camera)
        ctx.clearRect(0, 0, width, height)
        if (background) {
          ctx.fillStyle = background
          ctx.fillRect(0, 0, width, height)
        }
        ctx.drawImage(this.renderer.domElement, 0, 0, width, height)
        await onFrame(scratch, i)
      }
      return frames
    } finally {
      camera.position.copy(startPosition)
      camera.lookAt(this.controls.target)
      if (useClip) {
        this.animation.seek(resumeAt)
        this.animation.setPlaying(wasPlaying)
      }
      this.renderer.setPixelRatio(pixelRatio)
      this.renderer.setSize(Math.max(hostW, 1), Math.max(hostH, 1), false)
      this.cameras.setSize(Math.max(hostW, 1), Math.max(hostH, 1), this._r)
      this.controls.update()
    }
  }

  /** True when `captureLoop` will record the clip rather than a turntable. */
  get loopIsClip(): boolean {
    return this.animation.hasClips
  }

  /** Viewport aspect ratio, so an export can derive height from a width. */
  get viewportAspect(): number {
    const w = this.host.clientWidth
    const h = this.host.clientHeight
    return w > 0 && h > 0 ? w / h : 16 / 9
  }

  /**
   * Walks the sample times with playback frozen, then restores the mixer's
   * play state and position — the `finally` matters, since a capture that
   * throws must not leave the clip parked mid-sweep.
   */
  private sweepKeyframes<T>(count: number, capture: (time: number, index: number) => T): T[] {
    if (!this.animation.hasClips) return []
    const times = sampleTimes(this.animation.duration(), count)
    const wasPlaying = this.animation.isPlaying()
    const resumeAt = this.animation.currentTime()
    this.animation.setPlaying(false)
    try {
      return times.map(capture)
    } finally {
      this.animation.seek(resumeAt)
      this.animation.setPlaying(wasPlaying)
    }
  }

  /**
   * Poses the model at `time`, renders, and reads the canvas back. Passing a
   * `thumbWidth` downscales the result. Returns '' when the canvas cannot be
   * read (no 2D context, no GPU) rather than aborting the whole sweep.
   */
  private captureFrameAt(time: number, thumbWidth: number | null): string {
    this.animation.seek(time)
    this.renderer.render(this.scene, this.cameras.active)
    const canvas = this.renderer.domElement
    try {
      if (thumbWidth !== null) {
        const thumb = thumbnailFrom(canvas, thumbWidth)
        if (thumb) return thumb
      }
      return canvas.toDataURL('image/png')
    } catch {
      return ''
    }
  }

  /** Positions a canned view, preserving distance-to-target. */
  setView(name: ViewName): void {
    this.cameras.setView(VIEW_DIRECTIONS[name])
  }

  /** Frames the model (or the current r) from the iso direction. */
  frame(): void {
    this.cameras.frame(this._r)
  }

  setGizmoEnabled(value: boolean): void {
    this.gizmo.setEnabled(value)
  }

  /** Sets the axis gizmo's bottom inset (10 normally, 44 with the dock). */
  setGizmoInset(px: number): void {
    this.gizmo.setBottomInset(px)
  }

  /** Selects a tree node by id and draws its world bounds (Story 6.3). */
  selectNode(id: number): void {
    const node = this.tree.find((n) => n.id === id)
    if (!node) return
    this.selectedId = id
    this.options.onGraphChange?.(this.selectedId, this.isolatedId)
  }

  /** Isolates a subtree (Story 6.4); clicking the active isolate clears it. */
  isolate(id: number): void {
    const node = this.tree.find((n) => n.id === id)
    if (!this.model) return
    const cur = this.isolatedId === id ? null : id
    this.isolatedId = cur
    isolateTo(this.model, cur === null ? null : (node?.object ?? null))
    this.options.onGraphChange?.(this.selectedId, this.isolatedId)
  }

  /** Toggles visibility of a subtree (Story 6.5). */
  toggleNodeVisibility(id: number): void {
    const node = this.tree.find((n) => n.id === id)
    if (!node) return
    toggleNodeVisible(node.object)
    this.options.onGraphChange?.(this.selectedId, this.isolatedId)
  }

  /** Clears isolation, hides, and selection (Story 6.6). */
  showAll(): void {
    if (this.model) showAllIn(this.model)
    this.isolatedId = null
    this.selectedId = null
    this.options.onGraphChange?.(null, null)
  }

  /** The object a selected node points at, if any — drives the Box3Helper. */
  get selectedObject(): THREE.Object3D | null {
    const node = this.tree.find((n) => n.id === this.selectedId)
    return node?.object ?? null
  }

  /** The flattened scene-graph list (Story 6.1). */
  get treeNodes(): SceneNode[] {
    return this.tree
  }

  /** The installed model root, if any. */
  get modelRoot(): THREE.Object3D | null {
    return this.model
  }

  private frameLoop = (time: number): void => {
    if (this.disposed || document.hidden) return
    // dt computed from a cached timestamp; clamped to avoid a huge spike after
    // a tab becomes visible again.
    const dt = this.lastTime < 0 ? 1 / 60 : Math.min((time - this.lastTime) / 1000, 0.1)
    this.lastTime = time
    this.animation.update(dt)
    this.controls.update()
    // Keep the selection bounding box in sync (Story 6.3) using the reused Box3.
    const selected = this.selectedObject
    if (selected && this.ground.boxHelper.visible) {
      this.ground.boxHelper.box.setFromObject(selected)
    }
    this.renderer.render(this.scene, this.cameras.active)
    const width = this.host.clientWidth || this.renderer.domElement.width
    const height = this.host.clientHeight || this.renderer.domElement.height
    this.gizmo.render(this.renderer, this.cameras.active, width, height)
    this.hud.tick(dt)
  }

  private lastTime = -1

  private resizePending = false

  private scheduleResize(): void {
    if (this.resizePending) return
    this.resizePending = true
    this.frameLater(() => this.applyResize())
  }

  private frameLater(fn: () => void): void {
    requestAnimationFrame(() => {
      this.resizePending = false
      fn()
    })
  }

  private applyResize(): void {
    const width = this.host.clientWidth
    const height = this.host.clientHeight
    this.renderer.setSize(Math.max(width, 1), Math.max(height, 1), false)
    this.cameras.setSize(Math.max(width, 1), Math.max(height, 1), this._r)
  }

  private onVisibilityChange = (): void => {
    // Loop resumes automatically via setAnimationLoop when visible again.
  }

  /**
   * Disposal checklist — every resource class the viewer owns (Story 5.5):
   *
   * - model geometries, materials, and cached override materials (`_ov`)
   * - the AnimationMixer (stopped, actions uncached)
   * - light-rig helper geometries/materials
   * - ground kit: grid geometry/material, catcher, contact, box helper
   * - environment PMREM render targets
   * - every format parser created this session (the glTF one owns Draco's pool)
   * - the renderer context (via forceContextLoss on full dispose)
   */
  private disposeModel(): void {
    if (!this.model) return
    this.scene.remove(this.model)
    this.animation.dispose()
    this.lastStats = null
    this.lastSize.set(0, 0, 0)
    this.model.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.geometry?.dispose()
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mat of materials) mat?.dispose()
      const overrides = mesh.userData._ov as Record<string, THREE.Material> | undefined
      if (overrides) {
        for (const mode of Object.values(overrides)) mode?.dispose()
      }
    })
    this.model = null
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.booted = false
    this.renderer?.setAnimationLoop(null)
    this.disposeModel()
    this.resizeObserver?.disconnect()
    this.resizeObserver = null
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.controls?.dispose()
    this.hud?.dispose()
    this.cameras.dispose()
    if (this.renderer?.domElement.parentNode === this.host) {
      this.host.removeChild(this.renderer.domElement)
    }
    this.renderer?.dispose()
    this.lights?.helpers.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        ;(o as THREE.Mesh).geometry?.dispose()
        ;((o as THREE.Mesh).material as THREE.Material)?.dispose()
      }
    })
    this.ground?.grid.geometry?.dispose()
    ;(this.ground?.grid.material as THREE.Material)?.dispose()
    this.ground?.catcher.geometry?.dispose()
    ;(this.ground?.catcher.material as THREE.Material)?.dispose()
    this.ground?.contact.geometry?.dispose()
    ;(this.ground?.contact.material as THREE.Material)?.dispose()
    this.envResolver?.dispose()
    this.envResolver = null
    for (const parser of this.parsers.values()) parser.dispose()
    this.parsers.clear()
    this.matcapTexture?.dispose()
    this.matcapTexture = null
    this.animation.dispose()
    // Release the WebGL context (Story 5.5); the FakeRenderer ignores this.
    ;(this.renderer as ViewerRenderer & { forceContextLoss?: () => void }).forceContextLoss?.()
  }
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  if (typeof err === 'string') return err
  return 'invalid glTF'
}
