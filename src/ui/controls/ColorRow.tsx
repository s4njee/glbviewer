import { createSignal, Show } from 'solid-js'
import './ColorRow.css'

interface ColorRowProps {
  label: string
  value: string
  onChange: (value: string) => void
  /** Enable the text-entry fallback (backdrop color in Environment). */
  editable?: boolean
}

function toHex(value: string): string {
  const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(value.trim())
  if (!m) return value
  const hex = m[1]!
  return `#${
    hex.length === 3
      ? hex
          .split('')
          .map((c) => c + c)
          .join('')
      : hex.toLowerCase()
  }`
}

/**
 * A restyled color swatch paired with a lowercase six-digit mono hex readout.
 * The swatch is a native `input[type=color]` (keyboard-focusable); an optional
 * text-entry fallback covers the backdrop color field.
 */
export function ColorRow(props: ColorRowProps) {
  const [editing, setEditing] = createSignal(false)
  const [draft, setDraft] = createSignal('')
  const display = () => (props.editable ? toHex(props.value) : props.value.toLowerCase())

  const startEditing = () => {
    setDraft(props.value)
    setEditing(true)
  }

  return (
    <div class="color-row">
      <span class="color-label">{props.label}</span>
      <label class="color-swatch">
        <input
          type="color"
          value={toHex(props.value)}
          onInput={(e) => props.onChange(e.currentTarget.value)}
        />
      </label>
      <Show
        when={!props.editable || !editing()}
        fallback={
          <input
            class="color-text"
            type="text"
            value={draft()}
            onInput={(e) => setDraft(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                props.onChange(toHex(draft()))
                setEditing(false)
              } else if (e.key === 'Escape') {
                setEditing(false)
              }
            }}
            onBlur={() => {
              props.onChange(toHex(draft()))
              setEditing(false)
            }}
          />
        }
      >
        <button type="button" class="color-hex" onClick={startEditing}>
          {display()}
        </button>
      </Show>
    </div>
  )
}
