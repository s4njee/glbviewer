import { createStore, reconcile } from 'solid-js/store'
import { defaultState } from './defaults'
import { applyLook, snapshot as takeLook, type Look } from './look'
import { readSavedLooks, writeSavedLooks } from './savedLooks'
import { applyRigPreset } from '../presets/rigs'
import type { RigName, SectionId, SlotId, State } from './types'
import type { Keyframe } from '../viewer/keyframes'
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
  restore(look: Record<string, unknown>): void
  attachViewer(ctx: ViewerSceneContext): void
  /** Re-runs all six appliers with the current state — used after install. */
  runAll(): void
  /** Fired when `gizmo` changes so the App can reach the viewer's gizmo. */
  onGizmoChange?: (enabled: boolean) => void
  /** Applies a rig preset and runs the four look appliers. */
  applyRig(rig: RigName): void
  /** A/B slots (Story 9.3). */
  setSlot(slot: SlotId): void
  captureSlot(): void
  /**
   * Single entry point for a viewer graph change (selection, isolation, or a
   * visibility toggle). Bumps `graphVersion` too, so hosts cannot wire the
   * selection through and silently forget the signal the rows depend on.
   */
  noteGraphChange(selected: number | null, isolated: number | null): void
  /** Replaces the keyframe strip; the frame selection always dies with it. */
  setKeyframes(frames: Keyframe[]): void
  /** Saved looks (Story 9.5). */
  saveLook(name?: string): string
  loadLook(index: number): void
  deleteLook(index: number): void
  loadLooksFromStorage(): void
  /** Status messaging (Story 9.9) — the single entry point. */
  say(message: string, kind?: State['statusKind']): void
}

export function createGlbStore(): GlbStore {
  const [state, setState] = createStore<State>(defaultState())
  let ctx: ViewerSceneContext | null = null
  let gizmoListener: ((enabled: boolean) => void) | null = null
  const slots: { A: Record<string, unknown> | null; B: Record<string, unknown> | null } = {
    A: null,
    B: null,
  }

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
    applyRig(rig) {
      const next = applyRigPreset(state as unknown as State, rig)
      setState(reconcile(next))
      if (ctx) {
        applyEnv(next, ctx)
        applyLights(next, ctx)
        applyRender(next, ctx)
        applyShadow(next, ctx)
      }
      this.say(`rig ${rig}`, 'ok')
    },
    setSlot(slot) {
      if (slot === state.slot) return
      // Store the current look into the outgoing slot.
      slots[state.slot as SlotId] = this.snapshot()
      const target = slots[slot]
      if (target) {
        this.restore(target)
        this.say(`slot ${slot}`, 'ok')
      } else {
        // Seed the empty incoming slot from the current look (no-op fork).
        slots[slot] = this.snapshot()
        this.say(`slot ${slot} started from ${state.slot === 'A' ? 'B' : 'A'}`, 'dim')
      }
      setState('slot', slot)
    },
    captureSlot() {
      slots[state.slot as SlotId] = this.snapshot()
      this.say(`stored current look in slot ${state.slot}`, 'ok')
    },
    noteGraphChange(selected, isolated) {
      setState('selected', selected)
      setState('isolated', isolated)
      setState('graphVersion', state.graphVersion + 1)
    },
    setKeyframes(frames) {
      setState('keyframes', frames)
      setState('frame', -1)
    },
    saveLook(name) {
      const lookName = (name ?? '').trim() || `look ${state.presets.length + 1}`
      const presets = state.presets.concat([{ name: lookName, data: this.snapshot() }])
      setState('presets', presets)
      let persisted = true
      try {
        writeSavedLooks(localStorage, presets)
      } catch {
        persisted = false
      }
      this.say(
        persisted ? `saved look · ${lookName}` : 'could not save look — storage unavailable',
        persisted ? 'ok' : 'error',
      )
      return lookName
    },
    loadLook(index) {
      const preset = state.presets[index]
      if (!preset) return
      this.restore(preset.data)
      this.say(`loaded look · ${preset.name}`, 'ok')
    },
    deleteLook(index) {
      const presets = state.presets.slice()
      presets.splice(index, 1)
      setState('presets', presets)
      try {
        writeSavedLooks(localStorage, presets)
      } catch {
        this.say('could not persist deletion — storage unavailable', 'error')
        return
      }
      this.say('deleted look', 'ok')
    },
    loadLooksFromStorage() {
      try {
        const { looks, skipped, migrationPending } = readSavedLooks(localStorage)
        setState('presets', looks)
        if (migrationPending)
          this.say('saved looks recovered, but storage could not be upgraded', 'warning')
        else if (skipped)
          this.say(`${skipped} saved look${skipped === 1 ? '' : 's'} could not be read`, 'warning')
      } catch {
        // Malformed or unavailable storage: degrade to the in-memory list.
        this.say('could not load saved looks', 'error')
      }
    },
    say(message, kind = 'dim') {
      setState('status', message)
      setState('statusKind', kind)
    },
  }
}
