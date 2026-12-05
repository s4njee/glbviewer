import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
function httpsURL(name) {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`Set ${name} before building a signed release`)
  const url = new URL(value)
  if (url.protocol !== 'https:' || url.username || url.password || url.hash)
    throw new Error(`${name} must be a public HTTPS URL`)
  return { value, url }
}
const endpoint = httpsURL('GLB_UPDATE_ENDPOINT')
const base = httpsURL('GLB_UPDATE_ARTIFACT_BASE').url
if (base.search || !base.pathname.endsWith('/'))
  throw new Error('GLB_UPDATE_ARTIFACT_BASE must end with a slash and have no query')
const pubkey = process.env.GLB_UPDATE_PUBLIC_KEY?.trim()
if (!pubkey || !process.env.TAURI_SIGNING_PRIVATE_KEY)
  throw new Error('Set GLB_UPDATE_PUBLIC_KEY and TAURI_SIGNING_PRIVATE_KEY for this release')
const arch = { x64: 'x86_64', arm64: 'aarch64' }[process.arch]
if (process.platform !== 'linux' || !arch)
  throw new Error('This release command produces a native Linux AppImage')

const scratch = await mkdtemp(join(tmpdir(), 'glbviewer-signed-release-'))
try {
  const config = join(scratch, 'updater.json')
  await writeFile(
    config,
    JSON.stringify({
      // Tauri seeds the AppDir from its Debian rules. The intentionally hidden
      // compatibility launcher in that profile is not an AppImage launcher.
      bundle: {
        createUpdaterArtifacts: true,
        linux: { deb: { desktopTemplate: 'com.s4njee.glbviewer.desktop' } },
      },
      plugins: {
        updater: {
          pubkey,
          endpoints: [endpoint.value],
          requireSignedVersion: true,
          allowDowngrades: false,
        },
      },
    }),
  )
  const began = Date.now() - 1000
  const build = spawnSync(
    'npm',
    [
      'run',
      'desktop:release',
      '--',
      '--config',
      config,
      '--bundles',
      'appimage',
      '--ci',
      ...(process.argv.includes('--verbose') ? ['--verbose'] : []),
      '--',
      '--locked',
    ],
    { cwd: root, stdio: 'inherit' },
  )
  if (build.status !== 0) throw new Error('Signed AppImage build failed')
  const target = resolve(root, process.env.CARGO_TARGET_DIR ?? 'src-tauri/target')
  const output = join(target, 'release/bundle/appimage')
  const images = (await readdir(output)).filter((name) => name.endsWith('.AppImage'))
  const recent = (
    await Promise.all(
      images.map(async (name) => ((await stat(join(output, name))).mtimeMs >= began ? name : null)),
    )
  ).filter(Boolean)
  if (recent.length !== 1) throw new Error('Expected exactly one new signed AppImage')
  const artifact = recent[0]
  const signature = (await readFile(join(output, `${artifact}.sig`), 'utf8')).trim()
  const notes = await readFile(join(root, 'docs/release-notes.md'), 'utf8')
  const { version } = JSON.parse(await readFile(join(root, 'src-tauri/tauri.conf.json'), 'utf8'))
  if (!signature) throw new Error('The AppImage signature is missing')
  await writeFile(
    join(output, 'latest.json'),
    JSON.stringify(
      {
        version,
        notes,
        pub_date: new Date().toISOString(),
        platforms: {
          [`linux-${arch}`]: { url: new URL(encodeURIComponent(artifact), base).href, signature },
        },
      },
      null,
      2,
    ) + '\n',
  )
  console.log('Signing finished. The AppImage, signature and latest.json are in ' + output)
} finally {
  await rm(scratch, { recursive: true, force: true })
}
