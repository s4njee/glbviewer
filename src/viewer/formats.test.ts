import { describe, expect, it } from 'vitest'
import { ACCEPT_ATTR, formatFor, MODEL_EXTENSIONS, MODEL_FORMATS, SUPPORTED_LIST } from './formats'

describe('formatFor', () => {
  it('maps every supported extension to a format', () => {
    for (const ext of MODEL_EXTENSIONS) {
      expect(formatFor(`model${ext}`)?.ext).toBe(ext)
    }
  })

  it('ignores case and leading path segments', () => {
    expect(formatFor('MODEL.FBX')?.label).toBe('FBX')
    expect(formatFor('/tmp/Assets/Robot.Obj')?.label).toBe('OBJ')
  })

  it('returns null for anything else', () => {
    expect(formatFor('notes.txt')).toBeNull()
    expect(formatFor('archive.zip')).toBeNull()
    expect(formatFor('glb')).toBeNull()
    expect(formatFor('')).toBeNull()
  })
})

describe('the format registry', () => {
  it('shares one parser key across the two glTF extensions', () => {
    expect(formatFor('a.glb')!.key).toBe(formatFor('a.gltf')!.key)
  })

  it('keeps glTF synchronous and code-splits every added format', () => {
    for (const format of MODEL_FORMATS) {
      const created = format.createParser()
      if (format.key === 'gltf') {
        expect(created).not.toBeInstanceOf(Promise)
        ;(created as { dispose(): void }).dispose()
      } else {
        expect(created).toBeInstanceOf(Promise)
        // The chunk may fail to resolve in jsdom; the shape is what matters.
        void (created as Promise<unknown>).catch(() => {})
      }
    }
  })

  it('derives the accept attribute and the prompt copy from one list', () => {
    expect(ACCEPT_ATTR).toBe(MODEL_EXTENSIONS.join(','))
    expect(SUPPORTED_LIST).toContain('.glb')
    expect(SUPPORTED_LIST).toContain('.usdz')
  })
})
