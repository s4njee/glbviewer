import { Show } from 'solid-js'
import type { GlbStore } from '../state/store'
import './StatsPanel.css'

interface StatsPanelProps {
  store: GlbStore
}

/**
 * The statistics + bounding-box readout panel (Stories 6.8, 6.9). Static
 * counts are bound to the store; live values (fps, draw calls) carry
 * `data-hud` attributes and are written directly by the viewer's HUD writer.
 */
export function StatsPanel(props: StatsPanelProps) {
  const s = () => props.store.state
  return (
    <div class="stats-panel">
      <div class="stats-title">STATISTICS</div>
      <div class="stats-grid">
        <span>triangles</span>
        <span data-hud="tris">—</span>
        <span>vertices</span>
        <span data-hud="verts">—</span>
        <span>draw calls</span>
        <span data-hud="calls">—</span>
        <span>meshes</span>
        <span data-hud="meshes">—</span>
        <span>materials</span>
        <span data-hud="mats">—</span>
        <span>textures</span>
        <span data-hud="texs">—</span>
        <span>file size</span>
        <span data-hud="size">—</span>
        <span>fps</span>
        <span data-hud="fps" class="stats-fps">—</span>
      </div>

      <div class="stats-title">BOUNDING BOX</div>
      <div class="stats-grid">
        <span>width&nbsp;&nbsp;x</span>
        <span data-hud="dx">—</span>
        <span>height y</span>
        <span data-hud="dy">—</span>
        <span>depth&nbsp;&nbsp;z</span>
        <span data-hud="dz">—</span>
        <span>diagonal</span>
        <span data-hud="diag">—</span>
      </div>
    </div>
  )
}
