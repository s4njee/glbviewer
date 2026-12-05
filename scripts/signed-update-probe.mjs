import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const scratch = await mkdtemp(join(tmpdir(), 'glbviewer-updater-probe-'))
const key = join(scratch, 'ephemeral.key')
const config = join(scratch, 'updater.json')
const slot = join(scratch, 'keep-me.AppImage')
const artifact = join(scratch, 'test-release.AppImage')
const driverScript = join(scratch, 'test.sh')
const old = Buffer.concat([
  await readFile('/usr/bin/true'),
  Buffer.from('Known-good local install for rollback\n'),
])
const next = Buffer.concat([
  await readFile('/usr/bin/true'),
  Buffer.from('Version-bound signed payload for the updater integration test\n'),
])
const target = process.env.CARGO_TARGET_DIR ?? join(root, 'src-tauri/target')
const testBinary = join(scratch, 'viewer-probe')
let signature

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, stdio: 'inherit', ...options })
    child.once('error', reject)
    child.once('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} failed (${code})`)),
    )
  })
}

const server = createServer(async (request, response) => {
  const mode = (await readFile(join(scratch, 'mode'), 'utf8').catch(() => 'empty')).trim()
  if (request.url === '/payload') {
    response.end(mode === 'tampered' ? Buffer.concat([next, Buffer.of(0)]) : next)
  } else if (mode === 'empty') {
    response.writeHead(204).end()
  } else {
    response.setHeader('Content-Type', 'application/json')
    response.end(
      JSON.stringify({
        version: mode === 'mislabelled' ? '9.1.0' : '9.0.0',
        notes: 'Local integration release',
        url: `http://127.0.0.1:${server.address().port}/payload`,
        signature,
      }),
    )
  }
})

try {
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  await writeFile(artifact, next)
  await writeFile(slot, old, { mode: 0o755 })
  const cli = join(root, 'node_modules/.bin/tauri')
  // The probe never prints the private key or adds it to the workspace.
  await run(cli, ['signer', 'generate', '--write-keys', key, '--password', '', '--ci'], {
    stdio: 'ignore',
  })
  await run(
    cli,
    [
      'signer',
      'sign',
      '--private-key-path',
      key,
      '--password',
      '',
      '--app-version',
      '9.0.0',
      artifact,
    ],
    { stdio: 'ignore' },
  )
  signature = (await readFile(`${artifact}.sig`, 'utf8')).trim()
  const pubkey = (await readFile(`${key}.pub`, 'utf8')).trim()
  await writeFile(
    config,
    JSON.stringify({
      plugins: {
        updater: {
          pubkey,
          endpoints: [`http://127.0.0.1:${server.address().port}/latest.json`],
          requireSignedVersion: true,
          dangerousInsecureTransportProtocol: true,
        },
      },
    }),
  )
  await run(
    'npm',
    ['run', 'desktop:release', '--', '--no-bundle', '--config', config, '--', '--locked'],
    { env: { ...process.env, CARGO_TARGET_DIR: target } },
  )
  await copyFile(join(target, 'release/glb-viewer'), testBinary)
  await writeFile(driverScript, '#!/bin/sh\nexec npm run desktop:smoke\n', { mode: 0o700 })
  await run(
    'dbus-run-session',
    [
      '--',
      'kwin_wayland',
      '--virtual',
      '--xwayland',
      '--socket',
      'glb-signed-update',
      '--no-lockscreen',
      '--width',
      '1440',
      '--height',
      '1000',
      '--exit-with-session',
      driverScript,
    ],
    {
      env: {
        ...process.env,
        GDK_BACKEND: 'x11',
        GLB_DRIVER_PORT: '4694',
        GLB_SMOKE_UPDATE_ROOT: scratch,
        GLB_VIEWER_BINARY: testBinary,
        APPIMAGE: slot,
      },
    },
  )
  assert.deepEqual(await readFile(slot), next, 'signed update installed the authenticated bytes')
  await run(slot, [])
  await writeFile(slot, old)
  assert.deepEqual(await readFile(slot), old, 'manual rollback restored the original slot')
  await run(slot, [])
  console.log(
    'Signed updater passed: no release, tampered payload, mismatched signed version, verified replacement, and manual rollback.',
  )
} finally {
  server.close()
  await rm(scratch, { recursive: true, force: true })
}
