import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { createGlbStore } from '../../state/store'
import { LoopExportSection } from './LoopExportSection'

describe('LoopExportSection', () => {
  it('describes the turntable fallback, and follows the model reactively', () => {
    const store = createGlbStore()
    render(() => <LoopExportSection store={store} viewer={undefined} />)

    expect(screen.getByText(/records a 360° turntable/)).toBeInTheDocument()

    // Loading a model with clips must flip the description, not leave it stale.
    store.set('hasClips', true)
    expect(screen.getByText(/records the active clip/)).toBeInTheDocument()

    store.set('hasClips', false)
    expect(screen.getByText(/records a 360° turntable/)).toBeInTheDocument()
  })

  it('reports the loop length from frames and fps', () => {
    const store = createGlbStore()
    store.set('loopFrames', 30)
    store.set('loopFps', 15)
    render(() => <LoopExportSection store={store} viewer={undefined} />)

    expect(screen.getByText(/2\.0s loop/)).toBeInTheDocument()

    const fps = screen.getByLabelText('FPS') as HTMLInputElement
    fireEvent.input(fps, { target: { value: '10' } })
    expect(store.state.loopFps).toBe(10)
    expect(screen.getByText(/3\.0s loop/)).toBeInTheDocument()
  })

  it('labels the button with the chosen format', () => {
    const store = createGlbStore()
    const { container } = render(() => <LoopExportSection store={store} viewer={undefined} />)

    expect(container.querySelector('.loop-export-btn')!.textContent).toBe('Export GIF')
    const webp = [...container.querySelectorAll('.chip')].find((c) => c.textContent === 'WebP')!
    fireEvent.click(webp)
    expect(store.state.loopFormat).toBe('webp')
    expect(container.querySelector('.loop-export-btn')!.textContent).toBe('Export WebP')
  })

  it('disables the button without a viewer, and while an export is running', () => {
    const store = createGlbStore()
    const { container } = render(() => <LoopExportSection store={store} viewer={undefined} />)
    const button = container.querySelector('.loop-export-btn') as HTMLButtonElement
    expect(button.disabled).toBe(true)

    store.set('loopBusy', true)
    expect(button.textContent).toBe('exporting…')
  })
})
