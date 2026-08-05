import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { ColorRow } from './ColorRow'

describe('ColorRow', () => {
  it('renders a color swatch and a lowercase hex readout', () => {
    render(() => <ColorRow label="Color" value="#FFFFFF" onChange={() => {}} />)
    const swatch = screen.getByLabelText('') as HTMLInputElement
    expect(swatch).toBeInTheDocument()
    expect(screen.getByText('#ffffff')).toBeInTheDocument()
  })

  it('updates on swatch change', () => {
    let value = '#ffffff'
    render(() => (
      <ColorRow
        label="Color"
        value={value}
        onChange={(v) => {
          value = v
        }}
      />
    ))
    const swatch = document.querySelector('input[type=color]') as HTMLInputElement
    fireEvent.input(swatch, { target: { value: '#112233' } })
    expect(value).toBe('#112233')
  })

  it('shows lowercase six-digit hex at all times', () => {
    render(() => <ColorRow label="Color" value="#AABBCC" onChange={() => {}} />)
    expect(screen.getByText('#aabbcc')).toBeInTheDocument()
  })

  it('offers a text-entry fallback when editable', () => {
    render(() => <ColorRow label="Backdrop" value="#12151a" editable onChange={() => {}} />)
    const hex = screen.getByText('#12151a')
    fireEvent.click(hex)
    const textInput = document.querySelector('input[type=text]') as HTMLInputElement
    expect(textInput).toBeInTheDocument()
  })
})
