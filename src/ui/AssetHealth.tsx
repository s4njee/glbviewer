import { createEffect, createMemo, createSignal, For, on, onCleanup, Show } from 'solid-js'
import { chooseExportFile } from '../platform/files'
import type { GlbStore } from '../state/store'
import { shareHealth } from '../viewer/healthReport'
import type { ModelDiagnostic } from '../viewer/modelSource'
import { validateModel, validationFormat } from '../viewer/validation'
import type { ValidatorReport } from '../viewer/validationProtocol'
import type { Viewer } from '../viewer/Viewer'

const mib = (bytes: number) => `${(bytes / 1024 ** 2).toFixed(2)} MiB`
const severity = ['Error', 'Warning', 'Info', 'Hint'] as const

export function AssetHealth(props: {
  store: GlbStore
  viewer?: Viewer
  diagnostics: readonly ModelDiagnostic[]
}) {
  const tree = () => props.store.state.tree
  const [open, setOpen] = createSignal(false)
  const [report, setReport] = createSignal<ValidatorReport | null>(null)
  const [busy, setBusy] = createSignal(false)
  const [failure, setFailure] = createSignal('')
  const [manualReport, setManualReport] = createSignal(false)
  const [sample, setSample] = createSignal(0)
  let active: AbortController | null = null
  const reset = () => {
    active?.abort()
    active = null
    setBusy(false)
    setReport(null)
    setFailure('')
    setManualReport(false)
  }
  createEffect(on(tree, reset))
  onCleanup(() => active?.abort())
  const model = createMemo(() => {
    void tree()
    return props.viewer?.currentSource
  })
  const budget = createMemo(() => {
    void tree()
    return open() ? props.viewer?.readAssetBudget() : null
  })
  const calls = createMemo(() => {
    void tree()
    void sample()
    return props.viewer?.previewDrawCalls ?? null
  })
  const runValidation = async () => {
    if (active) {
      reset()
      setFailure('Validation cancelled')
      return
    }
    const source = model()
    if (!source) return
    setFailure('')
    setReport(null)
    setBusy(true)
    const job = new AbortController()
    active = job
    try {
      const result = await validateModel(source, job.signal)
      if (active === job) setReport(result)
    } catch (error) {
      if (active === job) setFailure(error instanceof Error ? error.message : 'Validation failed')
    } finally {
      if (active === job) {
        active = null
        setBusy(false)
      }
    }
  }
  const formatReport = () => {
    const snapshot = budget()
    return snapshot
      ? shareHealth(snapshot, props.viewer?.previewDrawCalls ?? null, props.diagnostics, report())
      : ''
  }
  const copyReport = async () => {
    try {
      await navigator.clipboard.writeText(formatReport())
      props.store.say('copied asset health report', 'ok')
    } catch {
      setManualReport(true)
    }
  }
  const saveReport = async (button: HTMLButtonElement) => {
    const content = formatReport()
    try {
      const save = await chooseExportFile('glb-asset-health.json', 'json', 'Asset health report')
      if (!save) return
      await save(new TextEncoder().encode(content))
      props.store.say('saved asset health report', 'ok')
    } catch {
      props.store.say('could not save asset health report', 'error')
    } finally {
      if (button.isConnected) button.focus({ preventScroll: true })
    }
  }
  return (
    <Show when={!props.store.state.empty}>
      <details
        class="node-inspector asset-health"
        onToggle={(event) => {
          setOpen(event.currentTarget.open)
          setSample((n) => n + 1)
        }}
      >
        <summary>Asset health</summary>
        <Show when={budget()}>
          {(data) => (
            <div class="node-inspector-body">
              <h4>Loaded asset · static counts</h4>
              <dl>
                <dt>Meshes</dt>
                <dd>{data().stats.meshes.toLocaleString()}</dd>
                <dt>Triangles</dt>
                <dd>{data().stats.triangles.toLocaleString()}</dd>
                <dt>Vertices</dt>
                <dd>{data().stats.vertices.toLocaleString()}</dd>
                <dt>Materials</dt>
                <dd>{data().stats.materials.toLocaleString()}</dd>
                <dt>Textures</dt>
                <dd>{data().stats.textures.toLocaleString()}</dd>
                <dt>Geometry payload</dt>
                <dd>{mib(data().geometryBytes)}</dd>
                <dt>Texture estimate</dt>
                <dd>{mib(data().estimatedTextureBytes)}</dd>
                <Show when={data().unknownTextureCount > 0}>
                  <dt>Unestimated textures</dt>
                  <dd>{data().unknownTextureCount}</dd>
                </Show>
              </dl>
              <p>
                Texture estimates use loaded formats and mip levels. Actual GPU storage, sharing,
                and render targets may differ.
              </p>
              <h4>Last preview frame</h4>
              <dl>
                <dt>Scene draw calls</dt>
                <dd>{calls()?.toLocaleString() ?? '—'}</dd>
              </dl>
              <p>Includes visible rendering helpers. Not the asset triangle count.</p>
              <button type="button" onClick={() => setSample((n) => n + 1)}>
                Refresh draw calls
              </button>
              <Show when={data().issues.length || props.diagnostics.length}>
                <h4>Viewer findings</h4>
                <ul>
                  <For each={data().issues}>
                    {(issue) => (
                      <li>
                        {issue.message}{' '}
                        <button
                          type="button"
                          onClick={() => props.viewer?.selectNode(issue.nodeId)}
                        >
                          {issue.target}
                        </button>
                      </li>
                    )}
                  </For>
                  <For each={props.diagnostics}>{(issue) => <li>{issue.message}</li>}</For>
                </ul>
              </Show>
              <h4>Khronos glTF Validator</h4>
              <Show
                when={validationFormat(model()?.name ?? '')}
                fallback={<p>Open a GLB or glTF file to validate it locally.</p>}
              >
                <p>
                  Checks the source file and previously selected sidecars. Nothing is uploaded. If
                  the file changed on disk, reload to update the preview counts.
                </p>
                <button type="button" onClick={() => void runValidation()}>
                  {busy() ? 'Cancel validation' : 'Validate locally'}
                </button>
                <Show when={busy()}>
                  <p role="status">Validating…</p>
                </Show>
                <Show when={failure()}>
                  <p role="status">{failure()}</p>
                </Show>
                <Show when={report()}>
                  {(result) => (
                    <div
                      class="validation-result"
                      role="region"
                      aria-label="Khronos validation result"
                    >
                      <p role="status">
                        {result().issues.numErrors} errors · {result().issues.numWarnings} warnings
                        · {result().issues.numInfos} info · {result().issues.numHints} hints
                      </p>
                      <Show when={result().issues.truncated}>
                        <p>Showing the first 200 findings.</p>
                      </Show>
                      <ul>
                        <For each={result().issues.messages}>
                          {(issue) => (
                            <li>
                              <b>
                                {severity[issue.severity]} · {issue.code}
                              </b>{' '}
                              {issue.message}
                              <Show when={issue.pointer}>
                                <br />
                                <code>{issue.pointer}</code>
                              </Show>
                              <Show when={!issue.pointer && issue.offset !== undefined}>
                                <br />
                                Byte {issue.offset}
                              </Show>
                            </li>
                          )}
                        </For>
                      </ul>
                    </div>
                  )}
                </Show>
              </Show>
              <h4>Share report</h4>
              <p>Omits filenames, messages, and filesystem paths.</p>
              <div class="node-actions">
                <button type="button" disabled={busy()} onClick={() => void copyReport()}>
                  Copy report
                </button>
                <button
                  type="button"
                  disabled={busy()}
                  onClick={(event) => void saveReport(event.currentTarget)}
                >
                  Save report
                </button>
              </div>
              <Show when={manualReport()}>
                <textarea
                  rows={6}
                  readOnly
                  aria-label="Shareable asset report"
                  value={formatReport()}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </Show>
            </div>
          )}
        </Show>
      </details>
    </Show>
  )
}
