import type { State } from './types'

/**
 * The exact 32 look-bearing keys from §9 of the design handoff. A look is
 * portable — it captures environment, lights, shadows, and tone mapping, and
 * deliberately excludes the camera, the model, and the material override.
 * Declared once as a `readonly` tuple so adding a lighting control without
 * wiring it into A/B / saved looks is a compile error.
 */
export const LOOK_KEYS = [
  'env',
  'envInt',
  'envRot',
  'bg',
  'bgCol',
  'bgBlur',
  'tone',
  'exposure',
  'rig',
  'keyOn',
  'keyInt',
  'keyAz',
  'keyEl',
  'keyCol',
  'fillOn',
  'fillInt',
  'fillAz',
  'fillEl',
  'fillCol',
  'rimOn',
  'rimInt',
  'rimAz',
  'rimEl',
  'rimCol',
  'ambInt',
  'shadow',
  'shQuality',
  'shOpacity',
  'shRadius',
  'shBias',
  'contact',
  'grid',
] as const

export type LookKey = (typeof LOOK_KEYS)[number]

/** Derived — not hand-written — so it can never drift from LOOK_KEYS. */
export type Look = Pick<State, LookKey>

/** Picks exactly the look keys from a full state object. */
export function snapshot(state: State): Look {
  const out = {} as Record<LookKey, State[LookKey]>
  for (const key of LOOK_KEYS) {
    out[key] = state[key]
  }
  return out as Look
}

/**
 * Overlays a stored look onto a state object (Story 9.2). Only known look keys
 * are written; unknown keys are ignored. Keys missing from the stored look
 * (e.g. an older save) fall back to the state's current value — which is the
 * default on first boot — so a partial look never corrupts state.
 */
export function applyLook(state: State, look: Record<string, unknown>): State {
  const out = { ...state } as State
  for (const key of LOOK_KEYS) {
    if (key in look && look[key] !== undefined) {
      ;(out as Record<LookKey, State[LookKey]>)[key] = look[key] as State[LookKey]
    }
  }
  return out
}

/**
 * Restores a look and re-runs the four look appliers unconditionally
 * (environment, lights, render, shadows). Selective application is a defect
 * class, not an optimisation.
 */
export function restore(
  state: State,
  look: Look,
  appliers: {
    applyEnv: (state: State) => void
    applyLights: (state: State) => void
    applyRender: (state: State) => void
    applyShadow: (state: State) => void
  },
): State {
  const next = applyLook(state, look)
  appliers.applyEnv(next)
  appliers.applyLights(next)
  appliers.applyRender(next)
  appliers.applyShadow(next)
  return next
}
