import type { SceneNode } from '../viewer/types'
import type { StatusKind } from '../viewer/types'
import type { Keyframe } from '../viewer/keyframes'
import type { LoopFormat } from '../export/loop'

export type SlotId = 'A' | 'B'
export type EnvName = 'studio' | 'softbox' | 'sunset' | 'overcast' | 'night' | 'none'
export type BgMode = 'env' | 'color' | 'grad'
export type ToneName = 'AgX' | 'ACESFilmic' | 'Neutral' | 'Reinhard' | 'Cineon' | 'Linear' | 'None'
export type RigName = 'three' | 'product' | 'tech' | 'day' | 'night' | 'drama'
export type ShadowQuality = 'hard' | 'soft' | 'ultra'
export type MaterialMode = 'original' | 'clay' | 'wire' | 'matcap' | 'normal' | 'unlit'
export type SectionId = 'env' | 'light' | 'shadow' | 'render' | 'mat' | 'cam' | 'pre' | 'loop'

export interface OpenState {
  env: boolean
  light: boolean
  shadow: boolean
  render: boolean
  mat: boolean
  cam: boolean
  pre: boolean
  loop: boolean
}

export interface SavedLook {
  name: string
  data: Record<string, unknown>
}

/** The flat state object, mirroring the reference `initState()` field-for-field. */
export interface State {
  // Session
  fileName: string
  status: string
  statusKind: StatusKind
  empty: boolean
  dragging: boolean
  slot: SlotId
  // Scene graph
  tree: SceneNode[]
  selected: number | null
  isolated: number | null
  /**
   * Bumped on every graph change. Node visibility lives on the three.js object,
   * which Solid cannot track, so rows depend on this to re-read it.
   */
  graphVersion: number
  // Animation
  clips: string[]
  clip: number
  playing: boolean
  speed: number
  hasClips: boolean
  duration: number
  /** Keyframe breakdown: requested frame count, and the last sweep's results. */
  frameCount: number
  keyframes: Keyframe[]
  /** Index of the selected keyframe, or -1 when the strip has no selection. */
  frame: number
  // Animated loop export
  loopFormat: LoopFormat
  loopFrames: number
  loopFps: number
  loopWidth: number
  /** True while an export is running; the button stays disabled meanwhile. */
  loopBusy: boolean
  // UI
  open: OpenState
  presets: SavedLook[]
  // Look — environment
  env: EnvName
  envInt: number
  envRot: number
  bg: BgMode
  bgCol: string
  bgBlur: number
  // Look — tone
  tone: ToneName
  exposure: number
  rig: RigName
  // Look — key light
  keyOn: boolean
  keyInt: number
  keyAz: number
  keyEl: number
  keyCol: string
  // Look — fill light
  fillOn: boolean
  fillInt: number
  fillAz: number
  fillEl: number
  fillCol: string
  // Look — rim light
  rimOn: boolean
  rimInt: number
  rimAz: number
  rimEl: number
  rimCol: string
  // Look — ambient + shadow + ground
  ambInt: number
  shadow: boolean
  shQuality: ShadowQuality
  shOpacity: number
  shRadius: number
  shBias: number
  contact: boolean
  grid: boolean
  // Non-look scene
  helpers: boolean
  gizmo: boolean
  box: boolean
  mat: MaterialMode
  metal: number
  rough: number
  ortho: boolean
  fov: number
  turn: boolean
  turnSpeed: number
}
