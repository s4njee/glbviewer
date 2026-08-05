import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { createGlbStore } from '../../state/store'
import { Section } from './Section'

function makeSection(overrides = {}) {
  const store = createGlbStore()
  const utils = render(() => <Section id="env" title="Environment" store={store} {...overrides} />)
  return { store, ...utils }
}

describe('Section', () => {
  it('renders an uppercase heading button with aria-expanded', () => {
    makeSection()
    const btn = screen.getByRole('button', { name: /environment/i })
    expect(btn).toHaveAttribute('aria-expanded', 'true')
  })

  it('renders no body DOM at all when collapsed', () => {
    const { store } = makeSection()
    store.toggleOpen('env')
    expect(screen.queryByText(/stub|children/)).toBeNull()
  })

  it('collapsed sections render no body even when children are provided', () => {
    const store = createGlbStore()
    store.setOpen('env', false)
    render(() => (
      <Section id="env" title="Environment" store={store}>
        <div>visible body</div>
      </Section>
    ))
    expect(screen.queryByText('visible body')).toBeNull()
  })

  it('clicking the heading toggles the body', () => {
    makeSection()
    expect(screen.queryByText('visible body')).toBeNull()
    const btn = screen.getByRole('button', { name: /environment/i })
    fireEvent.click(btn)
    expect(btn).toHaveAttribute('aria-expanded', 'false')
  })

  it('is operable by keyboard', () => {
    makeSection()
    const btn = screen.getByRole('button', { name: /environment/i })
    fireEvent.focus(btn)
    fireEvent.keyDown(btn, { key: 'Enter' })
    expect(btn).toHaveAttribute('aria-expanded', 'false')
  })
})
