import { createStore, reconcile } from 'solid-js/store'
import { defaultState } from './defaults'
import { applyLook, snapshot as takeLook, type Look } from './look'
import type { SectionId, State } from './types'
import type { ViewerSceneContext } from '../viewer/context'
import {
  applyCam,
  applyEnv,
  applyLights,
  applyMat,
  applyRender,
  applyShadow,
} from '../viewer/appliers'

type ApplierName = 'env' | 'lights' | 'shadow' | 'render' | 'mat' | 'cam'

/**
 * One table mapping every state key to the applier it triggers (plan D7).
 * Controls declare which applier they drive by virtue of the key they set —
 * the mapping is never repeated per control.
 */
const KEY_APPLIER: Partial<Record<keyof State, ApplierName>> = {
  env: 'env',
  envInt: 'env',
  envRot: 'env',
  bg: 'env',
  bgCol: 'env',
  bgBlur: 'env',
  keyOn: 'lights',
  keyInt: 'lights',
  keyAz: 'lights',
  keyEl: 'lights',
  keyCol: 'lights',
  fillOn: 'lights',
  fillInt: 'lights',
  fillAz: 'lights',
  fillEl: 'lights',
  fillCol: 'lights',
  rimOn: 'lights',
  rimInt: 'lights',
  rimAz: 'lights',
  rimEl: 'lights',
  rimCol: 'lights',
  ambInt: 'lights',
  helpers: 'lights',
  shadow: 'shadow',
  shQuality: 'shadow',
  shOpacity: 'shadow',
  shRadius: 'shadow',
  shBias: 'shadow',
  contact: 'shadow',
  grid: 'shadow',
  box: 'shadow',
  tone: 'render',
  exposure: 'render',
  mat: 'mat',
  metal: 'mat',
  rough: 'mat',
  ortho: 'cam',
  fov: 'cam',
  turn: 'cam',
  turnSpeed: 'cam',
}

export interface GlbStore {
  state: State
  /** Typed setter; a write routes to exactly one applier. */
  set<K extends keyof State>(key: K, value: State[K]): void
  setOpen(section: SectionId, open: boolean): void
  toggleOpen(section: SectionId): void
  snapshot(): Look
  restore(look: Look): void
  attachViewer(ctx: ViewerSceneContext): void
  /** Re-runs all six appliers with the current state — used after install. */
  runAll(): void
  /** Fired when `gizmo` changes so the App can reach the viewer's gizmo. */
  onGizmoChange?: (enabled: boolean) => void
}

export function createGlbStore(): GlbStore {
  const [state, setState] = createStore<State>(defaultState())
  let ctx: ViewerSceneContext | null = null
  let gizmoListener: ((enabled: boolean) => void) | null = null

  function run(name: ApplierName): void {
    if (!ctx) return
    const s = state as unknown as State
    switch (name) {
      case 'env':
        applyEnv(s, ctx)
        break
      case 'lights':
        applyLights(s, ctx)
        break
      case 'shadow':
        applyShadow(s, ctx)
        break
      case 'render':
        applyRender(s, ctx)
        break
      case 'mat':
        applyMat(s, ctx)
        break
      case 'cam':
        applyCam(s, ctx)
        break
    }
  }

  return {
    get state() {
      return state as unknown as State
    },
    set(key, value) {
      const current = state[key]
      // Setting a value to its current value does not schedule an applier run.
      if (Object.is(current, value)) return
      setState(key, value)
      if (key === 'gizmo') {
        gizmoListener?.(value as boolean)
        return
      }
      const applier = KEY_APPLIER[key]
      if (applier) run(applier)
    },
    setOpen(section, open) {
      if (state.open[section] === open) return
      setState('open', section, open)
    },
    toggleOpen(section) {
      setState('open', section, !state.open[section])
    },
    snapshot() {
      return takeLook(state as unknown as State)
    },
    restore(look) {
      const next = applyLook(state as unknown as State, look)
      setState(reconcile(next))
      if (ctx) {
        // The four look appliers run unconditionally; mat/cam are not look keys.
        applyEnv(next, ctx)
        applyLights(next, ctx)
        applyRender(next, ctx)
        applyShadow(next, ctx)
      }
    },
    attachViewer(viewer) {
      ctx = viewer
    },
    runAll() {
      if (!ctx) return
      const s = state as unknown as State
      applyEnv(s, ctx)
      applyLights(s, ctx)
      applyShadow(s, ctx)
      applyRender(s, ctx)
      applyMat(s, ctx)
      applyCam(s, ctx)
    },
    set onGizmoChange(fn: ((enabled: boolean) => void) | undefined) {
      gizmoListener = fn ?? null
    },
  }
}
