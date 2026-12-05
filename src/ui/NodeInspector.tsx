import { createMemo, createSignal, For, Show } from 'solid-js'
import type { GlbStore } from '../state/store'
import type { NodeInspection } from '../viewer/inspection'
import type { Viewer } from '../viewer/Viewer'
import './NodeInspector.css'

const vector = (values: readonly number[]) => values.map((n) => Number(n.toPrecision(5))).join(', ')

function Transform(props: { title: string; value: NodeInspection['local'] }) {
  return (
    <>
      <h4>{props.title}</h4>
      <dl>
        <dt>Position</dt>
        <dd>{vector(props.value.translation)}</dd>
        <dt>Quaternion</dt>
        <dd>{vector(props.value.rotation)}</dd>
        <dt>Scale</dt>
        <dd>{vector(props.value.scale)}</dd>
      </dl>
    </>
  )
}

export function NodeInspector(props: { store: GlbStore; viewer?: Viewer }) {
  const [reading, setReading] = createSignal(0)
  const [fallback, setFallback] = createSignal(false)
  const s = () => props.store.state
  const data = createMemo(() => {
    void reading()
    const id = s().selected
    if (id === null || !s().tree[id]) return null
    return props.viewer?.readInspection(id) ?? null
  })
  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      props.store.say(`copied ${label}`, 'ok')
    } catch {
      setFallback(true)
      props.store.say(`select the ${label} below to copy it`, 'dim')
    }
  }
  return (
    <Show when={data()}>
      {(node) => (
        <details class="node-inspector" open>
          <summary>Selected node</summary>
          <div class="node-inspector-body">
            <h3>
              {node().displayName} <small>{node().type}</small>
            </h3>
            <div class="node-actions">
              <button type="button" onClick={() => props.viewer?.frameSelection()}>
                Frame selection
              </button>
              <button type="button" onClick={() => void copy(node().path, 'node path')}>
                Copy path
              </button>
              <button
                type="button"
                disabled={!node().name}
                onClick={() => void copy(node().name, 'node name')}
              >
                Copy name
              </button>
            </div>
            <input
              readOnly
              aria-label="three.js node path"
              value={node().path}
              onFocus={(event) => event.currentTarget.select()}
            />
            <Show when={fallback() && node().name}>
              <input
                readOnly
                aria-label="Node name"
                value={node().name}
                onFocus={(event) => event.currentTarget.select()}
              />
            </Show>
            <details>
              <summary>Authored transforms</summary>
              <p>Imported rest pose, before animation and preview placement.</p>
              <Transform title="Local" value={node().local} />
              <Transform title="World (decomposed)" value={node().world} />
              <details>
                <summary>World matrix (column-major)</summary>
                <output>{vector(node().worldMatrix)}</output>
              </details>
            </details>
            <details>
              <summary>Bounds &amp; pivot</summary>
              <p>World-space readout for the preview pose when sampled.</p>
              <dl>
                <dt>Pivot</dt>
                <dd>{vector(node().pivot)}</dd>
                <Show when={node().bounds}>
                  {(bounds) => (
                    <>
                      <dt>Min</dt>
                      <dd>{vector(bounds().min)}</dd>
                      <dt>Max</dt>
                      <dd>{vector(bounds().max)}</dd>
                      <dt>Size</dt>
                      <dd>{vector(bounds().size)}</dd>
                    </>
                  )}
                </Show>
              </dl>
              <button type="button" onClick={() => setReading((n) => n + 1)}>
                Refresh sampled bounds
              </button>
            </details>
            <Show when={node().attributes.length}>
              <details>
                <summary>Geometry ({node().attributes.length})</summary>
                <ul>
                  <For each={node().attributes}>
                    {(a) => (
                      <li>
                        <b>{a.name}</b> {a.count} × {a.itemSize} · {a.storage}
                        {a.normalized ? ' · normalized' : ''}
                      </li>
                    )}
                  </For>
                </ul>
                <Show when={node().groups.length}>
                  <h4>Geometry ranges</h4>
                  <ul>
                    <For each={node().groups}>
                      {(g) => (
                        <li>
                          Slot {(g.materialIndex ?? 0) + 1} · {g.start} + {g.count}{' '}
                          {node().attributes.some(({ name }) => name === 'index')
                            ? 'indices'
                            : 'vertices'}
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
              </details>
            </Show>
            <Show when={node().materials.length}>
              <details>
                <summary>Authored materials ({node().materials.length})</summary>
                <Show when={s().mat !== 'original' || s().metal !== 0 || s().rough !== 0}>
                  <p>The preview has a material override. These values are from the model.</p>
                </Show>
                <For each={node().materials}>
                  {(material, index) => (
                    <>
                      <h4>
                        {index() + 1}. {material.name}
                      </h4>
                      <p>
                        {material.type}
                        {material.color ? ` · ${material.color}` : ''}
                      </p>
                      <dl>
                        <Show when={material.metalness !== undefined}>
                          <dt>Metalness</dt>
                          <dd>{material.metalness}</dd>
                        </Show>
                        <Show when={material.roughness !== undefined}>
                          <dt>Roughness</dt>
                          <dd>{material.roughness}</dd>
                        </Show>
                      </dl>
                      <ul>
                        <For each={material.textures}>
                          {(texture) => (
                            <li>
                              <b>{texture.slot}</b> {texture.name}{' '}
                              {texture.width && texture.height
                                ? `${texture.width} × ${texture.height}`
                                : 'unknown size'}{' '}
                              · {texture.colorSpace} · UV {texture.uv}
                            </li>
                          )}
                        </For>
                      </ul>
                    </>
                  )}
                </For>
              </details>
            </Show>
          </div>
        </details>
      )}
    </Show>
  )
}
