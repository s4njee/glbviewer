import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { createGlbStore } from '../../state/store'
import { SavedLooksSection } from './SavedLooksSection'

beforeEach(() => {
  document.body.innerHTML = ''
  localStorage.clear()
})

describe('SavedLooksSection', () => {
  it('renders the name input, save button, and hint line (Story 9.6)', () => {
    const store = createGlbStore()
    render(() => <SavedLooksSection store={store} />)

    expect(document.querySelector('[data-look-name]')).toBeInTheDocument()
    expect(screen.getByText('Save')).toBeInTheDocument()
    expect(screen.getByText(/Looks store environment, lighting, shadows/)).toBeInTheDocument()
  })

  it('saving with no name generates look <n> and lists a load row', () => {
    const store = createGlbStore()
    const { container } = render(() => <SavedLooksSection store={store} />)

    fireEvent.click(screen.getByText('Save'))
    expect(store.state.presets[0]!.name).toBe('look 1')
    expect(container.querySelector('.look-load')!.textContent).toBe('look 1')
  })

  it('loads and deletes a saved look', () => {
    const store = createGlbStore()
    store.saveLook('warm')
    store.saveLook('cool')
    const { container } = render(() => <SavedLooksSection store={store} />)

    expect(container.querySelectorAll('.look-row').length).toBe(2)
    const load = container.querySelectorAll('.look-load')[0]!
    fireEvent.click(load)
    expect(store.state.presets[0]!.name).toBe('warm')

    const del = container.querySelectorAll('.look-delete')[0]!
    fireEvent.click(del)
    expect(store.state.presets).toHaveLength(1)
  })
})
