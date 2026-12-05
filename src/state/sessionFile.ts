import type { CameraBookmark, CameraView } from '../viewer/cameras'
import { companionPath } from '../viewer/modelSource'
import { isProjectEnvironmentUrl } from '../viewer/projectEnvironment'
import { formatFor } from '../viewer/formats'
import type { Look } from './look'
import { decodeLookSettings } from './lookFile'

export const MAX_SESSION_BYTES = 128 * 1024
export interface ReviewSession {
  format: 'glbviewer-session'
  version: 1
  model: string
  look: Partial<Look>
  orbit: CameraView
  bookmarks: CameraBookmark[]
  clip: { name: string; index: number; time: number; playing: boolean } | null
  authoredCamera: string | null
  placement: 'preview' | 'original'
  lights: { studio: boolean; authored: boolean }
  material: {
    mode: 'original' | 'clay' | 'wire' | 'matcap' | 'normal' | 'unlit'
    metal: number
    rough: number
  }
  environment: string | null
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const finite = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
const readVector = (v: unknown): [number, number, number] | null =>
  Array.isArray(v) && v.length === 3 && v.every((n) => finite(n, -1e12, 1e12))
    ? [v[0]!, v[1]!, v[2]!]
    : null

/** A session can suggest a model below itself, never an absolute or escaping path. */
export function sessionModelPath(reference: string): string | null {
  const path = reference.length <= 1024 ? companionPath('review.json', reference) : null
  return path && formatFor(path) ? path : null
}

function readView(raw: unknown): CameraView {
  if (!isRecord(raw)) throw new Error('Session camera is missing')
  const { mode, fov, zoom, orthoHeight } = raw
  const eye = readVector(raw.eye)
  const target = readVector(raw.target)
  if (
    (mode !== 'orthographic' && mode !== 'perspective') ||
    !eye ||
    !target ||
    !finite(fov, 1, 179) ||
    !finite(zoom, 1e-9, 1e12) ||
    !finite(orthoHeight, 1e-12, 1e12)
  )
    throw new Error('Session camera is invalid')
  return { mode, eye, target, fov, zoom, orthoHeight }
}

export function decodeSessionFile(bytes: Uint8Array): ReviewSession {
  if (bytes.byteLength > MAX_SESSION_BYTES) throw new Error('Session file exceeds 128 KiB')
  const data: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  if (!isRecord(data) || data.format !== 'glbviewer-session')
    throw new Error('Not a GLB Viewer review session')
  if (data.version !== 1 && data.version !== 0)
    throw new Error('Unsupported review session version')
  // Session draft v0 used modelPath and camera, with no per-source flags.
  const model = data.version === 0 ? data.modelPath : data.model
  const orbit = readView(data.version === 0 ? data.camera : data.orbit)
  if (typeof model !== 'string' || !sessionModelPath(model))
    throw new Error('Session model must be a project-relative path')
  const material = data.material
  const modes = ['original', 'clay', 'wire', 'matcap', 'normal', 'unlit'] as const
  const mode = modes.find((item) => isRecord(material) && material.mode === item) ?? 'original'
  const lights = data.lights
  const bookmarks: CameraBookmark[] = []
  if (Array.isArray(data.bookmarks))
    for (const item of data.bookmarks.slice(0, 20)) {
      if (
        !isRecord(item) ||
        typeof item.name !== 'string' ||
        !item.name.trim() ||
        item.name.length > 80
      )
        throw new Error('Invalid camera bookmark')
      bookmarks.push({ name: item.name, view: readView(item.view) })
    }
  const clip = data.clip
  if (
    clip != null &&
    (!isRecord(clip) ||
      typeof clip.name !== 'string' ||
      clip.name.length > 1024 ||
      !finite(clip.time, 0, 1e9) ||
      !Number.isInteger(clip.index) ||
      !finite(clip.index, 0, 32767) ||
      typeof clip.playing !== 'boolean')
  )
    throw new Error('Invalid session playback')
  const env = data.environment
  if (env != null && (typeof env !== 'string' || !isProjectEnvironmentUrl(env)))
    throw new Error('Session environment must be a relative HDR or EXR URL')
  const authored = data.authoredCamera
  const authoredCamera =
    typeof authored === 'string' &&
    authored.length <= 1024 &&
    /^scene(?:\.children\[\d{1,6}\])*$/.test(authored)
      ? authored
      : null
  return {
    format: 'glbviewer-session',
    version: 1,
    model,
    look: decodeLookSettings(data.look),
    orbit,
    bookmarks,
    clip: clip == null ? null : (clip as ReviewSession['clip']),
    placement: data.placement === 'original' ? 'original' : 'preview',
    authoredCamera,
    lights: {
      studio: !isRecord(lights) || lights.studio !== false,
      authored: isRecord(lights) && lights.authored === true,
    },
    material: {
      mode,
      metal: isRecord(material) && finite(material.metal, -1, 1) ? material.metal : 0,
      rough: isRecord(material) && finite(material.rough, -1, 1) ? material.rough : 0,
    },
    environment: typeof env === 'string' ? env : null,
  }
}

export function encodeSessionFile(session: ReviewSession): Uint8Array<ArrayBuffer> {
  const bytes = new TextEncoder().encode(JSON.stringify(session, null, 2) + '\n')
  decodeSessionFile(bytes)
  return bytes
}
