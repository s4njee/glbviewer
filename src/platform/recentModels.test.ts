import { beforeEach, describe, expect, it } from 'vitest'
import { addRecentModel, readRecentModels, writeRecentModels } from './recentModels'

describe('recent projects', () => {
  beforeEach(() => localStorage.clear())

  it('keeps only eight distinct paths and moves reopens to the top', () => {
    const files = Array.from({ length: 10 }, (_, i) => ({
      path: `/test/${i}.glb`,
      name: `${i}.glb`,
    }))
    let recent = files.reduce((list, entry) => addRecentModel(list, entry), [] as typeof files)
    expect(recent).toHaveLength(8)
    expect(recent[0]).toEqual(files[9])
    recent = addRecentModel(recent, files[4]!)
    expect(recent[0]).toEqual(files[4])
    expect(recent.filter(({ path }) => path === files[4]!.path)).toHaveLength(1)
    writeRecentModels(localStorage, recent)
    expect(readRecentModels(localStorage)).toEqual(recent)
    writeRecentModels(localStorage, [])
    expect(readRecentModels(localStorage)).toEqual([])
  })
})
