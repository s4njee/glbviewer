import { createSignal, onCleanup, Show } from 'solid-js'
import { Viewport } from './ui/Viewport'
import { InspectorPanel } from './ui/InspectorPanel'
import { StatusBar } from './ui/StatusBar'
import { SceneGraphPanel } from './ui/SceneGraphPanel'
import { StatsPanel } from './ui/StatsPanel'
import { HeaderAB } from './ui/HeaderAB'
import { createGlbStore, type GlbStore } from './state/store'
import { stepKeyframe } from './ui/keyframeNav'
import type { Viewer } from './viewer/Viewer'
import type { ViewerOptions } from './viewer/Viewer'
import './App.css'

import { ACCEPT_ATTR, formatFor, SUPPORTED_LIST } from './viewer/formats'

interface AppProps {
  viewerOptions?: ViewerOptions
  onStoreReady?: (store: GlbStore) => void
}

export default function App(props: AppProps = {}) {
  const store = createGlbStore()
  const [viewer, setViewer] = createSignal<Viewer>()
  let fileInputRef: HTMLInputElement | undefined

  const onViewerReady = (v: Viewer) => {
    setViewer(v)
    store.attachViewer(v.context)
    store.onGizmoChange = (enabled) => v.setGizmoEnabled(enabled)
    store.loadLooksFromStorage()
    props.onStoreReady?.(store)
  }

  const viewerOptions: ViewerOptions = {
    ...props.viewerOptions,
    onStatus: (message, kind) => {
      store.set('status', message)
      store.set('statusKind', kind)
    },
    onFileName: (fileName) => store.set('fileName', fileName),
    onLoadError: () => store.set('empty', false),
    onInstalled: (fileName) => {
      store.set('fileName', fileName)
      store.set('empty', false)
      store.runAll()
    },
    onTree: (tree) => store.set('tree', tree),
    onGraphChange: (selectedId, isolatedId) => store.noteGraphChange(selectedId, isolatedId),
    onAnimation: (info) => {
      store.set('clips', info.clips)
      store.set('hasClips', info.hasClips)
      store.set('duration', info.duration)
      store.set('playing', info.hasClips)
      store.set('clip', 0)
      // A breakdown belongs to the model it was swept from.
      store.setKeyframes([])
    },
  }

  const openFilePicker = () => fileInputRef?.click()

  const onFileChosen = (file: File | undefined) => {
    if (!file) return
    viewer()?.loadFile(file)
    if (fileInputRef) fileInputRef.value = ''
  }

  const isModelFile = (name: string): boolean => formatFor(name) !== null

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    store.set('dragging', false)
    const files = Array.from(event.dataTransfer?.files ?? [])
    const model = files.find((f) => isModelFile(f.name))
    if (files.length > 1 && model) {
      store.say(`loaded first model — ${files.length} files dropped`)
    }
    if (model) {
      viewer()?.loadFile(model)
      return
    }
    store.say(`that is not a model file — expected ${SUPPORTED_LIST}`, 'error')
  }

  const exportPng = () => {
    const v = viewer()
    if (!v) return
    // Studio cyc is a CSS backdrop the canvas cannot capture (Story 3.8/9.7).
    if (store.state.bg === 'grad') {
      store.say('note: studio cyc backdrop is not captured in the PNG', 'error')
    }
    const result = v.exportPng(store.state.fileName, store.state.slot)
    if (result) store.say(`exported PNG at ${result.width}×${result.height}`, 'ok')
  }

  const toggleGrid = () => store.set('grid', !store.state.grid)

  // Global keyboard shortcuts (Story 9.8): space/x/g/f/s.
  const onKey = (event: KeyboardEvent) => {
    const t = event.target as HTMLElement | null
    const tag = t?.tagName
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const v = viewer()
    switch (event.key.toLowerCase()) {
      case ' ':
        event.preventDefault() // space must not scroll the page
        if (store.state.hasClips) store.set('playing', !store.state.playing)
        break
      case 'x':
        store.setSlot(store.state.slot === 'A' ? 'B' : 'A')
        break
      case 'g':
        toggleGrid()
        break
      case 'f':
        v?.frame()
        break
      case 's':
        event.preventDefault()
        exportPng()
        break
      case 'arrowleft':
      case 'arrowright':
        if (!v || store.state.keyframes.length === 0) break
        event.preventDefault() // arrows must not scroll the page
        stepKeyframe(store, v, event.key === 'ArrowRight' ? 1 : -1)
        break
    }
  }
  window.addEventListener('keydown', onKey)
  onCleanup(() => window.removeEventListener('keydown', onKey))

  return (
    <>
      <header class="shell-header">
        <span class="brand">GLB·VIEW</span>
        <button type="button" class="header-btn" onClick={openFilePicker}>
          Open model
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT_ATTR}
          class="file-input"
          onChange={(e) => onFileChosen(e.currentTarget.files?.[0])}
        />
        <button type="button" class="header-btn" onClick={() => viewer()?.loadDemoScene()}>
          Demo scene
        </button>
        <button type="button" class="header-btn" onClick={() => viewer()?.frame()}>
          Frame
        </button>
        <button type="button" class="header-btn" onClick={exportPng}>
          Export PNG
        </button>
        <HeaderAB store={store} />
      </header>

      <div
        class="shell-middle"
        onDragOver={(e) => {
          e.preventDefault()
          store.set('dragging', true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            store.set('dragging', false)
          }
        }}
        onDrop={onDrop}
      >
        <aside class="shell-panel" data-panel="scene-graph">
          <Show when={viewer()} fallback={<div class="panel-empty">no model loaded</div>}>
            <SceneGraphPanel store={store} viewer={viewer()!} />
            <StatsPanel store={store} />
          </Show>
        </aside>

        <main class="shell-viewport">
          <Viewport options={viewerOptions} onViewerReady={onViewerReady} store={store} />
        </main>

        <aside class="shell-panel" data-panel="inspector">
          <InspectorPanel store={store} viewer={viewer()} />
        </aside>
      </div>

      <StatusBar store={store} />
    </>
  )
}
