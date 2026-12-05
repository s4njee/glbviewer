import { isTauri } from '@tauri-apps/api/core'
import { basename, dirname, join, resolve, sep } from '@tauri-apps/api/path'
import { open, save } from '@tauri-apps/plugin-dialog'
import { lstat, readFile, stat, writeFile } from '@tauri-apps/plugin-fs'
import type { FileInfo } from '@tauri-apps/plugin-fs'
import { MODEL_EXTENSIONS } from '../viewer/formats'
import { dataUrlToBytes } from '../export/bytes'
import {
  checkImportSize,
  importCancelled,
  type ModelResources,
  type ModelSource,
} from '../viewer/modelSource'
import { MAX_LOOK_FILE_BYTES } from '../state/lookFile'
import { MAX_SESSION_BYTES } from '../state/sessionFile'
import { MAX_ENVIRONMENT_BYTES } from '../viewer/projectEnvironment'

export { isTauri as isDesktop }

export async function openDesktopSession() {
  const path = await open({
    title: 'Open review session',
    filters: [{ name: 'Review session JSON', extensions: ['json'] }],
  })
  if (typeof path !== 'string') return null
  if ((await stat(path)).size > MAX_SESSION_BYTES) throw new Error('Session file exceeds 128 KiB')
  return { bytes: await readFile(path), folder: await dirname(path) }
}

export async function sessionModelSuggestion(folder: string | null, relative: string) {
  return folder ? join(folder, relative) : undefined
}

export async function openDesktopEnvironment(): Promise<ModelSource | null> {
  const path = await open({
    title: 'Open an HDR environment',
    filters: [{ name: 'HDR environment', extensions: ['hdr', 'exr'] }],
  })
  if (typeof path !== 'string') return null
  const size = (await stat(path)).size
  if (size > MAX_ENVIRONMENT_BYTES) throw new Error('Environment file exceeds 96 MiB')
  return {
    name: await basename(path),
    size,
    async arrayBuffer() {
      return (await readFile(path)).slice().buffer
    },
  }
}

type ExportFormat = 'png' | 'gif' | 'webp' | 'json' | 'js' | 'zip'
export type ExportData = Uint8Array | string

const labels: Record<ExportFormat, string> = {
  png: 'PNG image',
  gif: 'GIF animation',
  webp: 'WebP animation',
  json: 'Look JSON',
  js: 'three.js setup',
  zip: 'review bundle',
}

const mime = (format: ExportFormat): string =>
  format === 'json'
    ? 'application/json'
    : format === 'js'
      ? 'text/javascript'
      : format === 'zip'
        ? 'application/zip'
        : 'image/' + format

export async function openDesktopLook(): Promise<Uint8Array | null> {
  const path = await open({
    title: 'Import look',
    filters: [{ name: 'Look JSON', extensions: ['json'] }],
  })
  if (!path) return null
  if ((await stat(path)).size > MAX_LOOK_FILE_BYTES) throw new Error('look file exceeds 64 KB')
  return readFile(path)
}

export interface RecentModel {
  path: string
  name: string
}

export interface DesktopModelSource extends ModelSource {
  recent: RecentModel
  revision(): Promise<ReadonlyMap<string, string>>
}

export function isDesktopModel(source: ModelSource | null): source is DesktopModelSource {
  return source !== null && 'recent' in source && typeof source.revision === 'function'
}

export async function openDesktopModel(defaultPath?: string): Promise<DesktopModelSource | null> {
  const path = await open({
    title: 'Open model',
    filters: [{ name: '3D models', extensions: MODEL_EXTENSIONS.map((ext) => ext.slice(1)) }],
    ...(defaultPath ? { defaultPath } : {}),
  })
  if (!path) return null
  const name = await basename(path)
  let resources: ModelResources | undefined
  const tracked = new Map<string, () => Promise<FileInfo | null>>([
    ['model', () => lstat(path).catch(() => null)],
  ])
  return {
    name,
    recent: { name, path },
    watchCompanions(paths) {
      for (const key of tracked.keys()) {
        if (key.startsWith('companion:') && !paths.has(key.slice('companion:'.length)))
          tracked.delete(key)
      }
    },
    // Let the viewer claim the load before reading large files.
    async arrayBuffer(limit) {
      checkImportSize((await stat(path)).size, limit)
      return (await readFile(path)).slice().buffer
    },
    async revision() {
      const keys = [...tracked.entries()]
      const result = new Map<string, string>()
      for (let i = 0; i < keys.length; i += 12) {
        await Promise.all(
          keys.slice(i, i + 12).map(async ([key, info]) => {
            const file = await info()
            // The inode catches atomic replacement even if the exporter preserved mtime.
            result.set(
              key,
              file
                ? JSON.stringify([
                    file.dev,
                    file.ino,
                    file.size,
                    file.mtime,
                    file.isFile,
                    file.isSymlink,
                  ])
                : 'missing',
            )
          }),
        )
      }
      return result
    },
    async openResources(signal, interactive = true) {
      if (resources) return resources
      if (!interactive) return undefined
      const folder = await open({
        title: 'Choose the model’s project folder',
        defaultPath: await dirname(path),
        directory: true,
        recursive: true,
      })
      if (!folder) throw importCancelled()
      signal.throwIfAborted()
      const [root, model] = await Promise.all([resolve(folder), resolve(path)])
      const separator = sep()
      const prefix = root.endsWith(separator) ? root : root + separator
      const compare = (value: string) => (separator === '\\' ? value.toLowerCase() : value)
      if (!compare(model).startsWith(compare(prefix))) {
        throw new Error('Choose a project folder containing the model.')
      }
      resources = {
        modelPath: model.slice(prefix.length).split(separator).join('/'),
        async read(local, signal, remainingBytes) {
          const parts = local.split('/')
          const lookup = async (request?: AbortSignal) => {
            let candidate = root
            let info: FileInfo | null = null
            try {
              for (const segment of parts) {
                request?.throwIfAborted()
                candidate = await join(candidate, segment)
                // Revalidate the chain on each read and metadata poll.
                info = await lstat(candidate)
                if (info.isSymlink) return null
              }
            } catch {
              request?.throwIfAborted()
              return null
            }
            return info?.isFile ? { candidate, info } : null
          }
          tracked.set('companion:' + local, async () => (await lookup())?.info ?? null)
          const match = await lookup(signal)
          if (!match) return null
          checkImportSize(match.info.size, remainingBytes)
          signal.throwIfAborted()
          const bytes = await readFile(match.candidate)
          signal.throwIfAborted()
          return new Blob([bytes.slice().buffer])
        },
      }
      return resources
    },
  }
}

function browserDownload(fileName: string, format: ExportFormat, data: ExportData): void {
  const url =
    typeof data === 'string'
      ? data
      : URL.createObjectURL(new Blob([new Uint8Array(data)], { type: mime(format) }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const asBytes = (data: ExportData) => (typeof data === 'string' ? dataUrlToBytes(data) : data)

/** Ask for a destination before encoding. Dismissing the dialog is not an error. */
export async function chooseExportFile(
  fileName: string,
  format: ExportFormat,
  label = labels[format],
) {
  if (!isTauri()) return (data: ExportData) => browserDownload(fileName, format, data)
  const path = await save({
    title: `Save ${label}`,
    defaultPath: fileName,
    filters: [{ name: label, extensions: [format] }],
  })
  if (!path) return null
  return (data: ExportData) => writeFile(path, asBytes(data))
}

/** One folder dialog for the entire filmstrip. Do not overwrite existing frames. */
export async function chooseKeyframeFolder() {
  if (!isTauri()) return (name: string, data: ExportData) => browserDownload(name, 'png', data)
  const directory = await open({ title: 'Choose a folder for keyframe PNGs', directory: true })
  if (!directory) return null
  return async (name: string, data: ExportData) =>
    writeFile(await join(directory, name), asBytes(data), { createNew: true })
}
