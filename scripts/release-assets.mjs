import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { copyFile, mkdir, open, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const builds = {
  linux: {
    target: 'x86_64-unknown-linux-gnu',
    assets: [
      ['appimage', '.AppImage', 'GLB-Viewer-linux-x64.AppImage', 'appimage'],
      ['deb', '.deb', 'GLB-Viewer-linux-x64.deb', 'deb'],
    ],
  },
  windows: {
    target: 'x86_64-pc-windows-msvc',
    assets: [['nsis', '-setup.exe', 'GLB-Viewer-windows-x64-setup.exe', 'exe']],
  },
  macos: {
    target: 'universal-apple-darwin',
    assets: [['dmg', '.dmg', 'GLB-Viewer-macos-universal.dmg', 'dmg']],
  },
}

async function checkType(path, type) {
  const file = await open(path, 'r')
  try {
    const { size } = await file.stat()
    assert(size > 65536, `Release package is unexpectedly small: ${path}`)
    const header = Buffer.alloc(16)
    await file.read(header, 0, header.length, type === 'dmg' ? size - 512 : 0)
    if (type === 'appimage') {
      assert.equal(header.toString('hex', 0, 4), '7f454c46', path)
      assert.equal(header.toString('ascii', 8, 10), 'AI', path)
    } else if (type === 'deb') assert.equal(header.toString('ascii', 0, 8), '!<arch>\n', path)
    else if (type === 'exe') assert.equal(header.toString('ascii', 0, 2), 'MZ', path)
    else if (type === 'dmg') assert.equal(header.toString('ascii', 0, 4), 'koly', path)
  } finally {
    await file.close()
  }
}

const [command, input, output] = process.argv.slice(2)
if (command === 'version') {
  const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'))
  const [tauri, pkg, lock, rust] = await Promise.all([
    readJson('src-tauri/tauri.conf.json'),
    readJson('package.json'),
    readJson('package-lock.json'),
    readFile('src-tauri/Cargo.toml', 'utf8'),
  ])
  const version = tauri.version
  assert.match(version, /^\d+\.\d+\.\d+$/)
  assert.equal(pkg.version, version, 'package.json version')
  assert.equal(lock.packages[''].version, version, 'package-lock.json version')
  assert.equal(rust.match(/^version = "([^"]+)"/m)?.[1], version, 'Cargo.toml version')
  if (input)
    assert.equal(input, `v${version}`, 'The release tag must match the application version')
  console.log(`Release version ${version}`)
} else if (command === 'stage') {
  assert(
    Object.hasOwn(builds, input) && output,
    'Usage: release-assets.mjs stage <platform> <directory>',
  )
  const { target, assets } = builds[input]
  await mkdir(output, { recursive: true })
  for (const [bundle, suffix, name, type] of assets) {
    const directory = join('src-tauri', 'target', target, 'release', 'bundle', bundle)
    const matches = (await readdir(directory)).filter((file) => file.endsWith(suffix))
    assert.equal(matches.length, 1, `Expected one ${suffix} package in ${directory}`)
    const path = join(directory, matches[0])
    await checkType(path, type)
    await copyFile(path, join(output, name))
    console.log(`Staged ${name}`)
  }
} else if (command === 'manifest') {
  assert(input, 'Usage: release-assets.mjs manifest <directory>')
  const lines = []
  const assets = Object.values(builds).flatMap(({ assets }) => assets)
  assert.deepEqual(
    (await readdir(input)).sort(),
    assets.map(([, , name]) => name).sort(),
    'Unexpected or missing release downloads',
  )
  for (const [, , name, type] of assets) {
    const path = join(input, name)
    await checkType(path, type)
    const hash = createHash('sha256')
    for await (const chunk of createReadStream(path)) hash.update(chunk)
    lines.push(`${hash.digest('hex')}  ${name}`)
  }
  await writeFile(join(input, 'SHA256SUMS.txt'), lines.join('\n') + '\n')
} else {
  throw new Error('Expected a version, stage or manifest command')
}
