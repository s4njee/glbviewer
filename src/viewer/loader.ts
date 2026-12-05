import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {
  checkGltfExtensions,
  failedGltfImport,
  prepareGltfResources,
  readGltfManifest,
} from './gltfInput'
import type { ModelDiagnostic, ModelParseOptions } from './modelSource'

export interface ModelParseResult {
  scene: THREE.Group
  /** All roots owned by this import, including glTF scenes not on display. */
  ownedScenes?: readonly THREE.Group[]
  animations: THREE.AnimationClip[]
  diagnostics?: ModelDiagnostic[]
}

/** Adapter used by all model loaders, including the test renderer and parsers. */
export interface ModelParser {
  parse(
    buffer: ArrayBuffer,
    onLoad: (result: ModelParseResult) => void,
    onError: (error: unknown) => void,
    options?: ModelParseOptions,
  ): void
  dispose(): void
}

// KTX2Loader does not guarantee an error callback if a worker fails during
// startup. Bound each texture load so a dead worker cannot hang the import.
class ScopedKtx2Loader extends KTX2Loader {
  constructor(
    manager: THREE.LoadingManager,
    private readonly signal: AbortSignal,
  ) {
    super(manager)
  }

  override load(
    url: string,
    onLoad: (texture: THREE.CompressedTexture) => void,
    onProgress?: (event: ProgressEvent) => void,
    onError?: (error: unknown) => void,
  ): void {
    let finished = false
    const cleanup = () => {
      if (finished) return false
      finished = true
      clearTimeout(timeout)
      this.signal.removeEventListener('abort', abort)
      return true
    }
    const fail = (error: unknown) => {
      if (cleanup()) onError?.(error)
    }
    const abort = () => fail(this.signal.reason)
    const timeout = setTimeout(() => fail(new Error('KTX2 transcoder timed out')), 60_000)
    if (this.signal.aborted) {
      abort()
      return
    }
    this.signal.addEventListener('abort', abort, { once: true })
    try {
      super.load(
        url,
        (texture) => {
          if (cleanup()) onLoad(texture)
          else texture.dispose()
        },
        onProgress,
        fail,
      )
    } catch (error) {
      fail(error)
    }
  }
}

/** Each glTF load gets an independent resource scope, diagnostics and abort signal. */
export function createGltfParser(renderer?: THREE.WebGLRenderer): ModelParser {
  const draco = new DRACOLoader()
  draco.setDecoderPath(import.meta.env.BASE_URL + 'draco/')

  const parse = async (
    buffer: ArrayBuffer,
    options: ModelParseOptions,
  ): Promise<ModelParseResult> => {
    const manifest = readGltfManifest(buffer)
    const extensionWarnings = checkGltfExtensions(manifest, {
      ktx2: Boolean(renderer),
      meshopt: MeshoptDecoder.supported,
    })
    const resources = await prepareGltfResources(manifest, options)
    const diagnostics = [...resources.diagnostics, ...extensionWarnings]
    const manager = new THREE.LoadingManager()
    manager.setURLModifier(resources.resolve)
    const loader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)
    let ktx: KTX2Loader | undefined
    let ktxManager: THREE.LoadingManager | undefined
    const abort = () => {
      manager.abort()
      ktxManager?.abort()
    }

    try {
      options.signal.throwIfAborted()
      options.signal.addEventListener('abort', abort, { once: true })
      if (renderer && manifest.extensionsUsed?.includes('KHR_texture_basisu')) {
        const decoderPath = import.meta.env.BASE_URL + 'basis/'
        // The model scope cannot make arbitrary requests. Transcoder assets are
        // fixed local application resources, independent of the model folder.
        ktxManager = new THREE.LoadingManager()
        ktxManager.setURLModifier((url) =>
          url === decoderPath + 'basis_transcoder.js' ||
          url === decoderPath + 'basis_transcoder.wasm'
            ? url
            : resources.resolve(url),
        )
        ktx = new ScopedKtx2Loader(ktxManager, options.signal)
          .setTranscoderPath(decoderPath)
          .detectSupport(renderer)
        loader.setKTX2Loader(ktx)
      }
      const reportedImages = new Set<number>()
      loader.register((parser) => {
        const loadImageSource = parser.loadImageSource.bind(parser)
        parser.loadImageSource = (index, imageLoader) =>
          loadImageSource(index, imageLoader).catch((error: unknown) => {
            const source = manifest.images?.[index]
            if (
              !options.signal.aborted &&
              !reportedImages.has(index) &&
              !resources.isUnavailable(source?.uri)
            ) {
              reportedImages.add(index)
              const subject = source?.name || 'image ' + (index + 1)
              diagnostics.push({
                code: 'decode-resource',
                subject,
                message: 'could not decode ' + subject,
              })
            }
            throw error
          })
        return { name: 'GLB_VIEW_asset_diagnostics' }
      })
      options.onProgress?.('decoding model…')
      const gltf = await loader.parseAsync(buffer, '')
      return {
        scene: gltf.scene,
        ownedScenes: gltf.scenes,
        animations: gltf.animations,
        diagnostics,
      }
    } catch (error) {
      throw failedGltfImport(error, diagnostics)
    } finally {
      options.signal.removeEventListener('abort', abort)
      ktx?.dispose()
      resources.dispose()
    }
  }

  return {
    parse(buffer, onLoad, onError, options = { signal: new AbortController().signal }) {
      void parse(buffer, options).then(onLoad, onError)
    },
    dispose() {
      draco.dispose()
    },
  }
}
