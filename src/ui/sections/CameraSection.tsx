import type { GlbStore } from '../../state/store'
import { Segmented } from '../controls/Chip'
import { Toggle } from '../controls/Toggle'
import { SliderRow } from '../controls/SliderRow'
import { fmtMultiplier } from '../controls/formatters'
import { fmtFocal } from '../../viewer/focal'

interface CameraSectionProps {
  store: GlbStore
}

/**
 * The Camera section (Story 7.9). Closed by default. Perspective/orthographic
 * projection, focal length displayed in millimetres, turntable speed, and the
 * axis-gizmo visibility toggle all route through `applyCam` (gizmo via its own
 * key mapped to the viewer).
 */
export function CameraSection(props: CameraSectionProps) {
  const s = () => props.store.state
  const isPerspective = () => !s().ortho
  return (
    <>
      <Segmented
        options={['perspective', 'orthographic'] as const}
        value={s().ortho ? 'orthographic' : 'perspective'}
        labelFor={(v) => (v === 'perspective' ? 'Perspective' : 'Orthographic')}
        onChange={(v) => props.store.set('ortho', v === 'orthographic')}
        ariaLabel="projection"
      />
      <div class="dim-group" classList={{ dimmed: !isPerspective() }}>
        <SliderRow
          label="Focal"
          value={s().fov}
          min={12}
          max={85}
          step={1}
          format={fmtFocal}
          onChange={(v) => props.store.set('fov', v)}
        />
      </div>
      <Toggle label="Turntable" checked={s().turn} onChange={(v) => props.store.set('turn', v)} />
      <SliderRow
        label="Speed"
        value={s().turnSpeed}
        min={0.2}
        max={8}
        step={0.1}
        format={fmtMultiplier}
        onChange={(v) => props.store.set('turnSpeed', v)}
      />
      <Toggle
        label="Axis gizmo"
        checked={s().gizmo}
        onChange={(v) => props.store.set('gizmo', v)}
      />
    </>
  )
}
