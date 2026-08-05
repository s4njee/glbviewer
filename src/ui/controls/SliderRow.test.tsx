import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { SliderRow } from './SliderRow'
import { fmtDegrees, fmtMultiplier, fmtPlain, fmtSigned } from './formatters'

describe('formatters', () => {
  it('formats plain, degrees, multiplier, and signed values with units', () => {
    expect(fmtPlain(1.15)).toBe('1.15')
    expect(fmtDegrees(40)).toBe('40°')
    expect(fmtMultiplier(1.4)).toBe('1.4×')
    expect(fmtSigned(-0.0008)).toBe('-0.0008')
    expect(fmtSigned(0.5)).toBe('+0.5')
  })
})

describe('SliderRow', () => {
  it('renders a range input with min/max/step and a right-aligned mono value', () => {
    render(() => (
      <SliderRow label="Intensity" value={2} min={0} max={12} step={0.1} onChange={() => {}} />
    ))
    const input = screen.getByRole('slider') as HTMLInputElement
    expect(input.min).toBe('0')
    expect(input.max).toBe('12')
    expect(input.step).toBe('0.1')
    expect(screen.getByText('2')).toBeInTheDocument()
  })

  it('uses the caller-supplied formatter for the value string', () => {
    render(() => (
      <SliderRow
        label="Azimuth"
        value={40}
        min={0}
        max={360}
        format={fmtDegrees}
        onChange={() => {}}
      />
    ))
    expect(screen.getByText('40°')).toBeInTheDocument()
  })

  it('clamps the incoming value to the min/max range', () => {
    render(() => <SliderRow label="Ambi" value={99} min={0} max={3} onChange={() => {}} />)
    const input = screen.getByRole('slider') as HTMLInputElement
    expect(parseFloat(input.value)).toBeGreaterThanOrEqual(0)
    expect(parseFloat(input.value)).toBeLessThanOrEqual(3)
  })

  it('fires onChange on input', () => {
    let value = 0
    render(() => (
      <SliderRow
        label="Intensity"
        value={value}
        min={0}
        max={12}
        onChange={(v) => {
          value = v
        }}
      />
    ))
    const input = screen.getByRole('slider') as HTMLInputElement
    fireEvent.input(input, { target: { value: '5.5' } })
    expect(value).toBe(5.5)
  })
})
