import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { writeSmokeFixtures } from './make-smoke-fixtures.mjs'
import { startChrome } from './chrome-smoke-session.mjs'

const binary =
  process.env.GLB_VIEWER_BINARY ??
  fileURLToPath(new URL('../src-tauri/target/release/glb-viewer', import.meta.url))
const root = await mkdtemp(join(tmpdir(), 'glbviewer-smoke-'))
const profile = process.env.GLB_SMOKE_PROFILE ?? root
const fixtures = await writeSmokeFixtures(root)
const port = Number(process.env.GLB_DRIVER_PORT ?? 4544)
const nativePort = port + 1
const browserURL = process.env.GLB_SMOKE_BROWSER_URL
const browserBinary = process.env.GLB_SMOKE_CHROME ?? 'google-chrome-stable'
if (browserURL && new URL(browserURL).hostname !== '127.0.0.1') {
  throw new Error('GLB_SMOKE_BROWSER_URL must point to a loopback development server')
}
const driver =
  !browserURL &&
  spawn('tauri-driver', ['--port', String(port), '--native-port', String(nativePort)], {
    env: {
      ...process.env,
      XDG_CACHE_HOME: join(profile, 'cache'),
      XDG_CONFIG_HOME: join(profile, 'config'),
      XDG_DATA_HOME: join(profile, 'data'),
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  })
let processError
if (driver)
  driver.on('error', (error) => {
    processError = error
  })
if (driver)
  driver.on('exit', (code, signal) => {
    processError ??= new Error('tauri-driver exited: ' + (signal ?? code))
  })
let session
let browser

async function wd(path, data, method = data === undefined ? 'GET' : 'POST') {
  const response = await fetch('http://127.0.0.1:' + port + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
    signal: AbortSignal.timeout(15_000),
  })
  const { value } = await response.json()
  if (!response.ok || value?.error) throw new Error(value?.message ?? 'WebDriver request failed')
  return value
}

async function until(predicate, explanation) {
  const end = Date.now() + 18_000
  while (Date.now() < end) {
    if (processError) throw processError
    if (await predicate()) return
    await delay(100)
  }
  throw new Error('Timed out waiting for ' + explanation)
}

try {
  if (browserURL) {
    browser = await startChrome({
      binary: browserBinary,
      root,
      url: browserURL,
      until,
    })
  } else {
    await until(() => wd('/status').catch(() => false), 'tauri-driver')
    session = (
      await wd('/session', {
        capabilities: {
          alwaysMatch: { browserName: 'wry', 'tauri:options': { application: binary } },
        },
      })
    ).sessionId
  }
  const call =
    browser?.call ??
    ((script, args = []) => wd('/session/' + session + '/execute/sync', { script, args }))
  const status = () => call('return document.querySelector(".footer-msg")?.textContent')
  const statusKind = () => call('return document.querySelector(".footer-msg")?.dataset.kind')
  const waitStatus = (wanted) => until(async () => (await status())?.includes(wanted), wanted)
  const textureCount = () => call('return document.querySelector("[data-hud=texs]")?.textContent')
  const hasFixtureColors = () =>
    call(`const source = document.querySelector('.viewport-host canvas');
      const sample = document.createElement('canvas');
      sample.width = sample.height = 96;
      const ctx = sample.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(source, 0, 0, 96, 96);
      const pixels = ctx.getImageData(0, 0, 96, 96).data;
      const counts = [0, 0, 0];
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 240) continue;
        for (let j = 0; j < 3; j++) {
          if (pixels[i + j] - Math.max(pixels[i + (j + 1) % 3], pixels[i + (j + 2) % 3]) > 50) counts[j]++;
        }
      }
      return counts.every(count => count >= 3);`)
  const row = () => call('return document.querySelector(".tree-name")?.textContent')
  const validateHealth = async () => {
    await call('document.querySelector(".asset-health").open = true')
    await until(
      () =>
        call(`return Boolean([...document.querySelectorAll('.asset-health button')]
      .find(button => button.textContent === 'Validate locally'));`),
      'local validator button',
    )
    await call(`[...document.querySelectorAll('.asset-health button')]
      .find(button => button.textContent === 'Validate locally').click();`)
    await until(
      () => call(`return Boolean(document.querySelector('.validation-result'))`),
      'completed glTF validation',
    ).catch(async (error) => {
      throw new Error(
        `${error.message}. Validator: ${await call('return document.querySelector(".asset-health [role=status]")?.textContent')}`,
      )
    })
    return call(`return document.querySelector('.validation-result').textContent`)
  }
  await until(
    () => call('return Boolean(document.querySelector(".viewport-host canvas"))'),
    'real renderer',
  )
  assert.equal(
    await call('return location.protocol'),
    browserURL ? new URL(browserURL).protocol : 'tauri:',
  )
  // Give the startup demo a separate request so it cannot supersede our first drop.
  await until(async () => (await status())?.startsWith('loaded '), 'startup demo')
  if (process.env.GLB_SMOKE_UPDATE_ROOT) {
    const probe = process.env.GLB_SMOKE_UPDATE_ROOT
    const slot = join(probe, 'keep-me.AppImage')
    const original = await readFile(slot)
    const updateText = () =>
      call('return document.querySelector(".desktop-updates [role=status]")?.textContent')
    const activate = (label) =>
      call(
        `
      const section = document.querySelector('.desktop-updates');
      section.open = true;
      [...section.querySelectorAll('button')].find(button => button.textContent === arguments[0]).click();`,
        [label],
      )
    for (const mode of ['empty', 'tampered', 'mislabelled', 'signed']) {
      await writeFile(join(probe, 'mode'), mode)
      await activate('Check for updates')
      if (mode === 'empty') {
        await until(
          async () => (await updateText())?.includes('latest available'),
          'no update offered',
        )
        continue
      }
      await until(
        async () => (await updateText())?.includes('An update is available'),
        mode + ' release metadata',
      )
      assert.match(
        await call('return document.querySelector(".desktop-updates .update-notes").textContent'),
        /Local integration release/,
      )
      await activate('Install signed update')
      if (mode === 'signed')
        await until(
          async () => (await updateText())?.includes('Update installed'),
          'signed payload install',
        )
      else {
        await until(
          async () => (await updateText())?.includes('Update failed verification'),
          mode + ' rejection',
        )
        assert.deepEqual(await readFile(slot), original)
      }
    }
  } else {
    if (!browserURL && !process.env.APPIMAGE && !process.env.GLB_SMOKE_ORCA_LOG) {
      await call(`const updates = document.querySelector('.desktop-updates');
        updates.open = true;
        updates.querySelector('button').click();`)
      await until(
        () =>
          call(
            `return document.querySelector('.desktop-updates [role=status]')?.textContent.includes('uses manual updates')`,
          ),
        'manual update fallback for unsigned builds',
      )
      await call('document.querySelector(".desktop-updates").open = false')
    }
    const settingsProbe = process.env.GLB_SMOKE_SETTINGS
    if (settingsProbe) {
      await call(`
      for (const name of ['pre', 'render']) {
        const heading = document.querySelector('[data-section=' + name + '] .section-heading');
        if (heading.getAttribute('aria-expanded') !== 'true') heading.click();
      }
    `)
      if (settingsProbe === 'seed' || settingsProbe === 'seed-legacy') {
        await call(`
        const exposure = document.querySelector('[data-section=render] input[type=range]');
        exposure.value = '1.7';
        exposure.dispatchEvent(new Event('input', { bubbles: true }));
        const section = document.querySelector('[data-section=pre]');
        section.querySelector('.look-save-row input').value = 'Offline upgrade probe';
        section.querySelector('.look-save-row button').click();
      `)
      }
      await until(
        () =>
          call(
            'return document.querySelector("[data-section=pre]").textContent.includes("Offline upgrade probe")',
          ),
        'saved look in the installed app',
      )
      await call(`
      const item = [...document.querySelectorAll('[data-section=pre] button.look-load')]
        .find(button => button.textContent.trim() === 'Offline upgrade probe');
      item.click();
    `)
      assert.equal(
        await call(
          'return document.querySelector("[data-section=render] input[type=range]").valueAsNumber',
        ),
        1.7,
      )
      if (['seed-legacy', 'verify-migrated', 'verify-rollback'].includes(settingsProbe)) {
        const previous = await call('return JSON.parse(localStorage.getItem("glbview.looks"))')
        assert(
          previous.some(
            ({ name, data }) => name === 'Offline upgrade probe' && data.exposure === 1.7,
          ),
        )
        if (settingsProbe !== 'seed-legacy') {
          const migrated = await call('return JSON.parse(localStorage.getItem("glbview.looks.v1"))')
          assert.equal(migrated.version, 1)
          assert.deepEqual(migrated.looks, previous)
        }
      }
    }

    async function drop(...entries) {
      const inputs = await Promise.all(
        entries.map(async ([path, name, relative]) => [
          (await readFile(path)).toString('base64'),
          name,
          relative ?? '',
        ]),
      )
      await call(
        'const transfer = new DataTransfer(); for (const [data, name, path] of arguments[0]) {' +
          'const file = new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], name);' +
          'if (path) Object.defineProperty(file, "webkitRelativePath", { value: path }); transfer.items.add(file); }' +
          'document.querySelector(".shell-middle").dispatchEvent(new DragEvent("drop", { bubbles: true, dataTransfer: transfer }))',
        [inputs],
      )
    }

    if (browserURL && process.env.GLB_SMOKE_REVIEW_ONLY === '1') {
      const { verifyReviewWorkflows } = await import('./review-smoke.mjs')
      await verifyReviewWorkflows({ call, drop, until, waitStatus, files: fixtures, root })
    } else {
      const testNative = !browserURL && process.env.GLB_SMOKE_NATIVE_DIALOGS === '1'
      const screenReader = testNative && Boolean(process.env.GLB_SMOKE_ORCA_LOG)
      const nativeDialogs = async () => {
        const { verifyNativeDialogs } = await import('./native-dialog-smoke.mjs')
        await verifyNativeDialogs({
          call,
          until,
          waitStatus,
          hasFixtureColors,
          root,
          files: fixtures,
        })
        if (process.env.GLB_SMOKE_RELOAD === '1') {
          const { verifyProjectReload } = await import('./reload-smoke.mjs')
          await verifyProjectReload({ call, until, waitStatus, hasFixtureColors, files: fixtures })
        }
      }
      // Let Orca start on the initial screen, without the prior synthetic drops.
      if (screenReader) await nativeDialogs()

      await drop([fixtures.embedded, 'embedded.glb'])
      await waitStatus('loaded embedded.glb')
      await until(
        async () => (await textureCount()) === '1',
        'embedded texture in the packaged app',
      )
      await until(hasFixtureColors, 'visible colors in embedded texture')
      assert.equal(await row(), 'Fixture_panel')
      assert.equal(await call('return document.querySelector(".anim-clip").options.length'), 2)

      // Exercise the browser file-set adapter, including a nested project and UTF-8 image path.
      const sidecarGeometry = [fixtures.geometry, 'panel.bin', 'project/geometry/panel.bin']
      await drop([fixtures.model, 'panel.gltf', 'project/models/panel.gltf'], sidecarGeometry, [
        fixtures.texture,
        'café chip.png',
        'project/textures/café chip.png',
      ])
      await waitStatus('loaded panel.gltf')
      await until(async () => (await textureCount()) === '1', 'external texture')
      await until(hasFixtureColors, 'visible colors in external texture')
      assert.equal(await row(), 'Fixture_panel')
      assert.equal(await statusKind(), 'ok')
      if (process.env.GLB_SMOKE_VALIDATION === '1') {
        assert.match(await validateHealth(), /\b0 errors/)
        await call('document.querySelector(".asset-health").open = false')
      }

      const companions = [
        sidecarGeometry,
        [fixtures.texture, 'café chip.png', 'project/textures/café chip.png'],
      ]
      await drop(
        [fixtures.externalGlb, 'external.glb', 'project/models/external.glb'],
        ...companions,
      )
      await waitStatus('loaded external.glb')
      assert.equal(await statusKind(), 'ok')
      await until(hasFixtureColors, 'visible external GLB texture')

      await drop([fixtures.model, 'partial.gltf', 'project/models/partial.gltf'], sidecarGeometry)
      await waitStatus('loaded partial.gltf')
      assert.equal(await statusKind(), 'warning')
      assert.match(
        await call('return document.querySelector(".import-details").textContent'),
        /café chip\.png/,
      )
      assert.equal(await row(), 'Fixture_panel')

      await drop([fixtures.remote, 'blocked.gltf', 'project/models/blocked.gltf'], sidecarGeometry)
      await waitStatus('loaded blocked.gltf')
      assert.equal(await statusKind(), 'warning')
      const blocked = await call('return document.querySelector(".import-details").textContent')
      assert.match(blocked, /blocked an external/i)
      assert.doesNotMatch(blocked, /example\.invalid/i)
      if (process.env.GLB_SMOKE_VALIDATION === '1') {
        const result = await validateHealth()
        assert.match(result, /(?:IO_ERROR|URI_NOT_RELATIVE)/)
        assert.match(result, /\/images\/0/)
        await call('document.querySelector(".asset-health").open = false')
        console.log(
          'Local glTF Validator passed (nested companions, blocked external requests and JSON pointer findings).',
        )
      }

      await drop([fixtures.requiredExtension, 'required-extension.glb'])
      await waitStatus('could not parse required-extension.glb')
      assert.equal(await statusKind(), 'error')
      assert.match(
        await call('return document.querySelector(".import-details").textContent'),
        /unsupported required extension VENDOR_viewer_unknown/i,
      )
      assert.equal(await row(), 'Fixture_panel')

      await drop([fixtures.malformed, 'broken.gltf'])
      await waitStatus('could not parse broken.gltf')
      assert.equal(await row(), 'Fixture_panel')
      await drop([fixtures.model, 'missing.gltf'])
      await waitStatus('could not parse missing.gltf')
      assert.match(
        await call('return document.querySelector(".import-details").textContent'),
        /out-of-folder/,
      )
      assert.equal(await row(), 'Fixture_panel')

      for (const [name, node, textures, triangles] of [
        ['draco.glb', 'Draco_Triangle', '0', '1'],
        ['meshopt.glb', 'Fixture_panel', '1', '2'],
        ['basis.glb', 'Fixture_panel', '1', '2'],
      ]) {
        const path = fileURLToPath(new URL('../tests/fixtures/codecs/' + name, import.meta.url))
        await drop([path, name])
        await until(
          async () => (await status())?.includes(name) && (await statusKind()) !== 'dim',
          name,
        ).catch(async (error) => {
          throw new Error(`${error.message}. Last status: ${await status()}`)
        })
        assert.equal(await statusKind(), 'ok', await status())
        await until(async () => (await textureCount()) === textures, name + ' texture count')
        assert.equal(await row(), node)
        await until(
          async () =>
            (await call('return document.querySelector("[data-hud=tris]")?.textContent')) ===
            triangles,
          name + ' triangle count',
        )
        if (textures === '1') await until(hasFixtureColors, name + ' visible texture colors')
      }
      if (!screenReader) {
        const [x, y] = await call(`
      document.querySelector('.viewport-views button').click();
      window.inspectionPointer = [];
      window.inspectionPosition = [];
      window.addEventListener('pointermove', event => window.inspectionPosition = [event.clientX, event.clientY], true);
      for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup']) window.addEventListener(type, event => {
        if (window.inspectionPointer.length < 12) window.inspectionPointer.push([type, event.clientX, event.clientY, event.isPrimary, event.button, event.target.className]);
      }, {capture: true, once: true});
      const search = document.querySelector('input[type=search]');
      search.value = 'no-match';
      search.dispatchEvent(new Event('input', { bubbles: true }));
      const bounds = document.querySelector('.viewport-host canvas').getBoundingClientRect();
      return [Math.round(bounds.left + bounds.width / 2), Math.round(bounds.top + bounds.height / 2)];`)
        assert.equal((await row()) ?? null, null)
        if (browser) await browser.clickAt(x, y)
        else if (
          process.env.GDK_BACKEND === 'x11' &&
          process.env.GLB_SMOKE_NATIVE_DIALOGS === '1'
        ) {
          const appId = execFileSync(
            'xdotool',
            ['search', '--onlyvisible', '--name', '^GLB Viewer$'],
            {
              encoding: 'utf8',
              timeout: 3000,
            },
          )
            .trim()
            .split('\n')[0]
          const move = (i, j) =>
            execFileSync('xdotool', ['mousemove', '--window', appId, String(i), String(j)], {
              timeout: 3000,
            })
          const measure = async (i, j) => {
            await call('window.inspectionPosition = []')
            move(i, j)
            await until(
              () => call('return window.inspectionPosition.length === 2'),
              'native pointer coordinate sample',
            )
            return call('return window.inspectionPosition')
          }
          // XWayland and WebKit can disagree about the logical-to-device scale.
          const [a, b] = await measure(x - 64, y - 64)
          const [c, d] = await measure(x + 64, y + 64)
          move(
            Math.round(x - 64 + ((x - a) * 128) / (c - a)),
            Math.round(y - 64 + ((y - b) * 128) / (d - b)),
          )
          await delay(200)
          execFileSync('xdotool', ['click', '1'], { timeout: 3000 })
        } else {
          await wd('/session/' + session + '/actions', {
            actions: [
              {
                type: 'pointer',
                id: 'mesh-inspection',
                parameters: { pointerType: 'mouse' },
                actions: [
                  { type: 'pointerMove', x, y },
                  { type: 'pointerDown', button: 0 },
                  { type: 'pointerUp', button: 0 },
                ],
              },
            ],
          })
        }
        await until(
          async () => (await row()) === 'Fixture_panel',
          'picked mesh clears a mismatched search',
        ).catch(async (error) => {
          const details = await call(
            `return { pointer: window.inspectionPointer, target: document.elementFromPoint(arguments[0], arguments[1])?.className, status: document.querySelector('.footer-msg').textContent }`,
            [x, y],
          )
          throw new Error(`${error.message} at ${x}, ${y}. ${JSON.stringify(details)}`)
        })
        const inspection = await call(`
      document.querySelector('.node-actions button').click();
      return { path: document.querySelector('.node-inspector input').value,
        selected: document.querySelector('.tree-select').getAttribute('aria-pressed'),
        text: document.querySelector('.node-inspector').textContent };`)
        assert.equal(inspection.path, 'scene.children[0]')
        assert.equal(inspection.selected, 'true')
        assert.match(inspection.text, /Authored materials/)
        assert.match(inspection.text, /srgb/)
        console.log(
          'Scene inspection passed (viewport pick, tree reveal, frame, path, and authored texture readout).',
        )
      }
      if (testNative && !screenReader) await nativeDialogs()
      console.log(
        (browserURL ? 'Browser' : 'Packaged viewer') +
          ' smoke passed (embedded and sidecar textures, partial imports, clips, import recovery, Draco, Meshopt, and Basis).',
      )
      if (browserURL) {
        const { verifyHandoff } = await import('./handoff-smoke.mjs')
        await drop([fixtures.handoff, 'handoff.glb'])
        await waitStatus('loaded handoff.glb')
        assert.equal(await statusKind(), 'ok')
        await verifyHandoff({ call, until, fixture: fixtures.handoff, root, binary: browserBinary })
      }
      if (browserURL || process.env.GLB_SMOKE_GRAPHICS === '1') {
        const { verifyGraphics } = await import('./graphics-smoke.mjs')
        await verifyGraphics({
          call,
          drop,
          until,
          waitStatus,
          hasFixtureColors,
          fixture: fixtures.embedded,
          cancelExports: Boolean(browserURL),
        })
      }
      if (browserURL) {
        const { verifyExports } = await import('./export-smoke.mjs')
        await verifyExports({ call, until, waitStatus })
        if (process.env.GLB_SMOKE_REVIEW === '1') {
          const { verifyReviewWorkflows } = await import('./review-smoke.mjs')
          await verifyReviewWorkflows({ call, drop, until, waitStatus, files: fixtures, root })
        }
      }
      if (process.env.GLB_SMOKE_BENCHMARK === '1') {
        const { benchmarkGraphics } = await import('./graphics-smoke.mjs')
        await benchmarkGraphics({
          call,
          drop,
          until,
          waitStatus,
          hasFixtureColors,
          fixture: fixtures.embedded,
          root,
        })
      }
    }
  }
} finally {
  if (session) await wd('/session/' + session, undefined, 'DELETE').catch(() => {})
  if (driver) driver.kill()
  browser?.close()
  await rm(root, { recursive: true, force: true }).catch(() => {})
}
