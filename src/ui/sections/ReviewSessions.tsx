/* eslint solid/reactivity: "off" -- Async file actions read current state on demand, never as reactive effects. */
import { createEffect, createSignal, on, Show } from 'solid-js'
import {
  chooseExportFile,
  isDesktop,
  openDesktopEnvironment,
  openDesktopModel,
  openDesktopSession,
  sessionModelSuggestion,
} from '../../platform/files'
import {
  decodeSessionFile,
  encodeSessionFile,
  MAX_SESSION_BYTES,
  sessionModelPath,
  type ReviewSession,
} from '../../state/sessionFile'
import type { GlbStore } from '../../state/store'
import { formatFor, modelStem } from '../../viewer/formats'
import { modelSourceFromFiles, type ModelSource } from '../../viewer/modelSource'
import type { Viewer } from '../../viewer/Viewer'

function restore(viewer: Viewer, store: GlbStore, session: ReviewSession) {
  viewer.useProjectEnvironment(false)
  store.restore(session.look)
  const { material: surface } = session
  store.set('mat', surface.mode)
  store.set('metal', surface.metal)
  store.set('rough', surface.rough)
  viewer.setStudioLights(session.lights.studio)
  viewer.setAssetLights(session.lights.authored)
  viewer.setModelPlacement(session.placement)
  viewer.replaceCameraBookmarks(session.bookmarks)
  store.set('ortho', session.orbit.mode === 'orthographic')
  store.set('fov', session.orbit.fov)
  viewer.restoreOrbitView(session.orbit)
  const authored = viewer.authoredCameras.find(({ path }) => path === session.authoredCamera)
  if (authored) viewer.previewAuthoredCamera(authored.id)
  if (session.clip) {
    const { name, index, time, playing } = session.clip
    const clips = viewer.animationInfo.clips
    const found = clips[index] === name ? index : clips.indexOf(name)
    if (found >= 0) {
      viewer.selectClip(found)
      const duration = viewer.animationInfo.duration
      viewer.seek(Math.max(0, Math.min(time, duration - 0.000001)))
      viewer.setPlaying(playing)
      store.set('duration', duration)
      store.set('clip', found)
      store.set('playing', playing)
    }
  }
  store.noteGraphChange(null, null)
}

export function ReviewSessions(props: { store: GlbStore; viewer?: Viewer }) {
  const s = () => props.store.state
  const [reference, setReference] = createSignal('')
  const [pending, setPending] = createSignal<{ value: ReviewSession; folder: string | null }>()
  const [environment, setEnvironment] = createSignal<string | null>(null)
  const [busy, setBusy] = createSignal(false)
  const desktop = isDesktop()
  let sessionInput: HTMLInputElement | undefined
  let modelInput: HTMLInputElement | undefined
  let folderInput: HTMLInputElement | undefined
  let envInput: HTMLInputElement | undefined
  let loadedSource: ModelSource | null | undefined

  createEffect(
    on(
      () => s().tree,
      () => {
        const source = props.viewer?.currentSource
        if (source === loadedSource) return
        loadedSource = source
        const name = source?.name
        setReference(name ? encodeURIComponent(name) : '')
        setEnvironment(null)
      },
    ),
  )

  const action = async (fn: () => Promise<void>) => {
    if (busy()) return
    setBusy(true)
    try {
      await fn()
    } catch (error) {
      props.store.say(
        error instanceof Error ? error.message : 'Review session action failed',
        'error',
      )
    } finally {
      setBusy(false)
    }
  }

  const read = (bytes: Uint8Array, folder: string | null) => {
    const value = decodeSessionFile(bytes)
    setPending({ value, folder })
    props.store.say('session loaded — locate the model to restore it', 'ok')
  }

  const save = () =>
    action(async () => {
      const viewer = props.viewer
      if (!viewer?.currentSource) throw new Error('Open a model file before saving a session')
      const path = reference().trim()
      if (!sessionModelPath(path)) throw new Error('Enter a project-relative model path')
      const view = viewer.reviewView
      const state = viewer.getAnimationState()
      const clip = viewer.animationInfo.clips[state.clip]
      const bytes = encodeSessionFile({
        format: 'glbviewer-session',
        version: 1,
        model: path,
        look: props.store.snapshot(),
        orbit: view.orbit,
        bookmarks: [...viewer.cameraBookmarks],
        authoredCamera: view.activeCamera.path,
        clip:
          clip === undefined
            ? null
            : { name: clip, index: state.clip, time: state.time, playing: state.playing },
        placement: view.placement,
        lights: { studio: view.lights.studio, authored: view.lights.authored },
        material: { mode: s().mat, metal: s().metal, rough: s().rough },
        environment: view.environmentURL || environment() || null,
      })
      const write = await chooseExportFile(
        `${modelStem(s().fileName)}.session.json`,
        'json',
        'Review session',
      )
      if (!write) return
      await write(bytes)
      props.store.say('saved portable review session', 'ok')
    })

  const relink = async (source: ModelSource) => {
    const viewer = props.viewer
    const session = pending()?.value
    if (!session || !viewer || !(await viewer.loadFile(source))) return
    restore(viewer, props.store, session)
    const expected = sessionModelPath(session.model)?.split('/').at(-1)
    setReference(source.name === expected ? session.model : encodeURIComponent(source.name))
    setPending(undefined)
    setEnvironment(session.environment)
    props.store.say(
      session.environment
        ? 'session restored — relink the HDR environment to restore its lighting'
        : 'review session restored',
      session.environment ? 'warning' : 'ok',
    )
  }

  const linkBrowser = (files: File[]) =>
    action(async () => {
      const intended = sessionModelPath(pending()?.value.model ?? '')
      const candidates = files.filter((file) => formatFor(file.name))
      const exact = candidates.filter(
        (file) => file.webkitRelativePath.split('/').slice(1).join('/') === intended,
      )
      const name = candidates.filter((file) => file.name === intended?.split('/').at(-1))
      const model =
        exact.length === 1
          ? exact[0]
          : name.length === 1
            ? name[0]
            : candidates.length === 1
              ? candidates[0]
              : undefined
      if (!model)
        throw new Error('Could not find one matching model. Relink the model file directly.')
      await relink(modelSourceFromFiles(model, files))
    })

  const linkEnvironment = async (source: ModelSource) => {
    const viewer = props.viewer
    const path = environment()
    if (!viewer || !path) return
    if (await viewer.loadProjectEnvironment(source)) {
      const expectedName = decodeURIComponent(path.split('/').at(-1) ?? '')
      if (expectedName === source.name) viewer.setProjectEnvironmentUrl(path)
      props.store.runAll()
      props.store.noteGraphChange(s().selected, s().isolated)
      setEnvironment(null)
      props.store.say('session environment restored', 'ok')
    }
  }

  const selected = (input: HTMLInputElement) => {
    const files = Array.from(input.files ?? [])
    input.value = ''
    return files
  }

  return (
    <details class="node-inspector review-sessions">
      <summary>Review sessions</summary>
      <div class="node-inspector-body">
        <input
          type="file"
          hidden
          aria-label="Session JSON file"
          accept="application/json,.json"
          ref={sessionInput}
          onChange={(event) => {
            const file = selected(event.currentTarget)[0]
            if (file)
              void action(async () => {
                if (file.size > MAX_SESSION_BYTES) throw new Error('Session file exceeds 128 KiB')
                read(new Uint8Array(await file.arrayBuffer()), null)
              })
          }}
        />
        <input
          type="file"
          hidden
          aria-label="Relink project files"
          multiple
          ref={modelInput}
          onChange={(event) => {
            const files = selected(event.currentTarget)
            if (files.length) void linkBrowser(files)
          }}
        />
        <input
          type="file"
          hidden
          aria-label="Relink a project folder"
          ref={(input) => {
            folderInput = input
            input.setAttribute('webkitdirectory', '')
          }}
          onChange={(event) => {
            const files = selected(event.currentTarget)
            if (files.length) void linkBrowser(files)
          }}
        />
        <input
          type="file"
          hidden
          aria-label="Relink HDR environment file"
          accept=".hdr,.exr"
          ref={envInput}
          onChange={(event) => {
            const file = selected(event.currentTarget)[0]
            if (file) void action(() => linkEnvironment(file))
          }}
        />
        <p>Sessions link to project files. They do not embed models or store absolute locations.</p>
        <Show when={reference()}>
          <label class="project-environment-path">
            Model path relative to the session
            <input
              type="text"
              value={reference()}
              onChange={(event) => setReference(event.currentTarget.value)}
            />
          </label>
        </Show>
        <div class="node-actions">
          <button
            type="button"
            disabled={busy() || !reference() || !props.viewer?.currentSource}
            onClick={() => void save()}
          >
            Save review session
          </button>
          <button
            type="button"
            disabled={busy()}
            onClick={() => {
              if (!desktop) {
                sessionInput?.click()
                return
              }
              void action(async () => {
                const source = await openDesktopSession()
                if (source) read(source.bytes, source.folder)
              })
            }}
          >
            Open review session
          </button>
        </div>
        <Show when={pending()}>
          {(session) => (
            <>
              <p>
                Locate <b>{session().value.model}</b> to restore its look, bookmarks, and pose.
              </p>
              <div class="node-actions">
                <button
                  type="button"
                  disabled={busy()}
                  onClick={() => {
                    if (!desktop) {
                      modelInput?.click()
                      return
                    }
                    void action(async () => {
                      const relative = sessionModelPath(session().value.model)!
                      const source = await openDesktopModel(
                        await sessionModelSuggestion(session().folder, relative),
                      )
                      if (source) await relink(source)
                    })
                  }}
                >
                  Relink model
                </button>
                <Show when={!desktop}>
                  <button type="button" disabled={busy()} onClick={() => folderInput?.click()}>
                    Choose project folder
                  </button>
                </Show>
                <button type="button" disabled={busy()} onClick={() => setPending(undefined)}>
                  Cancel
                </button>
              </div>
            </>
          )}
        </Show>
        <Show when={environment()}>
          {(path) => (
            <>
              <p>
                Missing environment <b>{path()}</b>
              </p>
              <button
                type="button"
                disabled={busy()}
                onClick={() => {
                  if (!desktop) {
                    envInput?.click()
                    return
                  }
                  void action(async () => {
                    const source = await openDesktopEnvironment()
                    if (source) await linkEnvironment(source)
                  })
                }}
              >
                Relink HDR environment
              </button>
            </>
          )}
        </Show>
      </div>
    </details>
  )
}
