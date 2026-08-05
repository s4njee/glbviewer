import { createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { Segmented } from './Chip'

function makeSegmented(overrides = {}) {
  const onChange = () => {}
  return render(() => (
    <Segmented
      options={['studio', 'softbox', 'sunset'] as const}
      value="studio"
      onChange={onChange}
      ariaLabel="environment"
      {...overrides}
    />
  ))
}

describe('Segmented', () => {
  it('renders as a radiogroup with one radio per option', () => {
    makeSegmented()
    const group = screen.getByRole('radiogroup', { name: 'environment' })
    expect(group).toBeInTheDocument()
    expect(screen.getAllByRole('radio').length).toBe(3)
  })

  it('marks the active option as checked', () => {
    makeSegmented()
    const radios = screen.getAllByRole('radio')
    expect(radios[0]).toHaveAttribute('aria-checked', 'true')
    expect(radios[1]).toHaveAttribute('aria-checked', 'false')
  })

  it('supports arrow-key navigation', () => {
    const [value, setValue] = createSignal<'studio' | 'softbox' | 'sunset'>('studio')
    const { container } = render(() => (
      <Segmented
        options={['studio', 'softbox', 'sunset'] as const}
        value={value()}
        onChange={setValue}
        ariaLabel="environment"
      />
    ))
    const group = container.querySelector('[role="radiogroup"]')!
    fireEvent.keyDown(group, { key: 'ArrowRight' })
    expect(value()).toBe('softbox')
    fireEvent.keyDown(group, { key: 'ArrowLeft' })
    expect(value()).toBe('studio')
  })

  it('wraps onto a second row via flex-wrap', () => {
    const { container } = makeSegmented()
    const group = container.querySelector('.segmented')!
    expect(getComputedStyle(group).flexWrap).toBe('wrap')
  })
})
