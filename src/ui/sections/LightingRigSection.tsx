import type { GlbStore } from '../../state/store'
import { Segmented } from '../controls/Chip'
import { Toggle } from '../controls/Toggle'
import { ColorRow } from '../controls/ColorRow'
import { SliderRow } from '../controls/SliderRow'
import { fmtDegrees, fmtPlain } from '../controls/formatters'
import type { RigName } from '../../state/types'

const RIG_OPTIONS: readonly RigName[] = ['three', 'product', 'tech', 'day', 'night', 'drama']
const RIG_LABELS: Record<RigName, string> = {
  three: 'Three-point',
  product: 'Product',
  tech: 'Technical',
  day: 'Daylight',
  night: 'Night rim',
  drama: 'Dramatic',
}

interface LightGroupProps {
  store: GlbStore
  on: 'keyOn' | 'fillOn' | 'rimOn'
  int: 'keyInt' | 'fillInt' | 'rimInt'
  az: 'keyAz' | 'fillAz' | 'rimAz'
  el: 'keyEl' | 'fillEl' | 'rimEl'
  col: 'keyCol' | 'fillCol' | 'rimCol'
  label: string
  intMax: number
}

function LightGroup(props: LightGroupProps) {
  const s = () => props.store.state
  return (
    <div class="light-group">
      <div class="light-header">
        <Toggle
          label={props.label}
          checked={s()[props.on]}
          onChange={(v) => props.store.set(props.on, v)}
        />
        <ColorRow label="" value={s()[props.col]} onChange={(v) => props.store.set(props.col, v)} />
      </div>
      <SliderRow
        label="Intensity"
        value={s()[props.int]}
        min={0}
        max={props.intMax}
        step={0.05}
        format={fmtPlain}
        onChange={(v) => props.store.set(props.int, v)}
      />
      <SliderRow
        label="Azimuth"
        value={s()[props.az]}
        min={0}
        max={360}
        step={1}
        format={fmtDegrees}
        onChange={(v) => props.store.set(props.az, v)}
      />
      <SliderRow
        label="Elevation"
        value={s()[props.el]}
        min={-20}
        max={89}
        step={1}
        format={fmtDegrees}
        onChange={(v) => props.store.set(props.el, v)}
      />
    </div>
  )
}

interface LightingRigSectionProps {
  store: GlbStore
}

/**
 * The Lighting Rig section (Story 3.3). Rig presets are placeholders until
 * Story 9.1; per-light controls route through `applyLights`.
 */
export function LightingRigSection(props: LightingRigSectionProps) {
  const s = () => props.store.state
  return (
    <>
      <Segmented
        options={RIG_OPTIONS}
        value={s().rig}
        labelFor={(v) => RIG_LABELS[v]}
        onChange={(v) => props.store.set('rig', v)}
        ariaLabel="rig preset"
      />
      <LightGroup
        store={props.store}
        label="Key"
        on="keyOn"
        int="keyInt"
        az="keyAz"
        el="keyEl"
        col="keyCol"
        intMax={12}
      />
      <LightGroup
        store={props.store}
        label="Fill"
        on="fillOn"
        int="fillInt"
        az="fillAz"
        el="fillEl"
        col="fillCol"
        intMax={12}
      />
      <LightGroup
        store={props.store}
        label="Rim"
        on="rimOn"
        int="rimInt"
        az="rimAz"
        el="rimEl"
        col="rimCol"
        intMax={16}
      />
      <SliderRow
        label="Ambient"
        value={s().ambInt}
        min={0}
        max={3}
        step={0.05}
        format={fmtPlain}
        onChange={(v) => props.store.set('ambInt', v)}
      />
      <Toggle
        label="Light helpers"
        checked={s().helpers}
        onChange={(v) => props.store.set('helpers', v)}
      />
    </>
  )
}
