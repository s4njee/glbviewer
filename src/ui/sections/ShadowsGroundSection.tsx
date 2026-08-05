import type { GlbStore } from '../../state/store'
import { Segmented } from '../controls/Chip'
import { Toggle } from '../controls/Toggle'
import { SliderRow } from '../controls/SliderRow'
import { fmtPlain, fmtSigned } from '../controls/formatters'
import type { ShadowQuality } from '../../state/types'

const QUALITY_OPTIONS: readonly ShadowQuality[] = ['hard', 'soft', 'ultra']
const QUALITY_LABELS: Record<ShadowQuality, string> = {
  hard: 'Hard',
  soft: 'Soft',
  ultra: 'Ultra 4K',
}

interface ShadowsGroundSectionProps {
  store: GlbStore
}

/**
 * The Shadows & Ground section (Story 4.7). Disabling Shadows dims but does not
 * hide the quality / softness / bias controls. Every control routes through
 * `applyShadow` via the KEY_APPLIER mapping.
 */
export function ShadowsGroundSection(props: ShadowsGroundSectionProps) {
  const s = () => props.store.state
  return (
    <>
      <Toggle
        label="Cast shadows"
        checked={s().shadow}
        onChange={(v) => props.store.set('shadow', v)}
      />
      <div class="dim-group" classList={{ dimmed: !s().shadow }}>
        <Segmented
          options={QUALITY_OPTIONS}
          value={s().shQuality}
          labelFor={(v) => QUALITY_LABELS[v]}
          onChange={(v) => props.store.set('shQuality', v)}
          ariaLabel="shadow quality"
        />
        <SliderRow
          label="Opacity"
          value={s().shOpacity}
          min={0}
          max={1}
          step={0.01}
          format={fmtPlain}
          onChange={(v) => props.store.set('shOpacity', v)}
        />
        <SliderRow
          label="Softness"
          value={s().shRadius}
          min={0}
          max={12}
          step={0.1}
          format={fmtPlain}
          onChange={(v) => props.store.set('shRadius', v)}
        />
        <SliderRow
          label="Bias"
          value={s().shBias}
          min={-0.005}
          max={0}
          step={0.0001}
          format={fmtSigned}
          onChange={(v) => props.store.set('shBias', v)}
        />
      </div>
      <div class="section-divider" />
      <Toggle
        label="Contact shadow"
        checked={s().contact}
        onChange={(v) => props.store.set('contact', v)}
      />
      <Toggle label="Ground grid" checked={s().grid} onChange={(v) => props.store.set('grid', v)} />
    </>
  )
}
