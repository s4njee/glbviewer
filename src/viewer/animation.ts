import * as THREE from 'three'

export interface AnimationInfo {
  clips: string[]
  hasClips: boolean
  duration: number
}

/**
 * Animation subsystem (Epic 8). Owns the `AnimationMixer`, clip selection,
 * playback, scrubbing, and speed. Stays framework-free inside `src/viewer/`.
 */
export class AnimationController {
  mixer: THREE.AnimationMixer | null = null
  private actions: THREE.AnimationAction[] = []
  private activeIndex = 0
  private playing = true
  private speed = 1

  /** Installs clips from a parsed model. Returns the clip names + hasClips. */
  install(root: THREE.Object3D, clips: THREE.AnimationClip[], autoplay = true): AnimationInfo {
    this.dispose()
    if (!clips.length) return { clips: [], hasClips: false, duration: 0 }

    this.mixer = new THREE.AnimationMixer(root)
    this.mixer.timeScale = this.speed
    this.actions = clips.map((clip) => this.mixer!.clipAction(clip))
    this.activeIndex = 0
    this.playing = autoplay
    this.actions[0]!.play()
    this.mixer.update(0)
    return {
      clips: clips.map((c, i) => c.name || `clip ${i}`),
      hasClips: true,
      duration: this.duration(),
    }
  }

  get hasClips(): boolean {
    return this.actions.length > 0
  }

  get clipNames(): string[] {
    return this.actions.map((a, i) => a.getClip().name || `clip ${i}`)
  }

  get clipIndex(): number {
    return this.activeIndex
  }

  /** Duration in seconds of the active clip, guarded against zero-length. */
  duration(): number {
    const clip = this.actions[this.activeIndex]?.getClip()
    return clip && clip.duration > 0 ? clip.duration : 0
  }

  setPlaying(playing: boolean): void {
    this.playing = playing
  }

  isPlaying(): boolean {
    return this.playing
  }

  /** Selects a clip by index and plays it from t = 0. */
  selectClip(index: number): void {
    if (!this.mixer) return
    this.mixer.stopAllAction()
    this.activeIndex = index
    const action = this.actions[index]
    if (action) {
      action.reset()
      action.play()
    }
  }

  setSpeed(speed: number): void {
    // Speed 0 freezes without pausing; resuming is seamless.
    this.speed = speed
    if (this.mixer) this.mixer.timeScale = speed
  }

  /** Scrubs to a 0..1 position of the active clip's duration. */
  scrub(progress: number): void {
    const d = this.duration()
    if (d === 0) return
    this.seek(progress * d)
  }

  /**
   * Seeks the active clip to an absolute time in seconds and evaluates the pose
   * immediately (`update(0)`), so the next render shows it whether or not the
   * mixer is playing. This is the primitive the keyframe breakdown steps with.
   */
  seek(seconds: number): void {
    const action = this.actions[this.activeIndex]
    if (!action) return
    action.time = seconds
    this.mixer?.update(0)
  }

  /** Advances the animation; must be called from the render loop. */
  update(dt: number): void {
    if (!this.mixer || !this.playing) return
    this.mixer.update(dt)
  }

  /** Seconds into the active clip, for the scrub write-back. */
  currentTime(): number {
    return this.actions[this.activeIndex]?.time ?? 0
  }

  /** Stops the mixer and uncaches all actions (model swap / dispose). */
  dispose(): void {
    if (this.mixer) {
      this.mixer.stopAllAction()
      this.mixer = null
    }
    this.actions = []
    this.playing = true
  }
}
