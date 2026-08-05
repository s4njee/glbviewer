import { createSignal } from 'solid-js'
import { beforeEach, describe, expect, it } from 'vitest'
import { render } from '@solidjs/testing-library'
import { Viewport } from './Viewport'
import { FakeRenderer } from '../test/FakeRenderer'
import { createGlbStore } from '../state/store'

beforeEach(() => {
  document.body.innerHTML = ''
})

function renderViewport() {
  const store = createGlbStore()
  const utils = render(() => (
    <Viewport options={{ rendererFactory: () => new FakeRenderer() }} store={store} />
  ))
  return { store, ...utils }
}

describe('Viewport', () => {
  it('boots the viewer exactly once and renders a canvas into the host', () => {
    const { container } = renderViewport()

    const host = container.querySelector('.viewport-host')
    expect(host).toBeInTheDocument()
    const canvas = host!.querySelector('canvas')
    expect(canvas).not.toBeNull()
    expect(host!.querySelectorAll('canvas').length).toBe(1)
  })

  it('keeps the same canvas element across 100 state updates (D6: never re-render the host)', () => {
    const [count, setCount] = createSignal(0)
    const store = createGlbStore()

    const { container } = render(() => (
      <>
        <Viewport options={{ rendererFactory: () => new FakeRenderer() }} store={store} />
        <span data-testid="count">{count()}</span>
      </>
    ))

    const host = container.querySelector('.viewport-host')
    const canvas = host!.querySelector('canvas')!

    for (let i = 0; i < 100; i += 1) {
      setCount((c) => c + 1)
    }

    // The signal write updated the reactive span...
    expect(container.querySelector('[data-testid="count"]')!.textContent).toBe('100')
    // ...but the viewport host was never re-created: same canvas, only one.
    expect(host!.querySelector('canvas')).toBe(canvas)
    expect(host!.querySelectorAll('canvas').length).toBe(1)
  })
})
