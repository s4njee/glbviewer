import { Show } from 'solid-js'
import type { SectionId } from '../../state/types'
import type { GlbStore } from '../../state/store'
import './Section.css'

interface SectionProps {
  id: SectionId
  title: string
  store: GlbStore
  children?: import('solid-js').JSX.Element
}

/**
 * Collapsible inspector section. The heading is a real `<button>` with
 * `aria-expanded`; the open state lives in `state.open` keyed by section id.
 * Collapsed sections render no body DOM at all.
 */
/** Collapsible inspector section. The heading is a real `<button>` with
 * `aria-expanded`; the open state lives in `state.open` keyed by section id.
 * Collapsed sections render no body DOM at all. Enter/Space on the button
 * toggle it (native button behaviour, made explicit for testability). */
export function Section(props: SectionProps) {
  const open = () => props.store.state.open[props.id]
  const toggle = () => props.store.toggleOpen(props.id)
  return (
    <section class="section" data-section={props.id}>
      <button
        type="button"
        class="section-heading"
        aria-expanded={open()}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            toggle()
          }
        }}
      >
        <span>{props.title}</span>
        <span class="section-marker" aria-hidden="true">
          {open() ? '−' : '+'}
        </span>
      </button>
      <Show when={open()}>
        <div class="section-body">{props.children}</div>
      </Show>
    </section>
  )
}
