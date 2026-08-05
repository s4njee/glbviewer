import './Toggle.css'

interface ToggleProps {
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}

/**
 * A compact on/off pill. Track plus label is a single `<button>` exposing
 * `aria-pressed`, so space/enter toggle it without leaking to the global
 * `space` play/pause shortcut (which is ignored for buttons).
 */
export function Toggle(props: ToggleProps) {
  const toggle = () => props.onChange(!props.checked)
  return (
    <button
      type="button"
      class="toggle"
      aria-pressed={props.checked}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          toggle()
        }
      }}
    >
      <span class="toggle-track" classList={{ 'toggle-on': props.checked }}>
        <span class="toggle-knob" />
      </span>
      <span class="toggle-label">{props.label}</span>
    </button>
  )
}
