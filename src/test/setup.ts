import '@testing-library/jest-dom'
import { cleanup } from '@solidjs/testing-library'
import { afterEach } from 'vitest'

// Vitest 3 keeps Node's own localStorage global on newer Node versions,
// where it can be unavailable. Use the isolated storage of the test document.
const { jsdom } = globalThis as typeof globalThis & { jsdom: { window: Window } }
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  writable: true,
  value: jsdom.window.localStorage,
})

afterEach(() => {
  cleanup()
})

// jsdom does not implement ResizeObserver. The viewer core uses one for
// viewport sizing (Story 1.3); this stub lets tests construct it and drive
// callbacks manually. Instances are tracked so tests can trigger the viewer's
// own observer.
class ResizeObserverStub {
  private readonly callback: ResizeObserverCallback
  private readonly observed = new Set<Element>()

  static instances: ResizeObserverStub[] = []

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
    ResizeObserverStub.instances.push(this)
  }

  observe(target: Element): void {
    this.observed.add(target)
  }

  unobserve(target: Element): void {
    this.observed.delete(target)
  }

  disconnect(): void {
    this.observed.clear()
  }

  trigger(width = 1, height = 1): void {
    for (const target of this.observed) {
      this.callback(
        [{ target, contentRect: { width, height } } as ResizeObserverEntry],
        this as unknown as ResizeObserver,
      )
    }
  }
}

Object.defineProperty(globalThis, 'ResizeObserver', {
  writable: true,
  value: ResizeObserverStub,
})

// jsdom lacks `scrollIntoView` and `PointerEvent`; guard the few callsites.
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {}
}

if (typeof globalThis.PointerEvent === 'undefined') {
  class PointerEventStub extends MouseEvent {
    pointerId = 0
    constructor(type: string, init?: PointerEventInit) {
      super(type, init)
    }
  }
  globalThis.PointerEvent = PointerEventStub as unknown as typeof PointerEvent
}

// jsdom's Blob#arrayBuffer is not implemented; the file-picker and drop paths
// read files via `File#arrayBuffer`. Polyfill it by re-reading the stored parts.
if (typeof Blob.prototype.arrayBuffer !== 'function') {
  Blob.prototype.arrayBuffer = function arrayBuffer(): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result as ArrayBuffer)
      reader.onerror = () => reject(reader.error)
      reader.readAsArrayBuffer(this)
    })
  }
}
