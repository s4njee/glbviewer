import { For } from 'solid-js'
import type { GlbStore } from '../../state/store'
import './SavedLooksSection.css'

interface SavedLooksSectionProps {
  store: GlbStore
}

/**
 * The Saved Looks section (Story 9.6). Closed by default. A name input + Save
 * button row, then a load / delete row per saved look, plus the hint line.
 */
export function SavedLooksSection(props: SavedLooksSectionProps) {
  const s = () => props.store.state
  const save = () => {
    const input = document.querySelector<HTMLInputElement>('[data-look-name]')
    props.store.saveLook(input?.value)
    if (input) input.value = ''
  }
  return (
    <>
      <div class="look-save-row">
        <input type="text" class="look-name-input" data-look-name placeholder="Look name" />
        <button type="button" class="look-save" onClick={save}>
          Save
        </button>
      </div>
      <div class="look-list">
        <For each={s().presets}>
          {(preset, i) => (
            <div class="look-row">
              <button type="button" class="look-load" onClick={() => props.store.loadLook(i())}>
                {preset.name}
              </button>
              <button
                type="button"
                class="look-delete"
                aria-label={`delete ${preset.name}`}
                onClick={() => props.store.deleteLook(i())}
              >
                ×
              </button>
            </div>
          )}
        </For>
      </div>
      <div class="look-hint">
        Looks store environment, lighting, shadows and tone mapping — not the camera.
      </div>
    </>
  )
}
