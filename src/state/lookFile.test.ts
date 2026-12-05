import { describe, expect, it } from 'vitest'
import { defaultState } from './defaults'
import { snapshot } from './look'
import { decodeLookFile, encodeLookFile } from './lookFile'

const bytes = (data: unknown) => new TextEncoder().encode(JSON.stringify(data))
describe('portable look file', () => {
  it('round-trips look keys without including camera settings or model references', () => {
    const state = defaultState()
    const encoded = encodeLookFile(state)
    expect(decodeLookFile(encoded)).toEqual(snapshot(state))
    expect(new TextDecoder().decode(encoded)).not.toMatch(/"fov"|"fileName"|"ortho"/)
  })

  it.each([
    { version: 2, look: { envInt: 1 } },
    { version: 1, look: { envInt: 10000 } },
    { version: 1, look: { keyOn: 'true' } },
    { version: 1, look: { bgCol: 'white' } },
    { version: 1, look: { tone: 'magic' } },
    { version: 1, look: { fileName: 'secret.glb' } },
  ])('rejects invalid or unsupported documents', (data) => {
    expect(() => decodeLookFile(bytes({ format: 'glbviewer-look', ...data }))).toThrow()
  })

  it('allows partial looks and ignores fields outside the look schema', () => {
    expect(
      decodeLookFile(
        bytes({
          format: 'glbviewer-look',
          version: 1,
          look: { exp: 7, envInt: 3, fileName: 'secret.glb' },
        }),
      ),
    ).toEqual({ envInt: 3 })
  })
})
