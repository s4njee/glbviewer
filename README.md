<p align="center">
  <img src="src-tauri/icons/128x128.png" width="72" height="72" alt="">
</p>

<h1 align="center">GLB Viewer</h1>

<p align="center">
  A desktop glTF inspector and look-development tool for three.js projects.
</p>

<p align="center">
  <a href="https://github.com/s4njee/glbviewer/actions/workflows/ci.yml"><img src="https://github.com/s4njee/glbviewer/actions/workflows/ci.yml/badge.svg?branch=main" alt="GitHub Actions CI"></a>
  <a href="https://v2.tauri.app/"><img src="https://img.shields.io/badge/Tauri-2-24C8DB?logo=tauri&amp;logoColor=white" alt="Tauri 2"></a>
  <a href="https://www.solidjs.com/"><img src="https://img.shields.io/badge/SolidJS-frontend-436FA7?logo=solid&amp;logoColor=white" alt="SolidJS frontend"></a>
  <a href="https://threejs.org/"><img src="https://img.shields.io/badge/three.js-WebGL2-20252B?logo=threedotjs&amp;logoColor=white" alt="three.js with WebGL2"></a>
</p>

<p align="center">
  <a href="#downloads"><strong>Download</strong></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a> ·
  <a href="#development">Development</a>
</p>

[![The GLB Viewer desktop app showing the Asteria drone under studio lighting between the scene graph and lighting controls](docs/screenshots/desktop-look.png)](docs/screenshots/desktop-look.png)

Open a model, check how it renders, and bring the look back into your three.js project. GLB Viewer is for inspecting and presenting assets. It doesn’t edit the source model.

## Downloads

| Platform                            | Installer                                                                                                                                                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Linux (x64)**                     | [AppImage](https://github.com/s4njee/glbviewer/releases/latest/download/GLB-Viewer-linux-x64.AppImage) · [Debian package](https://github.com/s4njee/glbviewer/releases/latest/download/GLB-Viewer-linux-x64.deb) |
| **Windows (x64)**                   | [Setup executable](https://github.com/s4njee/glbviewer/releases/latest/download/GLB-Viewer-windows-x64-setup.exe)                                                                                                |
| **macOS (Apple silicon and Intel)** | [Universal disk image](https://github.com/s4njee/glbviewer/releases/latest/download/GLB-Viewer-macos-universal.dmg)                                                                                              |

See the [latest GitHub release](https://github.com/s4njee/glbviewer/releases/latest) for release notes and SHA-256 checksums.

## Features

| Workflow               | What you can do                                                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Open and iterate**   | Import GLB or glTF with sidecar files. On desktop, reload manually or watch the model and its sidecars, keeping the last good preview if an export is incomplete.                        |
| **Inspect an asset**   | Pick a mesh, search the scene tree, frame or isolate a node, and copy its three.js path. See authored transforms, geometry attributes, material slots, and texture color spaces.         |
| **Check asset health** | Run the Khronos glTF Validator locally. Compare static asset counts, estimated texture memory, and preview draw calls. Save a report without filenames or filesystem paths.              |
| **Develop a look**     | Compare A/B looks, adjust studio lights or load an HDR/EXR environment, and preview authored cameras and lights. Save orbit views as bookmarks and generate a three.js setup module.     |
| **Animate and share**  | Scrub clips, break them into keyframes, and export exact-size PNGs or GIF/WebP loops with optional look and view metadata. Save a portable review session with relative file references. |

GLB and glTF are the primary formats. Draco, Meshopt, and KTX2/Basis decode locally. FBX, OBJ, STL, and USDZ are supported as secondary imports and don’t use the glTF sidecar workflow.

## Screenshots

Captured from the running Tauri app on Linux. Click an image to view the full 2880×1920 capture. The Asteria survey drone is an [original procedural showcase asset](scripts/readme-scene.mjs).

### Scene inspection

[![The Asteria model with its ceramic shell selected, filtered scene tree on the left, and node details and asset health on the right](docs/screenshots/desktop-inspection.png)](docs/screenshots/desktop-inspection.png)

Click a mesh or find it by name, then inspect the imported geometry and materials alongside the preview.

### Animation review

[![The Asteria flight-check animation paused above a filmstrip of sampled poses, with animated export options on the right](docs/screenshots/desktop-animation.png)](docs/screenshots/desktop-animation.png)

Break down a clip into selectable poses, step through the filmstrip, or configure a shareable loop.

## Quick start

Use Node.js 22, as in CI, and a WebGL2-capable GPU or browser. For desktop builds, also install Rust and the [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) for your platform. The desktop package has been tested on Linux with WebKitGTK 4.1.

### Desktop

```sh
npm ci
npm run desktop:dev
```

To build and run a self-contained Linux executable with a generated demo and local decoders:

```sh
npm run desktop:release -- --no-bundle -- --locked
./src-tauri/target/release/glb-viewer
```

Build a Debian package with `npm run desktop:release -- --bundles deb -- --locked`. To register the local executable and its icon in your Linux app menu, run `npm run desktop:install-launcher`.

On desktop, **Open model** and single-file exports use native file dialogs. If a glTF uses separate buffers or textures, choose the project folder when prompted. The viewer doesn’t fetch external asset URLs. **Watch** is opt-in and only checks the open model and its authorized sidecars.

### Browser

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Use **Open folder** for glTF projects with nested sidecars. To refresh a model in the browser, reselect or drop the project files.

## Keyboard shortcuts

| Key       | Action                           |
| --------- | -------------------------------- |
| `Space`   | Play or pause the active clip    |
| `←` / `→` | Step through generated keyframes |
| `X`       | Swap A/B looks                   |
| `G`       | Toggle the ground grid           |
| `F`       | Frame the model                  |
| `S`       | Export a quick PNG               |

Drag to orbit, right-drag to pan, and scroll to zoom. For exact dimensions, a specific clip time, or a rendered Studio cyc backdrop, use **Review PNG** instead of the quick export.

## Development

```sh
npm run check           # TypeScript, lint, format, architecture checks, and tests
npm run build:release   # Build the frontend with release-safe assets
npm run browser:smoke   # Run against an already built frontend in Chromium
```

The SolidJS interface and framework-free TypeScript viewer core are shared across desktop and browser builds. Tauri handles native dialogs and filesystem access. The viewer core owns WebGL, loading, and rendering with three.js.

- [Backlog](backlog.md) for planned work
- [Linux release checks](docs/p0-progress.md) and [P1 verification](docs/p1-progress.md) for test coverage and platform limits
- [Desktop release workflow](docs/releases.md) for testing and publishing GitHub downloads
- [Signed updates](docs/signed-updates.md) for building and testing AppImage updates
- [Bundled component notices](docs/notices-inventory.md) for third-party assets and dependencies
- [Screenshot capture guide](docs/screenshots/README.md) for refreshing the live gallery
