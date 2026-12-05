# Production release progress

The [production backlog](../backlog.md) defines the complete P0 scope. This log records what is implemented and what still needs proof. A successful local build or smoke test is not a release sign-off.

| Item                   | Implemented                                                                                                                                                                                                                      | Remaining verification or work                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| P0-01 imports          | Scoped sidecars, path-free shareable diagnostics, and native GTK project folder selection and cancellation. Browser and packaged tests reject malformed inputs and distinguish incomplete assets.                                | New advertised configurations should run the same import gate.                                                                     |
| P0-02 compression      | Local Draco, Meshopt, and KTX2/Basis fixtures render in Chrome and packaged WebKitGTK. The Basis transcoder does not need JavaScript eval. Import diagnostics distinguish unsupported required and optional extensions.          | Run on future advertised runtimes and test additional Basis variants.                                                              |
| P0-03 three.js handoff | Versioned look JSON and reference replays in clean Vite projects match the fitted perspective and authored orthographic views. Tested placement, camera, studio lighting, shadows, and color treatment directly.                 | Procedural environments and material overrides remain documented limits of the generated module.                                   |
| P0-04 recovery         | 20 model swaps, four cancelled exports, and real WebGL loss and recovery passed. Hardware-backed Chrome and the packaged app have small, representative, and stress baselines.                                                   | Historical timings are machine-specific. Repeat the gate when renderer or decoder versions change.                                 |
| P0-05 release          | Clean Ubuntu 24.04 install, real 0.1.0 → 0.1.1 settings migration, rollback and uninstall passed offline. The packaged desktop ID matches the KDE Wayland app ID. Native license/source notices are bundled.                     | The public build uses an original blue cube instead of the supplied reference artwork. See GitHub Actions for hosted build status. |
| P0-06 accessibility    | Scene buttons, descriptive names, status announcements, reduced-motion handling, exact value inputs, and an Open-to-PNG keyboard flow with focus restoration at the 1000 × 620 minimum window size and 2× scale in GTK/XWayland. | Complete a screen-reader pass.                                                                                                     |

## Run the packaged smoke locally

The smoke fixtures are original generated assets. The suite does not depend on the workspace’s demo model. It drives a real WebKitGTK webview and checks visible texture colors, nested sidecars, animation clips, partial and failed imports, and the three compression formats below. Its file-set tests inject browser File objects, which does not replace checking the native Open and Save dialogs.

On a Linux machine with a graphical session, install Tauri’s [development prerequisites](https://v2.tauri.app/start/prerequisites/) and the [Tauri WebDriver prerequisites](https://v2.tauri.app/develop/tests/webdriver/manual-setup/), then run:

```sh
npm run desktop:release -- --no-bundle -- --locked
dbus-run-session -- npm run desktop:smoke
```

The dedicated D-Bus session prevents the smoke app from claiming the same GTK application instance as an already open viewer. For clean-release verification, run the packaged app from an actual installer as well. The CI job runs under Xvfb, so it does not replace a KDE/Wayland test.

## Browser and three.js reference smoke

Run `npm run build:release` then `npm run browser:smoke` with Chrome installed. Set `GLB_SMOKE_CHROME` to override the default `google-chrome-stable` command. The browser smoke additionally copies generated JavaScript into a separate Vite project and compares the rendered fixture with the viewer. Both fitted perspective and authored orthographic runs measured a mean RGBA difference of `0.000/255` with editor overlays disabled, in SwiftShader and on the AMD GPU. That is one reference render, not a promise of identical output across GPUs, lighting presets, or three.js versions.

The smoke decodes the exported PNG, GIF, and WebP with the browser's image decoder, checking each file's dimensions and the animated files' frame counts.

| Fixture                           | Chrome 157, local release build               | WebKitGTK 2.54.4, Tauri on KDE Wayland        |
| --------------------------------- | --------------------------------------------- | --------------------------------------------- |
| `KHR_draco_mesh_compression`      | Pass, one triangle                            | Pass, one triangle                            |
| `EXT_meshopt_compression`         | Pass, panel geometry and visible PNG colors   | Pass, panel geometry and visible PNG colors   |
| `KHR_texture_basisu` (UASTC KTX2) | Pass, panel geometry and visible Basis colors | Pass, panel geometry and visible Basis colors |

All fixtures load decoders from application assets. The installed app passed the packaged smoke inside an Ubuntu 24.04 container without external networking.

The browser run exercises 20 swaps, four cancelled loop exports, and a `WEBGL_lose_context` loss-and-recovery cycle. With an actual AMD Raphael integrated GPU and a Ryzen 9 7900X, Chrome 157 measured 339.4 ms p95 load-to-render and 16.7 ms frame p95 for the tiny swap fixtures. The packaged Wayland run also passed the swaps and recovery. Its renderer identity is masked.

### Representative scene and stress baseline

`GLB_SMOKE_HARDWARE=1 GLB_SMOKE_BENCHMARK=1 npm run browser:smoke` requests a hardware-backed Chrome context and rejects common software and masked renderer names. `GLB_SMOKE_BENCHMARK=1 npm run desktop:smoke` exercises the same workloads in the packaged app. Both alternate the three fixtures, discard the first round, report five load samples and 80 frame intervals per fixture, and check the lifetime of objects created after monitoring starts.

| Fixture        | Triangles | Color maps | AMD Chrome load p50 / p95 (ms) | AMD Chrome frame p50 / p95 / p99 (ms) | Wayland WebKitGTK load p50 / p95 (ms) | Wayland WebKitGTK frame p50 / p95 / p99 (ms) |
| -------------- | --------: | ---------- | ------------------------------ | ------------------------------------- | ------------------------------------- | -------------------------------------------- |
| Small          |         2 | 1 × 2²     | 149.8 / 483.0                  | 16.7 / 16.8 / 16.8                    | 188.6 / 508.8                         | 16 / 22 / 24                                 |
| Representative |   131,072 | 2 × 2048²  | 482.2 / 566.0                  | 16.7 / 16.7 / 16.8                    | 495.8 / 567.2                         | 16 / 23 / 136                                |
| Stress         | 1,179,648 | 4 × 4096²  | 582.6 / 780.9                  | 16.7 / 16.7 / 16.8                    | 1112.4 / 1681.4                       | 16 / 22 / 62                                 |

Stable object deltas in both were three buffers, one program, and 1/2/4 textures for small/representative/stress. Chrome tracked one vertex array per fixture and WebKitGTK two. No additional framebuffers or renderbuffers remained. Load timing includes driver transfer and polling. Chrome ran at a CSS window of 1440 × 873 at 1×, Wayland WebKitGTK at 1440 × 960 at 2×. Object counts are not GPU memory measurements, and timings are not direct cross-engine comparisons or performance targets.

## Release build boundary

Use the release command for candidate artifacts. Do not publish a binary made with the local development build. The release build copies only the approved codec files and a generated demo, while the development build can use a private local demo. This build distinction does not replace a dependency and redistribution audit.

The source tree includes [candidate release notes](release-notes.md) and an [inventory of the included notices](notices-inventory.md). The native dependency audit is separate.

For the offline `.deb` probe, build with `npm run desktop:release -- --bundles deb -- --locked` and build the test image with `docker build -f scripts/Dockerfile.deb-smoke -t glbviewer-offline-smoke:ubuntu-24.04 scripts`. Start the image with `--network none` and make these read-only mounts:

| Local input                                              | Container path            |
| -------------------------------------------------------- | ------------------------- |
| Candidate `.deb`                                         | `/fixture/viewer.deb`     |
| This repository's `scripts`                              | `/probe/scripts`          |
| This repository's `tests/fixtures`                       | `/probe/tests/fixtures`   |
| Linux Node.js binary compatible with Ubuntu 24.04        | `/opt/probe/node`         |
| `tauri-driver` 2.2.0 binary compatible with Ubuntu 24.04 | `/opt/probe/tauri-driver` |

Run `sh /probe/scripts/deb-offline-probe.sh /fixture/viewer.deb` inside the disposable container for a clean install and reopen. To test a real upgrade, also mount the previous release package at `/fixture/previous.deb` and pass that path as the second argument. The local two-package run saved a non-default exposure in 0.1.0, verified its versioned migration and value in 0.1.1, downgraded and read the original look again, then purged the app. The package check verifies the desktop entry, icon, and native notices. A Wayland protocol trace separately observed the matching `com.s4njee.glbviewer` app ID.

## Native keyboard check

On a private X11 display with a window manager and `xdotool`, set `GDK_BACKEND=x11 GTK_USE_PORTAL=0 GLB_SMOKE_NATIVE_DIALOGS=1` for the packaged smoke script. The successful local keyboard run used an isolated XWayland display under KWin. It cancelled a folder dialog, opened a textured project, selected a node by keyboard, paused a clip, and decoded the PNG signature after saving via the real chooser. The workflow also passed at the configured 1000 × 620 CSS-pixel minimum with 2× scale, including focus restoration after cancel and save. Native dialogs are distinct from the packaged Wayland renderer test.
