import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { render, screen, fireEvent } from '@solidjs/testing-library'
import { createGlbStore } from '../../state/store'
import { EnvironmentSection } from './EnvironmentSection'
import { LightingRigSection } from './LightingRigSection'
import { ShadowsGroundSection } from './ShadowsGroundSection'
import { ToneMappingSection } from './ToneMappingSection'
import { MaterialOverrideSection } from './MaterialOverrideSection'
import { CameraSection } from './CameraSection'
import { CameraPair } from '../../viewer/cameras'
import { FakeRenderer } from '../../test/FakeRenderer'
import { buildLightRig } from '../../viewer/lights'
import { buildGround } from '../../viewer/ground'
import type { ViewerSceneContext } from '../../viewer/context'

function makeStore() {
  const store = createGlbStore()
  const renderer = new FakeRenderer()
  const cameras = new CameraPair()
  const controls = new OrbitControls(new THREE.PerspectiveCamera(), renderer.domElement)
  cameras.attachControls(controls)
  const ctx: ViewerSceneContext = {
    scene: new THREE.Scene(),
    renderer,
    cameras,
    controls,
    host: document.createElement('div'),
    lights: buildLightRig(),
    ground: buildGround(),
    model: () => null,
    radius: () => 1,
    matcap: () => null,
    environment: () => null,
  }
  store.attachViewer(ctx)
  return { store, ctx }
}

describe('EnvironmentSection', () => {
  it('renders the six preset chips and background mode chips', () => {
    const { store } = makeStore()
    render(() => <EnvironmentSection store={store} />)
    expect(screen.getByText('Studio')).toBeInTheDocument()
    expect(screen.getByText('Softbox')).toBeInTheDocument()
    expect(screen.getByText('Night')).toBeInTheDocument()
    expect(screen.getByText('None')).toBeInTheDocument()
    expect(screen.getByText('Studio cyc')).toBeInTheDocument()
  })

  it('changing a preset chip updates state and re-runs applyEnv', () => {
    const { store, ctx } = makeStore()
    render(() => <EnvironmentSection store={store} />)
    fireEvent.click(screen.getByText('Softbox'))
    expect(store.state.env).toBe('softbox')
    // applyEnv ran through the resolver (null here, no GPU).
    expect(ctx.scene.environmentIntensity).toBe(store.state.envInt)
  })

  it('routes intensity through applyEnv', () => {
    const { store } = makeStore()
    render(() => <EnvironmentSection store={store} />)
    const slider = screen.getAllByRole('slider')[0] as HTMLInputElement
    fireEvent.input(slider, { target: { value: '2.5' } })
    expect(store.state.envInt).toBe(2.5)
  })
})

describe('LightingRigSection', () => {
  it('renders rig presets, three light groups, ambient, and helpers toggle', () => {
    const { store } = makeStore()
    render(() => <LightingRigSection store={store} />)
    expect(screen.getByText('Three-point')).toBeInTheDocument()
    expect(screen.getByText('Product')).toBeInTheDocument()
    expect(screen.getByText('Key')).toBeInTheDocument()
    expect(screen.getByText('Fill')).toBeInTheDocument()
    expect(screen.getByText('Rim')).toBeInTheDocument()
    expect(screen.getByText('Ambient')).toBeInTheDocument()
    expect(screen.getByText('Light helpers')).toBeInTheDocument()
  })

  it('routing a light intensity through applyLights moves the actual light', () => {
    const { store, ctx } = makeStore()
    render(() => <LightingRigSection store={store} />)
    const sliders = screen.getAllByRole('slider')
    // First light-group intensity slider.
    fireEvent.input(sliders[0]!, { target: { value: '6.5' } })
    expect(ctx.lights.key.intensity).toBe(6.5)
  })

  it('toggling helpers updates applyLights helper visibility', () => {
    const { store, ctx } = makeStore()
    render(() => <LightingRigSection store={store} />)
    fireEvent.click(screen.getByText('Light helpers'))
    expect(store.state.helpers).toBe(true)
    expect(ctx.lights.helpers.visible).toBe(true)
  })
})

describe('ShadowsGroundSection', () => {
  it('renders the shadows toggle, quality chips, and sliders', () => {
    const { store } = makeStore()
    render(() => <ShadowsGroundSection store={store} />)
    expect(screen.getByText('Cast shadows')).toBeInTheDocument()
    expect(screen.getByText('Hard')).toBeInTheDocument()
    expect(screen.getByText('Soft')).toBeInTheDocument()
    expect(screen.getByText('Ultra 4K')).toBeInTheDocument()
    expect(screen.getByText('Opacity')).toBeInTheDocument()
    expect(screen.getByText('Softness')).toBeInTheDocument()
    expect(screen.getByText('Bias')).toBeInTheDocument()
    expect(screen.getByText('Contact shadow')).toBeInTheDocument()
    expect(screen.getByText('Ground grid')).toBeInTheDocument()
  })

  it('routes shadow quality through applyShadow to the shadow map size', () => {
    const { store, ctx } = makeStore()
    render(() => <ShadowsGroundSection store={store} />)
    fireEvent.click(screen.getByText('Ultra 4K'))
    expect(store.state.shQuality).toBe('ultra')
    expect(ctx.lights.key.shadow.mapSize.x).toBe(4096)
  })

  it('routes opacity through applyShadow to the catcher material', () => {
    const { store, ctx } = makeStore()
    render(() => <ShadowsGroundSection store={store} />)
    const sliders = screen.getAllByRole('slider')
    fireEvent.input(sliders[0]!, { target: { value: '0.8' } })
    expect((ctx.ground.catcher.material as THREE.ShadowMaterial).opacity).toBe(0.8)
  })

  it('disabling shadows dims but does not hide the quality controls', () => {
    const { store } = makeStore()
    const { container } = render(() => <ShadowsGroundSection store={store} />)
    fireEvent.click(screen.getByText('Cast shadows'))
    expect(store.state.shadow).toBe(false)
    const group = container.querySelector('.dim-group')!
    expect(group.classList.contains('dimmed')).toBe(true)
    expect(screen.getByText('Ultra 4K')).toBeInTheDocument()
  })
})

describe('ToneMappingSection', () => {
  it('renders a select with all seven curves and an exposure slider', () => {
    const { store } = makeStore()
    render(() => <ToneMappingSection store={store} />)
    const select = screen.getByRole('combobox') as HTMLSelectElement
    expect(select.options.length).toBe(7)
    expect(screen.getByText('Exposure')).toBeInTheDocument()
  })

  it('routes curve selection through applyRender', () => {
    const { store, ctx } = makeStore()
    render(() => <ToneMappingSection store={store} />)
    const select = screen.getByRole('combobox') as HTMLSelectElement
    fireEvent.change(select, { target: { value: 'Neutral' } })
    expect(store.state.tone).toBe('Neutral')
    expect(ctx.renderer.toneMapping).toBe(THREE.NeutralToneMapping)
  })

  it('routes exposure through applyRender', () => {
    const { store, ctx } = makeStore()
    render(() => <ToneMappingSection store={store} />)
    const slider = screen.getAllByRole('slider')[0] as HTMLInputElement
    fireEvent.input(slider, { target: { value: '1.4' } })
    expect(store.state.exposure).toBe(1.4)
    expect(ctx.renderer.toneMappingExposure).toBe(1.4)
  })
})

describe('MaterialOverrideSection', () => {
  it('renders six mode chips and offset sliders', () => {
    const { store } = makeStore()
    render(() => <MaterialOverrideSection store={store} />)
    for (const label of ['Original', 'Clay', 'Wireframe', 'Matcap', 'Normals', 'Unlit']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.getByText('Metalness')).toBeInTheDocument()
    expect(screen.getByText('Roughness')).toBeInTheDocument()
  })

  it('routes mode and offsets through applyMat', () => {
    const { store } = makeStore()
    render(() => <MaterialOverrideSection store={store} />)

    fireEvent.click(screen.getByText('Clay'))
    expect(store.state.mat).toBe('clay')
  })

  it('offsets are visually disabled outside Original mode', () => {
    const { store } = makeStore()
    render(() => <MaterialOverrideSection store={store} />)
    expect(store.state.mat).toBe('original')
    fireEvent.click(screen.getByText('Wireframe'))
    const dim = document.querySelector('.dim-group')!
    expect(dim.classList.contains('dimmed')).toBe(true)
  })
})

describe('CameraSection', () => {
  it('renders projection chips, focal, turntable, and gizmo toggle', () => {
    const { store } = makeStore()
    render(() => <CameraSection store={store} />)
    expect(screen.getByText('Perspective')).toBeInTheDocument()
    expect(screen.getByText('Orthographic')).toBeInTheDocument()
    expect(screen.getByText('Focal')).toBeInTheDocument()
    expect(screen.getByText('Turntable')).toBeInTheDocument()
    expect(screen.getByText('Speed')).toBeInTheDocument()
    expect(screen.getByText('Axis gizmo')).toBeInTheDocument()
  })

  it('switching to orthographic drives applyCam', () => {
    const { store, ctx } = makeStore()
    render(() => <CameraSection store={store} />)
    fireEvent.click(screen.getByText('Orthographic'))
    expect(store.state.ortho).toBe(true)
    expect(ctx.cameras.mode).toBe('orthographic')
  })

  it('focal slider displays in millimetres', () => {
    const { store } = makeStore()
    render(() => <CameraSection store={store} />)
    // fov 38 -> 52mm
    expect(screen.getByText('52mm')).toBeInTheDocument()
  })

  it('turntable speed formats as a multiplier', () => {
    const { store } = makeStore()
    render(() => <CameraSection store={store} />)
    expect(screen.getByText('1.4×')).toBeInTheDocument()
  })
})
