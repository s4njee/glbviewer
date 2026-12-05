import type { GlbStore } from '../state/store'
import type { Viewer } from '../viewer/Viewer'
import { Section } from './controls/Section'
import { EnvironmentSection } from './sections/EnvironmentSection'
import { LightingRigSection } from './sections/LightingRigSection'
import { ShadowsGroundSection } from './sections/ShadowsGroundSection'
import { ToneMappingSection } from './sections/ToneMappingSection'
import { MaterialOverrideSection } from './sections/MaterialOverrideSection'
import { CameraSection } from './sections/CameraSection'
import { SavedLooksSection } from './sections/SavedLooksSection'
import { LoopExportSection } from './sections/LoopExportSection'
import { NodeInspector } from './NodeInspector'
import { AssetHealth } from './AssetHealth'
import { ReviewStill } from './sections/ReviewStill'
import { ReviewSessions } from './sections/ReviewSessions'
import { DesktopUpdates } from './DesktopUpdates'
import type { ModelDiagnostic } from '../viewer/modelSource'
import './InspectorPanel.css'

interface InspectorPanelProps {
  store: GlbStore
  /** Absent until the viewport has booted; the loop export needs it. */
  viewer?: Viewer
  diagnostics?: readonly ModelDiagnostic[]
  previewCamera?: number | null
}

/**
 * The right-hand inspector: all eight sections in order, scrolling internally.
 * Environment, Lighting Rig, Shadows & Ground, and Tone Mapping are live
 * (Epics 3–4); the remaining bodies arrive in later epics.
 */
export function InspectorPanel(props: InspectorPanelProps) {
  const store = () => props.store
  return (
    <div class="inspector">
      <div inert={store().state.loopBusy}>
        <NodeInspector store={store()} viewer={props.viewer} />
        <AssetHealth store={store()} viewer={props.viewer} diagnostics={props.diagnostics ?? []} />
        <Section id="env" title="Environment" store={store()}>
          <EnvironmentSection store={store()} viewer={props.viewer} />
        </Section>
        <Section id="light" title="Lighting Rig" store={store()}>
          <LightingRigSection store={store()} viewer={props.viewer} />
        </Section>
        <Section id="shadow" title="Shadows & Ground" store={store()}>
          <ShadowsGroundSection store={store()} />
        </Section>
        <Section id="render" title="Tone Mapping" store={store()}>
          <ToneMappingSection store={store()} />
        </Section>
        <Section id="mat" title="Material Override" store={store()}>
          <MaterialOverrideSection store={store()} />
        </Section>
        <Section id="cam" title="Camera" store={store()}>
          <CameraSection
            store={store()}
            viewer={props.viewer}
            previewCamera={props.previewCamera}
          />
        </Section>
        <Section id="pre" title="Saved Looks" store={store()}>
          <SavedLooksSection store={store()} viewer={props.viewer} />
        </Section>
        <ReviewStill store={store()} viewer={props.viewer} />
        <ReviewSessions store={store()} viewer={props.viewer} />
      </div>
      <Section id="loop" title="Animated Export" store={store()}>
        <LoopExportSection store={store()} viewer={props.viewer} />
      </Section>
      <Show when={isDesktop()}>
        <DesktopUpdates />
      </Show>
    </div>
  )
}
import { Show } from 'solid-js'
import { isDesktop } from '../platform/files'
