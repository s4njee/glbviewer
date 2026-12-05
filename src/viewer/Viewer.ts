import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  CameraPair,
  VIEW_DIRECTIONS,
  type CameraBookmark,
  type CameraView,
  type ViewName,
} from './cameras'
import { AxisGizmo } from './gizmo'
import { HudWriter } from './hud'
import { createRenderer } from './renderer'
import { buildDemoScene } from './demoScene'
import { collectStats, fmtCount } from './stats'
import { buildLightRig, type LightRig } from './lights'
import { buildGround, fitGround, type GroundKit } from './ground'
import { EnvironmentResolver } from './environment'
import type { ModelParser, ModelParseResult } from './loader'
import type { ModelDiagnostic, ModelSource } from './modelSource'
import { checkImportSize } from './modelSource'
import { ModelImportError } from './modelSource'
import { releaseModelResources } from './modelResources'
import { formatFor, SUPPORTED_LIST, type ModelFormat } from './formats'
import { flattenSceneGraph, isolateTo, nodePath, showAllIn, toggleNodeVisible } from './graph'
import { authoredNode, inspectNode, measureNodeBounds, type NodeInspection } from './inspection'
import { assetBudget } from './budget'
import { paintStudioCyc, reviewSize, type ReviewPresentation } from '../export/presentation'
import {
  decodeProjectEnvironment,
  isProjectEnvironmentUrl,
  MAX_ENVIRONMENT_BYTES,
} from './projectEnvironment'
import { buildMatcapTexture } from './textures'
import { AnimationController } from './animation'
import {
  clampKeyframeCount,
  sampleTimes,
  thumbnailFrom,
  THUMBNAIL_WIDTH,
  type Keyframe,
} from './keyframes'
import type { ViewerSceneContext } from './context'
import { createThreeSetup } from './threeSetup'
import type { State } from '../state/types'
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
  onLoading?: (loading: boolean) => void
  onImportDiagnostics?: (diagnostics: readonly ModelDiagnostic[]) => void
  /** Rerun the current look after WebGL allocates a fresh context. */
  onContextRestored?: () => void
  onStats?: (stats: ReturnType<typeof collectStats>) => void
  onFileName?: (fileName: string) => void
  onLoadError?: (message: string) => void
  /** Fired after a model install so the store can re-run all appliers. */
  onInstalled?: (fileName: string) => void
  /** Fired with the flattened scene graph after each install. */
  onTree?: (tree: SceneNode[]) => void
  onViewerCameraChange?: (authoredId: number | null) => void
  /** Fired when selection or isolation changes: (selectedId, isolatedId). */
  onGraphChange?: (selectedId: number | null, isolatedId: number | null) => void
  /** Fired with animation info after install (clip names, hasClips, duration). */
  onAnimation?: (info: {
    clips: string[]
    hasClips: boolean
    duration: number
    playing: boolean
    clip?: number
  }) => void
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
  signal?: AbortSignal
  presentation?: ReviewPresentation
}

export interface StillCaptureOptions extends ReviewPresentation {
  width: number
  height: number
  sample?: { clip: number; time: number }
}

export type ModelPlacement = 'preview' | 'original'

/** The packaged demo fixture, fetched from the served root on boot. */
const DEMO_URL = import.meta.env.MODE === 'release' ? 'release-demo.glb' : 'wingzero.glb'
/** Name the fixture is installed under, so status/scene-graph/stats say the real file. */
const DEMO_FILE_NAME = DEMO_URL
/** Fallback scene name, used only when the fixture cannot be fetched. */
const PROCEDURAL_DEMO_FILE_NAME = 'demo-scene.glb (procedural)'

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
  private source: ModelSource | null = null
  private ownedModelRoots: readonly THREE.Object3D[] = []
  private fileName = ''
  private placement: ModelPlacement = 'preview'
  private readonly modelStage = new THREE.Group()
  private readonly lightStage = new THREE.Group()
  private readonly studioRig = new THREE.Group()
  private readonly modelLights = new Map<THREE.Light, number>()
  private authoredLightEnabled = false
  private studioLightEnabled = true
  private authoredCameraId: number | null = null
  private readonly authoredPerspective = new THREE.PerspectiveCamera()
  private readonly authoredOrtho = new THREE.OrthographicCamera()
  private readonly bookmarks: CameraBookmark[] = []
  private readonly authoredCenter = new THREE.Vector3()
  private authoredFloor = 0
  private readonly authoredShadows = new WeakMap<THREE.Mesh, readonly [boolean, boolean]>()
  private _r = 1
  private lights!: LightRig
  private ground!: GroundKit
  private envResolver: EnvironmentResolver | null = null
  private projectEnv: {
    name: string
    url: string
    source: THREE.DataTexture
    target: THREE.WebGLRenderTarget
  } | null = null
  private useProjectEnv = false
  private projectEnvLoad = 0
  private matcapTexture: THREE.Texture | null = null
  private readonly parsers = new Map<string, ModelParser>()
  private loadSeq = 0
  private activeLoad: AbortController | null = null
  private tree: SceneNode[] = []
  private readonly objectIds = new Map<THREE.Object3D, number>()
  private readonly authoredNodes = new Map<number, ReturnType<typeof authoredNode>>()
  private pickDown: { id: number; x: number; y: number } | null = null
  private selectedId: number | null = null
  private isolatedId: number | null = null
  private readonly animation = new AnimationController()
  private scrubSuppressed = false
  private lastScrubValue = '0'
  private lastStats: ReturnType<typeof collectStats> | null = null
  private lastDrawCalls: number | null = null
  private lastSize = new THREE.Vector3()
  private activeCapture: symbol | null = null
  private captureAspect: number | null = null
  private interruptedCapture: symbol | null = null
  private contextLost = false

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
      fileName: this.fileName,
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
      projectEnvironment: () =>
        this.useProjectEnv ? (this.projectEnv?.target.texture ?? null) : null,
    }
  }

  boot(): void {
    if (this.booted) throw new Error('Viewer.boot called twice')
    this.renderer = this.options.rendererFactory ? this.options.rendererFactory() : createRenderer()
    this.booted = true
    this.disposed = false
    this.contextLost = false
    this.host.appendChild(this.renderer.domElement)
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost)
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored)
    this.renderer.domElement.addEventListener('pointerdown', this.onPickDown)
    this.renderer.domElement.addEventListener('pointermove', this.onPickMove)
    this.renderer.domElement.addEventListener('pointerup', this.onPickUp)
    this.renderer.domElement.addEventListener('pointercancel', this.cancelPick)

    this.cameras.attachControls((this.controls = this.createControls()))
    this.cameras.perspective.position.set(0, 0, 4)

    this.lights = buildLightRig()
    this.lightStage.clear()
    this.studioRig.clear()
    this.studioRig.add(
      this.lights.key,
      this.lights.key.target,
      this.lights.fill,
      this.lights.fill.target,
      this.lights.rim,
      this.lights.rim.target,
      this.lights.ambient,
      this.lights.helpers,
    )
    this.studioRig.visible = this.studioLightEnabled
    this.lightStage.add(this.studioRig)
    this.ground = buildGround()
    this.lightStage.add(this.ground.grid, this.ground.catcher, this.ground.contact)
    this.scene.add(this.modelStage, this.lightStage, this.ground.boxHelper)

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
        drawCalls: this.lastDrawCalls ?? 0,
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

  /**
   * Loads the packaged demo fixture (`wingzero.glb`) through the same install
   * path as a user model, so the scene graph, stats, and animation dock all
   * reflect a real file. If the fixture cannot be fetched the procedural scene
   * is installed instead, so a missing asset never leaves an empty viewport.
   */
  async loadDemoScene(): Promise<void> {
    // The demo counts as a load: any explicit user load that lands first
    // supersedes it, so a slow fixture fetch never clobbers a dropped model.
    if (!this.booted) return
    const { seq, signal } = this.beginLoad()
    try {
      const response = await fetch(DEMO_URL, { signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const buffer = await response.arrayBuffer()
      await this.parseAndInstall(buffer, DEMO_FILE_NAME, buffer.byteLength, seq)
    } catch (err) {
      if (!this.isCurrentLoad(seq)) return
      console.warn('demo fixture unavailable — falling back to the procedural scene', err)
      this.installModel(buildDemoScene(), PROCEDURAL_DEMO_FILE_NAME)
    } finally {
      this.finishLoad(seq)
    }
  }

  /** Loads a file from a browser or desktop picker or a drop. */
  async loadFile(
    file: ModelSource,
    options: { reload?: boolean; interactive?: boolean } = {},
  ): Promise<boolean> {
    if (!this.booted) return false
    const name = file.name || 'model'
    if (!formatFor(name)) {
      const message = `unsupported format — expected ${SUPPORTED_LIST}`
      this.options.onStatus?.(`could not open ${name} — ${message}`, 'error')
      this.options.onLoadError?.(message)
      return false
    }
    // Claim the load before reading the file, not when the bytes arrive.
    const { seq } = this.beginLoad()
    this.options.onStatus?.(`${options.reload ? 'reloading' : 'loading'} ${name}…`, 'dim')
    try {
      if (file.size !== undefined) checkImportSize(file.size)
      const buffer = await file.arrayBuffer()
      return await this.parseAndInstall(buffer, name, buffer.byteLength, seq, file, options)
    } catch (err) {
      if (this.isCurrentLoad(seq)) this.handleLoadError(err, name)
      return false
    } finally {
      this.finishLoad(seq)
    }
  }

  get currentSource(): ModelSource | null {
    return this.source
  }

  reload(interactive = true): Promise<boolean> {
    const current = this.source
    return current?.revision
      ? this.loadFile(current, { reload: true, interactive })
      : Promise.resolve(false)
  }

  /**
   * Parses an ArrayBuffer with the parser its extension maps to, and installs
   * the result. Uses a monotonic load sequence so a slower, older load is
   * discarded when a newer one lands — including one that lost the race only
   * because its parser chunk was still downloading.
   */
  async loadArrayBuffer(
    buffer: ArrayBuffer,
    fileName: string,
    fileSize: number | null = null,
  ): Promise<void> {
    if (!this.booted) return
    const { seq } = this.beginLoad()
    try {
      await this.parseAndInstall(buffer, fileName, fileSize, seq)
    } catch (err) {
      if (this.isCurrentLoad(seq)) this.handleLoadError(err, fileName)
    } finally {
      this.finishLoad(seq)
    }
  }

  cancelLoad(): void {
    if (!this.activeLoad) return
    this.loadSeq++
    this.activeLoad.abort()
    this.activeLoad = null
    this.options.onLoading?.(false)
    this.options.onStatus?.('model load cancelled', 'dim')
  }

  private beginLoad(): { seq: number; signal: AbortSignal } {
    const seq = ++this.loadSeq
    this.activeLoad?.abort()
    this.activeLoad = new AbortController()
    this.options.onLoading?.(true)
    this.options.onImportDiagnostics?.([])
    return { seq, signal: this.activeLoad.signal }
  }

  private finishLoad(seq: number): void {
    if (!this.isCurrentLoad(seq)) return
    this.activeLoad = null
    this.options.onLoading?.(false)
  }

  private isCurrentLoad(seq: number): boolean {
    return this.booted && seq === this.loadSeq
  }

  private async parseAndInstall(
    buffer: ArrayBuffer,
    fileName: string,
    fileSize: number | null,
    seq: number,
    source?: ModelSource,
    options: { reload?: boolean; interactive?: boolean } = {},
  ): Promise<boolean> {
    if (!this.isCurrentLoad(seq)) return false
    checkImportSize(buffer.byteLength)
    const format = formatFor(fileName)
    if (!format) throw new Error(`unsupported format — expected ${SUPPORTED_LIST}`)
    const created = this.resolveParser(format)
    const parser = created instanceof Promise ? await created : created
    if (!this.isCurrentLoad(seq) || !this.activeLoad) return false
    const { signal } = this.activeLoad
    const result = await new Promise<ModelParseResult>((resolve, reject) => {
      parser.parse(buffer, resolve, reject, {
        signal,
        source,
        interactive: options.interactive,
        byteLength: buffer.byteLength,
        onProgress: (message) => {
          if (this.isCurrentLoad(seq)) this.options.onStatus?.(message, 'dim')
        },
      })
    })
    if (this.isCurrentLoad(seq)) {
      const preserveView = options.reload === true && this.source === source
      const broken =
        preserveView && result.diagnostics?.find(({ code }) => code !== 'unsupported-extension')
      if (broken) {
        if (result.scene !== this.model)
          releaseModelResources(result.ownedScenes ?? [result.scene], this.borrowedTextures())
        this.options.onImportDiagnostics?.(result.diagnostics ?? [])
        this.options.onStatus?.(`kept previous ${fileName} — ${broken.message}`, 'warning')
        return false
      }
      this.installModel(
        result.scene,
        fileName,
        fileSize,
        result.animations,
        result.diagnostics,
        result.ownedScenes,
        { source, preserveView },
      )
      return true
    } else if (result.scene !== this.model) {
      releaseModelResources(result.ownedScenes ?? [result.scene], this.borrowedTextures())
    }
    return false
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
    const created = format.createParser(
      this.renderer instanceof THREE.WebGLRenderer ? this.renderer : undefined,
    )
    if (!(created instanceof Promise)) {
      this.parsers.set(format.key, created)
      return created
    }
    const renderer = this.renderer
    return created.then((parser) => {
      if (!this.booted || this.renderer !== renderer) {
        parser.dispose()
        return parser
      }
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
    if (err instanceof DOMException && err.name === 'AbortError') {
      this.options.onStatus?.('model load cancelled', 'dim')
      return
    }
    if (err instanceof ModelImportError) this.options.onImportDiagnostics?.(err.diagnostics)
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
    diagnostics: readonly ModelDiagnostic[] = [],
    ownedScenes: readonly THREE.Object3D[] = [root],
    options: { source?: ModelSource; preserveView?: boolean } = {},
  ): void {
    const previous =
      options.preserveView && this.model
        ? {
            position: this.cameras.active.position.clone(),
            target: this.controls.target.clone(),
            zoom: this.cameras.active.zoom,
            orthoHalf: this.cameras.orthographic.top / this.cameras.orthographic.zoom,
            clip: this.animation.clipIndex,
            name: this.animation.clipNames[this.animation.clipIndex],
            time: this.animation.currentTime(),
            playing: this.animation.isPlaying(),
            authored:
              this.authoredCameraId === null ? null : nodePath(this.tree, this.authoredCameraId),
          }
        : undefined
    if (this.model !== root) this.disposeModel()
    if (!previous) this.bookmarks.length = 0

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (mesh.isMesh) {
        if (!this.authoredShadows.has(mesh)) {
          this.authoredShadows.set(mesh, [mesh.castShadow, mesh.receiveShadow])
        }
      }
      if ((obj as THREE.Light).isLight) this.modelLights.set(obj as THREE.Light, obj.layers.mask)
    })

    // Capture authored bounds before placing the model in the preview wrapper.
    root.removeFromParent()
    const box = new THREE.Box3().setFromObject(root)
    root.updateMatrixWorld(true)
    this.tree = flattenSceneGraph(root)
    this.objectIds.clear()
    this.authoredNodes.clear()
    for (const node of this.tree) {
      this.objectIds.set(node.object, node.id)
      this.authoredNodes.set(node.id, authoredNode(node.object))
    }
    const size = box.getSize(scratchVec)
    box.getCenter(this.authoredCenter)
    this.authoredFloor = box.isEmpty() ? 0 : box.min.y
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    this._r = Math.max(sphere.radius, 0.001)

    this.modelStage.add(root)
    this.model = root
    this.source = options.source ?? null
    this.ownedModelRoots = ownedScenes
    this.fileName = fileName
    this.applyPlacement()
    this.setAssetLights(this.authoredLightEnabled)
    fitGround(this.ground, this._r, size)

    const stats = collectStats(root, fileSize)
    this.lastStats = stats
    this.lastSize.copy(size)
    this.options.onStats?.(stats)
    this.options.onFileName?.(fileName)
    this.options.onInstalled?.(fileName)
    this.options.onImportDiagnostics?.(diagnostics)
    if (diagnostics.length) {
      this.options.onStatus?.(
        `loaded ${fileName} with warnings — ${diagnostics[0]?.message}`,
        'warning',
      )
    } else {
      this.options.onStatus?.(`loaded ${fileName}`, 'ok')
    }
    this.selectedId = null
    this.isolatedId = null
    this.options.onGraphChange?.(null, null)
    this.options.onTree?.(this.tree)
    const autoplay = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const animInfo = this.animation.install(root, animations, autoplay)
    let clip = 0
    if (previous?.name !== undefined) {
      const index =
        animInfo.clips[previous.clip] === previous.name
          ? previous.clip
          : animInfo.clips.indexOf(previous.name)
      if (index >= 0) {
        clip = index
        this.animation.selectClip(clip)
        const duration = this.animation.duration()
        this.animation.seek(
          Math.min(previous.time, duration > 0 ? Math.max(0, duration - 0.000001) : 0),
        )
        this.animation.setPlaying(previous.playing)
      }
    }
    this.options.onAnimation?.({
      ...animInfo,
      duration: this.animation.duration(),
      clip,
      playing: animInfo.hasClips && this.animation.isPlaying(),
    })
    if (previous) {
      const camera = this.cameras.active
      camera.position.copy(previous.position)
      camera.zoom = previous.zoom
      this.controls.target.copy(previous.target)
      this.controls.update()
      this.cameras.refit(this._r)
      if (camera instanceof THREE.OrthographicCamera) {
        camera.zoom = camera.top / previous.orthoHalf
        camera.updateProjectionMatrix()
      }
      if (previous.authored) {
        const match = this.authoredCameras.find(({ path }) => path === previous.authored)
        if (match) this.previewAuthoredCamera(match.id)
      }
    } else {
      this.frame()
    }
  }

  get modelPlacement(): ModelPlacement {
    return this.placement
  }

  threeSetup(
    look: Pick<State, 'env' | 'bg' | 'mat' | 'metal' | 'rough' | 'contact' | 'grid'>,
  ): string | null {
    if (!this.booted || !this.model || this.activeCapture) return null
    return createThreeSetup(
      this.context,
      look,
      this.modelStage.position.toArray(),
      this.placement === 'preview',
      this.useProjectEnv ? this.projectEnv?.url : undefined,
      {
        camera: this.authoredCameraId === null ? undefined : this.activeRenderCamera,
        studio: this.studioLightEnabled,
        asset: this.authoredLightEnabled,
      },
    )
  }

  async loadProjectEnvironment(source: ModelSource): Promise<boolean> {
    if (!this.envResolver || this.contextLost)
      throw new Error('Environment preview requires active WebGL graphics')
    const seq = ++this.projectEnvLoad
    if ((source.size ?? 0) > MAX_ENVIRONMENT_BYTES)
      throw new Error('Environment file exceeds 96 MiB')
    const texture = await decodeProjectEnvironment(
      source.name,
      await source.arrayBuffer(MAX_ENVIRONMENT_BYTES),
    )
    if (!this.envResolver || this.disposed || this.contextLost || seq !== this.projectEnvLoad) {
      texture.dispose()
      return false
    }
    try {
      const target = this.envResolver.generateProjectTarget(texture)
      const url = `./${encodeURIComponent(source.name)}`
      this.projectEnv?.source.dispose()
      this.projectEnv?.target.dispose()
      this.projectEnv = {
        name: source.name,
        url: isProjectEnvironmentUrl(url) ? url : '',
        source: texture,
        target,
      }
      this.useProjectEnv = true
      return true
    } catch (error) {
      texture.dispose()
      throw error
    }
  }

  get projectEnvironment() {
    if (!this.projectEnv) return null
    return { name: this.projectEnv.name, url: this.projectEnv.url, active: this.useProjectEnv }
  }

  setProjectEnvironmentUrl(url: string): boolean {
    if (!this.projectEnv || !isProjectEnvironmentUrl(url)) return false
    this.projectEnv.url = url
    return true
  }

  useProjectEnvironment(enabled: boolean): void {
    this.useProjectEnv = enabled && !!this.projectEnv
  }

  get lightSources() {
    return {
      authored: this.authoredLightEnabled,
      studio: this.studioLightEnabled,
      count: this.modelLights.size,
    }
  }

  setAssetLights(enabled: boolean): void {
    this.authoredLightEnabled = enabled
    for (const [light, mask] of this.modelLights) light.layers.mask = enabled ? mask : 0
  }

  setStudioLights(enabled: boolean): void {
    this.studioLightEnabled = enabled
    this.studioRig.visible = enabled
  }

  get authoredCameras() {
    return this.tree.flatMap((node) => {
      const camera = node.object
      return camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera
        ? [{ id: node.id, name: node.name, path: nodePath(this.tree, node.id) }]
        : []
    })
  }

  previewAuthoredCamera(id: number | null): void {
    if (id !== null && !this.authoredCameras.some((camera) => camera.id === id)) return
    if (this.authoredCameraId === id) return
    this.authoredCameraId = id
    this.controls.enabled = id === null
    this.options.onViewerCameraChange?.(id)
  }

  get previewCameraId(): number | null {
    return this.authoredCameraId
  }

  private get activeRenderCamera(): THREE.PerspectiveCamera | THREE.OrthographicCamera {
    const authored =
      this.authoredCameraId === null ? undefined : this.tree[this.authoredCameraId]?.object
    const aspect = this.captureAspect ?? this.viewportAspect
    let camera: THREE.PerspectiveCamera | THREE.OrthographicCamera
    if (authored instanceof THREE.PerspectiveCamera) {
      const perspective = this.authoredPerspective
      perspective.aspect = aspect
      perspective.fov = authored.fov
      perspective.filmGauge = authored.filmGauge
      perspective.filmOffset = authored.filmOffset
      camera = perspective
    } else if (authored instanceof THREE.OrthographicCamera) {
      const ortho = this.authoredOrtho
      const half = ((authored.top - authored.bottom) * aspect) / 2
      ortho.left = -half
      ortho.right = half
      ortho.top = authored.top
      ortho.bottom = authored.bottom
      camera = ortho
    } else return this.cameras.active
    camera.near = authored.near
    camera.far = authored.far
    camera.zoom = authored.zoom
    camera.layers.mask = authored.layers.mask
    authored.getWorldPosition(camera.position)
    authored.getWorldQuaternion(camera.quaternion)
    camera.scale.set(1, 1, 1)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    return camera
  }

  get cameraBookmarks(): readonly CameraBookmark[] {
    return this.bookmarks.map((entry) => structuredClone(entry))
  }

  get orbitView(): CameraView {
    return this.cameras.snapshot()
  }

  get reviewView() {
    const camera = this.activeRenderCamera
    return {
      orbit: this.orbitView,
      activeCamera: {
        path: this.authoredCameraId === null ? null : nodePath(this.tree, this.authoredCameraId),
        eye: camera.position.toArray(),
        quaternion: camera.quaternion.toArray(),
        near: camera.near,
        far: camera.far,
        lens:
          camera instanceof THREE.PerspectiveCamera
            ? { fov: camera.fov, zoom: camera.zoom }
            : { verticalSpan: (camera.top - camera.bottom) / camera.zoom },
      },
      placement: this.placement,
      lights: this.lightSources,
      environmentURL: this.useProjectEnv ? (this.projectEnv?.url ?? null) : null,
    }
  }

  restoreOrbitView(view: CameraView): void {
    this.previewAuthoredCamera(null)
    this.cameras.restore(view, this._r)
  }

  saveCameraBookmark(name: string): boolean {
    const label = name.trim().slice(0, 80)
    if (!label || this.authoredCameraId !== null || !this.model) return false
    const existing = this.bookmarks.findIndex((entry) => entry.name === label)
    const bookmark = { name: label, view: this.orbitView }
    if (existing >= 0) this.bookmarks[existing] = bookmark
    else if (this.bookmarks.length < 20) this.bookmarks.push(bookmark)
    else return false
    return true
  }

  removeCameraBookmark(name: string): void {
    const index = this.bookmarks.findIndex((entry) => entry.name === name)
    if (index >= 0) this.bookmarks.splice(index, 1)
  }

  replaceCameraBookmarks(bookmarks: readonly CameraBookmark[]): void {
    this.bookmarks.splice(
      0,
      this.bookmarks.length,
      ...bookmarks.slice(0, 20).map((item) => structuredClone(item)),
    )
  }

  setModelPlacement(placement: ModelPlacement): void {
    if (this.placement === placement) return
    this.placement = placement
    if (!this.model) return
    this.applyPlacement()
    this.frame()
  }

  private applyPlacement(): void {
    const { x, y, z } = this.authoredCenter
    const fit = this.placement === 'preview'
    this.modelStage.position.set(fit ? -x : 0, fit ? -this.authoredFloor : 0, fit ? -z : 0)
    this.lightStage.position.set(fit ? 0 : x, fit ? 0 : this.authoredFloor, fit ? 0 : z)
    this.modelStage.updateMatrixWorld(true)
    this.lightStage.updateMatrixWorld(true)
    this.model?.traverse((object) => {
      const mesh = object as THREE.Mesh
      const flags = this.authoredShadows.get(mesh)
      if (!flags) return
      mesh.castShadow = fit || flags[0]
      mesh.receiveShadow = fit || flags[1]
    })
    this.controls.target.set(fit ? 0 : x, fit ? y - this.authoredFloor : y, fit ? 0 : z)
    this.controls.update()
    this.cameras.refit(this._r)
  }

  /** Animation playback controls (Epic 8). */
  setPlaying(playing: boolean): void {
    if (this.activeCapture) return
    this.animation.setPlaying(playing)
  }

  selectClip(index: number): void {
    if (this.activeCapture) return
    this.animation.selectClip(index)
  }

  getAnimationState(): { clip: number; time: number; duration: number; playing: boolean } {
    return {
      clip: this.animation.clipIndex,
      time: this.animation.currentTime(),
      duration: this.animation.duration(),
      playing: this.animation.hasClips && this.animation.isPlaying(),
    }
  }

  setSpeed(speed: number): void {
    this.animation.setSpeed(speed)
  }

  scrub(progress: number): void {
    if (this.activeCapture) return
    this.animation.scrub(progress)
  }

  /** Seeks the active clip to an absolute time (filmstrip thumbnail clicks). */
  seek(seconds: number): void {
    if (this.activeCapture) return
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
   * Captures a PNG at 2× pixel ratio (capped at 3×), with its actual size.
   * The host decides whether to write it to a file or download it.
   */
  capturePng(): { width: number; height: number; url: string } | null {
    if (!this.booted || this.activeCapture || this.contextLost) return null
    const host = this.host
    const w = host.clientWidth
    const h = host.clientHeight
    if (!w || !h) return null
    const pr = this.renderer.getPixelRatio()
    try {
      this.renderer.setPixelRatio(Math.min(3, pr * 2))
      this.renderer.setSize(w, h, false)
      this.renderer.render(this.scene, this.activeRenderCamera)
      const canvas = this.renderer.domElement
      const url = canvas.toDataURL('image/png')
      if (url === 'data:,') return null
      return { width: canvas.width, height: canvas.height, url }
    } catch {
      return null
    } finally {
      this.renderer.setPixelRatio(pr)
      this.renderer.setSize(w, h, false)
    }
  }

  private renderReview(
    camera: THREE.Camera,
    width: number,
    height: number,
    presentation?: ReviewPresentation,
  ): void {
    if (!presentation) {
      this.renderer.render(this.scene, camera)
      return
    }
    const { background } = this.scene
    const { grid, boxHelper } = this.ground
    const overlays = [grid, boxHelper, this.lights.helpers]
    const states = overlays.map((object) => object.visible)
    try {
      if (presentation.background === 'transparent') this.scene.background = null
      if (!presentation.overlays) for (const object of overlays) object.visible = false
      else if (boxHelper.visible && this.model)
        boxHelper.box.setFromObject(this.selectedObject ?? this.model)
      this.renderer.render(this.scene, camera)
      if (presentation.overlays) this.gizmo.render(this.renderer, camera, width, height)
    } finally {
      this.scene.background = background
      overlays.forEach((object, i) => {
        object.visible = states[i]!
      })
    }
  }

  private composeReview(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    background: string | null,
    presentation?: ReviewPresentation,
  ): void {
    ctx.clearRect(0, 0, width, height)
    if (
      presentation?.background === 'rendered' &&
      !this.scene.background &&
      this.host.style.background.includes('radial-gradient')
    ) {
      paintStudioCyc(ctx, width, height)
    } else if (background) {
      ctx.fillStyle = background
      ctx.fillRect(0, 0, width, height)
    }
    ctx.drawImage(this.renderer.domElement, 0, 0, width, height)
  }

  /** Exact still size and optional clip/time, without changing the interactive preview. */
  captureStill(options: StillCaptureOptions): {
    width: number
    height: number
    url: string
    sample: { clip: string; time: number } | null
  } {
    if (!this.model || this.activeCapture || this.contextLost)
      throw new Error('Viewport is not ready for capture')
    const { width, height, sample } = options
    reviewSize(width, height)
    const pixelRatio = this.renderer.getPixelRatio()
    const current = this.getAnimationState()
    try {
      if (sample) {
        if (!Number.isFinite(sample.time) || this.animation.clipNames[sample.clip] === undefined)
          throw new Error('Invalid clip or sample time')
        this.animation.selectClip(sample.clip)
        const duration = this.animation.duration()
        this.animation.seek(Math.max(0, Math.min(sample.time, duration - 0.000001)))
      }
      const camera = this.activeRenderCamera.clone()
      const aspect = width / height
      if (camera instanceof THREE.PerspectiveCamera) camera.aspect = aspect
      else {
        const horizontal = ((camera.top - camera.bottom) * aspect) / 2
        const center = (camera.left + camera.right) / 2
        camera.left = center - horizontal
        camera.right = center + horizontal
      }
      camera.updateProjectionMatrix()
      this.renderer.setPixelRatio(1)
      this.renderer.setSize(width, height, false)
      this.renderReview(camera, width, height, options)
      const output = document.createElement('canvas')
      output.width = width
      output.height = height
      const ctx = output.getContext('2d')
      if (!ctx) throw new Error('Could not create the PNG canvas')
      this.composeReview(ctx, width, height, null, options)
      const url = output.toDataURL('image/png')
      if (!url.startsWith('data:image/png')) throw new Error('Could not read the PNG')
      const clip = this.animation.clipNames[this.animation.clipIndex]
      return {
        width,
        height,
        url,
        sample: clip === undefined ? null : { clip, time: this.animation.currentTime() },
      }
    } finally {
      if (sample && this.animation.hasClips) {
        this.animation.selectClip(current.clip)
        this.animation.seek(current.time)
        this.animation.setPlaying(current.playing)
      }
      this.renderer.setPixelRatio(pixelRatio)
      this.applyResize()
    }
  }

  /**
   * Breaks the active clip into `count` evenly spaced poses and returns a
   * thumbnail per pose for the filmstrip. Playback is frozen for the sweep and
   * the clip is left exactly where it was, so a running animation is unaffected.
   */
  extractKeyframes(count: number, thumbWidth = THUMBNAIL_WIDTH): Keyframe[] {
    if (this.activeCapture || this.contextLost) return []
    return this.sweepKeyframes(count, (time, index) => ({
      index,
      time,
      url: this.captureFrameAt(time, thumbWidth),
    }))
  }

  /**
   * Capture the same poses at export resolution, handing off each full-size
   * PNG before rendering the next one.
   */
  async captureKeyframePngs(
    count: number,
    onFrame: (url: string, index: number) => void | Promise<void>,
    signal?: AbortSignal,
  ): Promise<number> {
    if (!this.booted || this.activeCapture || this.contextLost || !this.animation.hasClips) return 0
    const ratio = Math.min(3, this.renderer.getPixelRatio() * 2)
    const width = Math.floor(this.host.clientWidth * ratio)
    const height = Math.floor(this.host.clientHeight * ratio)
    if (!width || !height) return 0
    return this.captureLoop(
      { frames: clampKeyframeCount(count), width, height, background: null, signal },
      (canvas, index) => {
        const url = canvas.toDataURL('image/png')
        if (url === 'data:,') throw new Error('could not read keyframe PNG')
        return onFrame(url, index)
      },
    )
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
    if (!this.booted) return 0
    if (this.contextLost) throw new Error('WebGL context is unavailable')
    if (this.activeCapture) throw new Error('another loop capture is running')
    const { frames, width, height, background, signal, presentation } = options
    signal?.throwIfAborted()
    const scratch = document.createElement('canvas')
    scratch.width = width
    scratch.height = height
    const ctx = scratch.getContext('2d')
    if (!ctx) return 0

    const capture = Symbol()
    this.activeCapture = capture
    this.captureAspect = width / height
    const model = this.model
    const useClip = this.animation.hasClips
    // Loop exports can request more frames than the filmstrip's keyframe cap.
    const timeStep = useClip ? this.animation.duration() / frames : 0
    const resumeAt = this.animation.currentTime()

    // Keep live rendering (including the gizmo's viewport changes) off this
    // shared canvas while the encoder yields between captured frames.
    const pixelRatio = this.renderer.getPixelRatio()
    const camera = this.cameras.active
    const startPosition = camera.position.clone()
    const controlsWereEnabled = this.controls.enabled

    try {
      this.controls.enabled = false
      this.renderer.setPixelRatio(1)
      this.renderer.setSize(width, height, false)
      this.cameras.setSize(width, height, this._r)
      for (let i = 0; i < frames; i++) {
        signal?.throwIfAborted()
        if (useClip) {
          this.animation.seek(i * timeStep)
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
        this.renderReview(useClip ? this.activeRenderCamera : camera, width, height, presentation)
        this.composeReview(ctx, width, height, background, presentation)
        await onFrame(scratch, i)
        signal?.throwIfAborted()
        if (this.interruptedCapture === capture)
          throw new Error('WebGL context was lost during export')
        if (this.activeCapture !== capture || this.model !== model) {
          throw new Error('model changed while exporting')
        }
      }
      return frames
    } finally {
      // Disposal or a reboot may already have replaced this renderer.
      if (this.activeCapture === capture) {
        this.activeCapture = null
        this.captureAspect = null
        if (this.interruptedCapture === capture) this.interruptedCapture = null
        if (this.model === model) {
          this.controls.enabled = controlsWereEnabled
          camera.position.copy(startPosition)
          camera.lookAt(this.controls.target)
          if (useClip) this.animation.seek(resumeAt)
        }
        this.renderer.setPixelRatio(pixelRatio)
        if (!this.contextLost) this.applyResize()
      }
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
    this.renderer.render(this.scene, this.activeRenderCamera)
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
    if (this.activeCapture) return
    this.previewAuthoredCamera(null)
    this.cameras.setView(VIEW_DIRECTIONS[name])
  }

  /** Frames the model (or the current r) from the iso direction. */
  frame(): void {
    if (this.activeCapture) return
    this.previewAuthoredCamera(null)
    if (this.model) {
      const center = this.authoredCenter.clone().add(this.modelStage.position)
      this.controls.target.copy(center)
    }
    this.cameras.active.zoom = 1
    this.cameras.frame(this._r)
  }

  frameSelection(): boolean {
    const selected = this.selectedObject
    if (!selected || this.activeCapture) return false
    this.previewAuthoredCamera(null)
    this.model?.updateWorldMatrix(true, true)
    const box = measureNodeBounds(selected)
    const sphere = box.getBoundingSphere(new THREE.Sphere())
    if (box.isEmpty()) selected.getWorldPosition(sphere.center)
    this.cameras.frameRegion(sphere.center, Math.max(sphere.radius, this._r * 0.005))
    return true
  }

  readInspection(id: number): NodeInspection | null {
    const node = this.tree[id]
    const authored = this.authoredNodes.get(id)
    this.model?.updateWorldMatrix(true, true)
    return node && authored ? inspectNode(this.tree, node, authored) : null
  }

  readAssetBudget() {
    if (!this.lastStats || !this.model) return null
    const textureLimit =
      this.renderer instanceof THREE.WebGLRenderer
        ? this.renderer.capabilities.maxTextureSize
        : undefined
    return {
      stats: this.lastStats,
      ...assetBudget(this.tree, (id) => this.authoredNodes.get(id)?.materials ?? [], textureLimit),
    }
  }

  get previewDrawCalls(): number | null {
    return this.lastDrawCalls
  }

  private onPickDown = (event: PointerEvent): void => {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      this.cancelPick()
      return
    }
    this.pickDown = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }

  private onPickMove = (event: PointerEvent): void => {
    const down = this.pickDown
    if (down?.id !== event.pointerId) return
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) this.cancelPick()
  }

  private cancelPick = (): void => {
    this.pickDown = null
  }

  private onPickUp = (event: PointerEvent): void => {
    this.onPickMove(event)
    const pick = this.pickDown
    this.cancelPick()
    if (pick?.id !== event.pointerId) return
    const box = this.renderer.domElement.getBoundingClientRect()
    if (!box.width || !box.height) return
    const x = event.clientX - box.left
    const y = event.clientY - box.top
    if (
      x < 0 ||
      y < 0 ||
      x > box.width ||
      y > box.height ||
      this.gizmo.contains(x, y, box.width, box.height)
    )
      return
    this.pickMeshAt((x / box.width) * 2 - 1, 1 - (y / box.height) * 2)
  }

  /** Picks visible model meshes, never stage lights, ground, or overlays. */
  pickMeshAt(x: number, y: number): number | null {
    if (!this.model || this.contextLost || this.activeCapture) return null
    const camera = this.activeRenderCamera
    this.model.updateWorldMatrix(true, true)
    camera.updateMatrixWorld(true)
    const ray = new THREE.Raycaster()
    ray.layers.mask = camera.layers.mask
    ray.setFromCamera(new THREE.Vector2(x, y), camera)
    const targets: THREE.Object3D[] = []
    this.model.traverseVisible((object) => {
      const mesh = object as THREE.SkinnedMesh
      if (mesh.isSkinnedMesh) {
        mesh.computeBoundingSphere()
        // The raycast uses this box only if already calculated elsewhere.
        if (mesh.boundingBox) mesh.computeBoundingBox()
      }
      if (mesh.isMesh) targets.push(mesh)
    })
    const hits = ray.intersectObjects(targets, false)
    for (const hit of hits) {
      const mesh = hit.object as THREE.Mesh
      const material = Array.isArray(mesh.material)
        ? mesh.material[hit.face?.materialIndex ?? 0]
        : mesh.material
      if (!material?.visible) continue
      const depth = -hit.point.clone().applyMatrix4(camera.matrixWorldInverse).z
      if (depth < camera.near || depth > camera.far) continue
      const id = this.objectIds.get(hit.object)
      if (id !== undefined) {
        this.selectNode(id)
        return id
      }
    }
    return null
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
    const node = this.tree[id]
    if (!node) return
    this.selectedId = id
    this.options.onGraphChange?.(this.selectedId, this.isolatedId)
  }

  /** Isolates a subtree (Story 6.4); clicking the active isolate clears it. */
  isolate(id: number): void {
    const node = this.tree[id]
    if (!this.model) return
    const cur = this.isolatedId === id ? null : id
    this.isolatedId = cur
    isolateTo(this.model, cur === null ? null : (node?.object ?? null))
    this.options.onGraphChange?.(this.selectedId, this.isolatedId)
  }

  /** Toggles visibility of a subtree (Story 6.5). */
  toggleNodeVisibility(id: number): void {
    const node = this.tree[id]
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
    const node = this.selectedId === null ? undefined : this.tree[this.selectedId]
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
    if (this.disposed || this.activeCapture || this.contextLost || document.hidden) return
    // dt computed from a cached timestamp; clamped to avoid a huge spike after
    // a tab becomes visible again.
    const dt = this.lastTime < 0 ? 1 / 60 : Math.min((time - this.lastTime) / 1000, 0.1)
    this.lastTime = time
    this.animation.update(dt)
    this.controls.update()
    // Keep the selection bounding box in sync (Story 6.3) using the reused Box3.
    const boundsRoot = this.selectedObject ?? this.model
    if (boundsRoot && this.ground.boxHelper.visible) {
      this.ground.boxHelper.box.setFromObject(boundsRoot)
    }
    const camera = this.activeRenderCamera
    this.renderer.render(this.scene, camera)
    this.lastDrawCalls = this.renderer.info.render.calls
    const width = this.host.clientWidth || this.renderer.domElement.width
    const height = this.host.clientHeight || this.renderer.domElement.height
    this.gizmo.render(this.renderer, camera, width, height)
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
    if (!this.booted || this.activeCapture || this.contextLost) return
    const width = this.host.clientWidth
    const height = this.host.clientHeight
    this.renderer.setSize(Math.max(width, 1), Math.max(height, 1), false)
    this.cameras.setSize(Math.max(width, 1), Math.max(height, 1), this._r)
  }

  private onVisibilityChange = (): void => {
    // Loop resumes automatically via setAnimationLoop when visible again.
  }

  private onContextLost = (event: Event): void => {
    event.preventDefault()
    if (this.disposed) return
    this.contextLost = true
    this.interruptedCapture = this.activeCapture
    this.options.onStatus?.(
      'graphics context lost — waiting to restore, or reload the viewer',
      'warning',
    )
  }

  private onContextRestored = (): void => {
    if (this.disposed || !this.contextLost) return
    this.contextLost = false
    this.lastTime = -1
    if (this.renderer instanceof THREE.WebGLRenderer) {
      this.envResolver?.dispose()
      this.envResolver = new EnvironmentResolver(new THREE.PMREMGenerator(this.renderer))
      if (this.projectEnv) {
        this.projectEnv.target.dispose()
        try {
          this.projectEnv.target = this.envResolver.generateProjectTarget(this.projectEnv.source)
        } catch {
          this.projectEnv.source.dispose()
          this.projectEnv = null
          this.useProjectEnv = false
        }
      }
    }
    this.renderer.shadowMap.needsUpdate = true
    this.options.onContextRestored?.()
    this.applyResize()
    this.options.onStatus?.('graphics context restored', 'ok')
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
    this.animation.dispose()
    this.lastStats = null
    this.lastDrawCalls = null
    this.lastSize.set(0, 0, 0)
    releaseModelResources(this.ownedModelRoots, this.borrowedTextures())
    this.ownedModelRoots = []
    this.previewAuthoredCamera(null)
    this.modelLights.clear()
    this.model = null
    this.source = null
    this.tree = []
    this.objectIds.clear()
    this.authoredNodes.clear()
    this.fileName = ''
  }

  private borrowedTextures(): Set<THREE.Texture> {
    const textures = new Set<THREE.Texture>()
    if (this.matcapTexture) textures.add(this.matcapTexture)
    if (this.scene.environment) textures.add(this.scene.environment)
    if (this.projectEnv) {
      textures.add(this.projectEnv.source)
      textures.add(this.projectEnv.target.texture)
    }
    return textures
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.booted = false
    this.loadSeq++
    this.activeLoad?.abort()
    this.activeLoad = null
    this.activeCapture = null
    this.captureAspect = null
    this.interruptedCapture = null
    this.renderer?.setAnimationLoop(null)
    this.renderer?.domElement.removeEventListener('webglcontextlost', this.onContextLost)
    this.renderer?.domElement.removeEventListener('webglcontextrestored', this.onContextRestored)
    this.renderer?.domElement.removeEventListener('pointerdown', this.onPickDown)
    this.renderer?.domElement.removeEventListener('pointermove', this.onPickMove)
    this.renderer?.domElement.removeEventListener('pointerup', this.onPickUp)
    this.renderer?.domElement.removeEventListener('pointercancel', this.cancelPick)
    this.cancelPick()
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
    const contactMaterial = this.ground?.contact.material as THREE.MeshBasicMaterial | undefined
    contactMaterial?.map?.dispose()
    contactMaterial?.dispose()
    this.ground?.boxHelper.dispose()
    this.lights?.key.shadow.dispose()
    this.lightStage.clear()
    this.scene.clear()
    this.envResolver?.dispose()
    this.envResolver = null
    this.projectEnvLoad++
    this.projectEnv?.target.dispose()
    this.projectEnv?.source.dispose()
    this.projectEnv = null
    this.useProjectEnv = false
    for (const parser of this.parsers.values()) parser.dispose()
    this.parsers.clear()
    this.matcapTexture?.dispose()
    this.matcapTexture = null
    this.animation.dispose()
    // Release the WebGL context (Story 5.5); the FakeRenderer ignores this.
    ;(
      this.renderer as (ViewerRenderer & { forceContextLoss?: () => void }) | undefined
    )?.forceContextLoss?.()
  }
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  if (typeof err === 'string') return err
  return 'invalid glTF'
}
