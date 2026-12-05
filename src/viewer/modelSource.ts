export const MAX_IMPORT_BYTES = 512 * 1024 * 1024

export class ModelImportSizeError extends Error {
  constructor() {
    super('model and its companions exceed the 512 MiB import limit')
  }
}

export function checkImportSize(bytes: number, limit = MAX_IMPORT_BYTES): void {
  if (bytes > limit) throw new ModelImportSizeError()
}

/** A user-selected file set, addressed by slash-separated paths below its root. */
export interface ModelResources {
  modelPath: string
  read(path: string, signal: AbortSignal, remainingBytes: number): Promise<Blob | null>
}

export interface ModelSource extends Pick<File, 'name'> {
  size?: number
  arrayBuffer(limit?: number): Promise<ArrayBuffer>
  /** Ask for companions only when a glTF actually references sidecars. */
  openResources?(signal: AbortSignal, interactive?: boolean): Promise<ModelResources | undefined>
  /** Reopenable sources expose file metadata. A browser File is a static snapshot. */
  revision?(): Promise<ReadonlyMap<string, string>>
  watchCompanions?(paths: ReadonlySet<string>): void
}

export interface ModelDiagnostic {
  code: 'missing-resource' | 'blocked-resource' | 'decode-resource' | 'unsupported-extension'
  subject: string
  message: string
}

export class ModelImportError extends Error {
  constructor(
    message: string,
    readonly diagnostics: readonly ModelDiagnostic[],
  ) {
    super(message)
  }
}

export interface ModelParseOptions {
  source?: ModelSource
  byteLength?: number
  interactive?: boolean
  signal: AbortSignal
  onProgress?(message: string): void
}

export function importCancelled(): DOMException {
  return new DOMException('Model load cancelled', 'AbortError')
}

/** Decode path segments independently. This is not a general-purpose URL parser. */
export function companionSegments(uri: string): string[] | null {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(uri) || /[\\?#\p{Cc}]/u.test(uri)) return null
  try {
    const parts = uri.split('/').map(decodeURIComponent)
    for (const part of parts) {
      // Separators must be literal. Colons can denote drive paths or Windows alternate streams.
      if (/[/\\:\p{Cc}]/u.test(part)) return null
      // Windows also normalizes names ending in dots/spaces before opening them.
      if (part !== '.' && part !== '..' && /[. ]$/.test(part)) return null
    }
    return parts.some((part) => part && part !== '.' && part !== '..') ? parts : null
  } catch {
    return null
  }
}

/** Join a glTF URI to its file's directory without crossing the selected root. */
export function companionPath(modelPath: string, uri: string): string | null {
  const parts = companionSegments(uri)
  if (!parts) return null
  const parent = modelPath.split('/').slice(0, -1)
  for (const part of parts) {
    if (part === '..') {
      if (!parent.length) return null
      parent.pop()
    } else if (part && part !== '.') {
      parent.push(part)
    }
  }
  return parent.join('/') || null
}

export function modelSourceFromFiles(model: File, files: readonly File[]): ModelSource {
  const key = (file: File) => file.webkitRelativePath || file.name
  const byPath = new Map<string, File | null>()
  for (const file of files) {
    // A flat selection can include identically named files from different folders.
    const path = key(file)
    if (byPath.get(path) !== file) byPath.set(path, byPath.has(path) ? null : file)
  }
  return {
    name: model.name,
    size: model.size,
    arrayBuffer: () => model.arrayBuffer(),
    ...(files.length > 1 || model.webkitRelativePath
      ? {
          async openResources() {
            return {
              modelPath: key(model),
              async read(path, signal) {
                signal.throwIfAborted()
                return byPath.get(path) ?? null
              },
            }
          },
        }
      : {}),
  }
}
