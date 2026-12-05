import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isTauri } from '@tauri-apps/api/core'
import { basename, join } from '@tauri-apps/api/path'
import { open, save } from '@tauri-apps/plugin-dialog'
import { readFile, stat, writeFile } from '@tauri-apps/plugin-fs'
import { MAX_IMPORT_BYTES } from '../viewer/modelSource'
import { chooseExportFile, chooseKeyframeFolder, openDesktopModel } from './files'

vi.mock('@tauri-apps/api/core', () => ({ isTauri: vi.fn() }))
vi.mock('@tauri-apps/api/path', () => ({ basename: vi.fn(), join: vi.fn() }))
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: vi.fn(), save: vi.fn() }))
vi.mock('@tauri-apps/plugin-fs', () => ({ readFile: vi.fn(), stat: vi.fn(), writeFile: vi.fn() }))

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(isTauri).mockReturnValue(true)
})

describe('native file dialogs', () => {
  it('reads the file chosen in the model-filtered open dialog', async () => {
    vi.mocked(open).mockResolvedValue('/models/example.OBJ')
    vi.mocked(basename).mockResolvedValue('example.OBJ')
    vi.mocked(stat).mockResolvedValue({ size: 3 } as Awaited<ReturnType<typeof stat>>)
    vi.mocked(readFile).mockResolvedValue(Uint8Array.of(1, 2, 3))

    const file = await openDesktopModel()
    expect(open).toHaveBeenCalledWith({
      title: 'Open model',
      filters: [{ name: '3D models', extensions: ['glb', 'gltf', 'fbx', 'obj', 'stl', 'usdz'] }],
    })
    expect(readFile).not.toHaveBeenCalled()
    expect(file?.name).toBe('example.OBJ')
    expect(new Uint8Array(await file!.arrayBuffer())).toEqual(Uint8Array.of(1, 2, 3))
    expect(readFile).toHaveBeenCalledWith('/models/example.OBJ')
  })

  it('checks a native file size before requesting its bytes', async () => {
    vi.mocked(open).mockResolvedValue('/models/big.glb')
    vi.mocked(basename).mockResolvedValue('big.glb')
    vi.mocked(stat).mockResolvedValue({ size: MAX_IMPORT_BYTES + 1 } as Awaited<
      ReturnType<typeof stat>
    >)
    const file = await openDesktopModel()
    await expect(file!.arrayBuffer()).rejects.toThrow('512 MiB import limit')
    expect(readFile).not.toHaveBeenCalled()
  })

  it('does not read or write when the user cancels', async () => {
    vi.mocked(open).mockResolvedValue(null)
    vi.mocked(save).mockResolvedValue(null)
    expect(await openDesktopModel()).toBeNull()
    expect(await chooseExportFile('test.gif', 'gif')).toBeNull()
    expect(await chooseKeyframeFolder()).toBeNull()
    expect(readFile).not.toHaveBeenCalled()
    expect(writeFile).not.toHaveBeenCalled()
  })

  it('writes the encoded image bytes to the exact path selected in Save', async () => {
    vi.mocked(save).mockResolvedValue('/exports/custom-file.png')
    await (await chooseExportFile('model-A.png', 'png'))!('data:image/png;base64,YWJj')

    expect(save).toHaveBeenCalledWith({
      title: 'Save PNG image',
      defaultPath: 'model-A.png',
      filters: [{ name: 'PNG image', extensions: ['png'] }],
    })
    expect(writeFile).toHaveBeenCalledWith('/exports/custom-file.png', Uint8Array.of(97, 98, 99))
  })

  it('uses one selected directory for frames and does not overwrite existing files', async () => {
    vi.mocked(open).mockResolvedValue('/exports')
    vi.mocked(join).mockResolvedValue('/exports/model-frame-001.png')
    const bytes = Uint8Array.of(1, 2)
    await (await chooseKeyframeFolder())!('model-frame-001.png', bytes)

    expect(open).toHaveBeenCalledWith({
      title: 'Choose a folder for keyframe PNGs',
      directory: true,
    })
    expect(join).toHaveBeenCalledWith('/exports', 'model-frame-001.png')
    expect(writeFile).toHaveBeenCalledWith('/exports/model-frame-001.png', bytes, {
      createNew: true,
    })
  })

  it('keeps browser downloads when running outside Tauri', async () => {
    vi.mocked(isTauri).mockReturnValue(false)
    const link = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      await (await chooseExportFile('model-A.png', 'png'))!('data:image/png;base64,YWJj')
      expect((link.mock.contexts[0] as HTMLAnchorElement).download).toBe('model-A.png')
      expect(save).not.toHaveBeenCalled()
    } finally {
      link.mockRestore()
    }
  })
})
