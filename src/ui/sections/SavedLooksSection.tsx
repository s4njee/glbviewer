import { createSignal, For, Show } from 'solid-js'
import type { GlbStore } from '../../state/store'
import { decodeLookFile, encodeLookFile, MAX_LOOK_FILE_BYTES } from '../../state/lookFile'
import { chooseExportFile, isDesktop, openDesktopLook } from '../../platform/files'
import { modelStem } from '../../viewer/formats'
import type { Viewer } from '../../viewer/Viewer'
import './SavedLooksSection.css'

interface SavedLooksSectionProps {
  store: GlbStore
  viewer?: Viewer
}

/**
 * The Saved Looks section (Story 9.6). Closed by default. A name input + Save
 * button row, then a load / delete row per saved look, plus the hint line.
 */
export function SavedLooksSection(props: SavedLooksSectionProps) {
  const s = () => props.store.state
  const [snippet, setSnippet] = createSignal('')
  let lookName: HTMLInputElement | undefined
  let lookFile: HTMLInputElement | undefined
  const encoder = new TextEncoder()

  const save = () => {
    props.store.saveLook(lookName?.value)
    if (lookName) lookName.value = ''
  }

  const apply = (bytes: Uint8Array) => {
    props.store.restore(decodeLookFile(bytes))
    props.store.say('imported look', 'ok')
  }

  const importLook = async () => {
    if (!isDesktop()) return lookFile?.click()
    try {
      const bytes = await openDesktopLook()
      if (bytes) apply(bytes)
    } catch (error) {
      props.store.say('could not import look — ' + String(error), 'error')
    }
  }

  const importBrowserLook = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    try {
      if (file.size > MAX_LOOK_FILE_BYTES) throw new Error('look file exceeds 64 KB')
      apply(new Uint8Array(await file.arrayBuffer()))
    } catch (error) {
      props.store.say('could not import look — ' + String(error), 'error')
    }
  }

  const exportLook = async () => {
    const data = encodeLookFile(props.store.snapshot())
    try {
      const write = await chooseExportFile(modelStem(s().fileName) + '-look.json', 'json')
      if (!write) return
      await write(data)
      props.store.say('exported look JSON', 'ok')
    } catch (error) {
      props.store.say('could not export look — ' + String(error), 'error')
    }
  }

  const copyThreeSetup = async () => {
    const code = props.viewer?.threeSetup(s())
    if (!code) return
    setSnippet(code)
    try {
      await navigator.clipboard.writeText(code)
      props.store.say('copied three.js setup', 'ok')
    } catch {
      props.store.say('select or save the three.js setup below')
    }
  }

  const saveThreeSetup = async () => {
    try {
      const write = await chooseExportFile(modelStem(s().fileName) + '-setup.js', 'js')
      if (!write) return
      await write(encoder.encode(snippet()))
      props.store.say('exported three.js setup', 'ok')
    } catch (error) {
      props.store.say('could not export setup — ' + String(error), 'error')
    }
  }
  return (
    <>
      <div class="look-save-row">
        <input
          ref={lookName}
          type="text"
          class="look-name-input"
          data-look-name
          placeholder="Look name"
          aria-label="Look name"
        />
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
      <Show when={!isDesktop()}>
        <input
          ref={lookFile}
          type="file"
          class="file-input"
          accept=".json,application/json"
          onChange={(e) => void importBrowserLook(e.currentTarget)}
        />
      </Show>
      <div class="look-transfer">
        <button type="button" class="look-save" onClick={() => void importLook()}>
          Import JSON
        </button>
        <button type="button" class="look-save" onClick={() => void exportLook()}>
          Export JSON
        </button>
        <button
          type="button"
          class="look-save"
          disabled={!props.viewer || s().empty}
          onClick={() => void copyThreeSetup()}
        >
          Copy three.js setup
        </button>
      </div>
      <Show when={snippet()}>
        <textarea
          class="look-snippet"
          readOnly
          aria-label="three.js setup"
          value={snippet()}
          rows={5}
          spellcheck={false}
        />
        <button type="button" class="look-save" onClick={() => void saveThreeSetup()}>
          Save JavaScript
        </button>
      </Show>
    </>
  )
}
