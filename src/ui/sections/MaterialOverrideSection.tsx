import type { GlbStore } from '../../state/store'
import { Segmented } from '../controls/Chip'
import { SliderRow } from '../controls/SliderRow'
import { fmtSigned } from '../controls/formatters'
import type { MaterialMode } from '../../state/types'

const MAT_OPTIONS: readonly MaterialMode[] = [
  'original',
  'clay',
  'wire',
  'matcap',
  'normal',
  'unlit',
]
const MAT_LABELS: Record<MaterialMode, string> = {
  original: 'Original',
  clay: 'Clay',
  wire: 'Wireframe',
  matcap: 'Matcap',
  normal: 'Normals',
  unlit: 'Unlit',
}

interface MaterialOverrideSectionProps {
  store: GlbStore
}

/**
 * The Material Override section (Story 7.5). Closed by default. Metalness and
 * roughness offsets apply only in Original mode and route through `applyMat`.
 */
export function MaterialOverrideSection(props: MaterialOverrideSectionProps) {
  const s = () => props.store.state
  const offsetsEnabled = () => s().mat === 'original'
  return (
    <>
      <Segmented
        options={MAT_OPTIONS}
        value={s().mat}
        labelFor={(v) => MAT_LABELS[v]}
        onChange={(v) => props.store.set('mat', v)}
        ariaLabel="material mode"
      />
      <div class="dim-group" classList={{ dimmed: !offsetsEnabled() }}>
        <SliderRow
          label="Metalness"
          value={s().metal}
          min={-1}
          max={1}
          step={0.01}
          format={fmtSigned}
          onChange={(v) => props.store.set('metal', v)}
        />
        <SliderRow
          label="Roughness"
          value={s().rough}
          min={-1}
          max={1}
          step={0.01}
          format={fmtSigned}
          onChange={(v) => props.store.set('rough', v)}
        />
      </div>
    </>
  )
}
