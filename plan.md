# GLB Viewer — v1 Product and Implementation Plan

> Derived from [`design_handoff_glb_viewer/README.md`](design_handoff_glb_viewer/README.md) and the reference implementation in
> [`design_handoff_glb_viewer/GLB Viewer.dc.html`](design_handoff_glb_viewer/GLB%20Viewer.dc.html).
> Story-level breakdown lives in [`scrum.md`](scrum.md).
>
> **The reference file is the source of truth for numbers.** This plan is the source of truth for
> structure, sequencing, and the decisions the handoff deliberately left open.

---

## Quick start (development)

```sh
npm ci
npm run dev        # Vite dev server
npm run build      # production bundle
npm run check      # tsc --noEmit + eslint --max-warnings 0 + prettier --check + vitest run
```

Prerequisites: Node 22+. No backend, no database, no network at runtime.

---

## 1. Product Definition

GLB Viewer is a **desktop, browser-based, single-page glTF/GLB inspector** built for showing models
to clients. It presents a DCC-style three-pane workspace: a scene-graph tree on the left, a
three.js viewport in the middle, and a dense properties inspector on the right, over a persistent
status bar.

The product thesis, stated plainly: **the lighting and environment controls are the feature.**
Everything else — the tree, the stats, the animation dock — exists to support the act of making a
model look right on someone else's screen, quickly, without leaving the browser. Two design
consequences follow and are treated as non-negotiable throughout this plan:

1. **A "look" is portable; a camera is not.** The A/B compare and saved-look features capture
   environment, lights, shadows, and tone mapping — never the camera or the model. This is what
   makes side-by-side lighting comparison meaningful.
2. **Every distance is expressed in units of `r`**, the model's bounding-sphere radius. A rig that
   flatters a 2 cm ring must flatter a 40 m building without the operator touching a slider.

v1 is intentionally not a full 3D editor. There is no per-material editing, no post-processing
stack, no UV inspector, and no persistence beyond `localStorage`.

---

## 2. Settled v1 Decisions

These resolve the choices the handoff left to the implementer. Each is binding for v1; changing one
means updating this section and the affected stories.

| # | Decision | Rationale |
|---|---|---|
| D1 | **SolidJS + TypeScript + Vite**, `strict` mode | Fine-grained reactivity satisfies the handoff's hardest constraint structurally: a signal write updates one control's text node and cannot re-render the viewport host, so the "never re-create the renderer" rule is enforced by the framework rather than by discipline. |
| D2 | **Standalone app first**, viewer core kept framework-free | The full-page tool ships first; the embeddable component (§12 of the handoff) becomes a cheap packaging epic later because `src/viewer/` never imports Solid. |
| D3 | **three.js pinned to 0.184.x via npm**, not a CDN | Reproducible builds and offline operation. `RoomEnvironment`, `GLTFLoader`, `DRACOLoader`, and `OrbitControls` come from `three/examples/jsm/`. |
| D4 | **Draco decoder vendored into `public/draco/`** from the three package, not loaded from `gstatic.com` | The handoff names a CDN URL; a client demo must not break because a corporate network blocks Google. The decoder version is then locked to the three version we ship. **Vendored version:** the decoder copy shipped with `three@0.184.0`, copied to `public/draco/` by `scripts/vendor-draco.mjs` on `predev`/`prebuild`. |
| D5 | **Fonts bundled locally** (`@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`), weights 400/500 only | Same reason as D4; also avoids a FOUT on a dense UI where numeric columns must not reflow. |
| D6 | **One `WebGLRenderer` for the page lifetime.** The canvas is created imperatively by the viewer core and appended to a host `<div>` that Solid never re-renders | Directly from the handoff. Enforced by an `onMount`-only mount path and a lint rule banning `three` imports outside `src/viewer/`. |
| D7 | **All scene mutation funnels through six idempotent appliers**: `applyEnv`, `applyLights`, `applyShadow`, `applyRender`, `applyMat`, `applyCam` | Presets, A/B restore, and saved looks all replay the same code path as a slider drag. Nothing may assign to a three.js object outside an applier. |
| D8 | **HUD readouts bypass reactivity** — written directly to `[data-hud]` DOM nodes on a ~0.4 s accumulator | 60 Hz reactive writes drop frames on large models. Live values (fps, draw calls, scrub position) are not state. |
| D9 | **State is one flat store**, mirroring the reference's single state object, with `LOOK_KEYS` as an explicit exported tuple | A flat store makes snapshot/restore a `pick()`. Deriving the look key set from a typed tuple means adding a light control without updating A/B is a compile error. |
| D10 | **Desktop only.** No responsive breakpoints; no mobile or touch support | Stated in the handoff. Below ~1100 px the tool is unusable and that is accepted. |
| D11 | **No router, no backend, no analytics.** Persistence is `localStorage` under `glbview.looks`, every access wrapped in `try/catch` | Storage may be disabled or full; a failed save must degrade to a status-bar message, never an exception. |
| D12 | **Vitest for logic, Playwright for smoke.** WebGL-dependent assertions are limited to a single "it boots and renders a non-blank frame" check | Headless WebGL is the flakiest thing in this project; the math that matters (az/el positioning, `r` normalization, look snapshot, number formatting) is pure and tested without a GPU. |

---

## 3. v1 Scope

### Included

- Three-pane desktop shell: 38 px header, `238px / 1fr / 292px` middle row, 24 px status bar
- Single-instance three.js viewport with `ResizeObserver`-driven sizing and an axis gizmo
- `.glb` / `.gltf` loading from a file picker **and** from a drop anywhere on the app root, with Draco support
- Procedural demo scene on boot, and a button to recall it
- Scene-graph tree with selection, bounding-box display, per-node isolate, and per-node visibility
- Statistics panel: triangles, vertices, meshes, materials, textures, file size, live fps, draw calls
- Bounding-box readout: x / y / z extents plus diagonal, 3 dp
- Environment: Studio (`RoomEnvironment`) plus four procedurally painted equirect presets, plus None; intensity, rotation, blur
- Background modes: Env, flat Color, and Studio cyc (CSS radial gradient behind a transparent canvas)
- Three-light rig (key / fill / rim) plus ambient, each positioned by azimuth / elevation / distance-multiplier, each with an on/off toggle and a color swatch; optional wireframe position helpers
- Shadows: key-light shadow map at three quality tiers, radius and bias, a `ShadowMaterial` catcher, and an independent radial-gradient contact shadow
- Ground grid sized to the model
- Tone mapping: seven curves, exposure 0–3
- Six lighting rig presets: Three-point, Product (default), Technical, Daylight, Night rim, Dramatic
- Material override: Original (with metalness/roughness offsets), Clay, Wireframe, Matcap, Normals, Unlit
- Camera: perspective (focal length in mm) / orthographic, six canned views, Frame, turntable
- Animation dock (only when the file has clips): play/pause, clip select, scrub, time readout, speed
- A/B compare with two in-memory look slots and a colored slot badge
- Named saved looks persisted to `localStorage`
- PNG export at up to 3× pixel ratio, downloaded as `<modelname>-<slot>.png`
- Keyboard shortcuts: `space` play/pause, `x` swap A/B, `g` grid, `f` frame, `s` PNG
- Semantic status-bar messaging with a permanent shortcut legend

### Explicitly excluded from v1

Deferred with intent, not forgotten. These come from the handoff's own "Not built" list plus the
decisions above:

- Post-processing (SSAO, bloom, DOF)
- UV / texture inspector
- Per-material editing, as distinct from the global override
- KTX2 and Meshopt compression support
- glTF material variants, and cameras authored in the file
- Turntable video export
- URL-shareable state
- Responsive / mobile / touch layouts
- Any backend, account system, or server-side persistence
- Multi-model scenes, model transforms, or any authoring capability

The embeddable-component packaging (Epic 11) sits deliberately at the boundary: it is planned and
scoped, but it ships after the standalone tool is usable.

---

## 4. Target Environment

Evergreen desktop Chrome, Edge, Firefox, and Safari 16.4+ on a machine with a real GPU. WebGL2
required. Minimum practical viewport is 1100 px wide.

Two platform notes with implementation consequences:

- **oklch** is used for accents and semantic colors so nudged values stay in gamut. Supported in all
  target browsers; there is no fallback ramp and none is planned.
- **`preserveDrawingBuffer: true`** is required for PNG export and costs a small amount of
  per-frame performance on some drivers. This is an accepted trade — export is a headline feature.

The app must run from a `file://` URL or any static host with no network access. That constraint
drives D3, D4, and D5.

---

## 5. Architecture

```text
                    ┌─────────────────────────────────────────┐
                    │  Solid UI  (src/ui/)                     │
                    │  header · tree · inspector · dock · bar  │
                    └───────────────┬─────────────────────────┘
                                    │ reads signals, calls setters
                                    v
                    ┌─────────────────────────────────────────┐
                    │  Store  (src/state/)                     │
                    │  flat signal store · LOOK_KEYS           │
                    │  A/B slots · localStorage presets        │
                    └───────────────┬─────────────────────────┘
                                    │ every write ends in exactly one applier
                                    v
   ┌────────────────────────────────────────────────────────────────────┐
   │  Viewer core  (src/viewer/)  — zero framework imports              │
   │                                                                    │
   │  appliers:  applyEnv · applyLights · applyShadow                   │
   │             applyRender · applyMat · applyCam                      │
   │                                                                    │
   │  renderer (single WebGLRenderer)                                   │
   │  cameras (persp ⇄ ortho, synced) · OrbitControls                   │
   │  lights (az/el/dist · r-normalized) · environment (PMREM)          │
   │  ground (grid · catcher · contact) · materials (cached overrides)  │
   │  loader (GLTF + Draco) · graph · animation · stats · gizmo         │
   │                                                                    │
   │  render loop  ──► HUD writer ──► [data-hud] DOM nodes (~2.5 Hz)    │
   └────────────────────────────────────────────────────────────────────┘
```

Two rules make this diagram real rather than aspirational:

- **The UI never touches three.js.** A lint rule restricts `three` imports to `src/viewer/**`.
- **The viewer never touches Solid.** `src/viewer/**` may not import `solid-js`. It exposes a plain
  class with typed methods and a callback for status/stat pushes.

The consequence is that the render loop contains no framework work at all, and the embeddable
component in Epic 11 is a thin wrapper rather than a rewrite.

### Module layout

```text
public/
  draco/                        vendored decoder (D4)
src/
  main.tsx                      mount only
  App.tsx                       grid shell, keyboard handler, drop target
  state/
    store.ts                    flat store + typed setters
    look.ts                     LOOK_KEYS tuple, snapshot(), restore()
    slots.ts                    A/B slot machine
    presets.ts                  localStorage persistence, try/catch wrapped
    defaults.ts                 initial state, mirrors the reference exactly
  viewer/                       framework-free (D2)
    Viewer.ts                   boot · loop · dispose · public API
    renderer.ts                 WebGLRenderer setup, ResizeObserver
    cameras.ts                  persp/ortho pair, sync, canned views, frame
    lights.ts                   key/fill/rim/ambient, az-el-dist placement
    environment.ts              RoomEnvironment + procedural equirects + PMREM
    ground.ts                   grid, shadow catcher, contact shadow
    shadows.ts                  quality tiers, camera refit, map disposal
    materials.ts                override modes, _orig/_m0/_r0 caching
    gizmo.ts                    scissored mini-scene, bottom-right
    loader.ts                   GLTF + Draco, install pipeline, disposal
    demoScene.ts                plinth · torus knot · sphere · cube
    graph.ts                    flatten, isolate, per-node visibility
    animation.ts                AnimationMixer, clips, scrub
    stats.ts                    counts, fps, draw calls, bbox, formatting
    exportPng.ts                pixel-ratio bump, toDataURL, restore
    appliers.ts                 the six appliers (D7)
    types.ts                    ViewerState, SceneNode, Stats
  ui/
    Header.tsx                  brand, open, demo, filename, A/B, store, frame, export
    Viewport.tsx                canvas host, view buttons, slot badge, drop overlay, empty state
    SceneGraphPanel.tsx         tree, show all
    StatsPanel.tsx              statistics + bounding box (HUD-bound)
    InspectorPanel.tsx          section stack
    AnimationDock.tsx           conditional on hasClips
    StatusBar.tsx               message + shortcut legend
    sections/                   Environment · LightingRig · ShadowsGround
                                ToneMapping · MaterialOverride · Camera · SavedLooks
    controls/                   Chip · Toggle · SliderRow · ColorRow · Section · Segmented
  presets/
    rigs.ts                     the six lighting rigs
  styles/
    tokens.css                  §3 of the handoff, verbatim
    controls.css                restyled range and color inputs, scrollbars
    globals.css                 reset, fonts, root grid
```

### Frontend conventions

- SolidJS with TypeScript `strict`; ESLint (`--max-warnings 0`) and Prettier
- All colors come from CSS custom properties in `tokens.css` — no literal hex in components
- Numeric readouts use IBM Plex Mono so columns do not jitter during a slider drag
- Controls are custom-built; no UI component library
- `user-select: none` on the root, `overflow: hidden` on `html, body`

---

## 6. State Model

One flat store, mirroring the reference's `initState()` field-for-field so the handoff's numbers
transfer without translation:

| Group | Keys |
|---|---|
| Session | `fileName`, `status`, `statusKind`, `empty`, `dragging`, `slot` |
| Scene graph | `tree`, `selected`, `isolated`, `box` |
| Animation | `clips`, `clip`, `playing`, `speed`, `hasClips` |
| UI | `open` (per-section), `presets` |
| **Look** | `env`, `envInt`, `envRot`, `bg`, `bgCol`, `bgBlur`, `tone`, `exposure`, `rig`, `keyOn/Int/Az/El/Col`, `fillOn/Int/Az/El/Col`, `rimOn/Int/Az/El/Col`, `ambInt`, `shadow`, `shQuality`, `shOpacity`, `shRadius`, `shBias`, `contact`, `grid` |
| Non-look scene | `helpers`, `gizmo`, `mat`, `metal`, `rough`, `ortho`, `fov`, `turn`, `turnSpeed` |

`LOOK_KEYS` is exported as a `readonly` tuple and `Look` is derived as `Pick<State, LookKey>`. The
distinction between the last two rows is the product decision from §1: a look must reproduce an
appearance on another machine, so camera, material override, and helper visibility are excluded.

Restoring a look re-runs all four appliers — `applyEnv`, `applyLights`, `applyRender`,
`applyShadow` — unconditionally. Selective application is a defect class, not an optimisation.

### A/B slots

Two in-memory slots. Switching **stores the current look into the outgoing slot** and restores the
incoming one. An empty incoming slot is seeded from the current look, so the first switch is a
no-op fork rather than a jarring reset. "Store here" overwrites the active slot.

### Saved looks

`[{ name, data }]` under `glbview.looks`. Every read and write is `try/catch`-wrapped; a failure
surfaces in the status bar in the error color and the in-memory list stays authoritative for the
session.

---

## 7. Scene Architecture

### The `r` invariant

`r = max(boundingSphere radius, 0.001)`, recomputed on every model install. Light distance, shadow
camera extents, grid size, catcher scale, and camera near/far are all expressed as multiples of `r`.
No absolute world distance may appear outside the recentre step. This single rule is what makes the
six rig presets work across model scales, and it is the first thing to check when a preset looks
wrong on a new model.

### Light placement

```js
const a = az * Math.PI / 180, e = el * Math.PI / 180, d = r * dist;   // dist = 4
light.position.set(d * cos(e) * sin(a), d * sin(e), d * cos(e) * cos(a));
light.target.position.set(0, r * 0.45, 0);
light.target.updateMatrixWorld();
```

Aiming at `r * 0.45` rather than the origin is deliberate: it puts the lighting centre on the body
of the model rather than at its feet. Only the key casts shadows.

### Model install pipeline

Ordered, and the order matters:

1. Dispose the previous model — geometries, materials, **cached override materials** — and stop the old mixer
2. `castShadow = receiveShadow = true` on every mesh
3. Recentre: subtract the bbox centre, then lift by `size.y / 2` so the model sits on the floor at `y = 0`
4. Recompute `r`
5. Rebuild grid / catcher / contact-shadow scale from the new `r`
6. Build the scene-graph list, collect stats, refit lights and shadow camera
7. Frame

### Material override caching

Per mesh: the authored material is cached as `userData._orig` on first touch, with its authored
metalness and roughness cached as `_m0` / `_r0`. Override materials are cached per mode so toggling
between Clay and Wireframe allocates nothing after the first switch. Offsets apply to `_m0` / `_r0`,
never cumulatively to the current value.

---

## 8. Design System

Tokens are transcribed from §3 of the handoff into `tokens.css` verbatim — a cool, blue-leaning
dark grey ramp in literal hex, accents and semantics in oklch. Radii: 3 px on nearly everything,
2 px inside a segmented group, 4 px on group shells. No shadows anywhere except the animation
dock's `backdrop-filter: blur(6px)`.

Density is a feature, not an accident: control rows 20–21 px, labels 10.5 px, section headings
9.5 px uppercase at `letter-spacing: .11em`, readouts 10 px mono. A labelled slider row is
`grid-template-columns: 60px 1fr 38px; gap: 7px`.

Five primitives cover the entire inspector — **Chip**, **Toggle**, **Slider row**, **Section**, and
**Tree row**. Building these five correctly in Epic 2, before any panel is assembled, is what keeps
the remaining epics to composition rather than styling.

---

## 9. Performance Budget

Non-negotiable, and each has a story that verifies it:

- **Zero allocations in the render loop.** No object literals, no array methods that allocate, no closures created per frame.
- **Zero framework state writes in the render loop.** HUD text goes to `[data-hud]` nodes on a ~0.4 s accumulator (D8). The animation scrub position is written back at the same ~2.5 Hz, never per frame.
- **Event handlers cached by key** so identical closures are not recreated.
- **Aggressive disposal.** Model swap disposes geometries, materials, and cached override materials; environment change disposes the previous PMREM render target; shadow-quality change disposes and nulls `shadow.map` so three rebuilds it. A viewer left open all day is the design case.
- **Target: 60 fps on a 500k-triangle model** at 1440p on integrated graphics, and a flat heap across twenty consecutive model loads.

---

## 10. Testing Strategy

| Layer | Tool | Covers |
|---|---|---|
| Pure logic | Vitest | az/el/dist → position, `r` normalization, focal-length conversion, look snapshot/restore round-trip, number formatting (`1.2k` / `3.45M`), bbox math, tree flattening, isolate/visibility interaction with `_userHidden` |
| Appliers | Vitest + headless three | Each applier is idempotent: applying twice equals applying once; every rig preset produces the documented light configuration |
| Components | `@solidjs/testing-library` | Chip / Toggle / Slider row / Section semantics, keyboard focus, the "no re-render of the viewport host" guarantee |
| Persistence | Vitest | `localStorage` quota failure, malformed JSON, absent storage |
| Smoke | Playwright | Boots, renders a non-blank frame, loads a fixture `.glb`, exports a PNG of the expected dimensions |

WebGL in CI is the known-fragile part (D12). The smoke suite runs with SwiftShader and is allowed to
be the only GPU-dependent job; everything above it must pass without a GPU.

Fixtures: a Draco-compressed `.glb`, an animated `.glb` with two clips, a 500k-triangle stress
model, and a deliberately corrupt file for the error path.

---

## 11. Incremental Milestones

Each milestone maps to one epic in [`scrum.md`](scrum.md) and ends in a demonstrable state.

### Milestone 0 — Foundations & scaffold
Vite + Solid + TS, tokens, bundled fonts, pinned three, vendored Draco, lint/format/test/CI, and the static three-pane grid shell. **Done when:** the shell renders at the correct densities with no viewport.

### Milestone 1 — Render core & viewport
Single `WebGLRenderer`, `ResizeObserver` sizing, synced camera pair, `OrbitControls`, the render loop, the HUD writer, the axis gizmo, canned views, Frame, and the procedural demo scene. **Done when:** the demo scene orbits at 60 fps and the gizmo tracks the camera.

### Milestone 2 — State store & control kit
Flat store, `LOOK_KEYS`, the applier contract, and the five control primitives with their restyled range and color inputs. **Done when:** a slider drag reaches an applier and provably does not re-render the viewport host.

### Milestone 3 — Lighting rig & environment
Three lights plus ambient on az/el/dist, per-light toggle and color, helpers, all six environment presets including the four procedurally painted equirects, PMREM, intensity/rotation/blur, and the three background modes. **Done when:** the Environment and Lighting Rig sections are fully live.

### Milestone 4 — Shadows, ground & tone mapping
Grid, shadow catcher, independent contact shadow, three shadow-quality tiers with radius and bias, and the seven tone curves with exposure. **Done when:** a model reads correctly under all six rig presets.

### Milestone 5 — Model loading
File picker, drop-anywhere with the dashed overlay, `GLTFLoader` + `DRACOLoader`, the seven-step install pipeline, disposal, and the error path. **Done when:** twenty consecutive loads of a large model leave a flat heap.

### Milestone 6 — Scene graph & inspection
Tree with selection and bounding box, isolate, per-node visibility with `_userHidden`, show all, the statistics panel, and the bounding-box readout. **Done when:** isolate and manual hides compose correctly in both directions.

### Milestone 7 — Material override & camera
Six override modes with cached materials and non-cumulative offsets; perspective/orthographic switching with focal-length display and turntable. **Done when:** switching modes and projections repeatedly allocates nothing new.

### Milestone 8 — Animation
Conditional dock, mixer, clip selection, scrubbing, speed, and the ~2.5 Hz position write-back. **Done when:** scrubbing a two-clip model is smooth and the readout never fights the loop.

### Milestone 9 — Looks, A/B compare & export
The six rig presets, snapshot/restore through all four appliers, A/B slots with the badge, named saved looks in `localStorage`, PNG export, keyboard shortcuts, and semantic status messaging. **Done when:** a look survives a page reload and reproduces exactly.

### Milestone 10 — Hardening & release
Performance verification against the §9 budget, leak tests, error handling, empty and degraded states, browser matrix check, documentation, and a static production build. **Done when:** the tool is usable in front of a client without a caveat.

### Milestone 11 — Embeddable component *(post-v1)*
Package the viewer with `startRig` and `gizmo` props, no global side effects, and a demo host. **Done when:** the component mounts twice on one page without conflict.

---

## 12. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Reactive re-render reaches the viewport host and destroys the renderer | Fatal — the tool blanks | D6: imperative mount, `onMount` only, lint rule on `three` imports, and an explicit test in Epic 2 |
| `preserveDrawingBuffer` costs frames on some drivers | Degraded feel on the demo path | Measured in Epic 10 across the browser matrix; if it proves costly, fall back to a render-on-demand export path |
| Headless WebGL flakiness blocks CI | Slow, distrusted pipeline | D12: one GPU-dependent job, everything else pure |
| Large or Draco-heavy models exhaust memory over a long session | Crash during a client demo — the worst possible moment | Disposal is a first-class story in Epic 5, verified by a twenty-load heap test |
| Procedurally painted equirects drift from the reference's look | Presets stop matching the screenshots | Transcribe the painting code from the reference and pin it with a canvas-hash test |
| oklch or restyled `input[type=color]` renders differently across browsers | Cosmetic inconsistency | Browser matrix check in Epic 10; color input is the known weak spot on Firefox |
| Scope creep from the handoff's "likely next asks" | v1 never ships | §3 exclusions are binding; new asks go to a `deferred.md` |

---

## 13. Open Questions

Non-blocking; each has a working default so no story stalls.

1. **Draco version pinning** — vendor from the shipped three release (default), or track the handoff's 1.5.7 explicitly?
2. **Saved-look schema versioning** — add a `version` field now, or accept that a v2 key change orphans stored looks?
3. **Export naming** — `<modelname>-<slot>.png` per the handoff; should a timestamp be appended to avoid silent overwrites in the download folder?
4. **Empty-slot semantics** — the first A/B switch is a no-op fork by design; confirm this reads as intended to a first-time user rather than as a broken button.

---

## 14. Living-Plan Rules

- Mark completed work and link to the code that implements it.
- Keep v1 scope separate from deferred work; record the trade-off rather than silently expanding a milestone.
- When a number disagrees with the reference file, the reference wins — then update this plan.
- When a decision in §2 stops holding, change it here first and let the stories follow.
- Keep this plan aligned with what is currently runnable and tested.
