import { beforeEach, describe, expect, it } from 'vitest'
import { render } from '@solidjs/testing-library'
import App from '../App'
import { FakeRenderer } from '../test/FakeRenderer'
import type { GlbStore } from '../state/store'

let rendererCount = 0

beforeEach(() => {
  rendererCount = 0
  document.body.innerHTML = ''
})

/**
 * Story 2.4 — Viewport Isolation Guarantee (plan decision D6). Control
 * interaction must never re-render the viewport host. This test mounts the
 * app, drives 200 state changes across every section, and asserts the canvas
 * element identity, the renderer count, and the host element are unchanged.
 */
describe('viewport isolation guarantee', () => {
  it('keeps the canvas, renderer, and host stable across 200 state changes', () => {
    let store: GlbStore | undefined

    const { container, unmount } = render(() => (
      <App
        viewerOptions={{
          rendererFactory: () => {
            rendererCount += 1
            return new FakeRenderer()
          },
        }}
        onStoreReady={(s) => {
          store = s
        }}
      />
    ))

    const host = container.querySelector('.viewport-host')!
    const canvas = host.querySelector('canvas')!
    expect(store).toBeDefined()

    // Drive 200 state changes across every section of the store.
    const changes: Array<[keyof GlbStore['state'], unknown]> = [
      ['env', 'softbox'],
      ['envInt', 2],
      ['envRot', 45],
      ['bg', 'color'],
      ['bgCol', '#223344'],
      ['bgBlur', 0.5],
      ['tone', 'ACESFilmic'],
      ['exposure', 1.2],
      ['rig', 'three'],
      ['keyOn', false],
      ['keyInt', 2.5],
      ['keyAz', 120],
      ['keyEl', 10],
      ['keyCol', '#ff0000'],
      ['fillInt', 0.8],
      ['fillAz', 300],
      ['fillEl', 20],
      ['fillCol', '#00ff00'],
      ['rimInt', 6],
      ['rimAz', 195],
      ['rimEl', 30],
      ['rimCol', '#0000ff'],
      ['ambInt', 0.5],
      ['helpers', true],
      ['shadow', false],
      ['shQuality', 'hard'],
      ['shOpacity', 0.7],
      ['shRadius', 2],
      ['shBias', -0.001],
      ['contact', false],
      ['grid', false],
      ['box', true],
      ['mat', 'clay'],
      ['metal', 0.2],
      ['rough', 0.8],
      ['ortho', true],
      ['fov', 30],
      ['turn', true],
      ['turnSpeed', 2],
    ]

    for (let i = 0; i < 200; i += 1) {
      const [key, value] = changes[i % changes.length]!
      store!.set(key as keyof GlbStore['state'], value as never)
    }

    // Canvas identity unchanged.
    expect(host.querySelector('canvas')).toBe(canvas)
    // Exactly one WebGLRenderer ever constructed.
    expect(rendererCount).toBe(1)
    // The host element itself is the same node (never re-rendered).
    expect(container.querySelector('.viewport-host')).toBe(host)
    // Only one canvas exists.
    expect(host.querySelectorAll('canvas').length).toBe(1)

    unmount()
  })
})
