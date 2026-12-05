import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { watchModel } from './modelWatch'

describe('model watching', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('coalesces repeated saves and waits when another import is in flight', async () => {
    let files = new Map([
      ['model', 'original'],
      ['texture', 'valid'],
    ])
    let ready = true
    const reload = vi.fn(async () => {})
    const stop = watchModel({
      revision: async () => files,
      reload,
      ready: () => ready,
      intervalMs: 50,
      quietMs: 180,
    })
    await vi.advanceTimersByTimeAsync(30)
    files = new Map([
      ['model', 'missing'],
      ['texture', 'valid'],
    ])
    await vi.advanceTimersByTimeAsync(80)
    files = new Map([
      ['model', 'new inode'],
      ['texture', 'valid'],
    ])
    await vi.advanceTimersByTimeAsync(80)
    files = new Map([
      ['model', 'new inode'],
      ['texture', 'updated'],
    ])
    ready = false
    await vi.advanceTimersByTimeAsync(500)
    expect(reload).not.toHaveBeenCalled()
    ready = true
    await vi.advanceTimersByTimeAsync(60)
    expect(reload).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(200)
    expect(reload).toHaveBeenCalledTimes(1)
    stop()
  })

  it('baselines newly declared dependencies and recognizes a missing companion becoming available', async () => {
    let files = new Map([['model', 'current']])
    const reload = vi.fn(async () => {})
    const stop = watchModel({
      revision: async () => files,
      reload,
      ready: () => true,
      intervalMs: 50,
      quietMs: 100,
    })
    await vi.advanceTimersByTimeAsync(40)
    files = new Map([
      ['model', 'current'],
      ['image', 'missing'],
    ])
    await vi.advanceTimersByTimeAsync(200)
    expect(reload).not.toHaveBeenCalled()
    files = new Map([
      ['model', 'current'],
      ['image', 'created'],
    ])
    await vi.advanceTimersByTimeAsync(200)
    expect(reload).toHaveBeenCalledTimes(1)
    stop()
    files = new Map([
      ['model', 'new'],
      ['image', 'created'],
    ])
    await vi.advanceTimersByTimeAsync(200)
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
