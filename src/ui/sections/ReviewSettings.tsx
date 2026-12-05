import { Show } from 'solid-js'
import type { ReviewPresentation } from '../../export/presentation'
import type { Viewer } from '../../viewer/Viewer'
import { Toggle } from '../controls/Toggle'

export type ReviewAspect = 'viewport' | 'wide' | 'classic' | 'square' | 'exact'

export function reviewHeight(
  width: number,
  height: number,
  aspect: ReviewAspect,
  viewer: Viewer,
): number {
  if (aspect === 'exact') return height
  const ratio =
    aspect === 'viewport'
      ? viewer.viewportAspect
      : aspect === 'wide'
        ? 16 / 9
        : aspect === 'classic'
          ? 4 / 3
          : 1
  return Math.max(2, Math.round(width / ratio))
}

export interface ReviewSettingsModel extends ReviewPresentation {
  aspect: ReviewAspect
  height: number
  bundle: boolean
}

export function ReviewSettings(props: {
  value: ReviewSettingsModel
  onChange: (value: ReviewSettingsModel) => void
  alpha: boolean
  maxSize: number
}) {
  return (
    <div class="review-settings">
      <label class="project-environment-path">
        Aspect ratio
        <select
          value={props.value.aspect}
          onChange={(event) =>
            props.onChange({ ...props.value, aspect: event.currentTarget.value as ReviewAspect })
          }
        >
          <option value="viewport">Match viewport</option>
          <option value="exact">Custom width and height</option>
          <option value="wide">16:9</option>
          <option value="classic">4:3</option>
          <option value="square">1:1</option>
        </select>
      </label>
      <Show when={props.value.aspect === 'exact'}>
        <label class="project-environment-path">
          Height (px)
          <input
            type="number"
            min="2"
            max={props.maxSize}
            step="1"
            value={props.value.height}
            onInput={(event) =>
              props.onChange({ ...props.value, height: event.currentTarget.valueAsNumber })
            }
          />
        </label>
      </Show>
      <label class="project-environment-path">
        Background
        <select
          value={props.alpha ? props.value.background : 'rendered'}
          disabled={!props.alpha}
          onChange={(event) =>
            props.onChange({
              ...props.value,
              background: event.currentTarget.value as ReviewSettingsModel['background'],
            })
          }
        >
          <option value="rendered">Rendered background</option>
          <option value="transparent">Transparent</option>
        </select>
      </label>
      <Toggle
        label="Include viewport overlays"
        checked={props.value.overlays}
        onChange={(overlays) => props.onChange({ ...props.value, overlays })}
      />
      <Toggle
        label="Bundle image and look/view JSON"
        checked={props.value.bundle}
        onChange={(bundle) => props.onChange({ ...props.value, bundle })}
      />
    </div>
  )
}
