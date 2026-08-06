import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen } from '@solidjs/testing-library'
import { createGlbStore } from '../state/store'
import { EmptyState } from './EmptyState'
import { DropOverlay } from './DropOverlay'
import { SlotBadge } from './SlotBadge'

beforeEach(() => {
  document.body.innerHTML = ''
})

describe('EmptyState', () => {
  it('renders only when there is no model at all', () => {
    const store = createGlbStore()
    expect(store.state.empty).toBe(true)
    const { container } = render(() => <EmptyState store={store} />)
    expect(container.querySelector('.empty-rect')).toBeInTheDocument()
    expect(screen.getByText(/drop a model here/)).toBeInTheDocument()
  })

  it('does not render while a model or the demo scene is present', () => {
    const store = createGlbStore()
    store.set('empty', false)
    const { container } = render(() => <EmptyState store={store} />)
    expect(container.querySelector('.empty-rect')).toBeNull()
  })
})

describe('DropOverlay', () => {
  it('shows the dashed overlay while dragging and hides it otherwise', () => {
    const store = createGlbStore()
    const { container } = render(() => <DropOverlay store={store} />)
    expect(container.querySelector('.drop-overlay')).toBeNull()

    store.set('dragging', true)
    const overlay = container.querySelector('.drop-overlay')
    expect(overlay).toBeInTheDocument()
    expect(screen.getByText(/drop .*\.glb.*\.fbx.*to load/i)).toBeInTheDocument()

    store.set('dragging', false)
    expect(container.querySelector('.drop-overlay')).toBeNull()
  })
})

describe('SlotBadge', () => {
  it('renders the active slot in the viewport corner (Story 9.4)', () => {
    const store = createGlbStore()
    const { container } = render(() => <SlotBadge store={store} />)
    expect(screen.getByText('SLOT A')).toBeInTheDocument()
    const badge = container.querySelector('.slot-badge')!
    expect(badge.getAttribute('data-slot')).toBe('A')

    store.setSlot('B')
    expect(screen.getByText('SLOT B')).toBeInTheDocument()
  })
})
