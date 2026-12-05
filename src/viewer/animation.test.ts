import { describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { AnimationController } from './animation'

function makeClip(name: string, duration: number): THREE.AnimationClip {
  const track = new THREE.VectorKeyframeTrack('.position', [0, duration], [0, 0, 0, 1, 1, 1])
  return new THREE.AnimationClip(name, duration, [track])
}

function makeRoot(): THREE.Object3D {
  const root = new THREE.Group()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)))
  return root
}

describe('AnimationController', () => {
  it('creates a mixer only when clips exist and reports hasClips (Story 8.1)', () => {
    const c = new AnimationController()
    const noClips = c.install(makeRoot(), [])
    expect(noClips.hasClips).toBe(false)
    expect(c.mixer).toBeNull()

    const withClips = c.install(makeRoot(), [makeClip('walk', 2)])
    expect(withClips.hasClips).toBe(true)
    expect(withClips.clips).toEqual(['walk'])
    expect(c.mixer).not.toBeNull()
  })

  it('updates the mixer in the loop only while playing (Story 8.1)', () => {
    const c = new AnimationController()
    c.install(makeRoot(), [makeClip('walk', 2)])
    const updateSpy = vi.spyOn(c.mixer!, 'update')
    c.update(0.5)
    expect(updateSpy).toHaveBeenCalledTimes(1)

    c.setPlaying(false)
    updateSpy.mockClear()
    c.update(0.5)
    expect(updateSpy).not.toHaveBeenCalled()
  })

  it('dispose stops the mixer and leaves nothing behind (Story 8.1)', () => {
    const c = new AnimationController()
    const mixer = c.install(makeRoot(), [makeClip('walk', 2)])
    void mixer
    expect(c.mixer).not.toBeNull()
    c.dispose()
    expect(c.mixer).toBeNull()
    expect(c.hasClips).toBe(false)
  })

  it('switching clips plays the new one from t = 0 (Story 8.3)', () => {
    const c = new AnimationController()
    c.install(makeRoot(), [makeClip('a', 2), makeClip('b', 3)])
    c.scrub(0.5)
    c.selectClip(1)
    expect(c.currentTime()).toBe(0)
    expect(c.duration()).toBe(3)
  })

  it('speed 0 freezes without pausing (Story 8.3)', () => {
    const c = new AnimationController()
    c.install(makeRoot(), [makeClip('walk', 2)])
    c.setSpeed(0)
    expect(c.mixer!.timeScale).toBe(0)
    expect(c.isPlaying()).toBe(true)
  })

  it('preserves the chosen speed when a different animated model is installed', () => {
    const c = new AnimationController()
    c.install(makeRoot(), [makeClip('walk', 2)])
    c.setSpeed(0.5)
    c.install(makeRoot(), [makeClip('run', 3)])
    c.update(1)
    expect(c.currentTime()).toBeCloseTo(0.5)
  })

  it('scrub sets action.time = value/1000 * duration and updates the mixer (Story 8.4)', () => {
    const c = new AnimationController()
    c.install(makeRoot(), [makeClip('walk', 2)])
    const updateSpy = vi.spyOn(c.mixer!, 'update')
    c.scrub(0.25) // 25% of 2s = 0.5s
    expect(c.currentTime()).toBeCloseTo(0.5, 6)
    expect(updateSpy).toHaveBeenCalledWith(0)
  })

  it('scrubbing a zero-duration clip does not throw (Story 8.4)', () => {
    const c = new AnimationController()
    c.install(makeRoot(), [makeClip('empty', 0)])
    expect(() => c.scrub(1)).not.toThrow()
    expect(() => c.scrub(0)).not.toThrow()
  })

  it('clip names fall back to a stable synthetic name (Story 8.1)', () => {
    const c = new AnimationController()
    const info = c.install(makeRoot(), [new THREE.AnimationClip('', 1, [])])
    expect(info.clips).toEqual(['clip 0'])
  })
})
