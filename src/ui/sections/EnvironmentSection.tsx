import type { GlbStore } from '../../state/store'
import { Segmented } from '../controls/Chip'
import { ColorRow } from '../controls/ColorRow'
import { SliderRow } from '../controls/SliderRow'
import { fmtDegrees, fmtPlain } from '../controls/formatters'
import type { BgMode, EnvName } from '../../state/types'

const ENV_OPTIONS: readonly EnvName[] = ['studio', 'softbox', 'sunset', 'overcast', 'night', 'none']
const ENV_LABELS: Record<EnvName, string> = {
  studio: 'Studio',
  softbox: 'Softbox',
  sunset: 'Sunset',
  overcast: 'Overcast',
  night: 'Night',
  none: 'None',
}
const BG_OPTIONS: readonly BgMode[] = ['env', 'color', 'grad']
const BG_LABELS: Record<BgMode, string> = {
  env: 'Env',
  color: 'Color',
  grad: 'Studio cyc',
}

interface EnvironmentSectionProps {
  store: GlbStore
}

/**
 * The Environment section (Story 3.9). Every control routes through `applyEnv`
 * via the store's KEY_APPLIER mapping (keys env/envInt/envRot/bg/bgCol/bgBlur).
 */
export function EnvironmentSection(props: EnvironmentSectionProps) {
  const s = () => props.store.state
  return (
    <>
      <Segmented
        options={ENV_OPTIONS}
        value={s().env}
        labelFor={(v) => ENV_LABELS[v]}
        onChange={(v) => props.store.set('env', v)}
        ariaLabel="environment preset"
      />
      <SliderRow
        label="Intensity"
        value={s().envInt}
        min={0}
        max={4}
        step={0.02}
        format={fmtPlain}
        onChange={(v) => props.store.set('envInt', v)}
      />
      <SliderRow
        label="Rotation"
        value={s().envRot}
        min={0}
        max={360}
        step={1}
        format={fmtDegrees}
        onChange={(v) => props.store.set('envRot', v)}
      />
      <div class="section-divider" />
      <Segmented
        options={BG_OPTIONS}
        value={s().bg}
        labelFor={(v) => BG_LABELS[v]}
        onChange={(v) => props.store.set('bg', v)}
        ariaLabel="background mode"
      />
      <ColorRow
        label="Backdrop"
        value={s().bgCol}
        editable
        onChange={(v) => props.store.set('bgCol', v)}
      />
      <SliderRow
        label="Blur"
        value={s().bgBlur}
        min={0}
        max={1}
        step={0.01}
        format={fmtPlain}
        onChange={(v) => props.store.set('bgBlur', v)}
      />
    </>
  )
}
