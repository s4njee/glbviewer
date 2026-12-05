import { describe, expect, it } from 'vitest'
import {
  decodeSessionFile,
  encodeSessionFile,
  sessionModelPath,
  type ReviewSession,
} from './sessionFile'

const view = {
  mode: 'orthographic',
  eye: [1, 2, 3],
  target: [0, 1, 0],
  fov: 40,
  zoom: 2,
  orthoHeight: 1.5,
} as const
const session: ReviewSession = {
  format: 'glbviewer-session',
  version: 1,
  model: 'models/hello%20world.glb',
  look: { exposure: 1.2 },
  orbit: { ...view, eye: [...view.eye], target: [...view.target] },
  bookmarks: [],
  clip: { name: 'Walk', index: 1, time: 2.5, playing: false },
  authoredCamera: 'scene.children[5]',
  placement: 'original',
  lights: { studio: false, authored: true },
  material: { mode: 'clay', metal: 0, rough: 0 },
  environment: './lighting/dusk.exr',
}
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value))

describe('review sessions', () => {
  it('round-trips the look, camera, clip and project links', () => {
    expect(decodeSessionFile(encodeSessionFile(session))).toEqual(session)
    expect(sessionModelPath(session.model)).toBe('models/hello world.glb')
  })

  it('migrates the draft layout and uses safe defaults for newly added fields', () => {
    const legacy = {
      format: 'glbviewer-session',
      version: 0,
      modelPath: 'chair.glb',
      camera: view,
      look: { exposure: 1 },
    }
    expect(decodeSessionFile(bytes(legacy))).toMatchObject({
      version: 1,
      model: 'chair.glb',
      orbit: view,
      lights: { studio: true, authored: false },
      bookmarks: [],
    })
  })

  it('rejects unsafe model references, invalid optics, and unknown formats', () => {
    for (const model of [
      '../private.glb',
      '/home/me/model.glb',
      'file:///home/private.glb',
      '%2Fprivate.glb',
      'https://example.com/model.glb',
    ]) {
      expect(() => decodeSessionFile(bytes({ ...session, model }))).toThrow(/relative path/)
    }
    expect(() => decodeSessionFile(bytes({ ...session, orbit: { ...view, zoom: 0 } }))).toThrow(
      /camera/,
    )
    expect(() => decodeSessionFile(bytes({ ...session, version: 7 }))).toThrow(/version/)
  })
})
