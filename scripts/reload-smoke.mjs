import assert from 'node:assert/strict'
import { readFile, rename, writeFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'

async function atomicWrite(path, bytes) {
  const staging = path + '.next'
  await writeFile(staging, bytes)
  await rename(staging, path)
}

/** Call after the native exercise opens the glTF and authorizes its project folder. */
export async function verifyProjectReload({ call, until, waitStatus, hasFixtureColors, files }) {
  const original = JSON.parse(await readFile(files.model, 'utf8'))
  const texture = await readFile(files.texture)
  const row = () => call('return document.querySelector(".tree-name")?.textContent')
  const clip = () => call('return document.querySelector(".anim-clip")?.value')
  const toolbar = (label) =>
    call(
      `
    const button = [...document.querySelectorAll('.shell-header button')]
      .find(button => button.textContent.trim() === arguments[0]);
    if (!button) throw new Error('Missing toolbar button ' + arguments[0]);
    button.click();`,
      [label],
    )
  await call(`const dock = document.querySelector('.anim-clip');
    dock.value = '1';
    dock.dispatchEvent(new Event('change', { bubbles: true }));
    const camera = document.querySelector('[data-section=cam]');
    const button = camera.querySelector('.section-heading');
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
    [...camera.querySelectorAll('button')].find(item => item.textContent.trim() === 'Orthographic').click();`)
  assert.equal(await clip(), '1')
  assert.equal(
    await call('return document.querySelector(".anim-btn").getAttribute("aria-pressed")'),
    'true',
  )
  const cameraMode = () =>
    call(`return [...document.querySelectorAll('[data-section=cam] button')]
    .find(item => item.textContent.trim() === 'Orthographic').getAttribute('aria-checked');`)
  assert.equal(await cameraMode(), 'true')

  await atomicWrite(
    files.model,
    JSON.stringify({ ...original, nodes: [{ ...original.nodes[0], name: 'Manual change' }] }),
  )
  await toolbar('Reload')
  await until(async () => (await row()) === 'Manual_change', 'manual reload reads the current file')
  assert.equal(await clip(), '1')

  await toolbar('Watch')
  await delay(650) // Give metadata polling an initial snapshot of the clean project.
  await atomicWrite(files.model, '{broken re-export')
  await waitStatus('could not parse panel.gltf')
  assert.equal(await row(), 'Manual_change')
  await atomicWrite(
    files.model,
    JSON.stringify({ ...original, nodes: [{ ...original.nodes[0], name: 'Watched change' }] }),
  )
  await until(
    async () => (await row()) === 'Watched_change',
    'watch detects atomic rename and retains granted sidecars',
  )
  assert.equal(await clip(), '1')
  assert.equal(await cameraMode(), 'true')
  assert.equal(
    await call('return document.querySelector(".anim-btn").getAttribute("aria-pressed")'),
    'true',
  )

  await atomicWrite(files.texture, 'incomplete PNG')
  await waitStatus('kept previous panel.gltf')
  assert.equal(await row(), 'Watched_change')
  await until(hasFixtureColors, 'retained texture after incomplete sidecar write')
  await atomicWrite(files.texture, texture)
  await waitStatus('loaded panel.gltf')
  await until(hasFixtureColors, 'recovered sidecar colors')
  await toolbar('Watch')

  assert.equal(
    await call('return document.querySelector(".recent-model").textContent.trim()'),
    'panel.gltf',
  )
  await call(`document.querySelector('.recent-models').open = true;
    [...document.querySelectorAll('.recent-panel button')]
      .find(item => item.textContent.trim() === 'Clear recent projects').click();`)
  assert.equal(await call('return Boolean(document.querySelector(".recent-models"))'), false)
  console.log(
    'Desktop reload passed (camera/clip, atomic replacement, failed save recovery, watched texture companions, recents).',
  )
}
