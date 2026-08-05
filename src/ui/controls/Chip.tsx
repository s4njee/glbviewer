import { For } from 'solid-js'
import './Chip.css'

interface ChipProps<T extends string> {
  value: T
  active: boolean
  label?: string
  onClick: () => void
}

/** A single segmented option button (Chip). */
export function Chip<T extends string>(props: ChipProps<T>) {
  const onClick = () => props.onClick()
  return (
    <button
      type="button"
      role="radio"
      aria-checked={props.active}
      class="chip"
      classList={{ 'chip-active': props.active }}
      onClick={onClick}
    >
      {props.label ?? props.value}
    </button>
  )
}

interface SegmentedProps<T extends string> {
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  labelFor?: (value: T) => string
  ariaLabel?: string
}

/**
 * A segmented group rendered as a `radiogroup` with arrow-key navigation.
 * Generic over the option value type so the same component drives env presets,
 * rigs, shadow quality, material mode, projection, and background mode.
 */
export function Segmented<T extends string>(props: SegmentedProps<T>) {
  const index = () => props.options.indexOf(props.value)

  const move = (delta: number) => {
    const current = index()
    if (current < 0) return
    const next = props.options[(current + delta + props.options.length) % props.options.length]!
    props.onChange(next)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      move(1)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      move(-1)
    }
  }

  return (
    <div class="segmented" role="radiogroup" aria-label={props.ariaLabel} onKeyDown={onKeyDown}>
      <For each={props.options}>
        {(option) => (
          <Chip
            value={option}
            active={option === props.value}
            label={props.labelFor?.(option)}
            onClick={() => props.onChange(option)}
          />
        )}
      </For>
    </div>
  )
}
