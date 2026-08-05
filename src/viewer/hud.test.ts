import { beforeEach, describe, expect, it } from 'vitest'
import { HudWriter } from './hud'

function makeDom(): { container: HTMLElement; fps: HTMLElement; calls: HTMLElement } {
  const container = document.createElement('div')
  container.innerHTML = `
    <span data-hud="fps"></span>
    <span data-hud="drawCalls"></span>
    <span>untagged</span>
  `
  const fps = container.querySelector('[data-hud="fps"]') as HTMLElement
  const calls = container.querySelector('[data-hud="drawCalls"]') as HTMLElement
  return { container, fps, calls }
}

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('HudWriter', () => {
  it('writes fps and draw calls to data-hud nodes', () => {
    const { container, fps, calls } = makeDom()
    document.body.appendChild(container)
    const writer = new HudWriter(document, () => ({ drawCalls: 42 }))
    // A second of 60 fps fills the ~0.4 s accumulator window; read the values
    // after the first window (~25 frames at 60 fps).
    for (let i = 0; i < 25; i += 1) {
      writer.tick(1 / 60)
    }
    expect(fps.textContent).toBe('60')
    expect(calls.textContent).toBe('42')
  })

  it('60 frames of loop execution produce at most one HUD write per window', () => {
    const { container } = makeDom()
    document.body.appendChild(container)
    const writer = new HudWriter(document, () => ({ drawCalls: 1 }))

    // 60 frames at 60 fps = 1 second; the ~0.4 s accumulator gates writes to
    // 0.4 s and 0.8 s boundaries — never once per frame.
    for (let i = 0; i < 60; i += 1) {
      writer.tick(1 / 60)
    }
    expect(writer.writeCount).toBe(2)
  })

  it('caches node references once and writes without querying the DOM per tick', () => {
    const { container } = makeDom()
    document.body.appendChild(container)
    const writer = new HudWriter(document, () => ({ drawCalls: 1 }))
    const fpsNode = container.querySelector('[data-hud="fps"]')!

    for (let i = 0; i < 25; i += 1) {
      writer.tick(1 / 60)
    }
    expect(fpsNode.textContent).toBe('60')
    container.querySelector('[data-hud="fps"]')!.textContent = 'changed'
    for (let i = 0; i < 25; i += 1) {
      writer.tick(1 / 60)
    }
    // Same cached node reference receives the write.
    expect(fpsNode.textContent).toBe('60')
  })
})
