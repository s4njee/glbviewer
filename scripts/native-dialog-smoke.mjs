import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'

const run = promisify(execFile)
const xdo = async (...args) => (await run('xdotool', args, { timeout: 3000 })).stdout.trim()
const key = (...keys) => xdo('key', '--clearmodifiers', ...keys)
const type = (value) => xdo('type', '--clearmodifiers', '--delay', '1', '--', value)

// A real X11 keyboard pass. Use a private virtual display, never the main desktop.
export async function verifyNativeDialogs({
  call,
  until,
  waitStatus,
  hasFixtureColors,
  root,
  files,
}) {
  const orcaLog = process.env.GLB_SMOKE_ORCA_LOG
  const speech = async () => (orcaLog ? readFile(orcaLog, 'utf8').catch(() => '') : '')
  const expectSpeech = async (since, text) => {
    if (!orcaLog) return
    const spoken = async () =>
      (await speech())
        .slice(since.length)
        .split('\n')
        .filter((line) => line.includes('SPEECH OUTPUT:'))
    await until(
      async () => (await spoken()).some((line) => text.test(line)),
      `Orca speech ${text}`,
    ).catch(async (error) => {
      const details = await call(
        `return [document.hasFocus(), document.activeElement?.textContent?.trim().slice(0, 50), document.querySelector('.footer-announcement')?.textContent];`,
      )
      throw new Error(
        `${error.message}\nViewer state: ${JSON.stringify(details)}\nOrca said: ${(await spoken()).slice(-12).join('\n')}`,
      )
    })
  }
  const activeWindow = () => xdo('getactivewindow', 'getwindowname').catch(() => '')
  const waitWindow = (title) =>
    until(async () => {
      if ((await activeWindow()).includes(title)) return true
      const dialogs = await xdo('search', '--onlyvisible', '--name', title).catch(() => '')
      if (!dialogs) return false
      await xdo('windowactivate', dialogs.split('\n').at(-1))
      return true
    }, title + ' dialog').catch(async (error) => {
      const status = await call('return document.querySelector(".footer-msg").textContent')
      throw new Error(`${error.message}. Active window: ${await activeWindow()}. Viewer: ${status}`)
    })
  const tabTo = async (selector, label, reverse = false) => {
    for (let i = 0; i < 160; i++) {
      if (
        await call(
          'const target = document.activeElement; return target?.matches(arguments[0]) && (!arguments[1] || target.textContent.trim() === arguments[1]);',
          [selector, label ?? ''],
        )
      )
        return
      await key(reverse ? 'shift+Tab' : 'Tab')
      if (orcaLog) await delay(180) // Do not move again before Orca has processed focus.
    }
    throw new Error('Could not reach ' + selector + ' by Tab')
  }
  const openButton = '.shell-header button:first-of-type'
  if (process.env.GLB_SMOKE_NATIVE_SMALL === '1') {
    const scale = await call('return window.devicePixelRatio')
    const win = await xdo('getactivewindow')
    assert(scale >= 2, 'Expected the private test display to use high DPI')
    await xdo('windowsize', win, String(1000 * scale), String(620 * scale))
    await until(
      () => call('return innerWidth === 1000 && innerHeight === 620'),
      'minimum CSS window size',
    ).catch(async (error) => {
      const metrics = await call('return [innerWidth, innerHeight, devicePixelRatio]')
      throw new Error(
        `${error.message}. Current width, height and pixel ratio: ${metrics.join(', ')}`,
      )
    })
  }
  const enterPath = async (path) => {
    const title = await activeWindow()
    await key('ctrl+l')
    await delay(120)
    await key('ctrl+a')
    await type(path)
    await delay(120)
    await key('Return')
    await delay(600)
    // GTK may consume the first Return as filename completion. Use the
    // native dialog's accept mnemonic only if it is still the active window.
    if ((await activeWindow()) === title) await key(title.includes('Save') ? 'alt+s' : 'alt+o')
  }

  // When the page already owns focus, Tab away and back to make this a new
  // screen-reader focus event instead of accepting an old announcement.
  if (
    orcaLog &&
    (await call('return document.activeElement?.matches(arguments[0])', [openButton]))
  ) {
    await key('Tab')
  }
  let speechBefore = await speech()
  await tabTo(openButton)
  await expectSpeech(speechBefore, /open model/i)
  speechBefore = await speech()
  await key('Return')
  await waitWindow('Open model')
  await expectSpeech(speechBefore, /open model/i)
  await enterPath(files.model)
  await waitWindow('project folder')
  speechBefore = await speech()
  await key('Escape')
  await waitStatus('model load cancelled')
  await expectSpeech(speechBefore, /model load cancelled/i)
  await until(
    () => call('return document.activeElement?.matches(arguments[0])', [openButton]),
    'focus restored to Open model',
  )

  await tabTo(openButton)
  await key('Return')
  await waitWindow('Open model')
  await enterPath(files.model)
  await waitWindow('project folder')
  // GTK opens at the model's parent (project/models). Moving up twice
  // selects the project directory we just left in the folder chooser.
  await key('alt+Up')
  await delay(250)
  await key('alt+Up')
  await delay(350)
  speechBefore = await speech()
  await key('alt+o')
  await waitStatus('loaded panel.gltf').catch(async (error) => {
    const status = await call('return document.querySelector(".footer-msg").textContent')
    throw new Error(`${error.message}. Active window: ${await activeWindow()}. Viewer: ${status}`)
  })
  assert.equal(await call('return document.querySelector(".footer-msg").dataset.kind'), 'ok')
  await until(hasFixtureColors, 'visible colors after choosing a native project folder')
  await expectSpeech(speechBefore, /loaded panel/i)

  speechBefore = await speech()
  await tabTo('.tree-select')
  await expectSpeech(speechBefore, /fixture[_ ]panel/i)
  speechBefore = await speech()
  await key('Return')
  await until(
    () =>
      call('return document.querySelector(".tree-select").getAttribute("aria-pressed") === "true"'),
    'selected scene node',
  )
  await expectSpeech(speechBefore, /selected fixture[_ ]panel/i)
  speechBefore = await speech()
  await tabTo('.anim-btn[aria-label="Pause animation"][aria-pressed=false]')
  await expectSpeech(speechBefore, /pause/i)
  speechBefore = await speech()
  await key('Return')
  await until(
    () => call('return Boolean(document.querySelector(".anim-btn[aria-pressed=true]"))'),
    'paused clip',
  )
  await expectSpeech(speechBefore, /animation paused/i)

  speechBefore = await speech()
  await tabTo('.shell-header button', 'Export PNG', true)
  await expectSpeech(speechBefore, /export png/i)
  await key('Return')
  await waitWindow('Save PNG')
  const target = join(root, 'native.png')
  speechBefore = await speech()
  await enterPath(target)
  await waitStatus('exported PNG')
  await expectSpeech(speechBefore, /exported png/i)
  await until(
    () => call('return document.activeElement?.textContent.trim() === "Export PNG"'),
    'focus restored to Export PNG',
  )
  const png = await readFile(target)
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  if (orcaLog) {
    await tabTo(openButton, undefined, true)
    await key('Return')
    await waitWindow('Open model')
    speechBefore = await speech()
    await enterPath(files.malformed)
    await waitStatus('could not parse broken.gltf')
    await expectSpeech(speechBefore, /could not parse broken/i)
    assert.equal(
      await call('return document.querySelector(".tree-name").textContent'),
      'Fixture_panel',
    )
  }
  console.log(
    `Native keyboard dialogs passed (cancel, nested sidecar open, node selection, pause, and PNG save${orcaLog ? ', including Orca speech' : ''}).`,
  )
}
