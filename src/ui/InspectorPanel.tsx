import type { GlbStore } from '../state/store'
import { Section } from './controls/Section'
import { EnvironmentSection } from './sections/EnvironmentSection'
import { LightingRigSection } from './sections/LightingRigSection'
import { ShadowsGroundSection } from './sections/ShadowsGroundSection'
import { ToneMappingSection } from './sections/ToneMappingSection'
import './InspectorPanel.css'

interface InspectorPanelProps {
  store: GlbStore
}

/**
 * The right-hand inspector: all seven sections in order, scrolling internally.
 * Environment, Lighting Rig, Shadows & Ground, and Tone Mapping are live
 * (Epics 3–4); the remaining bodies arrive in later epics.
 */
export function InspectorPanel(props: InspectorPanelProps) {
  const store = () => props.store
  return (
    <div class="inspector">
      <Section id="env" title="Environment" store={store()}>
        <EnvironmentSection store={store()} />
      </Section>
      <Section id="light" title="Lighting Rig" store={store()}>
        <LightingRigSection store={store()} />
      </Section>
      <Section id="shadow" title="Shadows & Ground" store={store()}>
        <ShadowsGroundSection store={store()} />
      </Section>
      <Section id="render" title="Tone Mapping" store={store()}>
        <ToneMappingSection store={store()} />
      </Section>
      <Section id="mat" title="Material Override" store={store()}>
        <div class="section-stub">Material controls land in Epic 7</div>
      </Section>
      <Section id="cam" title="Camera" store={store()}>
        <div class="section-stub">Camera controls land in Epic 7</div>
      </Section>
      <Section id="pre" title="Saved Looks" store={store()}>
        <div class="section-stub">Saved looks land in Epic 9</div>
      </Section>
    </div>
  )
}
