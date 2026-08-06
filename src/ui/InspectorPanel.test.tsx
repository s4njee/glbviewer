import { describe, expect, it } from 'vitest'
import { render } from '@solidjs/testing-library'
import { createGlbStore } from '../state/store'
import { InspectorPanel } from './InspectorPanel'

describe('InspectorPanel', () => {
  it('renders all eight sections in order', () => {
    const store = createGlbStore()
    const { container } = render(() => <InspectorPanel store={store} />)
    const sections = [...container.querySelectorAll('.section')].map(
      (s) => s.querySelector('.section-heading')!.textContent,
    )
    expect(sections).toEqual([
      'Environment−',
      'Lighting Rig−',
      'Shadows & Ground−',
      'Tone Mapping−',
      'Material Override+',
      'Camera+',
      'Saved Looks+',
      'Animated Export+',
    ])
  })

  it('default open state matches Story 2.1', () => {
    const store = createGlbStore()
    const { container } = render(() => <InspectorPanel store={store} />)
    const open = [...container.querySelectorAll('.section-heading')].map((b) =>
      b.getAttribute('aria-expanded'),
    )
    expect(open).toEqual(['true', 'true', 'true', 'true', 'false', 'false', 'false', 'false'])
  })

  it('scrolls internally without growing the page', () => {
    const store = createGlbStore()
    const { container } = render(() => <InspectorPanel store={store} />)
    const inspector = container.querySelector('.inspector') as HTMLElement
    const styles = getComputedStyle(inspector)
    expect(styles.overflowY).toBe('auto')
  })
})
