// Rebuild the native notices from the pinned Linux dependency graphs. The
// second manifest is the source archive for the bundled Tauri media plugin.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const target = 'x86_64-unknown-linux-gnu'
const output = join(root, 'vendor/notices/native-rust-linux.txt')
const supplemental = {
  'alloc-stdlib 0.3.0': ['alloc-stdlib-BSD-3-Clause.txt'],
  'dlopen2 0.8.2': ['dlopen2-MIT.txt'],
  'dlopen2_derive 0.4.3': ['dlopen2-MIT.txt'],
  'libappindicator-sys 0.10.0': [
    'libappindicator-sys-Apache-2.0.txt',
    'libappindicator-sys-MIT.txt',
  ],
  'selectors 0.41.0': ['selectors-MPL-2.0.txt'],
}
const mediaSource =
  'https://github.com/tauri-apps/tauri-gstreamer-plugin/tree/17eb91d8402ed0286ed0be6a086acad8e10e6c15'
const hash = (data) => createHash('sha256').update(data).digest('hex')
const mediaManifest = process.argv[2]
if (!mediaManifest)
  throw new Error('Usage: node scripts/native-notices.mjs /path/to/gst-plugin-tauri/Cargo.toml')

function lockedGraph(manifest) {
  const doc = JSON.parse(
    execFileSync(
      'cargo',
      [
        'metadata',
        '--format-version',
        '1',
        '--locked',
        '--filter-platform',
        target,
        '--manifest-path',
        manifest,
      ],
      { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 },
    ),
  )
  const packages = new Map(doc.packages.map((pkg) => [pkg.id, pkg]))
  const deps = new Map(doc.resolve.nodes.map((node) => [node.id, node.deps]))
  const seen = new Map()
  const visit = (id) => {
    if (seen.has(id)) return
    seen.set(id, packages.get(id))
    for (const dep of deps.get(id) ?? []) {
      if (dep.dep_kinds.some(({ kind }) => kind === null)) visit(dep.pkg)
    }
  }
  visit(doc.resolve.root)
  return seen
}

const viewer = lockedGraph(join(root, 'src-tauri/Cargo.toml'))
const media = lockedGraph(resolve(mediaManifest))
const plugin = [...media.values()].find(({ name }) => name === 'gst-plugin-tauri')
if (plugin?.version !== '0.0.2') throw new Error('The release expects Tauri GStreamer plugin 0.0.2')
const packages = [...new Map([...viewer, ...media]).values()]
  .filter(({ source, name }) => source || name === 'gst-plugin-tauri')
  .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.version.localeCompare(b.version, 'en'))

const licenseTexts = new Map()
const rows = []
const missing = []
for (const pkg of packages) {
  const name = `${pkg.name} ${pkg.version}`
  const source = pkg.source?.startsWith('registry+')
    ? `https://static.crates.io/crates/${pkg.name}/${pkg.name}-${pkg.version}.crate`
    : pkg.name === 'gst-plugin-tauri'
      ? mediaSource
      : pkg.source
  const folder = dirname(pkg.manifest_path)
  const files = (await readdir(folder, { withFileTypes: true })).filter((entry) => entry.isFile())
  const notices = files
    .map(({ name }) => name)
    .filter((name) => /^(?:licen[cs]e|copying|copyright|unlicense|notice)(?:[._-].*)?$/i.test(name))
  if (pkg.license_file && !notices.includes(pkg.license_file)) notices.push(pkg.license_file)
  const refs = []
  const licensePaths = [
    ...notices.sort().map((file) => [folder, file]),
    ...(supplemental[name] ?? []).map((file) => [
      join(root, 'vendor/native-license-supplements'),
      file,
    ]),
  ]
  for (const [directory, entry] of licensePaths) {
    const text = (await readFile(join(directory, entry), 'utf8')).replace(/\r\n/g, '\n').trimEnd()
    const id = hash(text).slice(0, 16)
    const block = licenseTexts.get(id) ?? { text, origins: [] }
    block.origins.push(`${name} (${entry})`)
    licenseTexts.set(id, block)
    refs.push(id)
  }
  if (!refs.length) missing.push(`${name}: ${pkg.license ?? 'no SPDX expression recorded'}`)
  const graphs = [viewer.has(pkg.id) && 'viewer', media.has(pkg.id) && 'media plugin']
    .filter(Boolean)
    .join(' + ')
  rows.push(
    `${name} [${graphs}]\n  Declared: ${pkg.license ?? '(see supplied license file)'}\n  Source: ${source}\n  License texts: ${refs.join(', ')}`,
  )
}

if (missing.length)
  throw new Error(`Native packages without a license text:\n${missing.join('\n')}`)

const header = [
  'GLB Viewer — Linux x86-64 native third-party component notices',
  `Viewer Cargo.lock SHA-256: ${hash(await readFile(join(root, 'src-tauri/Cargo.lock')))}`,
  'Asset media plugin: Tauri gst-plugin-tauri 0.0.2 (commit 17eb91d8402ed0286ed0be6a086acad8e10e6c15)',
  'Asset media plugin x86-64 binary SHA-256: 7e94585bd146e20022df4fee574f10967840bae9ded3b5099a13b182cdb0d2f8',
  'Component lists use both normal Cargo dependency graphs; they can include build-time procedural macros.',
  'The distro supplies shared libraries such as GTK, WebKitGTK and GStreamer separately.',
  'Exact source archives for MPL-covered crates are linked in the inventory below.',
].join('\n')
const texts = [...licenseTexts]
  .map(
    ([id, { origins, text }]) => `=== License ${id} ===\n${origins.sort().join('\n')}\n\n${text}`,
  )
  .join('\n\n')
await writeFile(output, `${header}\n\n${rows.join('\n\n')}\n\n${texts}\n`)
console.log(
  `Wrote ${packages.length} component notices with ${licenseTexts.size} distinct license texts.`,
)
