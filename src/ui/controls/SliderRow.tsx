import { createUniqueId } from 'solid-js'
import './SliderRow.css'

export interface SliderProps {
  label: string
  scope?: string
  exactLabel?: string
  value: number
  min: number
  max: number
  step?: number
  format?: (value: number) => string
  onChange: (value: number) => void
}

/** Range control and an exact keyboard-editable value with the same bounds. */
export function SliderRow(props: SliderProps) {
  const display = () => (props.format ? props.format(props.value) : String(props.value))
  const name = () => (props.scope ? `${props.scope} ${props.label.toLowerCase()}` : props.label)
  // Per-instance id: the label is not unique across the inspector ("Intensity"
  // is Environment plus all three lights), so deriving the id from it produced
  // duplicate ids and pointed every later label at the first slider.
  const id = createUniqueId()
  const commit = (input: HTMLInputElement) => {
    const typed = input.valueAsNumber
    let value = Number.isFinite(typed) ? typed : props.value
    if (props.step && Number.isFinite(typed)) {
      // Use the same step base as the range control, including a nonzero minimum.
      const tick = Math.round((value - props.min) / props.step)
      value = Number((props.min + tick * props.step).toPrecision(14))
    }
    value = Math.max(props.min, Math.min(props.max, value))
    input.value = String(value)
    if (value !== props.value) props.onChange(value)
  }
  return (
    <div class="slider-row">
      <label class="slider-label" for={id}>
        {props.label}
      </label>
      <input
        id={id}
        class="slider-input"
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? 'any'}
        value={props.value}
        aria-label={props.scope ? name() : undefined}
        aria-valuetext={props.format ? display() : undefined}
        onInput={(e) => props.onChange(parseFloat(e.currentTarget.value))}
      />
      <div class="slider-number">
        <input
          class="slider-exact"
          type="number"
          aria-label={props.exactLabel ?? `${name()} exact value`}
          title={props.exactLabel ?? display()}
          min={props.min}
          max={props.max}
          step={props.step ?? 'any'}
          value={props.value}
          onBlur={(e) => commit(e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commit(e.currentTarget)
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.currentTarget.value = String(props.value)
            }
          }}
        />
        <span class="slider-value" aria-hidden="true">
          {display()}
        </span>
      </div>
    </div>
  )
}
