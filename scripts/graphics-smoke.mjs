import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { cpus, platform, arch } from 'node:os'
import { fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'
import { writeGraphicsFixtures } from './make-smoke-fixtures.mjs'

const frames = `count => new Promise(resolve => {
  const intervals = [];
  let previous;
  const tick = now => {
    if (previous !== undefined) intervals.push(now - previous);
    previous = now;
    if (intervals.length === count) resolve(intervals);
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})`

const percentile = (durations, fraction) => {
  const sorted = [...durations].sort((a, b) => a - b)
  return Number(sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(1))
}
const p95 = (durations) => percentile(durations, 0.95)

async function trackObjects(call) {
  return call(`
    const gl = document.querySelector('.viewport-host canvas').getContext('webgl2');
    const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const types = ['Buffer', 'Texture', 'Framebuffer', 'Renderbuffer', 'VertexArray', 'Program'];
    const live = Object.fromEntries(types.map(type => [type, new Set()]));
    window.viewerResources = () => Object.fromEntries(types.map(type => [type, live[type].size]));
    for (const type of types) {
      const create = gl['create' + type].bind(gl);
      const destroy = gl['delete' + type].bind(gl);
      gl['create' + type] = (...args) => { const object = create(...args); if (object) live[type].add(object); return object; };
      gl['delete' + type] = object => { live[type].delete(object); return destroy(object); };
    }
    return rendererInfo ? gl.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  `)
}

export async function verifyGraphics({
  call,
  drop,
  until,
  waitStatus,
  hasFixtureColors,
  fixture,
  cancelExports = true,
}) {
  const renderer = await trackObjects(call)
  const basis = fileURLToPath(new URL('../tests/fixtures/codecs/basis.glb', import.meta.url))
  const snapshots = []
  const loadTime = []
  for (let swap = 0; swap < 20; swap++) {
    const name = `swap-${swap}.glb`
    const start = performance.now()
    await drop([swap % 2 ? basis : fixture, name])
    await waitStatus('loaded ' + name)
    await until(hasFixtureColors, name + ' rendered')
    await call('return (' + frames + ')(2)')
    loadTime.push(performance.now() - start)
    snapshots.push(await call('return window.viewerResources()'))
  }
  for (const variant of [0, 1]) {
    const initial = snapshots[6 + variant]
    const final = snapshots[18 + variant]
    assert.deepEqual(
      final,
      initial,
      'WebGL objects grew after warm-up: ' + JSON.stringify(snapshots),
    )
  }
  const frameTime = await call('return (' + frames + ')(25)')

  if (cancelExports) {
    const size = () =>
      call(`const canvas = document.querySelector('.viewport-host canvas');
    return [canvas.width, canvas.height];`)
    const beforeCancel = await size()
    const cancellationSnapshots = []
    await call(`const toggle = document.querySelector('[data-section=loop] .section-heading');
    if (toggle.getAttribute('aria-expanded') !== 'true') toggle.click();`)
    for (let attempt = 0; attempt < 4; attempt++) {
      await call(`document.querySelector('[data-section=loop] .loop-export-btn').click()`)
      await until(
        () =>
          call(`return [...document.querySelectorAll('[data-section=loop] button')]
        .some(button => button.textContent.trim() === 'Cancel export')`),
        'cancellable loop export',
      )
      await call(`[...document.querySelectorAll('[data-section=loop] button')]
      .find(button => button.textContent.trim() === 'Cancel export').click();`)
      await waitStatus('loop export cancelled')
      await call('return (' + frames + ')(2)')
      await until(hasFixtureColors, 'viewport rendered after cancelling an export')
      assert.deepEqual(await size(), beforeCancel, 'cancelled export did not restore viewport size')
      cancellationSnapshots.push(await call('return window.viewerResources()'))
    }
    assert.deepEqual(
      cancellationSnapshots[3],
      cancellationSnapshots[1],
      'cancelling exports leaked WebGL objects',
    )
  }

  await call(`const context = document.querySelector('.viewport-host canvas').getContext('webgl2');
    window.contextRecovery = context.getExtension('WEBGL_lose_context');
    if (!window.contextRecovery) throw new Error('WebGL context loss simulation is unavailable');
    window.contextRecovery.loseContext();`)
  await waitStatus('graphics context lost')
  await call('window.contextRecovery.restoreContext()')
  await waitStatus('graphics context restored')
  await until(hasFixtureColors, 'texture colors after context restoration')
  assert.equal(
    await call('return document.querySelector(".tree-name").textContent'),
    'Fixture_panel',
  )
  console.log(
    `20 WebGL swaps${cancelExports ? ', four cancelled exports,' : ''} and context recovery passed on ${renderer} (load + render p95 ${p95(loadTime)} ms, frame p95 ${p95(frameTime)} ms, tracked objects ${JSON.stringify(snapshots.at(-1))}).`,
  )
}

export async function benchmarkGraphics({
  call,
  drop,
  until,
  waitStatus,
  hasFixtureColors,
  fixture,
  root,
}) {
  const cases = [
    {
      label: 'small',
      file: fixture,
      bytes: (await stat(fixture)).size,
      triangles: 2,
      maps: 1,
      resolution: 2,
    },
    ...(await writeGraphicsFixtures(root)),
  ]
  const renderer = await trackObjects(call)
  if (process.env.GLB_SMOKE_HARDWARE === '1') {
    assert(
      !/swiftshader|llvmpipe|software|softpipe|^WebKit WebGL$|^Apple GPU$/i.test(renderer),
      `No identifiable hardware renderer: ${renderer}`,
    )
  }
  const loads = new Map(
    cases.map((item) => [item.label, { samples: [], times: [], resources: [] }]),
  )
  const hud = (key) =>
    call('return document.querySelector(`[data-hud="${arguments[0]}"]`)?.textContent', [key])
  // Alternate workloads, including returning to a tiny scene after each stress scene.
  // The first round is warm-up and must not influence the reported timing.
  for (let round = 0; round < 6; round++) {
    for (const { label, file, maps } of cases) {
      const name = `${label}-${round}.glb`
      const start = performance.now()
      await drop([file, name])
      await waitStatus('loaded ' + name)
      await until(hasFixtureColors, `${name} rendered`)
      await until(async () => (await hud('texs')) === String(maps), `${name} map count`)
      await call('return (' + frames + ')(2)')
      if (round === 0) continue
      const sample = loads.get(label)
      sample.times.push(performance.now() - start)
      sample.samples.push(...(await call('return (' + frames + ')(16)')))
      sample.resources.push(await call('return window.viewerResources()'))
    }
  }
  const samples = cases.map(({ label, bytes, triangles, maps, resolution }) => {
    const { times, samples, resources } = loads.get(label)
    assert.deepEqual(resources.at(-1), resources.at(0), `${label} resource growth after warm-up`)
    return {
      label,
      bytes,
      triangles,
      maps,
      resolution,
      loadMs: { p50: percentile(times, 0.5), p95: p95(times), n: times.length },
      frameMs: {
        p50: percentile(samples, 0.5),
        p95: p95(samples),
        n: samples.length,
        p99: percentile(samples, 0.99),
      },
      liveWebGLObjects: resources.at(-1),
    }
  })
  const viewport = await call(
    'return { width: innerWidth, height: innerHeight, scale: devicePixelRatio, userAgent: navigator.userAgent }',
  )
  console.log(
    'Graphics benchmark\n' +
      JSON.stringify(
        { platform: platform(), arch: arch(), cpu: cpus()[0]?.model, renderer, viewport, samples },
        null,
        2,
      ),
  )
}
