import type { RigName, State } from '../state/types'

/** The look-key subset a rig preset sets. */
type RigPatch = Partial<
  Pick<
    State,
    | 'rig'
    | 'env'
    | 'envInt'
    | 'tone'
    | 'exposure'
    | 'keyOn'
    | 'keyInt'
    | 'keyAz'
    | 'keyEl'
    | 'keyCol'
    | 'fillOn'
    | 'fillInt'
    | 'fillAz'
    | 'fillEl'
    | 'fillCol'
    | 'rimOn'
    | 'rimInt'
    | 'rimAz'
    | 'rimEl'
    | 'rimCol'
    | 'ambInt'
    | 'shOpacity'
  >
>

/**
 * The six lighting rig presets (Story 9.1), transcribed from the reference
 * file. Each preset sets environment, tone curve, exposure, all three lights,
 * ambient, and shadow opacity together.
 */
export const RIG_PRESETS: Record<RigName, RigPatch> = {
  three: {
    rig: 'three',
    env: 'studio',
    envInt: 0.55,
    tone: 'ACESFilmic',
    exposure: 1.05,
    keyOn: true,
    keyInt: 4.2,
    keyAz: 42,
    keyEl: 40,
    keyCol: '#fff4e8',
    fillOn: true,
    fillInt: 1.2,
    fillAz: 305,
    fillEl: 16,
    fillCol: '#d5e3ff',
    rimOn: true,
    rimInt: 5,
    rimAz: 195,
    rimEl: 38,
    rimCol: '#ffffff',
    ambInt: 0.12,
    shOpacity: 0.38,
  },
  product: {
    rig: 'product',
    env: 'softbox',
    envInt: 1.35,
    tone: 'AgX',
    exposure: 1.15,
    keyOn: true,
    keyInt: 2.1,
    keyAz: 35,
    keyEl: 48,
    keyCol: '#ffffff',
    fillOn: true,
    fillInt: 0.9,
    fillAz: 300,
    fillEl: 22,
    fillCol: '#eef3ff',
    rimOn: false,
    rimInt: 2,
    rimAz: 190,
    rimEl: 30,
    rimCol: '#ffffff',
    ambInt: 0.2,
    shOpacity: 0.22,
  },
  tech: {
    rig: 'tech',
    env: 'none',
    envInt: 1,
    tone: 'None',
    exposure: 1,
    keyOn: true,
    keyInt: 2.4,
    keyAz: 30,
    keyEl: 55,
    keyCol: '#ffffff',
    fillOn: true,
    fillInt: 2,
    fillAz: 210,
    fillEl: 25,
    fillCol: '#ffffff',
    rimOn: true,
    rimInt: 1.6,
    rimAz: 120,
    rimEl: 5,
    rimCol: '#ffffff',
    ambInt: 1.1,
    shOpacity: 0.12,
  },
  day: {
    rig: 'day',
    env: 'sunset',
    envInt: 1.5,
    tone: 'ACESFilmic',
    exposure: 1,
    keyOn: true,
    keyInt: 5.5,
    keyAz: 62,
    keyEl: 30,
    keyCol: '#ffdcb0',
    fillOn: true,
    fillInt: 1.4,
    fillAz: 250,
    fillEl: 40,
    fillCol: '#bcd4ff',
    rimOn: true,
    rimInt: 2.5,
    rimAz: 170,
    rimEl: 12,
    rimCol: '#ffd9a8',
    ambInt: 0.15,
    shOpacity: 0.45,
  },
  night: {
    rig: 'night',
    env: 'night',
    envInt: 1.8,
    tone: 'AgX',
    exposure: 1.5,
    keyOn: true,
    keyInt: 0.9,
    keyAz: 40,
    keyEl: 30,
    keyCol: '#7f95c8',
    fillOn: false,
    fillInt: 0.4,
    fillAz: 300,
    fillEl: 20,
    fillCol: '#8fb6ff',
    rimOn: true,
    rimInt: 9,
    rimAz: 200,
    rimEl: 22,
    rimCol: '#bcd8ff',
    ambInt: 0.05,
    shOpacity: 0.5,
  },
  drama: {
    rig: 'drama',
    env: 'none',
    envInt: 0.3,
    tone: 'AgX',
    exposure: 1.2,
    keyOn: true,
    keyInt: 8,
    keyAz: 55,
    keyEl: 55,
    keyCol: '#fff2df',
    fillOn: false,
    fillInt: 0,
    fillAz: 300,
    fillEl: 20,
    fillCol: '#ffffff',
    rimOn: true,
    rimInt: 3,
    rimAz: 210,
    rimEl: 10,
    rimCol: '#8fb6ff',
    ambInt: 0.03,
    shOpacity: 0.6,
  },
}

/**
 * Applies a rig preset to a state object and returns the resulting state.
 * Setting a key to its current value is a no-op, so applying the same preset
 * twice leaves the state unchanged.
 */
export function applyRigPreset(state: State, rig: RigName): State {
  const next = { ...state }
  const patch = RIG_PRESETS[rig] as Record<string, unknown>
  for (const key of Object.keys(patch)) {
    ;(next as unknown as Record<string, unknown>)[key] = patch[key]
  }
  return next
}
