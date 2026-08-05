import { createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { Toggle } from './Toggle'

describe('Toggle', () => {
  it('is a single button with aria-pressed', () => {
    render(() => <Toggle label="Cast shadows" checked={false} onChange={() => {}} />)
    const btn = screen.getByRole('button', { name: /cast shadows/i })
    expect(btn).toHaveAttribute('aria-pressed', 'false')
  })

  it('toggles via click', () => {
    let value = false
    render(() => (
      <Toggle
        label="Cast shadows"
        checked={value}
        onChange={(v) => {
          value = v
        }}
      />
    ))
    fireEvent.click(screen.getByRole('button'))
    expect(value).toBe(true)
  })

  it('is operable by space and enter', () => {
    const [checked, setChecked] = createSignal(false)
    render(() => <Toggle label="Cast shadows" checked={checked()} onChange={setChecked} />)
    const btn = screen.getByRole('button')
    fireEvent.keyDown(btn, { key: ' ' })
    expect(checked()).toBe(true)
    fireEvent.keyDown(btn, { key: 'Enter' })
    expect(checked()).toBe(false)
  })

  it('renders track and label as one control', () => {
    const { container } = render(() => <Toggle label="Cast shadows" checked onChange={() => {}} />)
    expect(container.querySelector('.toggle-track')).toBeInTheDocument()
    expect(container.querySelector('.toggle-knob')).toBeInTheDocument()
  })
})
