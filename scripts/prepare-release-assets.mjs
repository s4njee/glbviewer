// Build an allowlisted public directory. The normal local build can use private
// demos, but release artifacts must never copy the workspace's public folder wholesale.
import './vendor-draco.mjs'
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeSmokeFixtures } from './make-smoke-fixtures.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const target = join(root, 'public-release')
const scratch = await mkdtemp(join(tmpdir(), 'glbviewer-release-'))
const codecs = [
  'draco/draco_decoder.js',
  'draco/draco_decoder.wasm',
  'draco/draco_wasm_wrapper.js',
  'basis/basis_transcoder.js',
  'basis/basis_transcoder.wasm',
  'basis/LICENSE-Basis.txt',
  'basis/LICENSE-Emscripten.txt',
  'basis/LICENSE-Zstandard.txt',
]
const npmNotices = {
  'three-MIT.txt': 'three/LICENSE',
  'solid-MIT.txt': 'solid-js/LICENSE',
  'csstype-MIT.txt': 'csstype/LICENSE',
  'seroval-MIT.txt': 'seroval/LICENSE',
  'seroval-plugins-MIT.txt': 'seroval-plugins/LICENSE',
  'ibm-plex-sans.txt': '@fontsource/ibm-plex-sans/LICENSE',
  'ibm-plex-mono.txt': '@fontsource/ibm-plex-mono/LICENSE',
  'tauri-api-MIT.txt': '@tauri-apps/api/LICENSE-MIT',
  'tauri-api-Apache-2.0.txt': '@tauri-apps/api/LICENSE-APACHE-2.0',
  'tauri-dialog.spdx': '@tauri-apps/plugin-dialog/LICENSE.spdx',
  'tauri-fs.spdx': '@tauri-apps/plugin-fs/LICENSE.spdx',
  'tauri-updater.spdx': '@tauri-apps/plugin-updater/LICENSE.spdx',
  'gltf-validator-Apache-2.0.txt': 'gltf-validator/LICENSE',
  'gltf-validator-NOTICES.txt': 'gltf-validator/NOTICES',
}

try {
  const native = await readFile(join(root, 'vendor', 'notices', 'native-rust-linux.txt'), 'utf8')
  const lock = await readFile(join(root, 'src-tauri', 'Cargo.lock'))
  const lockHash = createHash('sha256').update(lock).digest('hex')
  if (!native.split(/\r?\n/).includes(`Viewer Cargo.lock SHA-256: ${lockHash}`)) {
    throw new Error(
      'Update the Linux Rust notices for the current Cargo.lock using scripts/native-notices.mjs.',
    )
  }
  const fixture = await writeSmokeFixtures(scratch)
  await rm(target, { recursive: true, force: true })
  await mkdir(join(target, 'draco'), { recursive: true })
  await mkdir(join(target, 'basis'), { recursive: true })
  const notices = join(target, 'notices')
  await cp(join(root, 'vendor', 'notices'), notices, { recursive: true })
  await Promise.all([
    ...codecs.map((codec) => cp(join(root, 'public', codec), join(target, codec))),
    cp(fixture.embedded, join(target, 'release-demo.glb')),
    cp(join(root, 'docs', 'notices-inventory.md'), join(notices, 'README.md')),
    cp(join(root, 'docs', 'release-notes.md'), join(notices, 'release-notes.md')),
    ...codecs
      .filter((path) => path.startsWith('basis/LICENSE'))
      .map((path) => cp(join(root, 'public', path), join(notices, path.slice('basis/'.length)))),
    ...Object.entries(npmNotices).map(([name, path]) =>
      cp(join(root, 'node_modules', path), join(notices, name)),
    ),
  ])
} finally {
  await rm(scratch, { recursive: true, force: true })
}
