import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { checkGltfExtensions, prepareGltfResources, readGltfManifest } from './gltfInput'
import { companionPath, MAX_IMPORT_BYTES, modelSourceFromFiles } from './modelSource'

const bytes = (text: string) => new TextEncoder().encode(text).buffer

describe('glTF manifests', () => {
  it('reads JSON and the first GLB chunk without touching other data', () => {
    const json = '{"asset":{"version":"2.0"},"images":[{"uri":"color.png"}]}'
    const padded = json.padEnd(Math.ceil(json.length / 4) * 4, ' ')
    const glb = new ArrayBuffer(20 + padded.length + 8)
    const data = new DataView(glb)
    data.setUint32(0, 0x46546c67, true)
    data.setUint32(4, 2, true)
    data.setUint32(8, glb.byteLength, true)
    data.setUint32(12, padded.length, true)
    data.setUint32(16, 0x4e4f534a, true)
    new Uint8Array(glb, 20, padded.length).set(new TextEncoder().encode(padded))
    expect(readGltfManifest(glb)).toEqual(readGltfManifest(bytes(json)))
    data.setUint32(12, 500, true)
    expect(() => readGltfManifest(glb)).toThrow('invalid GLB JSON chunk')
  })

  it('rejects corrupt files and unsupported required extensions', () => {
    expect(() => readGltfManifest(bytes('{bad'))).toThrow()
    expect(() =>
      checkGltfExtensions({ extensionsRequired: ['EXT_invented'] }, { ktx2: true, meshopt: true }),
    ).toThrow('EXT_invented')
  })

  it('flags unavailable optional extensions without rejecting declared fallbacks', () => {
    expect(
      checkGltfExtensions(
        { extensionsUsed: ['KHR_texture_basisu', 'EXT_meshopt_compression'] },
        { ktx2: false, meshopt: true },
      ),
    ).toEqual([
      expect.objectContaining({ subject: 'KHR_texture_basisu', code: 'unsupported-extension' }),
    ])
  })
})

describe('glTF companion paths', () => {
  it('decodes spaces and Unicode while allowing parent traversal only inside the selected root', () => {
    expect(companionPath('models/chair.gltf', '../textures/caf%C3%A9%20seat.png')).toBe(
      'textures/café seat.png',
    )
    expect(companionPath('chair.gltf', '../textures/chair.png')).toBeNull()
  })

  it.each([
    'https://example.test/file.png',
    '//example.test/file.png',
    '/etc/file.png',
    'C:/file.png',
    'C%3A/file.png',
    'a%5Cb.png',
    'a%2fb.png',
    '%2e%2e/file.png',
    '..%20/file.png',
    'a.png#x',
    'a%.png',
    'a\\b.png',
  ])('rejects %s rather than loading it', (uri) => {
    expect(companionPath('chair.gltf', uri)).toBeNull()
  })

  let count = 0
  const create = vi.fn(() => 'blob:mock-' + ++count)
  const revoke = vi.fn()
  beforeEach(() => {
    class BrowserURL extends URL {
      static override createObjectURL = create
      static override revokeObjectURL = revoke
    }
    vi.stubGlobal('URL', BrowserURL)
    create.mockClear()
    revoke.mockClear()
  })
  afterEach(() => vi.unstubAllGlobals())

  it('binds only selected companions and disposes the per-import URLs', async () => {
    const model = new File(['{}'], 'chair.gltf')
    const image = new File(['content'], 'seat.png', { type: 'image/png' })
    Object.defineProperty(model, 'webkitRelativePath', { value: 'project/models/chair.gltf' })
    Object.defineProperty(image, 'webkitRelativePath', { value: 'project/images/seat.png' })
    const external = 'https://example.test/untrusted.png'
    const local = '../images/seat.png'
    const resources = await prepareGltfResources(
      {
        images: [
          { uri: local },
          { uri: external },
          { uri: 'blob:author' },
          { uri: '../images/missing.png' },
        ],
      },
      { signal: new AbortController().signal, source: modelSourceFromFiles(model, [model, image]) },
    )
    expect(create).toHaveBeenCalledWith(image)
    expect(resources.resolve(local)).toMatch(/^blob:mock-/)
    expect(resources.resolve(external)).not.toBe(external)
    expect(resources.resolve('blob:author')).not.toBe('blob:author')
    expect(resources.resolve('blob:from-loader')).toBe('blob:from-loader')
    expect(resources.diagnostics.map(({ code, subject }) => [code, subject])).toEqual([
      ['blocked-resource', 'image 2'],
      ['blocked-resource', 'image 3'],
      ['missing-resource', 'project/images/missing.png'],
    ])
    resources.dispose()
    expect(revoke).toHaveBeenCalledTimes(3)
    expect(revoke).toHaveBeenCalledWith('blob:from-loader')
  })

  it('does not request a project folder for only inline or blocked resources', async () => {
    const openResources = vi.fn()
    const inline = 'data:image/png;base64,AA=='
    const resources = await prepareGltfResources(
      { images: [{ uri: inline }, { uri: '//example.test/remote.png' }] },
      {
        signal: new AbortController().signal,
        source: { name: 'demo.glb', arrayBuffer: vi.fn(), openResources },
      },
    )
    expect(openResources).not.toHaveBeenCalled()
    expect(resources.resolve(inline)).toBe(inline)
    resources.dispose()
  })

  it('rejects sidecars that exceed the shared import budget and revokes earlier bindings', async () => {
    const read = vi.fn(async (path: string) => new Blob([path === 'a.bin' ? '12' : '345']))
    const signal = new AbortController().signal
    await expect(
      prepareGltfResources(
        { buffers: [{ uri: 'a.bin' }, { uri: 'b.bin' }] },
        {
          signal,
          byteLength: MAX_IMPORT_BYTES - 4,
          source: {
            name: 'model.gltf',
            arrayBuffer: vi.fn(),
            openResources: async () => ({ modelPath: 'model.gltf', read }),
          },
        },
      ),
    ).rejects.toThrow('512 MiB import limit')
    expect(read.mock.calls).toEqual([
      ['a.bin', signal, 4],
      ['b.bin', signal, 2],
    ])
    expect(create).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledTimes(1)
  })
})
