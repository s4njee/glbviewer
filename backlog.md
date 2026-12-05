# GLB Viewer production backlog

**Product goal.** Make this the tool you open next to a three.js scene to inspect an asset, diagnose why it looks wrong, iterate on a look, and carry the result back into code. The viewer stays non-destructive. It can help stage a shot without becoming a scene editor or rewriting the source model.

**Starting point.** The browser viewer and local Tauri build had a scene tree, model statistics, lighting and material controls, animation and keyframe previews, A/B looks, and PNG/GIF/WebP exports. This backlog captures the gaps identified at that point. The implementation notes track what has since landed, what passed on the tested Linux setup, and what still blocks release. [Viewer features](README.md#features) · [P0 progress](docs/p0-progress.md)

This is the active backlog. The [original browser-viewer backlog](docs/backlog-original.md) is preserved as historical context. The [original plan](plan.md) remains the design record.

## P0 — Before the first public release

### P0-01 — Make glTF imports dependable and explain partial failures

**Why first.** An asset with a missing texture can look like bad lighting or bad art. That ambiguity is more costly than an obvious load error. [glTF loader](src/viewer/loader.ts)

- Open self-contained GLBs and file sets with external buffers or images. Resolve references within the user-selected project folder or browser file set, including nested paths, spaces, and Unicode. Both GLB and JSON glTF can reference external assets. Ask for the missing files or folder if needed. [glTF 2.0 resource rules](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html)
- Show progress where available, distinguish a usable scene with warnings from a failed import, and list exact missing resources or unsupported required extensions. Keep the last good scene on cancel, rapid reopen, or failed replacement.
- Keep local imports offline by default. Do not auto-fetch remote references or read outside the selected directory. Make opt-in support reports shareable without exposing full local paths.

**Done when** a known textured model, a model with sidecars, an incomplete file set, and a malformed model each produce the right result in the browser and the packaged app. Missing color textures must never result in an unqualified “loaded” message.

### P0-02 — Match the three.js asset pipeline for compressed glTF

Retain Draco support and add Meshopt geometry and KTX2/Basis Universal textures. Bundle the decoders and transcoders locally and run KTX2 capability detection against the active renderer. Publish a concise support matrix. Distinguish an unsupported optional extension with a usable fallback from one required to render. [three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) · [three.js KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html)

**Done when** representative Draco, Meshopt, and KTX2 fixtures load without network access and show the expected geometry and color textures on every advertised runtime. Unsupported cases give a useful compatibility message. Keep FBX, OBJ, STL, and USDZ as secondary formats with documented limits.

### P0-03 — Reproduce a viewer look in a real three.js scene

Start with **Copy three.js setup** and a small versioned **look JSON** import/export. Use the installed three.js revision as the compatibility baseline and validate imported values before applying them. Keep reusable lighting and render settings separate from optional view settings such as camera and target. [Current look schema](src/state/look.ts) · [three.js renderer settings](https://threejs.org/docs/pages/WebGLRenderer.html)

- Emit only what the snippet can reproduce in a plain three.js project. Start with lights, supported environment and background settings, renderer output color space, tone mapping, exposure, camera, and shadows. Call out preview-only helpers or backgrounds. Use placeholders or project-relative asset references, never machine-specific paths.
- Offer **Original coordinates** and **Fit for preview**. The current importer recenters the model root and sets mesh shadow flags. Move preview placement to a wrapper and keep authored transforms and names intact. Make preview shadow and placement policies explicit in the handoff. [Current model installation](src/viewer/Viewer.ts)

**Done when** a clean Vite + three.js reference project can paste a generated setup and reproduce a fixture’s framing, lighting, and color treatment on the same tested renderer. Verify settings and transforms directly and use a rendered reference. Do not promise pixel-identical output across GPUs or three.js revisions.

### P0-04 — Keep an all-day session responsive and recoverable

- Make ownership explicit for imported textures, decoded images, geometries, materials, skeleton resources, and export scratch resources. Release superseded loads and replaced models without disposing shared resources still in use. [three.js GLTFLoader resource notes](https://threejs.org/docs/pages/GLTFLoader.html)
- Handle unavailable WebGL2, lost context, oversized inputs, and export failure with useful messages. Recover the look and camera after a recoverable renderer interruption, or offer a clear reload action.
- Make long exports cancellable with progress. Restore viewport sizing, camera, and playback after cancel or write failure. Distinguish a successful export from a partially written batch.

**Done when** a documented 20-swap test and repeated cancelled exports show no sustained growth in owned resources after warm-up, and a simulated context loss gives a usable recovery path. Record load time, frame-time percentiles, and renderer resource counts for small, representative, and stress fixtures on named reference hardware. Treat counts as counts, not GPU byte measurements. [three.js renderer metrics](https://threejs.org/docs/pages/WebGLRenderer.html)

### P0-05 — Ship an installer with a packaged-app release gate

- Start with a Linux package validated on named distro and WebKitGTK versions, including KDE/Wayland. Verify install, launch, icon, native file dialogs, offline demo and decoders, saving, upgrade, and uninstall on a clean machine or VM. Add Windows and macOS only when their actual webviews, installers, and applicable signing or notarization paths are tested. [Tauri distribution](https://v2.tauri.app/distribute/) · [Tauri webviews](https://v2.tauri.app/reference/webview-versions/)
- Run browser and packaged-app smoke tests in release CI or a documented release gate. Test real rendering and prior regressions such as embedded textures blocked by policy, unreadable dropdowns in a light desktop theme, and launchers that fail to attach to the window. Assert that PNG, GIF, and WebP outputs decode with the expected dimensions and frame counts where supported. [Tauri WebDriver testing](https://v2.tauri.app/develop/tests/webdriver/)
- Audit redistribution rights for the bundled demo, fonts, decoders, icons, and third-party components. Verify the current demo’s provenance before including it in public builds, or replace it with an original or clearly redistributable fixture. Ship notices, versioned artifacts, release notes, and a rollback download.

**Done when** someone can install the advertised artifact, reproduce the documented workflow offline, and upgrade without losing saved settings unexpectedly. No platform is listed as supported based on a local dev run alone.

### P0-06 — Finish the core keyboard and accessibility paths

Make Open, scene-tree navigation, select/isolate/show-all, animation controls, and Export usable without a mouse. Keep focus visible, return it to the right control after dialogs, announce errors and completed exports, and allow precise numeric entry for common settings. Respect reduced-motion settings or offer a non-autoplay preference.

**Done when** a keyboard-only pass and a screen-reader smoke test can open a model, inspect a node, pause a clip, and save a PNG. Check the flow at the supported minimum window size and a high-DPI scale.

## P1 — Make it a daily three.js companion

See the [P1 release notes and verification](docs/p1-progress.md) for the current implementation and remaining release setup.

| ID    | Feature                                         | What makes it worth shipping                                                                                                                                                                                                                                                                                                                                          |
| ----- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1-01 | **Reload, file watching, and recent projects**  | Start with Reload, then optional desktop watching for the selected model and dependencies. Debounce save bursts, tolerate atomic replacement, and keep the last good frame on a failed re-export. Preserve camera, look, and active clip when compatible. Let users clear recent files. Builds on P0-01.                                                              |
| P1-02 | **Find and inspect the thing you’re debugging** | Click a mesh to select it in a searchable, collapsible scene tree and frame it. Copy its node path or name for use in three.js. Show authored local and world transforms, bounds and pivot, geometry attributes, material slots, and texture size and color space. Distinguish authored values from overrides.                                                        |
| P1-03 | **Asset health and graphics budgets**           | Run the Khronos validator locally for glTF and combine its findings with viewer-specific checks. Report actionable issues with paths to affected nodes or materials. Separate asset counts from live draw calls and label texture memory estimates. Copy or save a privacy-conscious report. [Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator) |
| P1-04 | **Match project lighting and cameras**          | Load a project HDR/EXR environment, preview model-authored cameras and lights separately from the viewer rig, and add named camera bookmarks. Keep backgrounds separate from lighting and carry project-relative references into the P0 handoff.                                                                                                                      |
| P1-05 | **Reproducible review exports**                 | Set exact width, height, aspect, transparent or rendered background, and overlay inclusion. Offer a deterministic clip and time for stills and explicit duration and FPS for loops. Include the rendered version of the studio backdrop when requested. Attach look and view JSON optionally.                                                                         |
| P1-06 | **Portable review sessions**                    | Save a versioned session with model references, active look, camera bookmarks, and clip state. Support missing-file relink and migration from older schemas. Keep sessions separate from portable looks so a look can be reused without sharing project paths.                                                                                                        |
| P1-07 | **Signed updates once releases are repeatable** | Add an explicit update flow with release notes and an offline/manual fallback. Test acceptance of valid releases and rejection of invalid updates. Rehearse recovery from a bad release before enabling automatic delivery. [Tauri updater signing](https://v2.tauri.app/plugin/updater/)                                                                             |

## P2 — Expand only after the core loop earns it

- **A/B split or wipe.** Compare two looks on the same asset before taking on two independently loaded models. Synchronize camera and animation time for meaningful comparisons.
- **Targeted debug modes.** UV checker, normals/tangents, and overdraw or wireframe overlays should answer specific questions from real projects.
- **Three.js dev-server companion.** Consider a small Vite integration or local project adapter if file watching and copyable setup prove insufficient. Do not require a bridge for normal use.
- **Defer** mesh editing, scene timelines, arbitrary JavaScript execution inside the viewer, cloud asset management, WebXR, and more import formats. Revisit only when a demonstrated workflow justifies the maintenance and release cost.

## Start here

1. **Establish the release smoke loop.** Port the manual desktop checks into a repeatable test on the target KDE/Wayland setup. Add redistributable fixtures for textured GLB, sidecar glTF, multiple clips, compressed assets, invalid input, and a stress model.
2. **Close the import gap.** Build the resolver and structured diagnostics first, then add offline Meshopt and KTX2. Use the same fixtures to establish the long-session baseline and test repeated reloads.
3. **Ship one end-to-end three.js workflow.** Open an asset, inspect it in original coordinates, tune a look, copy the setup into a clean project, and save a matching reference PNG. Turn that workflow into the quickstart and release acceptance test.

The first release is ready when that workflow passes from a **clean installation** on every platform we advertise, including a useful failure when an asset is incomplete. File watching and richer export options can follow without blocking the first release.
