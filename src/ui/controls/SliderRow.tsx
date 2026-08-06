import { createUniqueId } from 'solid-js'
import './SliderRow.css'

export interface SliderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  format?: (value: number) => string
  onChange: (value: number) => void
}

/** Label / slider / value row whose numbers never jitter (fixed mono column). */
export function SliderRow(props: SliderProps) {
  const display = () => (props.format ? props.format(props.value) : String(props.value))
  // Per-instance id: the label is not unique across the inspector ("Intensity"
  // is Environment plus all three lights), so deriving the id from it produced
  // duplicate ids and pointed every later label at the first slider.
  const id = createUniqueId()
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
        onInput={(e) => props.onChange(parseFloat(e.currentTarget.value))}
      />
      <output class="slider-value">{display()}</output>
    </div>
  )
}
