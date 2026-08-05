import { createSignal, Show } from 'solid-js'
import { Viewport } from './ui/Viewport'
import { InspectorPanel } from './ui/InspectorPanel'
import { StatusBar } from './ui/StatusBar'
import { SceneGraphPanel } from './ui/SceneGraphPanel'
import { StatsPanel } from './ui/StatsPanel'
import { createGlbStore, type GlbStore } from './state/store'
import type { Viewer } from './viewer/Viewer'
import type { ViewerOptions } from './viewer/Viewer'
import './App.css'

const MODEL_EXT = ['.glb', '.gltf']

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
    onGraphChange: (selectedId, isolatedId) => {
      store.set('selected', selectedId)
      store.set('isolated', isolatedId)
    },
    onAnimation: (info) => {
      store.set('clips', info.clips)
      store.set('hasClips', info.hasClips)
      store.set('duration', info.duration)
      store.set('playing', info.hasClips)
      store.set('clip', 0)
    },
  }

  const openFilePicker = () => fileInputRef?.click()

  const onFileChosen = (file: File | undefined) => {
    if (!file) return
    viewer()?.loadFile(file)
    if (fileInputRef) fileInputRef.value = ''
  }

  const isModelFile = (name: string): boolean => {
    const lower = name.toLowerCase()
    return MODEL_EXT.some((ext) => lower.endsWith(ext))
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    store.set('dragging', false)
    const files = Array.from(event.dataTransfer?.files ?? [])
    const model = files.find((f) => isModelFile(f.name))
    if (files.length > 1 && model) {
      store.set('status', `loaded first model — ${files.length} files dropped`)
      store.set('statusKind', 'dim')
    }
    if (model) {
      viewer()?.loadFile(model)
      return
    }
    store.set('status', 'that is not a .glb / .gltf file')
    store.set('statusKind', 'error')
  }

  return (
    <>
      <header class="shell-header">
        <span class="brand">GLB·VIEW</span>
        <button type="button" class="header-btn" onClick={openFilePicker}>
          Open .glb
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".glb,.gltf"
          class="file-input"
          onChange={(e) => onFileChosen(e.currentTarget.files?.[0])}
        />
        <button type="button" class="header-btn" onClick={() => viewer()?.loadDemoScene()}>
          Demo scene
        </button>
        <button type="button" class="header-btn" onClick={() => viewer()?.frame()}>
          Frame
        </button>
        <span class="header-filename">{store.state.fileName}</span>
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
          <InspectorPanel store={store} />
        </aside>
      </div>

      <StatusBar store={store} />
    </>
  )
}
