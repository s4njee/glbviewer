import { For } from 'solid-js'
import type { GlbStore } from '../../state/store'
import { SliderRow } from '../controls/SliderRow'
import { fmtPlain } from '../controls/formatters'
import type { ToneName } from '../../state/types'

const TONE_OPTIONS: readonly ToneName[] = [
  'AgX',
  'ACESFilmic',
  'Neutral',
  'Reinhard',
  'Cineon',
  'Linear',
  'None',
]
const TONE_LABELS: Record<ToneName, string> = {
  AgX: 'AgX',
  ACESFilmic: 'ACES Filmic',
  Neutral: 'Khronos Neutral',
  Reinhard: 'Reinhard',
  Cineon: 'Cineon',
  Linear: 'Linear',
  None: 'None',
}

interface ToneMappingSectionProps {
  store: GlbStore
}

/**
 * The Tone Mapping section (Story 4.9). A restyled `<select>` for the curve
 * plus an Exposure slider. Keyboard focus inside the select suppresses the
 * global shortcuts (the shortcut handler ignores SELECT targets).
 */
export function ToneMappingSection(props: ToneMappingSectionProps) {
  const s = () => props.store.state
  return (
    <>
      <div class="select-row">
        <label class="select-label" for="tone-select">
          Curve
        </label>
        <select
          id="tone-select"
          class="tone-select"
          value={s().tone}
          onChange={(e) => props.store.set('tone', e.currentTarget.value as ToneName)}
        >
          <For each={TONE_OPTIONS}>{(t) => <option value={t}>{TONE_LABELS[t]}</option>}</For>
        </select>
      </div>
      <SliderRow
        label="Exposure"
        value={s().exposure}
        min={0}
        max={3}
        step={0.01}
        format={fmtPlain}
        onChange={(v) => props.store.set('exposure', v)}
      />
    </>
  )
}
