import { createGltfParser, type ModelParser } from './loader'
import type { WebGLRenderer } from 'three'
import { createFbxParser, createObjParser, createStlParser, createUsdzParser } from './parsers'

export interface ModelFormat {
  /** Lower-case extension including the dot, e.g. `.fbx`. */
  ext: string
  /** Shown in status messages. */
  label: string
  /**
   * Formats sharing a key share one parser instance — `.glb` and `.gltf` are
   * one loader, and one Draco worker pool.
   */
  key: string
  /**
   * Returns the parser, or a promise for it. glTF is the primary format and
   * stays statically imported so the common path never waits on a chunk; every
   * added format is code-split behind a dynamic import and costs nothing until
   * a file of that type is actually opened (backlog F-5).
   */
  createParser: (renderer?: WebGLRenderer) => ModelParser | Promise<ModelParser>
}

export const MODEL_FORMATS: readonly ModelFormat[] = [
  { ext: '.glb', label: 'glTF', key: 'gltf', createParser: createGltfParser },
  { ext: '.gltf', label: 'glTF', key: 'gltf', createParser: createGltfParser },
  { ext: '.fbx', label: 'FBX', key: 'fbx', createParser: createFbxParser },
  { ext: '.obj', label: 'OBJ', key: 'obj', createParser: createObjParser },
  { ext: '.stl', label: 'STL', key: 'stl', createParser: createStlParser },
  { ext: '.usdz', label: 'USDZ', key: 'usdz', createParser: createUsdzParser },
]

/** Every accepted extension, in menu order. */
export const MODEL_EXTENSIONS: readonly string[] = MODEL_FORMATS.map((f) => f.ext)

/** Value for the file input's `accept` attribute. */
export const ACCEPT_ATTR = MODEL_EXTENSIONS.join(',')

/** Human-readable list for prompts and errors: `.glb / .gltf / .fbx / …`. */
export const SUPPORTED_LIST = MODEL_EXTENSIONS.join(' / ')

/** The format a file name maps to, or null when the extension is unsupported. */
export function formatFor(fileName: string): ModelFormat | null {
  const lower = fileName.toLowerCase()
  return MODEL_FORMATS.find((f) => lower.endsWith(f.ext)) ?? null
}

/** Shared stem for PNG, filmstrip and animated exports. */
export function modelStem(fileName: string): string {
  const name = fileName.replace(/ \(procedural\)$/, '')
  const extension = formatFor(name)?.ext
  const stem = extension ? name.slice(0, -extension.length) : name
  return stem.replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').trim() || 'view'
}
