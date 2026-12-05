import { createSignal, Show } from 'solid-js'
import { isDesktop, openDesktopEnvironment } from '../../platform/files'
import type { GlbStore } from '../../state/store'
import { Segmented } from '../controls/Chip'
import { ColorRow } from '../controls/ColorRow'
import { SliderRow } from '../controls/SliderRow'
import { Toggle } from '../controls/Toggle'
import { fmtDegrees, fmtPlain } from '../controls/formatters'
import type { BgMode, EnvName } from '../../state/types'
import type { ModelSource } from '../../viewer/modelSource'
import type { Viewer } from '../../viewer/Viewer'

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
  viewer?: Viewer
}

/**
 * The Environment section (Story 3.9). Every control routes through `applyEnv`
 * via the store's KEY_APPLIER mapping (keys env/envInt/envRot/bg/bgCol/bgBlur).
 */
export function EnvironmentSection(props: EnvironmentSectionProps) {
  const s = () => props.store.state
  const [version, refresh] = createSignal(0)
  const [loading, setLoading] = createSignal(false)
  const project = () => {
    void version()
    void s().graphVersion
    return props.viewer?.projectEnvironment
  }
  let browserPicker: HTMLInputElement | undefined
  const toggle = (active: boolean) => {
    props.viewer?.useProjectEnvironment(active)
    props.store.runAll()
    refresh((v) => v + 1)
  }
  const choose = async (browserFile?: File) => {
    if (!props.viewer || loading()) return
    setLoading(true)
    try {
      const source: ModelSource | null = browserFile ?? (await openDesktopEnvironment())
      if (source && (await props.viewer.loadProjectEnvironment(source))) {
        props.store.runAll()
        refresh((v) => v + 1)
        props.store.say(`loaded environment ${source.name}`, 'ok')
      }
    } catch (error) {
      props.store.say(
        error instanceof Error ? error.message : 'Could not load HDR environment',
        'error',
      )
    } finally {
      setLoading(false)
    }
  }
  return (
    <>
      <Segmented
        options={ENV_OPTIONS}
        value={s().env}
        labelFor={(v) => ENV_LABELS[v]}
        onChange={(v) => {
          if (project()?.active) toggle(false)
          props.store.set('env', v)
        }}
        ariaLabel="environment preset"
      />
      <Show when={props.viewer}>
        <div class="project-environment node-actions">
          <input
            type="file"
            hidden
            accept=".hdr,.exr"
            ref={browserPicker}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) void choose(file)
            }}
          />
          <button
            type="button"
            class="header-btn"
            disabled={loading()}
            onClick={() => {
              if (isDesktop()) void choose()
              else browserPicker?.click()
            }}
          >
            {loading() ? 'Loading environment…' : 'Open HDR / EXR'}
          </button>
        </div>
        <Show when={project()}>
          {(current) => (
            <>
              <Toggle
                label="Use project environment"
                checked={current().active}
                onChange={toggle}
              />
              <label class="project-environment-path">
                Handoff URL relative to setup module
                <input
                  type="text"
                  value={current().url}
                  placeholder="./lighting/studio.hdr"
                  onChange={(event) => {
                    if (!props.viewer?.setProjectEnvironmentUrl(event.currentTarget.value.trim())) {
                      event.currentTarget.value = current().url
                      props.store.say('Enter a relative .hdr or .exr URL', 'warning')
                    } else refresh((v) => v + 1)
                  }}
                />
              </label>
            </>
          )}
        </Show>
      </Show>
      <SliderRow
        label="Intensity"
        scope="Environment"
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
