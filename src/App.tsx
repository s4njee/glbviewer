import { createEffect, createSignal, For, onCleanup, Show } from 'solid-js'
import { Viewport } from './ui/Viewport'
import { InspectorPanel } from './ui/InspectorPanel'
import { StatusBar } from './ui/StatusBar'
import { SceneGraphPanel } from './ui/SceneGraphPanel'
import { StatsPanel } from './ui/StatsPanel'
import { HeaderAB } from './ui/HeaderAB'
import { createGlbStore, type GlbStore } from './state/store'
import { stepKeyframe } from './ui/keyframeNav'
import {
  chooseExportFile,
  isDesktop,
  isDesktopModel,
  openDesktopModel,
  type DesktopModelSource,
  type RecentModel,
} from './platform/files'
import { watchModel } from './platform/modelWatch'
import { addRecentModel, readRecentModels, writeRecentModels } from './platform/recentModels'
import type { Viewer } from './viewer/Viewer'
import type { ViewerOptions } from './viewer/Viewer'
import { modelSourceFromFiles, type ModelDiagnostic } from './viewer/modelSource'
import './App.css'

import { ACCEPT_ATTR, formatFor, modelStem, SUPPORTED_LIST } from './viewer/formats'

interface AppProps {
  viewerOptions?: ViewerOptions
  onStoreReady?: (store: GlbStore) => void
}

export default function App(props: AppProps = {}) {
  const store = createGlbStore()
  const [viewer, setViewer] = createSignal<Viewer>()
  const [opening, setOpening] = createSignal(false)
  const [loading, setLoading] = createSignal(false)
  const [folderChoice, setFolderChoice] = createSignal<{ files: File[]; models: File[] }>()
  const [diagnostics, setDiagnostics] = createSignal<readonly ModelDiagnostic[]>([])
  const [previewCamera, setPreviewCamera] = createSignal<number | null>(null)
  const [saving, setSaving] = createSignal(false)
  const desktop = isDesktop()
  const [reloadSource, setReloadSource] = createSignal<DesktopModelSource | null>(null)
  const [watching, setWatching] = createSignal(false)
  const [recents, setRecents] = createSignal<RecentModel[]>(
    desktop ? readRecentModels(localStorage) : [],
  )
  let fileInputRef: HTMLInputElement | undefined
  let folderInputRef: HTMLInputElement | undefined

  const onViewerReady = (v: Viewer) => {
    setViewer(v)
    store.attachViewer(v.context)
    store.onGizmoChange = (enabled) => v.setGizmoEnabled(enabled)
    store.loadLooksFromStorage()
    props.onStoreReady?.(store)
  }

  const viewerOptions: ViewerOptions = {
    ...props.viewerOptions,
    onStatus: (message, kind) => store.say(message, kind),
    onFileName: (fileName) => store.set('fileName', fileName),
    onLoading: setLoading,
    onImportDiagnostics: setDiagnostics,
    onContextRestored: () => store.runAll(),
    onInstalled: (fileName) => {
      store.set('fileName', fileName)
      store.set('empty', false)
      store.runAll()
      const installed = viewer()?.currentSource ?? null
      const next = isDesktopModel(installed) ? installed : null
      if (reloadSource() !== next) {
        setWatching(false)
        setReloadSource(next)
        if (next) {
          const recent = addRecentModel(recents(), next.recent)
          setRecents(recent)
          writeRecentModels(localStorage, recent)
        }
      }
    },
    onTree: (tree) => store.set('tree', tree),
    onViewerCameraChange: setPreviewCamera,
    onGraphChange: (selectedId, isolatedId) => {
      const selected = selectedId !== null && selectedId !== store.state.selected
      store.noteGraphChange(selectedId, isolatedId)
      if (selected) {
        store.set('box', true)
        const node = store.state.tree[selectedId]
        if (node) store.say(`selected ${node.name}`, 'ok')
      }
    },
    onAnimation: (info) => {
      store.set('clips', info.clips)
      store.set('hasClips', info.hasClips)
      store.set('duration', info.duration)
      store.set('playing', info.playing)
      store.set('clip', info.clip ?? 0)
      // A breakdown belongs to the model it was swept from.
      store.setKeyframes([])
    },
  }

  createEffect(() => {
    const source = reloadSource()
    if (!source || !watching()) return
    const stop = watchModel({
      revision: () => source.revision(),
      ready: () => !loading() && !opening() && !saving() && viewer()?.currentSource === source,
      reload: async () => {
        if (viewer()?.currentSource === source) await viewer()?.reload(false)
      },
    })
    onCleanup(stop)
  })

  const restoreNativeFocus = (trigger: HTMLElement | null) => {
    if (!desktop || !trigger) return
    requestAnimationFrame(() => {
      if (
        !trigger.isConnected ||
        (document.activeElement !== trigger && document.activeElement !== document.body)
      )
        return
      // GTK can retain a DOM active element while AT-SPI focus stays on the
      // outer window. Re-enter the control after returning from the chooser.
      if (!document.hasFocus()) trigger.blur()
      trigger.focus({ preventScroll: true })
    })
  }

  const openFilePicker = async (trigger: HTMLElement, defaultPath?: string) => {
    if (!desktop) {
      fileInputRef?.click()
      return
    }
    const v = viewer()
    if (!v || opening()) return
    setOpening(true)
    let launched = false
    try {
      const file = await openDesktopModel(defaultPath)
      if (file) {
        launched = true
        void v.loadFile(file).finally(() => restoreNativeFocus(trigger))
      }
    } catch (err) {
      store.say(`could not open model — ${String(err)}`, 'error')
    } finally {
      setOpening(false)
      if (!launched) restoreNativeFocus(trigger)
    }
  }

  const isModelFile = (name: string): boolean => formatFor(name) !== null

  const loadFileSet = (files: File[]) => {
    setFolderChoice(undefined)
    if (!files.length) return
    const model = files.find((f) => isModelFile(f.name))
    if (model) {
      void viewer()?.loadFile(modelSourceFromFiles(model, files))
      return
    }
    store.say(`that is not a model file — expected ${SUPPORTED_LIST}`, 'error')
  }

  const onFilesChosen = (input: HTMLInputElement, fromFolder = false) => {
    const files = Array.from(input.files ?? [])
    const models = fromFolder ? files.filter((f) => isModelFile(f.name)) : []
    input.value = ''
    if (models.length > 1) {
      setFolderChoice({ files, models })
    } else {
      loadFileSet(files)
    }
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    store.set('dragging', false)
    if (store.state.loopBusy) return
    loadFileSet(Array.from(event.dataTransfer?.files ?? []))
  }

  const exportPng = async (
    trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null,
  ) => {
    const v = viewer()
    if (!v || saving() || store.state.loopBusy) return
    setSaving(true)
    try {
      const { fileName, slot } = store.state
      const write = await chooseExportFile(`${modelStem(fileName)}-${slot}.png`, 'png')
      if (!write) return
      const result = v.capturePng()
      if (!result) throw new Error('could not capture the viewport')
      await write(result.url)
      // Studio cyc is a CSS backdrop the canvas cannot capture.
      const note = store.state.bg === 'grad' ? ' · studio cyc backdrop not included' : ''
      store.say(`exported PNG at ${result.width}×${result.height}${note}`, 'ok')
    } catch (err) {
      store.say(`could not export PNG — ${String(err)}`, 'error')
    } finally {
      setSaving(false)
      restoreNativeFocus(trigger === document.body ? null : trigger)
    }
  }

  const toggleGrid = () => store.set('grid', !store.state.grid)

  // Global keyboard shortcuts (Story 9.8): space/x/g/f/s.
  const onKey = (event: KeyboardEvent) => {
    if (store.state.loopBusy) return
    const t = event.target as HTMLElement | null
    if (t instanceof HTMLElement && (t.isContentEditable || t.closest('input, select, textarea'))) {
      return
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const v = viewer()
    switch (event.key.toLowerCase()) {
      case ' ':
        if (t instanceof HTMLElement && t.closest('button, a[href]')) break
        event.preventDefault() // space must not scroll the page
        if (v && store.state.hasClips && !event.repeat) {
          const playing = !store.state.playing
          v.setPlaying(playing)
          store.set('playing', playing)
          store.say(playing ? 'animation playing' : 'animation paused', 'ok')
        }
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
        void exportPng()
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
      <header class="shell-header" inert={store.state.loopBusy}>
        <span class="brand">GLB·VIEW</span>
        <button
          type="button"
          class="header-btn"
          aria-disabled={opening()}
          onClick={(event) => void openFilePicker(event.currentTarget)}
        >
          Open model
        </button>
        <Show when={desktop && recents().length > 0}>
          <details class="recent-models">
            <summary class="header-btn">Recent</summary>
            <div class="recent-panel" aria-label="Recent projects">
              <For each={recents()}>
                {(item) => (
                  <button
                    type="button"
                    class="header-btn recent-model"
                    title={item.path}
                    onClick={(event) => {
                      const details = event.currentTarget.closest('details')!
                      details.open = false
                      const trigger = details.querySelector('summary')!
                      trigger.focus()
                      void openFilePicker(trigger, item.path)
                    }}
                  >
                    {item.name}
                  </button>
                )}
              </For>
              <button
                type="button"
                class="header-btn"
                onClick={() => {
                  setRecents([])
                  writeRecentModels(localStorage, [])
                  store.say('cleared recent projects', 'ok')
                }}
              >
                Clear recent projects
              </button>
            </div>
          </details>
        </Show>
        <Show when={reloadSource()}>
          <button
            type="button"
            class="header-btn"
            aria-disabled={loading() || opening() || saving()}
            onClick={(event) => {
              if (loading() || opening() || saving()) return
              const trigger = event.currentTarget
              void viewer()
                ?.reload()
                .finally(() => restoreNativeFocus(trigger))
            }}
          >
            Reload
          </button>
          <button
            type="button"
            class="header-btn"
            aria-pressed={watching()}
            title="Watch this model and its imported companions for changes"
            onClick={() => setWatching(!watching())}
          >
            Watch
          </button>
        </Show>
        <Show when={!desktop}>
          <input
            ref={fileInputRef}
            type="file"
            accept={`${ACCEPT_ATTR},.bin,.ktx2,image/*`}
            multiple
            class="file-input"
            onChange={(e) => onFilesChosen(e.currentTarget)}
          />
          <input
            ref={(input) => {
              folderInputRef = input
              input.setAttribute('webkitdirectory', '')
            }}
            type="file"
            multiple
            class="file-input"
            onChange={(e) => onFilesChosen(e.currentTarget, true)}
          />
          <button type="button" class="header-btn" onClick={() => folderInputRef?.click()}>
            Open folder
          </button>
          <Show when={folderChoice()}>
            {(choice) => (
              <>
                <select
                  aria-label="Choose model in folder"
                  class="header-btn"
                  onChange={(e) => {
                    const file = choice().models[Number(e.currentTarget.value)]
                    if (!file) return
                    void viewer()?.loadFile(modelSourceFromFiles(file, choice().files))
                    setFolderChoice(undefined)
                  }}
                >
                  <option value="" disabled selected>
                    Choose model
                  </option>
                  <For each={choice().models}>
                    {(model, index) => (
                      <option value={index()}>{model.webkitRelativePath || model.name}</option>
                    )}
                  </For>
                </select>
                <button type="button" class="header-btn" onClick={() => setFolderChoice(undefined)}>
                  Cancel folder
                </button>
              </>
            )}
          </Show>
        </Show>
        <Show when={loading()}>
          <button type="button" class="header-btn" onClick={() => viewer()?.cancelLoad()}>
            Cancel load
          </button>
        </Show>
        <button type="button" class="header-btn" onClick={() => void viewer()?.loadDemoScene()}>
          Demo scene
        </button>
        <button type="button" class="header-btn" onClick={() => viewer()?.frame()}>
          Frame
        </button>
        <button
          type="button"
          class="header-btn"
          aria-disabled={saving()}
          onClick={(event) => void exportPng(event.currentTarget)}
        >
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
        <aside class="shell-panel" data-panel="scene-graph" inert={store.state.loopBusy}>
          <Show when={viewer()} fallback={<div class="panel-empty">no model loaded</div>}>
            <SceneGraphPanel store={store} viewer={viewer()!} />
            <StatsPanel store={store} />
          </Show>
        </aside>

        <main class="shell-viewport" inert={store.state.loopBusy}>
          <Viewport options={viewerOptions} onViewerReady={onViewerReady} store={store} />
        </main>

        <aside class="shell-panel" data-panel="inspector">
          <InspectorPanel
            store={store}
            viewer={viewer()}
            diagnostics={diagnostics()}
            previewCamera={previewCamera()}
          />
        </aside>
      </div>

      <StatusBar store={store} diagnostics={diagnostics()} />
    </>
  )
}
