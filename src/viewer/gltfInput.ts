import {
  checkImportSize,
  companionPath,
  companionSegments,
  MAX_IMPORT_BYTES,
  ModelImportError,
  ModelImportSizeError,
} from './modelSource'
import type { ModelDiagnostic, ModelParseOptions } from './modelSource'

interface ResourceDefinition {
  uri?: string
  name?: string
  mimeType?: string
}

export interface GltfManifest {
  asset?: { version?: string }
  buffers?: ResourceDefinition[]
  images?: ResourceDefinition[]
  extensionsRequired?: string[]
  extensionsUsed?: string[]
}

const GLB_MAGIC = 0x46546c67
const GLB_JSON = 0x4e4f534a

/** Read the JSON chunk without copying geometry or image chunks from large GLBs. */
export function readGltfManifest(buffer: ArrayBuffer): GltfManifest {
  const view = new DataView(buffer)
  let jsonBytes = new Uint8Array(buffer)
  if (view.byteLength >= 4 && view.getUint32(0, true) === GLB_MAGIC) {
    if (
      view.byteLength < 20 ||
      view.getUint32(4, true) !== 2 ||
      view.getUint32(8, true) !== view.byteLength ||
      view.getUint32(16, true) !== GLB_JSON
    ) {
      throw new Error('invalid glTF 2.0 binary header')
    }
    const size = view.getUint32(12, true)
    if (size > buffer.byteLength - 20 || size % 4) throw new Error('invalid GLB JSON chunk')
    jsonBytes = new Uint8Array(buffer, 20, size)
  }
  const json: GltfManifest | null = JSON.parse(
    new TextDecoder('utf-8', { fatal: true }).decode(jsonBytes),
  )
  if (!json || json.asset?.version !== '2.0') throw new Error('expected a glTF 2.0 asset')
  return json
}

// Capability list for the pinned GLTFLoader plus the decoder choices for this viewer.
const extensions = new Set([
  'KHR_draco_mesh_compression',
  'KHR_lights_punctual',
  'KHR_materials_anisotropy',
  'KHR_materials_clearcoat',
  'KHR_materials_dispersion',
  'KHR_materials_emissive_strength',
  'KHR_materials_ior',
  'KHR_materials_iridescence',
  'KHR_materials_sheen',
  'KHR_materials_specular',
  'KHR_materials_transmission',
  'KHR_materials_unlit',
  'KHR_materials_volume',
  'KHR_mesh_quantization',
  'KHR_texture_transform',
  'EXT_materials_bump',
  'EXT_mesh_gpu_instancing',
  'EXT_texture_avif',
  'EXT_texture_webp',
])

export function checkGltfExtensions(
  manifest: GltfManifest,
  capabilities: { ktx2: boolean; meshopt: boolean },
): ModelDiagnostic[] {
  const supported = (name: string) =>
    extensions.has(name) ||
    (capabilities.ktx2 && name === 'KHR_texture_basisu') ||
    (capabilities.meshopt && ['EXT_meshopt_compression', 'KHR_meshopt_compression'].includes(name))
  const diagnostic = (subject: string, required: boolean): ModelDiagnostic => ({
    code: 'unsupported-extension',
    subject,
    message:
      (required ? 'unsupported required extension ' : 'unsupported optional extension ') + subject,
  })
  const required = new Set(manifest.extensionsRequired ?? [])
  const unsupported = [...required].filter((name) => !supported(name))
  if (unsupported.length) {
    throw new ModelImportError(
      'unsupported required extensions: ' + unsupported.join(', '),
      unsupported.map((name) => diagnostic(name, true)),
    )
  }
  return [...new Set(manifest.extensionsUsed ?? [])]
    .filter((name) => !required.has(name) && !supported(name))
    .map((name) => diagnostic(name, false))
}

function baseType(path: string): string {
  const endings: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    ktx2: 'image/ktx2',
    webp: 'image/webp',
    avif: 'image/avif',
  }
  return endings[path.split('.').pop()?.toLowerCase() ?? ''] ?? 'application/octet-stream'
}

export interface GltfResources {
  diagnostics: ModelDiagnostic[]
  resolve(uri: string): string
  isUnavailable(uri?: string): boolean
  dispose(): void
}

const localData = (uri: string) => /^data:/i.test(uri)
const relinkHint = 'Open the asset with its companions or choose their project folder.'

export async function prepareGltfResources(
  manifest: GltfManifest,
  options: ModelParseOptions,
): Promise<GltfResources> {
  const entries = new Map<string, { id: string; uri: string; mimeType?: string }>()
  const add = (definitions: ResourceDefinition[], kind: string) => {
    definitions.forEach(({ uri, name, mimeType }, index) => {
      if (typeof uri !== 'string' || localData(uri)) return
      if (!entries.has(uri))
        entries.set(uri, { id: name || kind + ' ' + (index + 1), uri, mimeType })
    })
  }
  add(manifest.buffers ?? [], 'buffer')
  add(manifest.images ?? [], 'image')
  const diagnostics: ModelDiagnostic[] = []
  const bindings = new Map<string, string>()
  const unavailable = new Set<string>()
  const blobURLs = new Set<string>()
  const makeURL = (blob: Blob) => {
    const url = URL.createObjectURL(blob)
    blobURLs.add(url)
    return url
  }
  let unreadable: string | undefined
  const skipURL = () => (unreadable ??= makeURL(new Blob()))

  const dispose = () => {
    for (const url of blobURLs) URL.revokeObjectURL(url)
    blobURLs.clear()
  }

  try {
    const { signal } = options
    // Check shape before asking for a folder. A nested model may legitimately use ../,
    // which is checked against the actual selected root after permission is granted.
    const wantsFolder = [...entries.keys()].some((uri) => companionSegments(uri))
    const files = wantsFolder
      ? await options.source?.openResources?.(signal, options.interactive !== false)
      : undefined
    signal.throwIfAborted()
    if (entries.size) options.onProgress?.('resolving model resources…')
    let count = 0
    const companions = new Set<string>()
    let remainingBytes = MAX_IMPORT_BYTES - (options.byteLength ?? 0)
    for (const item of entries.values()) {
      signal.throwIfAborted()
      const path = companionPath(files?.modelPath ?? 'model.gltf', item.uri)
      if (!path) {
        diagnostics.push({
          code: 'blocked-resource',
          subject: item.id,
          message:
            'blocked an external or out-of-folder reference for ' +
            item.id +
            (files ? '' : '. ' + relinkHint),
        })
        unavailable.add(item.uri)
        bindings.set(item.uri, skipURL())
      } else {
        if (files) companions.add(path)
        let blob: Blob | null = null
        try {
          blob = (await files?.read(path, signal, remainingBytes)) ?? null
        } catch (error) {
          signal.throwIfAborted()
          if (error instanceof ModelImportSizeError) throw error
        }
        signal.throwIfAborted()
        if (!blob) {
          diagnostics.push({
            code: 'missing-resource',
            subject: path,
            message: 'missing or unreadable ' + path,
          })
          unavailable.add(item.uri)
          bindings.set(item.uri, skipURL())
        } else {
          checkImportSize(blob.size, remainingBytes)
          remainingBytes -= blob.size
          bindings.set(
            item.uri,
            makeURL(blob.type ? blob : blob.slice(0, blob.size, item.mimeType || baseType(path))),
          )
        }
      }
      count++
      options.onProgress?.('resolving model resources ' + count + '/' + entries.size + '…')
    }
    signal.throwIfAborted()
    options.source?.watchCompanions?.(companions)
    return {
      diagnostics,
      resolve(uri) {
        const approved = bindings.get(uri)
        if (approved) return approved
        // GLTFLoader creates object URLs for embedded image buffer views. An authored
        // blob URI was already bound to an unreadable URL above.
        if (uri.startsWith('blob:')) {
          blobURLs.add(uri)
          return uri
        }
        if (localData(uri)) return uri
        return skipURL()
      },
      isUnavailable: (uri) => uri !== undefined && unavailable.has(uri),
      dispose,
    }
  } catch (error) {
    dispose()
    throw error
  }
}

export function failedGltfImport(error: unknown, diagnostics: ModelDiagnostic[]): unknown {
  if (!diagnostics.length) return error
  const first = diagnostics[0]!
  const hint = diagnostics.some((item) => item.code === 'missing-resource') ? '. ' + relinkHint : ''
  return new ModelImportError(first.message + hint, diagnostics)
}
