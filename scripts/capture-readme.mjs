// Run inside an isolated Linux display with tauri-driver and WebKitWebDriver.
import assert from 'node:assert/strict'
import { access, copyFile, mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { Buffer } from 'node:buffer'
import { spawn, execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { makeShowcaseModel } from './readme-scene.mjs'

const binary =
  process.env.GLB_VIEWER_BINARY ??
  fileURLToPath(new URL('../src-tauri/target/release/glb-viewer', import.meta.url))
const out =
  process.env.GLB_SCREENSHOT_DIRECTORY ??
  fileURLToPath(new URL('../docs/screenshots', import.meta.url))
const port = Number(process.env.GLB_DRIVER_PORT ?? 4742)
await access(binary)
const scratch = await mkdtemp(join(tmpdir(), 'glbviewer-gallery-'))
const assetName = 'Asteria.glb'
const model = join(scratch, assetName)
const captured = []
let driver
let session
let driverError

async function wd(path, data, method = data === undefined ? 'GET' : 'POST') {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(8_000),
  })
  const { value } = await response.json()
  if (!response.ok || value?.error) throw new Error(value?.message ?? 'WebDriver request failed')
  return value
}

async function until(predicate, explanation) {
  for (let tries = 0; tries < 120; tries++) {
    if (driverError) throw driverError
    if (await predicate()) return
    await delay(125)
  }
  throw new Error(`Timed out waiting for ${explanation}`)
}

const call = (script, args = []) => wd(`/session/${session}/execute/sync`, { script, args })
const status = () => call('return document.querySelector(".footer-msg")?.textContent')
const select = async (selector, value, event = 'change') =>
  call(
    `
  const input = document.querySelector(arguments[0]);
  if (!input) throw Error('Missing view control ' + arguments[0]);
  input.value = arguments[1];
  input.dispatchEvent(new Event(arguments[2], { bubbles: true }));`,
    [selector, value, event],
  )
const button = (selector, label) =>
  call(
    `
  const control = [...document.querySelectorAll(arguments[0])].find(node => node.textContent.trim() === arguments[1]);
  if (!control) throw Error('Missing action ' + arguments[1]);
  control.click();`,
    [selector, label],
  )
const sections = (ids) =>
  call(
    `
  for (const section of document.querySelectorAll('.inspector section[data-section]')) {
    const heading = section.querySelector('.section-heading');
    if ((heading.getAttribute('aria-expanded') === 'true') !== arguments[0].includes(section.dataset.section)) heading.click();
  }
  document.querySelector('.inspector').scrollTop = 0;`,
    [ids],
  )

const capture = async (name) => {
  await call('document.activeElement?.blur()')
  await delay(450)
  const png = Buffer.from(await wd(`/session/${session}/screenshot`), 'base64')
  assert.equal(png.toString('ascii', 1, 4), 'PNG')
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  assert(width >= 1100 && height >= 650, `capture looked too small: ${width}×${height}`)
  await writeFile(join(scratch, name), png)
  captured.push(name)
  console.log(`${name} — ${width}×${height}, ${png.length.toLocaleString()} bytes`)
}

try {
  await mkdir(out, { recursive: true })
  await writeFile(model, await makeShowcaseModel())
  driver = spawn('tauri-driver', ['--port', String(port), '--native-port', String(port + 1)], {
    env: {
      ...process.env,
      XDG_CACHE_HOME: join(scratch, 'cache'),
      XDG_CONFIG_HOME: join(scratch, 'config'),
      XDG_DATA_HOME: join(scratch, 'data'),
    },
    stdio: ['ignore', 'inherit', 'inherit'],
  })
  driver.once('error', (error) => {
    driverError = error
  })
  driver.once('exit', (code) => {
    driverError = new Error(`tauri-driver exited ${code}`)
  })
  await until(() => wd('/status').catch(() => false), 'tauri-driver startup')
  session = (
    await wd('/session', {
      capabilities: {
        alwaysMatch: { browserName: 'wry', 'tauri:options': { application: binary } },
      },
    })
  ).sessionId
  assert.equal(await call('return location.protocol'), 'tauri:')
  await until(async () => (await status())?.startsWith('loaded '), 'WebGL scene startup')

  const xdo = (...args) => execFileSync('xdotool', args, { encoding: 'utf8', timeout: 3000 }).trim()
  const size = () => call('return [innerWidth, innerHeight, devicePixelRatio]')
  const [initialWidth, initialHeight, dpr] = await size()
  if (initialWidth < 1430 || initialHeight < 945) {
    const windowId = xdo('search', '--onlyvisible', '--name', '^GLB Viewer$').split('\n')[0]
    xdo('windowsize', windowId, String(Math.ceil(1440 * dpr)), String(Math.ceil(960 * dpr)))
  }
  await until(async () => {
    const [width, height] = await size()
    return width >= 1400 && height >= 900
  }, 'a full-size logical app window (use a 3400×2300 virtual display for HiDPI)')
  console.log('App layout:', (await size()).join('×'))
  const open = () => button('.shell-header button', 'Open model')
  await open()
  await until(
    () => xdo('getactivewindow', 'getwindowname').includes('Open model'),
    'native open dialog',
  )
  xdo('key', '--clearmodifiers', 'ctrl+l')
  xdo('type', '--clearmodifiers', '--delay', '1', '--', model)
  xdo('key', '--clearmodifiers', 'Return')
  await delay(500)
  if (xdo('getactivewindow', 'getwindowname').includes('Open model'))
    xdo('key', '--clearmodifiers', 'alt+o')
  await until(async () => (await status())?.includes(`loaded ${assetName}`), 'original GLB to load')
  assert.equal(
    await call(
      `return [...document.querySelectorAll('.shell-header button')].some(button => button.textContent.trim() === 'Watch')`,
    ),
    true,
  )

  await call(`
    const play = document.querySelector('.anim-btn');
    if (play.getAttribute('aria-pressed') === 'false') play.click();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'g' }));
  `)
  await select('.anim-scrub', '0', 'input')
  await sections(['env', 'light', 'cam'])
  await select(
    '[data-section=cam] select',
    await call(
      `return [...document.querySelector('[data-section=cam] select').options].find(option => option.text.includes('Studio_Perspective')).value`,
    ),
  )
  await sections(['env', 'light'])
  await button('[data-section=env] button', 'Studio cyc')
  await button('[data-section=light] button', 'Product')
  await button('.shell-header button', 'Watch')
  await call(`
    for (const button of document.querySelectorAll('.tree-branch[aria-expanded=true]')) {
      if (/Impeller|MarkerMount_/.test(button.getAttribute('aria-label'))) button.click();
    }
  `)
  await capture('desktop-look.png')

  await select('input[aria-label="Search scene nodes"]', 'Ceramic', 'input')
  await call(`
    const name = [...document.querySelectorAll('.tree-name')].find(item => item.textContent === 'CeramicShell');
    if (!name) throw Error('Missing CeramicShell in the filtered tree');
    name.closest('button').click();
  `)
  await sections([])
  await call(`
    const selected = document.querySelector('.node-inspector');
    for (const details of selected.querySelectorAll('details')) {
      if (/^(Geometry|Authored materials)/.test(details.querySelector('summary').textContent)) details.open = true;
    }
    document.querySelector('.asset-health').open = true;
  `)
  await until(
    () =>
      call(
        `return [...document.querySelectorAll('.asset-health button')].some(button => button.textContent.trim() === 'Validate locally')`,
      ),
    'validation controls',
  )
  await button('.asset-health button', 'Validate locally')
  await until(
    () => call('return Boolean(document.querySelector(".validation-result"))'),
    'local validation report',
  )
  assert.match(
    await call('return document.querySelector(".validation-result").textContent'),
    /\b0 errors · 0 warnings/,
  )
  await capture('desktop-inspection.png')

  await select('input[aria-label="Search scene nodes"]', '', 'input')
  await button('.show-all', 'show all')
  await call('document.querySelector(".asset-health").open = false')
  await sections(['loop'])
  await button('.anim-dock button', 'break down')
  await until(
    () => call('return document.querySelectorAll(".anim-frame-img").length >= 4'),
    'keyframe thumbnails',
  )
  await call('document.querySelectorAll(".anim-frame")[4].click()')
  await capture('desktop-animation.png')
  for (const name of captured) await copyFile(join(scratch, name), join(out, name))
} catch (error) {
  if (session) console.error('Last viewer status:', await status().catch(() => 'unavailable'))
  throw error
} finally {
  if (session) await wd(`/session/${session}`, undefined, 'DELETE').catch(() => {})
  driver?.kill()
  await rm(scratch, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 })
}
