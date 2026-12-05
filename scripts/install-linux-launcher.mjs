import { constants } from 'node:fs'
import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'linux') throw new Error('This launcher is for Linux.')

const desktopRoot = fileURLToPath(new URL('../src-tauri/', import.meta.url))
const { identifier, productName } = JSON.parse(
  await readFile(join(desktopRoot, 'tauri.conf.json'), 'utf8'),
)
const binary = join(desktopRoot, 'target', 'release', 'glb-viewer')
await access(binary, constants.X_OK).catch(() => {
  throw new Error('Build the release first with npm run desktop:build.')
})

const dataHome = process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share')
const applications = join(dataHome, 'applications')
const iconTheme = join(dataHome, 'icons', 'hicolor')
const icons = {
  '32x32': '32x32.png',
  '64x64': '64x64.png',
  '128x128': '128x128.png',
  '256x256': '128x128@2x.png',
  '512x512': 'icon.png',
  scalable: 'source.svg',
}

await Promise.all(
  Object.entries(icons).map(async ([size, icon]) => {
    const directory = join(iconTheme, size, 'apps')
    await mkdir(directory, { recursive: true })
    await copyFile(
      join(desktopRoot, 'icons', icon),
      join(directory, `${identifier}.${size === 'scalable' ? 'svg' : 'png'}`),
    )
  }),
)

// The desktop-entry string parser unescapes the value before Exec is tokenized.
const exec = binary
  .replace(/["`$\\]/g, '\\$&')
  .replaceAll('\\', '\\\\')
  .replaceAll('%', '%%')
const launcher = join(applications, `${identifier}.desktop`)
await mkdir(applications, { recursive: true })
await writeFile(
  launcher,
  [
    '[Desktop Entry]',
    'Type=Application',
    `Name=${productName}`,
    'Comment=View and present 3D models',
    `Exec="${exec}"`,
    `Icon=${identifier}`,
    `StartupWMClass=${identifier}`,
    'Terminal=false',
    'Categories=Graphics;3DGraphics;',
    '',
  ].join('\n'),
)
console.log(`Installed ${launcher}`)
