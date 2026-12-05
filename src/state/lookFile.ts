import { LOOK_KEYS, type Look, type LookKey } from './look'

export const MAX_LOOK_FILE_BYTES = 64 * 1024

const ranges: Partial<Record<LookKey, readonly [number, number]>> = {
  envInt: [0, 4],
  envRot: [0, 360],
  bgBlur: [0, 1],
  exposure: [0, 3],
  keyInt: [0, 12],
  fillInt: [0, 12],
  rimInt: [0, 16],
  ambInt: [0, 3],
  keyAz: [0, 360],
  fillAz: [0, 360],
  rimAz: [0, 360],
  keyEl: [-20, 89],
  fillEl: [-20, 89],
  rimEl: [-20, 89],
  shOpacity: [0, 1],
  shRadius: [0, 12],
  shBias: [-0.005, 0],
}
const enums: Partial<Record<LookKey, readonly string[]>> = {
  env: ['studio', 'softbox', 'sunset', 'overcast', 'night', 'none'],
  bg: ['env', 'color', 'grad'],
  tone: ['AgX', 'ACESFilmic', 'Neutral', 'Reinhard', 'Cineon', 'Linear', 'None'],
  rig: ['three', 'product', 'tech', 'day', 'night', 'drama'],
  shQuality: ['hard', 'soft', 'ultra'],
}
const colors: readonly LookKey[] = ['bgCol', 'keyCol', 'fillCol', 'rimCol']

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export function encodeLookFile(look: Look): Uint8Array<ArrayBuffer> {
  // Explicitly enumerate look keys even if a caller passes a larger state object.
  const portable = Object.fromEntries(LOOK_KEYS.map((key) => [key, look[key]]))
  return new TextEncoder().encode(
    JSON.stringify({ format: 'glbviewer-look', version: 1, look: portable }, null, 2) + '\n',
  )
}

export function decodeLookFile(bytes: Uint8Array): Partial<Look> {
  if (bytes.length > MAX_LOOK_FILE_BYTES) throw new Error('look file exceeds 64 KB')
  const document: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  if (!isRecord(document) || document.format !== 'glbviewer-look')
    throw new Error('not a GLB Viewer look')
  if (document.version !== 1) throw new Error('unsupported look file version')
  return decodeLookSettings(document.look)
}

export function decodeLookSettings(document: unknown): Partial<Look> {
  if (!isRecord(document)) throw new Error('look file is missing its look settings')

  const output: Partial<Record<LookKey, Look[LookKey]>> = {}
  for (const key of LOOK_KEYS) {
    if (!Object.hasOwn(document, key)) continue
    const value = document[key]
    const range = ranges[key]
    const choices = enums[key]
    const valid = range
      ? typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= range[0] &&
        value <= range[1]
      : choices
        ? typeof value === 'string' && choices.includes(value)
        : colors.includes(key)
          ? typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
          : typeof value === 'boolean'
    if (!valid) throw new Error('invalid look setting: ' + key)
    output[key] = value as Look[LookKey]
  }
  if (!Object.keys(output).length) throw new Error('look has no recognized settings')
  return output as Partial<Look>
}
