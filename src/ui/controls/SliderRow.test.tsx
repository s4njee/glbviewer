import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { createSignal } from 'solid-js'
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

  it('commits exact input by keyboard and keeps the slider synchronized', () => {
    const [value, setValue] = createSignal(-0.0008)
    render(() => (
      <SliderRow
        label="Bias"
        scope="Key light"
        value={value()}
        min={-0.005}
        max={0}
        step={0.0001}
        format={fmtSigned}
        onChange={setValue}
      />
    ))
    const input = screen.getByRole('spinbutton', { name: 'Key light bias exact value' })
    fireEvent.input(input, { target: { value: '-0.0012' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(value()).toBe(-0.0012)
    expect(screen.getByRole('slider', { name: 'Key light bias' })).toHaveValue('-0.0012')
    fireEvent.input(input, { target: { value: '-0.002' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    fireEvent.blur(input)
    expect(value()).toBe(-0.0012)
    expect(input).toHaveValue(-0.0012)
  })

  it('normalizes off-step and out-of-bounds edits on blur and resets empty input', () => {
    const [value, setValue] = createSignal(1.1)
    render(() => (
      <SliderRow label="Exposure" value={value()} min={0} max={4} step={0.05} onChange={setValue} />
    ))
    const input = screen.getByRole('spinbutton', { name: 'Exposure exact value' })
    fireEvent.input(input, { target: { value: '1.43' } })
    fireEvent.blur(input)
    expect(value()).toBe(1.45)
    fireEvent.input(input, { target: { value: '5' } })
    fireEvent.blur(input)
    expect(value()).toBe(4)
    fireEvent.input(input, { target: { value: '' } })
    fireEvent.blur(input)
    expect(input).toHaveValue(4)
  })
})
