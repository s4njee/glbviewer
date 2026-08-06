import { describe, expect, it } from 'vitest'
import {
  clampKeyframeCount,
  keyframeFileName,
  sampleTimes,
  DEFAULT_KEYFRAMES,
  MAX_KEYFRAMES,
  MIN_KEYFRAMES,
} from './keyframes'

describe('clampKeyframeCount', () => {
  it('holds the count inside the supported range', () => {
    expect(clampKeyframeCount(0)).toBe(MIN_KEYFRAMES)
    expect(clampKeyframeCount(-5)).toBe(MIN_KEYFRAMES)
    expect(clampKeyframeCount(1000)).toBe(MAX_KEYFRAMES)
    expect(clampKeyframeCount(12)).toBe(12)
  })

  it('rounds fractional counts and falls back on garbage input', () => {
    expect(clampKeyframeCount(7.6)).toBe(8)
    expect(clampKeyframeCount(NaN)).toBe(DEFAULT_KEYFRAMES)
    expect(clampKeyframeCount(Infinity)).toBe(DEFAULT_KEYFRAMES)
  })
})

describe('sampleTimes', () => {
  it('spaces N samples evenly, stopping one step short of the end', () => {
    // A looping clip's end pose is its start pose, so `duration` is excluded.
    const times = sampleTimes(2.4, 8)
    times.forEach((t, i) => expect(t).toBeCloseTo(i * 0.3, 10))
    expect(sampleTimes(4, 4)).toEqual([0, 1, 2, 3])
  })

  it('returns the requested number of samples', () => {
    expect(sampleTimes(3, 16)).toHaveLength(16)
    expect(sampleTimes(3, 99)).toHaveLength(MAX_KEYFRAMES)
  })

  it('degrades to zeros for a zero-length or invalid duration', () => {
    expect(sampleTimes(0, 3)).toEqual([0, 0, 0])
    expect(sampleTimes(NaN, 3)).toEqual([0, 0, 0])
  })
})

describe('keyframeFileName', () => {
  it('strips the model extension and zero-pads the frame index', () => {
    expect(keyframeFileName('helmet.glb', 0)).toBe('helmet-frame-001.png')
    expect(keyframeFileName('robot.gltf', 11)).toBe('robot-frame-012.png')
    expect(keyframeFileName('', 0)).toBe('view-frame-001.png')
  })
})
