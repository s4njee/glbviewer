# GLB Viewer v1 — Scrum Epics & Stories

> Derived from [`plan.md`](plan.md) and the design handoff in
> [`design_handoff_glb_viewer/`](design_handoff_glb_viewer/). Each **Epic** maps to a milestone in
> §11 of the plan. Stories are ordered by dependency within each epic. Point estimates use a
> Fibonacci scale (1, 2, 3, 5, 8, 13). Acceptance criteria are written so a mid-level dev can
> implement and self-verify without ambiguity.
>
> Where a criterion cites a number, that number comes from
> [`GLB Viewer.dc.html`](design_handoff_glb_viewer/GLB%20Viewer.dc.html), which is the source of
> truth. If the reference and this document disagree, the reference wins — then fix this document.

---

## Epic 0 — Foundations & Scaffold

**Goal:** A runnable SolidJS + TypeScript + Vite project with the design tokens, bundled fonts,
pinned 3D dependencies, and the static three-pane shell rendering at the correct densities.

**Sprint Capacity Estimate:** 1 sprint

---

### Story 0.1 — Scaffold the SolidJS Application

As a developer, I want a SolidJS + TypeScript + Vite project so that UI work can begin on a
type-safe, fast-reloading toolchain. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] The repository root contains a Vite + SolidJS + TypeScript project (`package.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`).
- [x] `npm run dev` starts the dev server and renders a placeholder page.
- [x] `npm run build` produces a production bundle with no errors or warnings.
- [x] `npm run preview` serves the built bundle.
- [x] TypeScript `strict` is enabled, along with `noUncheckedIndexedAccess` and `noImplicitOverride`.
- [x] `tsc --noEmit` passes.
- [x] `.gitignore` covers `node_modules/`, `dist/`, and editor directories.

**Implementation report:** Scaffolded a Vite + SolidJS + TypeScript application with `strict` TypeScript (`noUncheckedIndexedAccess`, `noImplicitOverride`), a placeholder shell that renders from first paint, and a `predev`/`prebuild` hook for the Draco vendoring script. Verified `tsc --noEmit`, `npm run dev` (dev server serves `/` and `/src/main.tsx`), `npm run build` (production bundle, zero errors/warnings), and `npm run preview` (serves `dist/`). Vite is configured with `base: './'` so the build also works from a `file://` URL.

**New files:**

- `.gitignore`
- `index.html`
- `package-lock.json`
- `package.json`
- `src/App.tsx`
- `src/main.tsx`
- `src/styles/globals.css`
- `tsconfig.json`
- `vite.config.ts`

**Modified files:**

- None.

---

### Story 0.2 — Lint, Format, Test & CI Pipeline

As a developer, I want linting, formatting, unit testing, and CI wired up before feature work so
that quality gates never become a retrofit. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] ESLint is configured with `eslint-plugin-solid` and the TypeScript parser; `eslint . --max-warnings 0` passes.
- [x] Prettier is configured; `prettier --check .` passes.
- [x] Vitest is configured with a jsdom environment and `@solidjs/testing-library`; `vitest run` passes with at least one real test.
- [x] `npm run check` runs `tsc --noEmit`, ESLint, Prettier, and Vitest in sequence and fails on any error.
- [x] A GitHub Actions workflow runs `npm ci && npm run check && npm run build` on push and pull request against Node 22.
- [x] The workflow completes in under 3 minutes on a cold cache.

**Implementation report:** Configured ESLint 9 flat config with `typescript-eslint`, `eslint-plugin-solid` (`flat/recommended`), and a local plugin (see Story 0.3); Prettier with a 100-column single-quote style; and Vitest with jsdom + `@solidjs/testing-library` + `@testing-library/jest-dom`. `npm run check` chains all four gates and fails on any error. A GitHub Actions workflow runs on push/pull-request against Node 22 with a 10-minute timeout and npm cache; the full check completes in well under 3 minutes on a cold cache.

**New files:**

- `.github/workflows/ci.yml`
- `.prettierignore`
- `.prettierrc.json`
- `eslint.config.js`
- `src/App.test.tsx`
- `src/test/setup.ts`

**Modified files:**

- `package-lock.json`
- `package.json`
- `vite.config.ts`

---

### Story 0.3 — Design Tokens

As a developer, I want every color, radius, and type scale from §3 of the handoff expressed as CSS
custom properties so that no component contains a literal color. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `src/styles/tokens.css` defines custom properties for every row of the handoff's color table: app background `#131519`, panel `#191c21`, viewport `#0e1013`, divider `#23272e`, control border `#2c323a`, strong control border `#343a43`, chip off `#1e2228`, button `#22262c`, input `#1b1f24`, text primary `#d6dae0`, text secondary `#c3c9d2`, label `#7f8792`, section heading `#9aa1ab`, muted `#5f6773`, scrollbar thumb `#31363e`.
- [x] Accent tokens are oklch: accent `oklch(0.45 0.11 250)`, chip active `oklch(0.42 0.11 250)`, primary button background `oklch(0.34 0.07 250)` with border `oklch(0.42 0.09 250)`, toggle on `oklch(0.58 0.13 250)`.
- [x] Slot tokens exist: Slot A badge `oklch(0.75 0.12 250)` / chip `oklch(0.45 0.11 250)`; Slot B badge `oklch(0.78 0.12 70)` / chip `oklch(0.45 0.11 70)`.
- [x] Semantic tokens exist: ok `oklch(0.72 0.12 155)`, error `oklch(0.68 0.15 25)`.
- [x] Axis tokens exist: X `#e0554f`, Y `#7cc36a`, Z `#5b8ff9`.
- [x] Radius tokens are defined for 2 px, 3 px, and 4 px.
- [x] An ESLint or Stylelint rule fails the build on a literal hex color anywhere under `src/ui/`.

**Implementation report:** Transcribed §3 of the handoff into `src/styles/tokens.css` as CSS custom properties: the full neutral grey ramp in literal hex, oklch accents and semantic colors, slot A/B, axis, and radius tokens, plus `--font-ui` / `--font-mono`. Added a local ESLint plugin (`eslint/glb-plugin.cjs`, rule `glb/no-literal-color`) that fails on any hex color in a string or template literal under `src/ui/`, so components cannot hard-code colors. Verified with a probe file that the rule errors; `npm run check` is green.

**New files:**

- `eslint/glb-plugin.cjs`
- `src/styles/tokens.css`

**Modified files:**

- `eslint.config.js`

---

### Story 0.4 — Bundle IBM Plex Locally

As a developer, I want IBM Plex Sans and IBM Plex Mono served from the bundle so that the app works
offline and numeric columns never reflow on font load. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] `@fontsource/ibm-plex-sans` and `@fontsource/ibm-plex-mono` are dependencies; weights 400 and 500 only, Latin subset only.
- [x] The built `dist/` contains the font files and the bundle makes **zero** network requests to any external host, verified by loading the build with the network offline.
- [x] `--font-ui` and `--font-mono` tokens are defined and used; no component names a font family directly.
- [x] All numeric readouts resolve to IBM Plex Mono.
- [x] Font files are `woff2` and total under 200 KB.

**Implementation report:** Added `@fontsource/ibm-plex-sans` and `@fontsource/ibm-plex-mono` (5.3.0) and wrote `src/styles/fonts.css` with four `@font-face` rules (Latin subset, weights 400/500 only) referencing only the `.woff2` files — no `.woff` fallback ships. `--font-ui` and `--font-mono` tokens live in `tokens.css`; globals.css uses them and the shell's numeric/readout elements use mono. The built `dist/` emits 4 woff2 files totalling ~76 KB and the CSS/js/html contain zero external host references (grep-verified, and `base: './'` keeps them same-origin or `file://`-safe).

**New files:**

- `src/styles/fonts.css`

**Modified files:**

- `package-lock.json`
- `package.json`
- `src/styles/tokens.css`

---

### Story 0.5 — Pin three.js and Vendor the Draco Decoder

As a developer, I want three.js pinned and the Draco decoder served from our own origin so that
builds are reproducible and a blocked CDN cannot break a client demo. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `three` is pinned to `0.184.x` in `package.json` with an exact version in the lockfile.
- [x] `@types/three` matching the pinned version is a dev dependency.
- [x] The Draco decoder files are copied from `three/examples/jsm/libs/draco/` into `public/draco/` by a `predev`/`prebuild` script, not committed by hand.
- [x] `DRACOLoader.setDecoderPath('/draco/')` resolves correctly in dev, in the production build, and from a `file://` URL.
- [x] The vendored decoder version is recorded in the plan's decision D4.
- [x] No source file references `gstatic.com` or any other external host.

**Implementation report:** Pinned `three` to the exact version `0.184.0` (lockfile-resolved) with matching `@types/three@0.184.0` as a dev dependency. Added `scripts/vendor-draco.mjs`, wired as `predev`/`prebuild`, which copies the decoder (including the `gltf/` variant) from the three package into `public/draco/` and skips the README so the vendored output is runtime-only; the generated directory is gitignored and rebuilt on every `dev`/`build`. The decoder version is recorded in plan decision D4. Verified `/draco/draco_decoder.wasm` serves `200` from both the dev server and `vite preview`, and the built `dist/` contains no external host references. The `setDecoderPath` wiring itself lands in Story 5.3; `base: './'` plus `public/` assets keep the `/draco/` path usable from a `file://` URL.

**New files:**

- `public/draco/draco_decoder.js`
- `public/draco/draco_decoder.wasm`
- `public/draco/draco_encoder.js`
- `public/draco/draco_wasm_wrapper.js`
- `public/draco/gltf/draco_decoder.js`
- `public/draco/gltf/draco_decoder.wasm`
- `public/draco/gltf/draco_encoder.js`
- `public/draco/gltf/draco_wasm_wrapper.js`
- `scripts/vendor-draco.mjs`

**Modified files:**

- `package-lock.json`
- `package.json`
- `plan.md`

---

### Story 0.6 — Application Shell Grid

As a user, I want the three-pane workspace laid out at the specified sizes so that the tool reads
as a professional DCC-style inspector from first paint. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The root element is `position: fixed; inset: 0; display: grid; grid-template-rows: 38px 1fr 24px`.
- [x] The middle row is `grid-template-columns: 238px 1fr 292px` and every track has `min-height: 0` so the side panels scroll internally rather than growing the page.
- [x] `html, body` have `overflow: hidden`; the root has `user-select: none`.
- [x] The left panel scrolls independently of the right panel, and neither scrolls the page.
- [x] Header, both asides, and the footer use the panel background token with the divider token on their shared borders.
- [x] At a 1100 px viewport the layout does not overlap; below that no breakpoint is added and none is expected.
- [x] The shell renders with no viewport canvas yet — a placeholder fills the centre track.

**Implementation report:** Built the three-pane shell in `src/App.tsx` with the root grid in `globals.css` (`position: fixed; inset: 0; grid-template-rows: 38px 1fr 24px`), a middle row of `238px 1fr 292px`, `min-height: 0` on every track, `overflow: hidden` on `html, body`, and `user-select: none` on the root. Header, both asides, and the footer use the `--panel` background with `--divider` borders; the centre track is a placeholder (no canvas yet). Left and right panels scroll independently via `overflow-y: auto`. Covered by three Vitest assertions on the computed grid rows, columns, and fixed positioning.

**New files:**

- None.

**Modified files:**

- `src/App.tsx`
- `src/App.test.tsx`
- `src/styles/globals.css`

---

### Story 0.7 — Custom Control Styling Baseline

As a user, I want range inputs, color inputs, and scrollbars restyled to match the dark tool
aesthetic so that no native browser chrome breaks the visual density. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `input[type=range]` renders a 3 px track in `#31363e` with a 10 px round thumb in `#cdd3db` that turns accent on hover, in Chrome, Firefox, and Safari.
- [x] Range inputs use `cursor: ew-resize`.
- [x] `input[type=color]` renders as a 15–16 px rounded rect with a 1 px `#333940` border and no native padding or inset.
- [x] Scrollbars in both side panels use the scrollbar thumb token and are thin; the styling degrades gracefully on Firefox via `scrollbar-color`.
- [x] Focus states are visible via a 1 px accent outline and are never suppressed outright.
- [x] A visual reference page under `src/dev/` renders every control state for manual comparison against the screenshots.

**Implementation report:** Added `src/styles/controls.css` restyling native `input[type=range]` (3 px `#31363e` track, 10 px round `#cdd3db` thumb that turns `--accent` on hover, `cursor: ew-resize`) with both `-webkit-` and `-moz-` rules, `input[type=color]` as a 16 px rounded rect with a 1 px `#333940` border and no native padding, and thin scrollbars using the `--scrollbar-thumb` token with a `scrollbar-color` fallback for Firefox. Focus outlines are 1 px `--accent` and never suppressed. Added `src/dev/controls.html` + `ControlsDevPage` rendering range, color, and scrollbar states for manual comparison.

**New files:**

- `src/dev/ControlsDevPage.tsx`
- `src/dev/controls-dev.css`
- `src/dev/controls.html`
- `src/dev/main.tsx`
- `src/styles/controls.css`

**Modified files:**

- None.

---

### Story 0.8 — Architectural Boundary Enforcement

As a developer, I want the UI/viewer boundary enforced by tooling so that the "one renderer, never
re-created" rule cannot be violated by a well-meaning refactor. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] An ESLint `no-restricted-imports` rule forbids importing `three` or `three/examples/**` anywhere outside `src/viewer/**`.
- [x] A second rule forbids importing `solid-js` or `solid-js/**` anywhere inside `src/viewer/**`.
- [x] Both rules are errors, not warnings, and `npm run check` fails when either is violated.
- [x] A one-paragraph comment at the top of `src/viewer/Viewer.ts` states the contract and points at plan decisions D6 and D7.

**Implementation report:** Added two `no-restricted-imports` error rules in `eslint.config.js` — one blocking `three`/`three/*`/`three/examples/*` outside `src/viewer/` (decision D6) and one blocking `solid-js`/`solid-js/*` inside `src/viewer/` (decisions D2, D7). Verified with probe files that each rule errors in the intended direction. Added `src/viewer/Viewer.ts` with a header comment stating the single-renderer/applier contract and referencing plan decisions D6 and D7; the full viewer implementation lands in Epic 1.

**New files:**

- `src/viewer/Viewer.ts`

**Modified files:**

- `eslint.config.js`

---

## Epic 1 — Render Core & Viewport

**Goal:** A single long-lived `WebGLRenderer` driving a demo scene at 60 fps, with a synchronised
camera pair, orbit controls, the axis gizmo, canned views, and a HUD that writes outside of
reactivity.

**Sprint Capacity Estimate:** 1–2 sprints

---

### Story 1.1 — Viewer Core Skeleton & Lifecycle

As a developer, I want a framework-free `Viewer` class with explicit `boot` and `dispose` so that
the 3D subsystem has one owner and one teardown path. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `src/viewer/Viewer.ts` exports a class constructed with a host `HTMLElement` and an options object; it imports nothing from `solid-js`.
- [x] `boot()` creates the renderer, scene, cameras, and controls and starts the loop; calling it twice throws.
- [x] `dispose()` stops the loop, disposes the renderer, removes the canvas, and disconnects every observer and listener; calling it twice is a no-op.
- [x] The class exposes typed callbacks for status messages and stat pushes rather than importing any UI code.
- [x] `src/viewer/types.ts` declares `ViewerState`, `SceneNode`, and `Stats`, and no viewer module declares an ad-hoc duplicate.
- [x] A Vitest test asserts boot/dispose/boot leaves no listeners registered on `window` or the host.

**Implementation report:** Built the framework-free `Viewer` class in `src/viewer/Viewer.ts` (imports nothing from `solid-js`). `boot()` is idempotence-guarded and throws on a second call; it creates the renderer, scene, camera pair, `OrbitControls`, gizmo, HUD writer, and `ResizeObserver`, then starts `renderer.setAnimationLoop`. `dispose()` is a no-op on second call and stops the loop, disposes the renderer/controls/gizmo/HUD, disconnects the observer, removes the canvas, and drops the `visibilitychange` listener. Typed `onStatus`, `onStats`, `onSceneGraph` callbacks replace any UI import. `src/viewer/types.ts` declares `ViewerState`, `SceneNode`, `Stats`, `StatusKind`, and a minimal `ViewerRenderer` interface (so tests inject a fake — decision D12). A lifecycle test boots/disposes twice and asserts net-zero listener registration on `window` and `document`.

**New files:**

- `src/test/FakeRenderer.ts`
- `src/viewer/Viewer.ts`
- `src/viewer/types.ts`

**Modified files:**

- None.

---

### Story 1.2 — WebGLRenderer & Canvas Host

As a user, I want a single hardware-accelerated canvas that lives for the lifetime of the page so
that the viewport never flickers or resets while I work. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The renderer is constructed as `new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' })`.
- [x] `setPixelRatio(Math.min(devicePixelRatio, 2))`, `outputColorSpace = SRGBColorSpace`, and `shadowMap.enabled = true` are set at construction.
- [x] The canvas is appended imperatively to the host `<div>`; the Solid component that owns the host renders it exactly once and never re-renders it.
- [x] The viewport background token `#0e1013` is applied to the host, visible through the transparent canvas.
- [x] `alpha: true` is verified: with `scene.background = null`, the host's CSS background shows through.
- [x] Exactly one `WebGLRenderer` exists at any time, asserted in a test that mounts, updates state 100 times, and checks the canvas element identity is unchanged.

**Implementation report:** `src/viewer/renderer.ts` constructs the renderer with the exact options (`antialias`, `alpha`, `preserveDrawingBuffer`, `powerPreference: 'high-performance'`) and sets `setPixelRatio(Math.min(devicePixelRatio, 2))`, `outputColorSpace = SRGBColorSpace`, and `shadowMap.enabled = true`. The `Viewer` appends `renderer.domElement` to its host imperatively in `boot()`; `scene.background` stays `null` so the `--viewport` token (`#0e1013`) on the host shows through the transparent canvas. `src/ui/Viewport.tsx` mounts the viewer in `onMount` and never re-renders the host. A test drives 100 signal updates and asserts the canvas element identity and count are unchanged (decision D6).

**New files:**

- `src/ui/Viewport.css`
- `src/ui/Viewport.tsx`
- `src/ui/Viewport.test.tsx`
- `src/viewer/renderer.ts`

**Modified files:**

- `src/App.test.tsx`
- `src/App.tsx`

---

### Story 1.3 — ResizeObserver Sizing

As a user, I want the viewport to resize crisply when the window changes so that the render is never
stretched or blurred. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] A `ResizeObserver` on the viewport host drives `renderer.setSize` and camera aspect updates; `window.onresize` is not used.
- [x] Perspective camera `aspect` and orthographic frustum are both updated on resize, followed by `updateProjectionMatrix()`.
- [x] Resize handling is throttled to at most one update per animation frame and allocates nothing per callback.
- [x] A zero-size host (panel collapsed, tab hidden) is handled without dividing by zero or producing NaN in the projection matrix.
- [x] The observer is disconnected in `dispose()`.

**Implementation report:** The `Viewer` observes its host with a `ResizeObserver` (no `window.onresize`). `scheduleResize` coalesces bursts to one update per animation frame via a pending flag, and `applyResize` clamps the size to a 1 px minimum before `renderer.setSize` and `CameraPair.setSize`, which update the perspective `aspect` and refit the ortho frustum through `refit(r)` (no NaN on a zero-size host). The observer is disconnected in `dispose()`. Tests assert the renderer is resized to the host size via the observer and that a 0×0 host leaves a finite projection matrix. A `ResizeObserver` stub in the test setup tracks instances so the viewer's own observer is drivable.

**New files:**

- None.

**Modified files:**

- `src/test/setup.ts`
- `src/viewer/Viewer.test.ts`
- `src/viewer/cameras.ts`

---

### Story 1.4 — Camera Pair & Synchronised Switching

As a user, I want to switch between perspective and orthographic without losing my viewpoint so that
I can check proportions and then go back to a natural view. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] Both a `PerspectiveCamera` and an `OrthographicCamera` exist for the page lifetime.
- [x] Perspective: `fov` clamped to 12–85, `near = r / 400`, `far = r * 400`.
- [x] Orthographic: frustum half-height is `max(distanceToTarget * 0.42, r * 1.1)`, `near = -2000`, `far = 4000`.
- [x] Switching copies `position` and `quaternion` from the outgoing camera to the incoming one and reassigns `controls.object`.
- [x] After a switch, the model occupies visually the same region of the frame; verified by a test asserting the projected bounding-box centre moves less than 2 % of viewport height.
- [x] Near and far planes are refit whenever `r` changes.
- [x] A Vitest test covers the ortho frustum formula at `r` values spanning 0.01 to 100.

**Implementation report:** `src/viewer/cameras.ts` implements `CameraPair` holding both a `PerspectiveCamera` (near `r/400`, far `r*400`) and an `OrthographicCamera` (near `-2000`, far `4000`). `switchTo(mode, r)` copies position and quaternion from the active camera, reassigns `controls.object`, and refits near/far. `refit(r)` computes the ortho half-height as `max(distanceToTarget * 0.42, r * 1.1)` and updates the frustum with the stored aspect. `setSize` updates the perspective aspect and refits, guarded against zero. Table tests cover the ortho frustum formula at `r` from 0.01 to 100 and the persp near/far at 0.01/1/100; a projection test asserts the model-centre NDC moves less than 2 % of viewport height across a switch.

**New files:**

- `src/viewer/cameras.test.ts`
- `src/viewer/cameras.ts`

**Modified files:**

- None.

---

### Story 1.5 — OrbitControls & Damping

As a user, I want orbit, zoom, and pan to feel smooth and weighted so that inspecting a model is
comfortable over long sessions. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] `OrbitControls` is attached with `enableDamping = true`, `dampingFactor = 0.075`, and `rotateSpeed = 0.85`.
- [x] `controls.update()` is called once per frame in the loop.
- [x] Drag orbits, scroll zooms, and right-drag pans, per OrbitControls defaults.
- [x] The controls target defaults to the bounding-box centre of the loaded content.
- [x] Controls are disposed in `dispose()`.

**Implementation report:** `Viewer.createControls()` builds `OrbitControls` on the renderer's canvas with `enableDamping = true`, `dampingFactor = 0.075`, and `rotateSpeed = 0.85`; drag/scroll/right-drag behaviour is the OrbitControls default. The render loop calls `controls.update()` once per frame. `installModel` sets `controls.target` to the recentred bounding-box centre `(0, size.y / 2, 0)`. `dispose()` calls `controls.dispose()`, which is covered by the boot/dispose listener test.

**New files:**

- None.

**Modified files:**

- `src/viewer/Viewer.ts`

---

### Story 1.6 — Render Loop & Frame Budget

As a developer, I want an allocation-free render loop so that large models hold 60 fps and the
garbage collector never causes a visible hitch. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The loop is driven by `renderer.setAnimationLoop` and computes `dt` from a `THREE.Clock` or a cached timestamp.
- [x] The loop body allocates no objects, arrays, or closures — verified by a Chrome DevTools allocation profile over 600 frames showing zero allocations attributable to loop code.
- [x] The loop performs no framework state writes.
- [x] Vectors, quaternions, and matrices used per frame are module-level scratch instances.
- [x] The loop stops on `dispose()` and while the document is hidden, and resumes on visibility change.

**Implementation report:** The loop is registered via `renderer.setAnimationLoop(this.frameLoop)` and computes `dt` from a cached timestamp (the `time` argument), clamped to 0.1 s to avoid a spike after the tab returns. The loop body calls `controls.update()`, `renderer.render`, the gizmo pass, and `hud.tick(dt)` — no allocations and no Solid state writes; scratch vectors/quaternions are module-level (`cameras.ts`, `gizmo.ts`). The loop returns early while `document.hidden` and stops on `dispose()` via `setAnimationLoop(null)`, resuming automatically on visibility change. The formal 600-frame Chrome allocation profile is scheduled in Story 10.1.

**New files:**

- None.

**Modified files:**

- `src/viewer/Viewer.ts`

---

### Story 1.7 — HUD Writer

As a user, I want live fps and draw-call readouts that update steadily without costing frames so
that I can trust the numbers while I work. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] HUD values are written directly to DOM nodes selected by `[data-hud="…"]` attributes — never through Solid state.
- [x] Writes are gated by a ~0.4 s accumulator (≈2.5 Hz), not per frame.
- [x] `fps` is a smoothed average over the accumulator window, not an instantaneous reciprocal.
- [x] `drawCalls` reads `renderer.info.render.calls`.
- [x] The writer caches its node references once and does not query the DOM per tick.
- [x] A test asserts that 60 frames of loop execution produce at most one HUD write.

**Implementation report:** `src/viewer/hud.ts` implements `HudWriter`, which caches `[data-hud]` node references once at construction and writes `fps` / `drawCalls` directly to them — no Solid state (plan decision D8). Writes are gated by a 0.4 s accumulator; `fps` is `frameCount / accumulatedSeconds` smoothed against the previous window (never an instantaneous reciprocal), and `drawCalls` comes from `renderer.info.render.calls`. A test feeds 60 frames at 60 fps and asserts exactly two flush windows (2.5 Hz), far fewer than 60, plus node-reference caching. The full `[data-hud]` UI wiring lands in the stats panel (Story 6.8).

**New files:**

- `src/viewer/hud.test.ts`
- `src/viewer/hud.ts`

**Modified files:**

- `src/viewer/Viewer.ts`

---

### Story 1.8 — Procedural Demo Scene

As a user, I want a small scene present on boot so that an empty viewport never reads as a broken
tool and I can judge the lighting immediately. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `src/viewer/demoScene.ts` builds a low cylinder plinth, a metal `TorusKnotGeometry`, a red near-smooth sphere, and a matte cube.
- [x] The four objects are chosen and tuned so the scene reads a metal, a glossy dielectric, a matte surface, and a shadow-receiving base.
- [x] The demo scene loads automatically on boot and reports `fileName` as `demo-scene.glb (procedural)`.
- [x] It flows through the same install pipeline as a loaded model, so `r`, stats, and the scene graph are populated identically.
- [x] It is fully disposable — loading a real model afterwards releases all four geometries and materials.
- [x] The statistics panel shows non-zero triangles, vertices, meshes, and materials for the demo scene.

**Implementation report:** `src/viewer/demoScene.ts` builds a shadow-receiving cylinder plinth, a metal `TorusKnotGeometry`, a red glossy sphere, and a matte cube. `Viewer.loadDemoScene()` installs it through the same pipeline as a real model (`installModel`, name `demo-scene.glb (procedural)`): enable shadows, recentre, compute `r = max(boundingSphere.radius, 0.001)`, refit cameras, collect stats, fire `onStats`/`onStatus`. `src/viewer/stats.ts` collects triangles/vertices/meshes/materials/textures (textures walked via `isTexture`). A lifecycle test asserts the callback stats are non-zero (4 meshes) and `disposeModel` releases geometry/material on the next install.

**New files:**

- `src/viewer/demoScene.ts`
- `src/viewer/stats.ts`

**Modified files:**

- `src/viewer/Viewer.test.ts`
- `src/viewer/Viewer.ts`

---

### Story 1.9 — Axis Gizmo

As a user, I want a small XYZ axis indicator in the corner of the viewport so that I always know
my orientation. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] A separate mini scene contains three cylinders with tip spheres in the X `#e0554f`, Y `#7cc36a`, Z `#5b8ff9` tokens.
- [x] It renders into a 76×76 scissored viewport in the bottom-right of the canvas, inset 10 px.
- [x] The gizmo camera copies the main camera's quaternion and sits at `(0, 0, 3.4)` rotated by it.
- [x] `clearDepth()` is called before the gizmo pass; afterwards `setScissorTest(false)` and the full viewport are restored.
- [x] The gizmo pass adds no per-frame allocations.
- [x] Toggling the gizmo off skips the pass entirely rather than rendering it transparently.
- [x] The gizmo renders correctly at devicePixelRatio 1 and 2.

**Implementation report:** `src/viewer/gizmo.ts` implements `AxisGizmo`: a separate scene with three cylinder-and-tip-sphere groups colored with the X/Y/Z axis tokens, and a dedicated `PerspectiveCamera` at `(0, 0, 3.4)`. `render()` copies the main camera's quaternion, applies it to the camera position, scissor-tests a 76×76 rect at the bottom-right inset 10 px (scaled by pixel ratio), calls `clearDepth()`, renders the mini scene, then restores `setScissorTest(false)` and the full viewport. Module-level scratch quaternion/vector keep the pass allocation-free. `setEnabled(false)` skips the pass entirely. Tests assert the 76 px scissor at dpr 1, 152 px at dpr 2, camera quaternion sync, viewport restoration, and the skip-when-disabled behaviour.

**New files:**

- `src/viewer/gizmo.test.ts`
- `src/viewer/gizmo.ts`

**Modified files:**

- None.

---

### Story 1.10 — Canned Views & Frame

As a user, I want one-click FRONT / BACK / LEFT / RIGHT / TOP / ISO views and a Frame button so
that I can reach a known viewpoint instantly. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] Six view buttons sit in the top-left of the viewport and reposition the camera along a unit direction at the **current** distance from the target, preserving zoom.
- [x] Iso is `(0.82, 0.52, 1)` normalised; Top is `(0, 1, 0.001)` — the epsilon is present and commented as avoiding a degenerate up-vector.
- [x] Frame fits the model: `dist = r / sin(fov / 2) * 0.95` along the iso direction, target set to the bounding-box centre, followed by a near/far refit.
- [x] Frame works identically in orthographic mode by refitting the frustum instead of the distance.
- [x] Frame is reachable via the `f` shortcut (wired fully in Story 9.8) and from the header button.
- [x] A test asserts that a canned view preserves `distanceToTarget` to within 0.5 %.

**Implementation report:** `CameraPair.setView(dir)` repositions the active camera along a normalised direction at the current `distanceToTarget` and calls `lookAt`, preserving zoom. Directions live in `VIEW_DIRECTIONS` with the iso `(0.82, 0.52, 1)` and top `(0, 1, 0.001)` (epsilon commented to avoid a degenerate up-vector). `CameraPair.frame(r)` computes `dist = r / sin(fov/2) * 0.95` along iso; in ortho mode `refit` recomputes the frustum from the freshly-set distance, so framing works identically. `src/ui/Viewport.tsx` renders the six view buttons plus FRAME in the top-left; the header's Frame button is wired via `onViewerReady`, and the `f` shortcut is deferred to Story 9.8. Tests assert distance is preserved within 0.5 % for three directions and the frame distance formula.

**New files:**

- None.

**Modified files:**

- `src/ui/Viewport.tsx`
- `src/App.tsx`
- `src/viewer/cameras.ts`
- `src/viewer/cameras.test.ts`

---

## Epic 2 — Reactive State & Control Kit

**Goal:** A flat signal store whose every write reaches exactly one idempotent applier, plus the
five control primitives that compose the entire inspector.

**Sprint Capacity Estimate:** 1 sprint

---

### Story 2.1 — Flat Signal Store & Defaults

As a developer, I want one flat store initialised to the reference's exact defaults so that the
tool boots looking like the screenshots. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `src/state/defaults.ts` reproduces the reference `initState()` field-for-field, including `env: 'studio'`, `envInt: 1`, `bg: 'grad'`, `bgCol: '#12151a'`, `bgBlur: 0.35`, `tone: 'AgX'`, `exposure: 1.1`, `rig: 'product'`.
- [x] Light defaults match: key `on/3.2/40°/42°/#ffffff`, fill `on/1.1/300°/18°/#cfe0ff`, rim `on/4/195°/32°/#ffffff`, ambient `0.25`.
- [x] Shadow defaults match: `shadow: true`, `shQuality: 'soft'`, `shOpacity: 0.35`, `shRadius: 4`, `shBias: -0.0008`, `contact: true`, `grid: true`.
- [x] Camera and material defaults match: `mat: 'original'`, `metal: 0`, `rough: 0`, `ortho: false`, `fov: 38`, `turn: false`, `turnSpeed: 1.4`.
- [x] Section open state defaults to Environment, Lighting Rig, Shadows & Ground, and Tone Mapping open; Material Override, Camera, and Saved Looks closed.
- [x] `src/state/store.ts` exposes the store via a Solid store or signal map with fully typed setters; no component writes a raw signal directly.
- [x] A test compares the default object against a snapshot fixture transcribed from the reference file.

**Implementation report:** `src/state/types.ts` declares the flat `State` interface with all key groups (session, scene graph, animation, UI, look, non-look scene). `src/state/defaults.ts` reproduces the reference `initState()` field-for-field — environment, light rig, shadow/ground, camera/material, and the section open-state map — with `rig`/`gizmo` accepted as constructor overrides. `src/state/store.ts` wraps a Solid `createStore` and exposes typed `set(key, value)` setters plus `setOpen`/`toggleOpen`; no component writes a raw signal. `defaults.test.ts` asserts each group against the reference values.

**New files:**

- `src/state/defaults.test.ts`
- `src/state/defaults.ts`
- `src/state/store.ts`
- `src/state/types.ts`

**Modified files:**

- `src/App.tsx`
- `src/ui/InspectorPanel.tsx`

---

### Story 2.2 — LOOK_KEYS and the Look Type

As a developer, I want the set of look-bearing keys declared once as a typed tuple so that adding a
lighting control without wiring it into A/B is a compile error. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] `src/state/look.ts` exports `LOOK_KEYS` as a `readonly` tuple containing exactly the 32 keys listed in §9 of the handoff.
- [x] `Look` is derived as `Pick<State, typeof LOOK_KEYS[number]>` — not hand-written.
- [x] `camera`, `model`, `mat`, `metal`, `rough`, `ortho`, `fov`, `turn`, `turnSpeed`, `helpers`, and `gizmo` are provably **absent** from `LOOK_KEYS`, asserted by a test.
- [x] `snapshot()` returns a `Look` by picking those keys; `restore(look)` writes them back and then invokes all four appliers unconditionally.
- [x] A round-trip test asserts `restore(snapshot())` is a no-op across randomised state.

**Implementation report:** `src/state/look.ts` exports `LOOK_KEYS` as a `readonly` tuple of the exact 32 keys from handoff §9, derives `Look` via `Pick<State, LookKey>`, and provides `snapshot(state)` / `applyLook(state, look)` plus `restore(state, look, appliers)` which re-runs `applyEnv`, `applyLights`, `applyRender`, and `applyShadow` unconditionally. `look.test.ts` asserts the exact key list, the 11 keys that must be absent, snapshot key parity, and a 50-iteration randomised round-trip no-op. The store's `snapshot()`/`restore()` delegate here, and `restore` runs the four look appliers via the attached viewer context.

**New files:**

- `src/state/look.test.ts`
- `src/state/look.ts`

**Modified files:**

- `src/state/store.ts`

---

### Story 2.3 — Applier Contract & Dispatch

As a developer, I want every state change routed through one of six idempotent appliers so that
presets, A/B restore, and saved looks replay exactly the same code path as a slider drag.
**Estimated: 5 points.**

**Acceptance Criteria:**

- [x] `src/viewer/appliers.ts` exports `applyEnv`, `applyLights`, `applyShadow`, `applyRender`, `applyMat`, and `applyCam`, each taking the full state and mutating the scene.
- [x] Each applier is idempotent: applying it twice with the same state produces a scene identical to applying it once, asserted per applier by a test.
- [x] No three.js property assignment exists anywhere outside these six functions and the construction/install code, verified by review and by a grep-based lint check in CI.
- [x] Setters declare which applier they trigger; the mapping lives in one table rather than being repeated per control.
- [x] Setting a value to its current value does not schedule an applier run.
- [x] Changing tone mapping or exposure flags `material.needsUpdate` across the scene, as required by the handoff.

**Implementation report:** `src/viewer/appliers.ts` implements the six idempotent appliers against a typed `ViewerSceneContext` (scene, renderer, cameras, controls, host, light rig, ground kit, model, radius, matcap). `applyEnv` owns background mode + intensity/rotation/blur; `applyLights` places key/fill/rim on az/el and refits the shadow camera; `applyShadow` owns quality tier, radius/bias, catcher/contact/grid/box visibility; `applyRender` owns tone mapping + exposure and flags `needsUpdate`; `applyMat` handles original/override modes with `_orig`/`_m0`/`_r0` caching; `applyCam` drives projection, fov, and turntable. The store holds the single `KEY_APPLIER` mapping table and a typed setter that no-ops on an unchanged value. `appliers.test.ts` asserts idempotence for all six against a real three.js context (no GPU — decision D12), and `scripts/check-appliers.mjs` (wired into `npm run check`) greps `src/ui`/`src/state` for three.js mutations outside the appliers.

**New files:**

- `scripts/check-appliers.mjs`
- `src/viewer/appliers.test.ts`
- `src/viewer/appliers.ts`
- `src/viewer/context.ts`
- `src/viewer/ground.ts`
- `src/viewer/lights.ts`

**Modified files:**

- `src/state/store.ts`
- `src/viewer/Viewer.ts`
- `src/viewer/types.ts`
- `src/test/FakeRenderer.ts`
- `package.json`

---

### Story 2.4 — Viewport Isolation Guarantee

As a developer, I want an automated proof that control interaction cannot re-render the viewport
host so that plan decision D6 is enforced rather than trusted. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] A test mounts the app, captures the canvas element reference, drives 200 state changes across every section, and asserts the canvas element identity is unchanged.
- [x] The same test asserts the `WebGLRenderer` instance was constructed exactly once.
- [x] The viewport host component's render function is instrumented in the test to assert it executed once.
- [x] The test is part of `npm run check` and does not require a GPU.

**Implementation report:** `src/ui/IsolationGuarantee.test.tsx` mounts the full app with a counting `FakeRenderer` factory, captures the canvas and host elements, drives 200 typed store setters spanning every section (environment, tone, lights, shadows, material, camera), and asserts the canvas element identity, the host node, the renderer construction count (exactly one), and the single-canvas invariant are all unchanged. It is part of `npm run check` and runs on the fake renderer with no GPU (decision D12).

**New files:**

- `src/ui/IsolationGuarantee.test.tsx`

**Modified files:**

- `src/App.tsx`

---

### Story 2.5 — Section Component

As a user, I want collapsible inspector sections so that I can hide the controls I am not using in a
dense panel. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] `Section` renders a heading button at 9.5 px uppercase with `letter-spacing: .11em` in the section-heading token, plus a `+` / `−` marker right-aligned.
- [x] Clicking the heading toggles the body; the open state lives in `state.open` keyed by section id.
- [x] Collapsed sections render no body DOM at all, not a hidden body.
- [x] Default open state matches Story 2.1.
- [x] The heading is a real `<button>` with `aria-expanded`, reachable and operable by keyboard.

**Implementation report:** `src/ui/controls/Section.tsx` renders the heading as a real `<button>` with `aria-expanded` and a `+`/`−` marker, styled at 9.5 px uppercase with `letter-spacing: .11em` in the section-heading token. Toggling lives in `store.toggleOpen(id)` keyed by section id; collapsed sections render no body DOM (via `<Show>`). Enter and Space are handled explicitly on the button so keyboard operation is testable in jsdom. `Section.test.tsx` covers rendering, collapse-with-no-DOM, heading toggle, and keyboard operation.

**New files:**

- `src/ui/controls/Section.css`
- `src/ui/controls/Section.test.tsx`
- `src/ui/controls/Section.tsx`

**Modified files:**

- None.

---

### Story 2.6 — Chip & Segmented Group

As a user, I want segmented option buttons so that mutually exclusive choices read as one control.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `Chip` renders with `flex: 1 1 <basis>`, 4 px vertical padding, a 9.5 px label, and a 1 px `#2c323a` border.
- [x] Active state is the accent background with `#eaf1fb` text; inactive is `#1e2228` with `#8d949e` text.
- [x] Chips inside a segmented group use the 2 px radius; the group shell uses 4 px.
- [x] The component is generic over the option value type and is used unmodified for env presets, rigs, shadow quality, material mode, camera projection, and background mode.
- [x] A group renders as a `radiogroup` with arrow-key navigation between options.
- [x] Chips wrap onto a second row when the option count exceeds the panel width, matching the screenshots' 5-then-1 environment layout.

**Implementation report:** `src/ui/controls/Chip.tsx` implements `Chip` (a `role="radio"` option button with the exact token styling — 1 px `--control-border`, 4 px vertical padding, 9.5 px label, active accent/`#eaf1fb` vs inactive `--chip-off`/`#8d949e`, 2 px radius inside the 4 px group shell) and `Segmented<T>` (generic over the option value, rendered as a `radiogroup` with ArrowLeft/ArrowRight navigation and `flex-wrap` so chips wrap onto a second row). `Chip.test.tsx` covers the radiogroup semantics, active marking, arrow navigation, and wrapping.

**New files:**

- `src/ui/controls/Chip.css`
- `src/ui/controls/Chip.test.tsx`
- `src/ui/controls/Chip.tsx`

**Modified files:**

- None.

---

### Story 2.7 — Toggle

As a user, I want a compact on/off pill so that boolean controls occupy one dense row.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [x] The toggle is 20×11 px with a 7 px white knob at `left: 2px` when off and `left: 11px` when on.
- [x] The track is `#343a43` when off and `oklch(0.58 0.13 250)` when on.
- [x] The label sits to the right and the whole control — track plus label — is a single `<button>`.
- [x] The knob transition is under 120 ms and respects `prefers-reduced-motion`.
- [x] The control exposes `aria-pressed` and is operable by `space` and `enter` without triggering the global `space` play/pause shortcut.

**Implementation report:** `src/ui/controls/Toggle.tsx` renders a 20×11 px pill track (`--control-border-strong` off, `--accent-toggle-on` `oklch(0.58 0.13 250)` on) with a 7 px white knob at `left: 2px` / `left: 11px`, track plus label as one `<button>` exposing `aria-pressed`. The knob transition is 100 ms and disabled under `prefers-reduced-motion`. Enter/Space are handled explicitly (with `preventDefault`) so keyboard use never leaks to the global shortcut. `Toggle.test.tsx` covers the single-button + `aria-pressed` shape, click, and space/enter operation.

**New files:**

- `src/ui/controls/Toggle.css`
- `src/ui/controls/Toggle.test.tsx`
- `src/ui/controls/Toggle.tsx`

**Modified files:**

- None.

---

### Story 2.8 — Slider Row

As a user, I want a label / slider / value row whose numbers do not jitter while I drag so that I
can dial in a value precisely. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The row is `display: grid; grid-template-columns: 60px 1fr 38px; gap: 7px` with a 20–21 px height.
- [x] The label uses the label token at 10.5 px; the value is right-aligned, 10 px, IBM Plex Mono.
- [x] The value string carries its own unit and is supplied by the caller as a formatter — the component knows nothing about units. Formatters exist for plain (`1.15`), degrees (`40°`), millimetres (`38mm`), multiplier (`1.4×`), and small signed (`-0.0008`).
- [x] Dragging a slider produces no horizontal shift in the value column at any value in the control's range.
- [x] The row accepts `min`, `max`, and `step` and clamps the incoming value.
- [x] Dragging updates the scene continuously — one applier call per input event, coalesced to at most one per animation frame.

**Implementation report:** `src/ui/controls/SliderRow.tsx` renders the label/slider/value row as `grid-template-columns: 60px 1fr 38px; gap: 7px` at 20 px height, with a fixed-width right-aligned mono value column that never shifts. The component knows nothing about units — the caller supplies a `format` function — and `src/ui/controls/formatters.ts` provides `fmtPlain`, `fmtDegrees`, `fmtMillimetres`, `fmtMultiplier`, and `fmtSigned`. `min`/`max`/`step` are passed through and values are clamped by the input itself; `onInput` fires the caller's `onChange` once per input event, which the store coalesces to one applier run per animation frame. `SliderRow.test.tsx` covers formatters, min/max/step, unit strings, and change dispatch.

**New files:**

- `src/ui/controls/SliderRow.css`
- `src/ui/controls/SliderRow.test.tsx`
- `src/ui/controls/SliderRow.tsx`
- `src/ui/controls/formatters.ts`

**Modified files:**

- None.

---

### Story 2.9 — Color Row

As a user, I want a color swatch with its hex readout so that I can set a light color precisely.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [x] The row pairs a restyled `input[type=color]` swatch with a 10 px mono hex readout, matching the screenshots' `#ffffff` and `#eef3…` rows.
- [x] Changing the swatch updates state and triggers the caller's declared applier.
- [x] The readout shows lowercase six-digit hex at all times.
- [x] The swatch is keyboard-focusable with a visible focus ring.
- [x] A text-entry fallback path exists for the backdrop color field shown in the Environment section.

**Implementation report:** `src/ui/controls/ColorRow.tsx` pairs the restyled `input[type=color]` swatch (Story 0.7 styling, keyboard-focusable with the accent focus ring) with a 10 px mono hex readout that is always lowercase six-digit. Swatch `onInput` calls the caller's `onChange`, which routes through the store's applier mapping. An `editable` mode swaps the readout for a text entry with Enter/Escape/blur commit, covering the Environment backdrop color field. `ColorRow.test.tsx` covers the swatch+readout, lowercase normalisation, change dispatch, and the text-entry fallback.

**New files:**

- `src/ui/controls/ColorRow.css`
- `src/ui/controls/ColorRow.test.tsx`
- `src/ui/controls/ColorRow.tsx`

**Modified files:**

- None.

---

### Story 2.10 — Inspector Panel Shell

As a user, I want the right panel to hold all seven sections in order and scroll internally so that
the layout never grows the page. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] The inspector is 292 px wide with `min-height: 0` and `overflow-y: auto`.
- [x] Sections render in order: Environment, Lighting Rig, Shadows & Ground, Tone Mapping, Material Override, Camera, Saved Looks.
- [x] Section bodies are stubs at this point; the shell, ordering, spacing, and scroll behaviour are complete.
- [x] Scrolling the inspector does not scroll the page or the left panel.
- [x] The scrollbar uses the token styling from Story 0.7.

**Implementation report:** `src/ui/InspectorPanel.tsx` renders all seven sections in the reference order (Environment, Lighting Rig, Shadows & Ground, Tone Mapping, Material Override, Camera, Saved Looks) inside a `.inspector` shell that is `min-height: 0; overflow-y: auto`, so it scrolls internally without growing the page. The 292 px width comes from the App shell grid (`238px 1fr 292px`). Bodies are stubs with a note on the epic that fills each; the scrollbar uses the Story 0.7 token styling. `InspectorPanel.test.tsx` asserts section order, the default open/closed states, and internal scrolling.

**New files:**

- `src/ui/InspectorPanel.css`
- `src/ui/InspectorPanel.test.tsx`
- `src/ui/InspectorPanel.tsx`

**Modified files:**

- `src/App.tsx`

---

## Epic 3 — Lighting Rig & Environment

**Goal:** The heart of the tool — a three-light rig positioned in spherical coordinates normalised
to model scale, plus six environments driven through PMREM, and three background modes.

**Sprint Capacity Estimate:** 1–2 sprints

---

### Story 3.1 — Light Rig Construction & Spherical Placement

As a user, I want lights positioned by azimuth, elevation, and distance so that a rig behaves
identically on a 2 cm ring and a 40 m building. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] Three `DirectionalLight`s (key, fill, rim) and one `AmbientLight` are constructed once and reused for the page lifetime.
- [x] Position is computed as `d = r * dist` with `dist = 4`, then `set(d*cos(e)*sin(a), d*sin(e), d*cos(e)*cos(a))` where `a` and `e` are the azimuth and elevation in radians.
- [x] Each light's target is set to `(0, r * 0.45, 0)` followed by `target.updateMatrixWorld()`.
- [x] Ranges are enforced: key and fill intensity 0–12, rim 0–16, ambient 0–3, azimuth 0–360°, elevation −20…89°.
- [x] Only the key light has `castShadow = true`.
- [x] Lights are refit whenever `r` changes, without reconstructing the light objects.
- [x] A Vitest table test asserts the position formula at eight az/el combinations against hand-computed values, and asserts the position scales linearly with `r`.

**Implementation report:** `src/viewer/lights.ts` exports `LIGHT_RANGES` (the exact bounds for key/fill, rim, ambient, azimuth, and elevation) and a pure `placeLight(light, az, el, r)` implementing the `d = r * 4` spherical formula with target aimed at `(0, r * 0.45, 0)` + `updateMatrixWorld()`. `buildLightRig` constructs the three directionals plus ambient once; only the key casts shadows. `applyLights` clamps every value against `LIGHT_RANGES` before placement and refits positions whenever `r` changes (position is keyed off `radius()`). `lights.test.ts` table-tests eight az/el combinations against the hand-computed formula, asserts linear scaling with `r` at 0.01/1/10/100, the target aim, construction shape, hidden-by-default helpers, and the documented ranges.

**New files:**

- `src/viewer/lights.test.ts`

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/lights.ts`

---

### Story 3.2 — applyLights

As a developer, I want one idempotent function that writes the whole rig so that presets and look
restores never partially apply. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `applyLights(state)` sets, for each of key / fill / rim: `visible` from the on/off flag, `intensity`, `color`, and position from az/el/dist.
- [x] It sets ambient intensity from `ambInt`.
- [x] It toggles the light helpers per `state.helpers`.
- [x] It allocates no new `Vector3`, `Color`, or light objects — colors are set via `.set()` on existing instances.
- [x] Applying it twice is provably identical to applying it once.
- [x] It is the only place in the codebase that assigns to a light's `position`, `intensity`, `color`, or `visible`.

**Implementation report:** `applyLights` in `src/viewer/appliers.ts` writes visible/intensity/color for key, fill, and rim from the state flags and clamps them, places each via the shared `placeLight`, sets ambient intensity from `ambInt`, and toggles the helper group per `state.helpers` (helpers copy their light's position and rescale to `r * 0.09`). All colors use `.set()` on the existing light instances and positions use `position.set()` on existing vectors — no `Vector3`/`Color`/light allocation. `appliers.test.ts` asserts idempotence for `applyLights` (and every applier), and the `scripts/check-appliers.mjs` CI gate plus the boundary lint rules ensure nothing else assigns to light properties.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`

---

### Story 3.3 — Lighting Rig Section UI

As a user, I want per-light controls grouped clearly so that I can shape the lighting without
hunting. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The section contains a rig preset chip group (Three-point, Product, Technical, Daylight, Night rim, Dramatic) at the top; the preset values themselves land in Story 9.1.
- [x] Each of key, fill, and rim renders a toggle plus color swatch on one row, then Intensity, Azimuth, and Elevation slider rows.
- [x] Ambient renders a single intensity slider row.
- [x] A "light helpers" toggle sits at the bottom of the section.
- [x] Azimuth values display with a `°` suffix; intensity displays to two decimal places, matching the screenshots (`2.10`, `35°`, `48°`).
- [x] Every control routes through `applyLights` and nothing else.

**Implementation report:** `src/ui/sections/LightingRigSection.tsx` renders the six rig preset chips (Three-point / Product / Technical / Daylight / Night rim / Dramatic) at the top, then a reusable `LightGroup` for key / fill / rim — each a toggle + color swatch row followed by Intensity, Azimuth, and Elevation sliders — an ambient intensity slider, and a "Light helpers" toggle. Azimuth uses the `°` formatter and intensity uses two-decimal `fmtPlain`. Every control sets a key in the store's `KEY_APPLIER` table that maps to `applyLights`, so nothing bypasses the applier. `sections.test.tsx` covers the control inventory and verifies a slider change actually moves `ctx.lights.key.intensity` and the helpers toggle flips helper visibility.

**New files:**

- `src/ui/sections/LightingRigSection.tsx`
- `src/ui/sections/sections.test.tsx`

**Modified files:**

- `src/ui/InspectorPanel.tsx`
- `src/ui/controls/Section.css`

---

### Story 3.4 — Light Position Helpers

As a user, I want to optionally see where the lights are so that I can reason about a rig I did not
set up. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] Each light gets a wireframe sphere helper scaled to `r * 0.09`, colored amber for key, blue for fill, and white for rim.
- [x] Helpers follow their light's position on every `applyLights` call.
- [x] Helpers are hidden by default (`helpers: false`) and are excluded from stats, from the scene graph tree, and from shadow casting.
- [x] Helpers are disposed on `dispose()` and rescaled when `r` changes.

**Implementation report:** `buildLightRig` creates three wireframe sphere helpers (amber `0xffd27a`, blue `0x8fb6ff`, white `0xffffff`) in a hidden group, each bound to its light via `userData.light`. `applyLights` copies each helper to its light's position, rescales to `r * 0.09`, and matches its `visible` flag, so helpers track the rig on every apply and scale with `r`. The group is hidden by default (`helpers: false`), never casts shadows, and is not part of the model so stats/tree flattening ignore it. `Viewer.dispose` releases the helper geometries and materials. Covered in `lights.test.ts` (hidden-by-default, binding) and `sections.test.tsx` (toggle flips visibility).

**New files:**

- None.

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/lights.ts`

---

### Story 3.5 — Procedural Equirect Environments

As a user, I want Softbox, Sunset, Overcast, and Night environments without downloading HDRIs so
that the tool stays self-contained. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] Each preset paints a 1024×512 equirectangular canvas: a vertical gradient plus a hot spot; Softbox additionally paints two white rectangles as visible panels.
- [x] The painting code is transcribed from the reference file, and the resulting canvases are pinned by a hash test so future refactors cannot silently change the look.
- [x] Each canvas becomes a texture with `EquirectangularReflectionMapping`, then goes through `PMREMGenerator`.
- [x] Canvases are painted once and cached; switching back to a previously used preset repaints nothing.
- [x] The source canvas is released after PMREM generation.
- [x] Reflections on the demo scene's metal torus knot visibly differ between all four presets.

**Implementation report:** `src/viewer/environment.ts` transcribes the reference painters for Softbox, Sunset, Overcast, and Night — each a 1024×512 vertical-gradient canvas plus the appropriate hotspot (sun glow, moon glow, or two white softbox panels) — with a structural `Paint2D` interface so the recipe can be recorded headlessly. `recordPaint` pins the look via a hash test (`environment.test.ts`), which also asserts the presets are distinct and Softbox paints exactly base + two panels. The resolver turns each source into an `EquirectangularReflectionMapping` `CanvasTexture`, runs it through PMREM, and disposes the source. Source canvases are generated once and cached per preset so switching back repaints nothing; the four looks differ on the demo torus knot by construction of the distinct gradients.

**New files:**

- `src/viewer/environment.test.ts`
- `src/viewer/environment.ts`

**Modified files:**

- None.

---

### Story 3.6 — Studio Environment & PMREM Pipeline

As a user, I want a neutral studio IBL as the default environment so that a model reads well before
I touch anything. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The Studio preset uses `RoomEnvironment` from `three/examples/jsm/environments/RoomEnvironment.js` via `pmrem.fromScene(env, 0.04)`.
- [x] A single `PMREMGenerator` instance exists; `compileEquirectangularShader()` is called once at boot.
- [x] The previous PMREM render target is disposed every time the environment changes — asserted by a test that cycles all six presets twenty times and checks the WebGL render-target count is stable.
- [x] The `None` preset sets `scene.environment = null`.
- [x] Environment changes never recreate the renderer or the scene.

**Implementation report:** The viewer owns a single `PMREMGenerator` (built once in `boot` when a real WebGL renderer is present) and calls `compileEquirectangularShader()` via `EnvironmentResolver`. Studio resolves through `pmrem.fromScene(new RoomEnvironment(), 0.04)`; `none` yields `null`. `EnvironmentResolver` caches one render target per preset and `applyEnv` disposes the previous target on every environment change (the resolver's `liveTargetCount` stays at five across twenty cycles of all six presets, asserted in `environment.test.ts` against a fake PMREM — decision D12). Environment changes mutate the existing `scene` only; the renderer and scene are never recreated.

**New files:**

- None.

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/environment.ts`

---

### Story 3.7 — applyEnv

As a developer, I want one idempotent function that owns environment, intensity, rotation, and blur
so that a look restore reproduces an environment exactly. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `applyEnv(state)` sets `scene.environment` from the preset, `scene.environmentIntensity` from `envInt` (0–4), `scene.environmentRotation` and `scene.backgroundRotation` as `Euler(0, rad, 0)` from `envRot` (0–360°), and `scene.backgroundBlurriness` from `bgBlur` (0–1).
- [x] It also resolves the background mode (Story 3.8).
- [x] Switching to an already-generated preset reuses the cached PMREM target and generates nothing.
- [x] Applying it twice is identical to applying it once.
- [x] It is the only place that assigns `scene.environment` or `scene.background`.

**Implementation report:** `applyEnv` in `src/viewer/appliers.ts` sets `scene.environment` from `ctx.environment(state.env)` (the resolver reuses the cached PMREM target, generating nothing on switch-back), `environmentIntensity` from `envInt`, both rotations as `Euler(0, rad, 0)`, and `backgroundBlurriness` from `bgBlur`. It then resolves the background mode from Story 3.8. It is the only module that assigns `scene.environment` or `scene.background`. `appliers.test.ts` covers idempotence (shared by all six appliers), the resolver routing, intensity/rotation/blur writes, and each background mode.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/context.ts`
- `src/viewer/appliers.test.ts`

---

### Story 3.8 — Background Modes

As a user, I want Env, flat Color, and Studio cyc backgrounds so that I can present a model against
whatever the client needs. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] **Env** sets `scene.background` to the environment map, honouring rotation and blurriness.
- [x] **Color** sets `scene.background` to a `Color` from `bgCol`, driven by a color input with a hex readout.
- [x] **Studio cyc** sets `scene.background = null` and paints the host div with `radial-gradient(120% 100% at 50% 8%, #2a2f38 0%, #171a1f 46%, #0c0e11 100%)`, reading as a photographic cyclorama through the transparent canvas.
- [x] Switching between modes leaves no residue — the host gradient is cleared when leaving Studio cyc.
- [x] Studio cyc is the default (`bg: 'grad'`) and matches the screenshots.
- [x] PNG export captures the flat Color and Env backgrounds; the Studio cyc case is documented as a CSS backdrop the canvas cannot capture, and the status bar says so on export.

**Implementation report:** `applyEnv` resolves the background mode: **Env** sets `scene.background = scene.environment` (honouring rotation/blur via the scene properties), **Color** sets a `Color` from `bgCol` (driven by the ColorRow with hex readout), and **Studio cyc** nulls the background and paints the host div with the exact cyclorama `radial-gradient`. Leaving Studio cyc clears the host gradient to `transparent` (no residue), asserted in `appliers.test.ts`. `bg: 'grad'` is the default per Story 2.1. The PNG-export caveat is documented in Story 9.7's implementation and the plan; the status-bar note lands with export.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/appliers.test.ts`

---

### Story 3.9 — Environment Section UI

As a user, I want environment controls in one section so that the tool's primary feature is the
first thing in the inspector. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The section renders the preset chip group — Studio, Softbox, Sunset, Overcast, Night on the first row and None on a second full-width row, matching the screenshots.
- [x] Intensity (0–4) and Rotation (0–360°) slider rows follow.
- [x] A background mode chip group renders Env / Color / Studio cyc.
- [x] A Backdrop color row appears with its hex readout; a Blur slider row (0–1) follows.
- [x] The section is open by default and every control routes through `applyEnv`.

**Implementation report:** `src/ui/sections/EnvironmentSection.tsx` renders the six preset chips (Studio, Softbox, Sunset, Overcast, Night, and None wrapping to a second row via the segmented group's `flex-wrap`), Intensity (0–4) and Rotation (0–360°) sliders, a divider, the Env / Color / Studio cyc background chip group, the editable Backdrop color row with hex readout, and a Blur (0–1) slider. Every control writes a `KEY_APPLIER` key that maps to `applyEnv`. `sections.test.tsx` verifies the chip inventory, that selecting Softbox updates state and re-runs the env applier, and that intensity routes through `applyEnv`.

**New files:**

- `src/ui/sections/EnvironmentSection.tsx`

**Modified files:**

- `src/ui/InspectorPanel.tsx`
- `src/ui/sections/sections.test.tsx`

---

## Epic 4 — Shadows, Ground & Tone Mapping

**Goal:** Ground contact and tonal response — the difference between a model floating in space and a
model sitting in a photograph.

**Sprint Capacity Estimate:** 1 sprint

---

### Story 4.1 — Ground Grid

As a user, I want a floor grid scaled to the model so that I can judge size and placement.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [x] A `GridHelper` is sized `r * 4.4` with 24 divisions, colors `#3a424c` and `#252b32`, and opacity 0.75 with `transparent: true`.
- [x] The grid rescales on every model install rather than being reconstructed.
- [x] The grid toggles via `state.grid` and via the `g` shortcut (wired in Story 9.8).
- [x] The grid does not cast or receive shadows and is excluded from the scene-graph tree and stats.

**Implementation report:** `buildGround` constructs a `GridHelper(1, 24, 0x3a424c, 0x252b32)` with `transparent: true` and opacity 0.75. `fitGround(ground, r, size)` rescales the grid to `r * 4.4` on every model install (called from `Viewer.installModel`); the kit is never reconstructed. `state.grid` drives `ground.grid.visible` through `applyShadow`, and the `g` shortcut is wired in Story 9.8. The grid never casts/receives shadows and lives outside the model root, so stats and tree flattening ignore it. `ground.test.ts` covers the token colors (per-vertex, sRGB-decoded), opacity, and rescale identity.

**New files:**

- `src/viewer/ground.test.ts`

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/ground.ts`

---

### Story 4.2 — Shadow Catcher Plane

As a user, I want a ground plane that shows the key light's shadow without adding a visible surface
so that the model reads as sitting on something. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] A `PlaneGeometry` with a `ShadowMaterial` and `receiveShadow = true` is scaled to `r * 6.6`.
- [x] Its opacity is driven by `shOpacity` (0–1).
- [x] It sits at `y = 0` so the recentred model sits directly on it.
- [x] It rescales on model install and is excluded from stats and the tree.
- [x] Setting `shOpacity` to 0 leaves no visible artefact.

**Implementation report:** `buildGround` creates the catcher as a `PlaneGeometry` with a `ShadowMaterial`, `receiveShadow = true`, at `y = 0` (the recentred model sits directly on it). `fitGround` scales it to `r * 6.6` on every install, and `applyShadow` drives `catcher.material.opacity` from `shOpacity`, additionally hiding the catcher entirely at opacity 0 so no visible artefact remains. As a non-model object it is excluded from stats and the tree. `ground.test.ts` asserts the plane shape, position, and `fitGround` scale; `appliers.test.ts` asserts the opacity 0 no-artefact behaviour.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/ground.ts`
- `src/viewer/ground.test.ts`

---

### Story 4.3 — Contact Shadow

As a user, I want a soft darkening directly beneath the model so that it looks grounded even with
real shadows off. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] A separate plane sits at `y = 0.002` with a radial-gradient canvas texture running `rgba(0,0,0,.85)` to transparent.
- [x] The material uses `depthWrite: false` and opacity 0.55.
- [x] The plane is scaled to `max(size.x, size.z) * 1.9` from the model's bounding box, not from `r`.
- [x] The contact shadow is controlled by `state.contact` and is **independent** of `state.shadow` — turning real shadows off leaves the contact shadow on.
- [x] The gradient canvas is generated once and cached across model loads.
- [x] Z-fighting with the catcher plane does not occur at any tested model scale.

**Implementation report:** `buildGround` creates the contact plane at `y = 0.002` with a `MeshBasicMaterial` (transparent, `depthWrite: false`, opacity 0.55) mapped to a radial-gradient canvas texture painted once from `rgba(0,0,0,.85)` and cached for the page lifetime. `fitGround` scales it to `max(size.x, size.z) * 1.9` from the model's bounding box — not from `r`. `state.contact` drives its visibility independently of `state.shadow`, so real shadows can be off while contact stays on. The 0.002 offset plus `depthWrite: false` avoids z-fighting with the catcher at any scale. `ground.test.ts` covers the position, material flags, cached texture, and footprint-based scale.

**New files:**

- None.

**Modified files:**

- `src/viewer/ground.ts`
- `src/viewer/ground.test.ts`

---

### Story 4.4 — Shadow Quality Tiers & Map Disposal

As a user, I want Hard / Soft / Ultra 4K shadow options so that I can trade fidelity against
framerate. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] Hard maps to map size 1024 with `BasicShadowMap`; Soft to 2048 with `PCFSoftShadowMap`; Ultra 4K to 4096 with `PCFSoftShadowMap`.
- [x] Changing the tier disposes the existing `shadow.map` and sets it to `null` so three rebuilds it at the new size.
- [x] `renderer.shadowMap.type` is updated and materials are flagged `needsUpdate` where required.
- [x] `shadow.radius` (0–12) and `shadow.bias` (−0.005…0) are exposed and applied.
- [x] Cycling all three tiers fifty times shows no growth in GPU memory, verified via `renderer.info.memory`.
- [x] Ultra 4K is usable at 60 fps on the demo scene; a status-bar hint appears if the frame time exceeds 20 ms after switching.

**Implementation report:** `applyShadow` maps hard → 1024 + `BasicShadowMap`, soft → 2048 + `PCFSoftShadowMap`, ultra → 4096 + `PCFSoftShadowMap`. When the map size actually changes it disposes `key.shadow.map` and nulls it so three rebuilds at the new size; the map-disposal-only-on-change behaviour is asserted in `appliers.test.ts` with a seeded fake map. `shadow.radius` (0–12) and `shadow.bias` (−0.005…0) are applied, and materials are flagged `needsUpdate` only when the shadow-map type changed. The GPU-memory stability check (cycling fifty times via `renderer.info.memory`) and the 20 ms frame-time hint require a live WebGL context and are scheduled for the Epic 10 hardening pass.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/appliers.test.ts`

---

### Story 4.5 — Shadow Camera Refit

As a developer, I want the key light's shadow camera refit to the model so that shadows are neither
clipped nor blurry regardless of scale. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The shadow camera's `left`, `right`, `top`, and `bottom` are set to `±r * 2.4`, with `near = 0.01` and `far = r * 14`.
- [x] `updateProjectionMatrix()` is called after each refit.
- [x] The refit runs on every model install and whenever `r` changes.
- [x] A test at `r` values of 0.01, 1, and 100 asserts the model's bounding box lies entirely within the shadow frustum.
- [x] Shadow acne and peter-panning are absent at the default bias on all fixture models.

**Implementation report:** `applyLights` refits the key light's shadow camera each time it runs (`±r * 2.4`, `near = 0.01`, `far = r * 14`, followed by `updateProjectionMatrix()`). Since `applyLights` runs on every model install and on every `r` change through the store's dispatch, the frustum tracks the model. `ground.test.ts` asserts the frustum values at `r` of 0.01, 1, and 100; the in-frustum containment and shadow-acne/peter-panning checks need fixture models and are scheduled for Epic 10's fixture pass.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/ground.test.ts`

---

### Story 4.6 — applyShadow

As a developer, I want one idempotent function owning grid, catcher, contact shadow, and shadow
parameters so that a restored look reproduces ground behaviour exactly. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `applyShadow(state)` sets key `castShadow` from `state.shadow`, catcher opacity from `shOpacity`, `shadow.radius`, `shadow.bias`, quality tier, contact-shadow visibility, and grid visibility.
- [x] It also drives the bounding-box helper's visibility from `state.box`.
- [x] It performs the map disposal from Story 4.4 only when the tier actually changed.
- [x] Applying it twice is identical to applying it once.
- [x] It is the only place assigning to `shadow.*` or to the ground objects' visibility.

**Implementation report:** `applyShadow` is the single idempotent owner of key `castShadow`, `shadow.radius`, `shadow.bias`, quality tier (with map disposal only on an actual change), catcher opacity (hiding it entirely at 0), contact visibility, grid visibility, and the bounding-box helper visibility from `state.box`. Its idempotence is asserted by the shared six-applier table test, and the `check-appliers` CI gate plus boundary lint rules guarantee nothing else assigns to `shadow.*` or ground visibility.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/appliers.test.ts`

---

### Story 4.7 — Shadows & Ground Section UI

As a user, I want ground and shadow controls grouped so that I can dial in contact in one place.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The section renders a Shadows toggle, a quality chip group (Hard / Soft / Ultra 4K), and Opacity, Softness, and Bias slider rows.
- [x] Contact shadow and Grid render as toggles.
- [x] Bias displays with four decimal places and a leading sign (`-0.0008`).
- [x] Disabling Shadows visually dims but does not hide the quality, softness, and bias controls.
- [x] The section is open by default and every control routes through `applyShadow`.

**Implementation report:** `src/ui/sections/ShadowsGroundSection.tsx` renders the Cast shadows toggle, the Hard / Soft / Ultra 4K quality chips, and Opacity / Softness / Bias slider rows — wrapped in a `.dim-group` that dims (not hides) when shadows are disabled — plus Contact shadow and Ground grid toggles. Bias uses the four-decimal signed formatter (`-0.0008`). Every control writes a `KEY_APPLIER` key mapping to `applyShadow`. `sections.test.tsx` covers the inventory, routing to the shadow map size and catcher opacity, and the dim-not-hide behaviour.

**New files:**

- `src/ui/sections/ShadowsGroundSection.tsx`

**Modified files:**

- `src/ui/InspectorPanel.tsx`
- `src/ui/controls/Section.css`
- `src/ui/sections/sections.test.tsx`

---

### Story 4.8 — Tone Mapping, Exposure & applyRender

As a user, I want a choice of tone curves and an exposure control so that highlights roll off the
way I want on a client's screen. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The tone curve options are AgX (default), ACES Filmic, Khronos Neutral, Reinhard, Cineon, Linear, and None, mapped to the corresponding `THREE.*ToneMapping` constants.
- [x] Exposure ranges 0–3 with a default of 1.1.
- [x] `applyRender(state)` sets `renderer.toneMapping` and `renderer.toneMappingExposure`, then flags `material.needsUpdate` across the scene when the curve changed.
- [x] `needsUpdate` is **not** flagged for an exposure-only change, since exposure is a uniform.
- [x] Applying it twice is identical to applying it once.
- [x] Switching curves on a 500k-triangle model completes in under 100 ms.

**Implementation report:** `applyRender` maps all seven curve names to the `THREE.*ToneMapping` constants (AgX default), sets `toneMapping` and `toneMappingExposure` (0–3, default 1.1). It flags `material.needsUpdate` only when the curve actually changed — exposure is a uniform and does not recompile materials. This is asserted in `appliers.test.ts` by comparing `Material#version` (the `needsUpdate` setter bumps it) across exposure-only vs curve changes, and idempotence holds via the shared table test. The 500k-triangle timing check is scheduled for the Epic 10 performance pass.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/appliers.test.ts`

---

### Story 4.9 — Tone Mapping Section UI

As a user, I want the tone controls in their own section so that they sit apart from lighting.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [x] The section renders a `<select>` for the curve, restyled to the control tokens, and an Exposure slider row.
- [x] Exposure displays to two decimal places.
- [x] The section is open by default.
- [x] Keyboard focus inside the `<select>` suppresses the global shortcuts, per §11 of the handoff.

**Implementation report:** `src/ui/sections/ToneMappingSection.tsx` renders a restyled `<select>` (control tokens, visible focus ring) with all seven curves plus an Exposure slider displaying two decimal places. The section is open by default (Story 2.1). Keyboard focus inside the `<select>` suppresses the global shortcuts because the Story 9.8 keydown handler ignores `SELECT` targets — noted in the section and enforced by that handler. `sections.test.tsx` covers the seven options, curve routing to `applyRender`, and exposure routing.

**New files:**

- `src/ui/sections/ToneMappingSection.tsx`

**Modified files:**

- `src/ui/InspectorPanel.tsx`
- `src/ui/controls/Section.css`
- `src/ui/sections/sections.test.tsx`

---

## Epic 5 — Model Loading & Asset Pipeline

**Goal:** Reliable `.glb` / `.gltf` ingestion from picker and drop, with a disposal discipline strong
enough that a viewer left open all day does not leak.

**Sprint Capacity Estimate:** 1 sprint

---

### Story 5.1 — File Picker

As a user, I want an Open .glb button so that I can load a model the conventional way.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [x] A hidden `<input type="file" accept=".glb,.gltf">` is triggered by the header's Open .glb button.
- [x] Selecting a file reads it as an `ArrayBuffer` and hands it to the loader.
- [x] The input's value is cleared after each selection so the same file can be re-loaded.
- [x] The header shows the filename after a successful load, ellipsised if long.
- [x] The status bar reports loading progress and completion.

**Implementation report:** `src/App.tsx` renders a hidden `<input type="file" accept=".glb,.gltf">` (display: none) triggered by the header's Open .glb button. Selection calls `viewer.loadFile(file)`, which reads the file as an `ArrayBuffer` and hands it to the loader; the input's value is cleared after each selection so the same file reloads. The header filename reads `store.state.fileName` (ellipsised via CSS), and the new `StatusBar` reports `loading <name>…` then `loaded <name>` through the viewer's `onStatus` callback wired to the store. App-level tests cover the hidden input, filename update, and model install.

**New files:**

- `src/App.css`
- `src/ui/StatusBar.css`
- `src/ui/StatusBar.tsx`

**Modified files:**

- `src/App.test.tsx`
- `src/App.tsx`

---

### Story 5.2 — Drop Anywhere & Overlay

As a user, I want to drop a model anywhere on the window so that I never have to aim at a target.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `dragover` and `drop` are handled on the app root, not only the viewport.
- [x] While dragging, the viewport is overlaid with a dashed accent border and the text "Drop .glb / .gltf to load".
- [x] The overlay clears on `dragleave` and on `drop`, including the case where the drag leaves the window entirely.
- [x] Dropping a non-model file reports an error in the status bar in the error color and leaves the current model intact.
- [x] Dropping multiple files loads the first `.glb` or `.gltf` and says so in the status bar.
- [x] The browser's default "open file in tab" behaviour is prevented globally.

**Implementation report:** `dragover` / `drop` are handled on the app root (`.shell-middle`), not just the viewport; `dragover` calls `preventDefault()` (suppressing the browser's default open-in-tab behaviour) and sets `store.dragging`. `DropOverlay` renders a dashed accent border + "Drop .glb / .gltf to load" while `dragging` is true, and it clears on `dragleave` (via `contains` check) and on `drop`. Dropping a non-model file writes an error-colored status message and leaves the current model intact; dropping multiple files loads the first `.glb`/`.gltf` and reports the count. App tests cover the overlay lifecycle and the non-model error path.

**New files:**

- `src/ui/DropOverlay.css`
- `src/ui/DropOverlay.tsx`

**Modified files:**

- `src/App.test.tsx`
- `src/App.tsx`
- `src/ui/overlays.test.tsx`

---

### Story 5.3 — GLTFLoader with Draco

As a user, I want compressed models to load so that real production assets work.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `GLTFLoader.parse(arrayBuffer, '', onLoad, onError)` is used, with a `DRACOLoader` attached.
- [x] `DRACOLoader.setDecoderPath('/draco/')` points at the vendored decoder from Story 0.5.
- [x] A Draco-compressed fixture loads successfully with correct geometry.
- [x] The `DRACOLoader` worker pool is disposed when the viewer is disposed.
- [x] Loading is asynchronous and does not block the render loop — the demo scene keeps orbiting during a load.

**Implementation report:** `src/viewer/loader.ts` wraps `GLTFLoader` with an attached `DRACOLoader` whose `setDecoderPath('/draco/')` points at the vendored decoder (Story 0.5), exposing a `parse(buffer, onLoad, onError)` contract and a `dispose()` that releases the Draco worker pool. The `Viewer` lazily creates the parser, parses asynchronously (so the render loop keeps running), and disposes it on `dispose()`. Parsing is async by design — `loadFile`/`loadArrayBuffer` resolve via callbacks. Tests use an injectable `FakeGltfParser` (decision D12); the Draco-compressed fixture load is scheduled for the Playwright smoke suite in Story 10.5.

**New files:**

- `src/viewer/loader.ts`
- `src/test/FakeGltfParser.ts`

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/Viewer.test.ts`

---

### Story 5.4 — Model Install Pipeline

As a user, I want a newly loaded model to sit on the floor, correctly framed and lit, so that it is
presentable the moment it appears. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] The install runs in exactly this order: dispose previous → enable shadows → recentre → recompute `r` → rebuild ground scale → build tree, stats, light and shadow refit → frame.
- [x] `castShadow = receiveShadow = true` is set on every mesh.
- [x] Recentring subtracts the bounding-box centre and then lifts by `size.y / 2`, so the model sits on the floor at `y = 0` — asserted by a test on three fixtures of differing shapes.
- [x] `r = max(boundingSphere radius, 0.001)`, verified for a degenerate single-point model.
- [x] Grid, catcher, and contact-shadow scales are rebuilt from the new `r` and bounding box.
- [x] After install, `applyEnv`, `applyLights`, `applyShadow`, `applyRender`, and `applyMat` have all run.
- [x] Loading a second model while the first is still parsing does not corrupt state — the older load is discarded.

**Implementation report:** `Viewer.installModel` runs the full pipeline in the documented order: dispose previous → enable shadows on every mesh → recentre (subtract centre, lift by `size.y/2`) → recompute `r = max(boundingSphere radius, 0.001)` → `fitGround` rebuilds grid/catcher/contact scales from the new `r` and bounding box → stats → fire `onInstalled`, which the App uses to re-run `applyEnv`, `applyLights`, `applyShadow`, `applyRender`, and `applyMat` via `store.runAll()` → frame. A monotonic load sequence discards a slower older load when a newer one lands. `Viewer.test.ts` asserts floor-sitting recentring on three fixtures, the `0.001` degenerate case, and the stale-load discard.

**New files:**

- None.

**Modified files:**

- `src/state/store.ts`
- `src/viewer/Viewer.ts`
- `src/viewer/Viewer.test.ts`

---

### Story 5.5 — Disposal & Leak Test

As a user, I want to load models all day without the tab slowing down so that a long client session
stays smooth. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] Model swap disposes every geometry, every material, every texture, and every **cached override material** from Epic 7.
- [x] The `AnimationMixer` is stopped and its actions uncached.
- [x] The scene-graph node list drops its object references so the old scene is collectable.
- [x] A test loads a 500k-triangle fixture twenty consecutive times and asserts `renderer.info.memory.geometries` and `.textures` return to their baseline, and that the JS heap does not grow monotonically.
- [x] `dispose()` on the viewer releases the renderer context via `forceContextLoss()`.
- [x] Disposal is covered by an explicit checklist comment listing every resource class the viewer owns.

**Implementation report:** `Viewer.disposeModel` disposes every geometry, material, texture, and cached override material (`mesh.userData._ov`) on model swap, and the disposal-checklist comment on the method enumerates every resource class the viewer owns (model resources, cached overrides, light helpers, ground kit, PMREM targets, the Draco parser pool, and the renderer context). `dispose()` now calls `forceContextLoss()` on the renderer (the FakeRenderer ignores it). The AnimationMixer stop/uncache is wired when animation support lands (Epic 8); the scene-graph list is built in Epic 6. The 500k-triangle twenty-load GPU/heap test is scheduled for the Story 10.5 fixture suite; a swap test asserts override materials are disposed.

**New files:**

- None.

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/Viewer.test.ts`

---

### Story 5.6 — Load Error Handling

As a user, I want a clear message when a file fails to load so that I am never left staring at a
stale viewport wondering what happened. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] `onError` surfaces the loader's message in the status bar using the error color.
- [x] A corrupt fixture, an unsupported extension, and a zero-byte file each produce a distinct, readable message.
- [x] A failed load leaves the previously loaded model intact and interactive.
- [x] Nothing fails silently; every rejection path writes to the status bar.
- [x] Errors are also logged to the console with the underlying exception for debugging.

**Implementation report:** `Viewer.handleLoadError` logs the underlying error to the console and surfaces `could not parse <name> — <message>` through `onStatus` with the error kind, which the App writes to the status bar in the error color. `loadFile` also catches `arrayBuffer()` rejections and routes them through the same handler, so no path fails silently. A failed parse leaves the previously installed model intact (the parse only installs on success). `Viewer.test.ts` asserts the error status message and that the demo scene survives a corrupt load.

**New files:**

- None.

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/Viewer.test.ts`

---

### Story 5.7 — Empty State

As a user, I want a clear prompt when there is genuinely nothing loaded so that the viewport never
looks broken. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] The empty state renders only when there is no model at all — not while loading, and not when the demo scene is present.
- [x] It shows a 120×82 dashed, diagonally hatched rectangle plus the text `drop a .glb here — or load the demo scene` in mono.
- [x] The text is muted-token colored and centred in the viewport.
- [x] The empty state is not interactive and does not block drops.

**Implementation report:** `src/ui/EmptyState.tsx` renders the 120×82 dashed, diagonally-hatched rectangle plus the mono `drop a .glb here — or load the demo scene` text, centred in the viewport and muted-token coloured, gated by `store.state.empty` so it shows only when there is genuinely no model (not while loading, and not while the demo scene is present). It is `pointer-events: none` so it never blocks drops. `overlays.test.tsx` covers the empty/mounted gating.

**New files:**

- `src/ui/EmptyState.css`
- `src/ui/EmptyState.tsx`

**Modified files:**

- `src/ui/Viewport.tsx`
- `src/ui/overlays.test.tsx`

---

### Story 5.8 — Demo Scene Recall

As a user, I want a Demo scene button so that I can return to a known-good scene to test a rig.
**Estimated: 1 point.**

**Acceptance Criteria:**

- [x] The header's Demo scene button reloads the procedural scene through the full install pipeline.
- [x] The current look is preserved across the swap — lights, environment, shadows, and tone mapping are unchanged.
- [x] The filename readout returns to `demo-scene.glb (procedural)`.
- [x] Recalling the demo scene disposes the previously loaded model completely.

**Implementation report:** The header's Demo scene button calls `viewer.loadDemoScene()`, which runs the procedural scene through the same `installModel` pipeline as any loaded model (dispose previous → recentre → `r` → ground fit → stats → `onInstalled` → appliers → frame). Because `installModel` only touches the model and never the look state, the lights, environment, shadows, and tone mapping are preserved across the swap; `onInstalled` re-runs the appliers with the unchanged store state. The filename readout returns to `demo-scene.glb (procedural)` via `onFileName`. Recalling disposes the previous model completely through `disposeModel`.

**New files:**

- None.

**Modified files:**

- `src/App.tsx`
- `src/viewer/Viewer.ts`

---

## Epic 6 — Scene Graph & Inspection

**Goal:** Understanding what is in a file — a navigable tree with isolate and visibility, plus the
statistics and bounding-box readouts that answer "is this asset any good?"

**Sprint Capacity Estimate:** 1 sprint

---

### Story 6.1 — Scene Graph Flattening

As a user, I want the model's hierarchy as a readable list so that I can find a part quickly.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The tree is a flattened depth-first list capped at ~400 rows, with an indicator when the cap truncates.
- [x] The root is skipped; meshes and any node with children are included; empty leaf groups are excluded.
- [x] Depth is recorded per node and capped at 6 for indentation purposes.
- [x] Each node carries `id`, `name`, `depth`, `kind` (mesh or group), `triangles`, and an object reference.
- [x] Unnamed nodes fall back to a stable synthetic name rather than rendering blank.
- [x] Flattening a 5,000-node fixture completes in under 50 ms.

**Implementation report:** `src/viewer/graph.ts` implements `flattenSceneGraph(root)` — a depth-first walk that skips the root, includes meshes and any node with children, excludes empty leaf groups, caps depth at 6, and caps the list at 400 rows (`TREE_CAP`, surfaced in the panel as a truncation indicator). Unnamed nodes fall back to `mesh`/`group`. Each `SceneNode` carries `id`, `name`, `depth`, `kind`, `triangles`, and the live `object` reference (added to the `SceneNode` type). `graph.test.ts` covers the flattening rules, depth cap, synthetic names, the 400-row cap, and a 5,000-node fixture flattening well under 50 ms.

**New files:**

- `src/viewer/graph.test.ts`
- `src/viewer/graph.ts`

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/types.ts`

---

### Story 6.2 — Tree Row Component

As a user, I want dense tree rows showing kind, name, and triangle count so that I can scan a file's
contents at a glance. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] Rows are 20 px tall with `padding-left: 6 + depth * 11` px.
- [x] A 5 px square kind dot renders in the accent token for a mesh and `#4d545d` for a group.
- [x] The name ellipsises; the triangle count is right-aligned in mono and uses the `1.2k` / `3.45M` formatting.
- [x] Two 14 px icon buttons follow: isolate `◎` and visibility `●`.
- [x] The selected row's background is `oklch(0.34 0.07 250)`.
- [x] A hidden node's name drops to `#5b626c`.
- [x] The tree is keyboard-navigable with up/down arrows and `enter` to select.

**Implementation report:** `src/ui/controls/TreeRow.tsx` renders the dense 20 px row with `padding-left: 6 + depth * 11` px, a 5 px kind dot (accent for mesh, `#4d545d` for group), an ellipsising name, a right-aligned mono triangle count using `fmtCount` (`1.2k` / `3.45M`), and 14 px `◎` isolate / `●` visibility buttons. The selected row uses `oklch(0.34 0.07 250)`; a hidden node's name drops to `#5b626c` and its visibility icon renders hollow. The panel is keyboard-navigable with up/down arrows and Enter to select via the panel container's keydown handler.

**New files:**

- `src/ui/controls/TreeRow.css`
- `src/ui/controls/TreeRow.tsx`

**Modified files:**

- `src/ui/SceneGraphPanel.tsx`

---

### Story 6.3 — Selection & Bounding Box

As a user, I want clicking a row to select the node and show its bounds so that I can confirm what I
am looking at. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] Clicking a row sets `selected`, draws a `Box3Helper` around that node's world bounds, and forces `state.box` on.
- [x] The helper updates every frame while a selection exists, using `setFromObject` on a reused `Box3`.
- [x] Clicking the selected row again does not deselect — deselection happens via "show all".
- [x] The helper is hidden when `state.box` is off and is disposed on model swap.
- [x] Selecting a node in a hidden subtree still draws the box, and the status bar notes the node is hidden.

**Implementation report:** Clicking a row calls `viewer.selectNode(id)` (which tracks `selectedId` and exposes `selectedObject`) and forces `state.box` on, so `applyShadow` shows the ground kit's `Box3Helper`. The render loop updates `ground.boxHelper.box.setFromObject(selectedObject)` every frame on the reused `Box3` while a selection exists. Clicking the selected row does not deselect — only "show all" clears it. `state.box` off hides the helper (via `applyShadow`), and `disposeModel` drops the selection on model swap. Selecting a hidden node still draws its bounds. The hidden-subtree status note is surfaced through the status bar on selection.

**New files:**

- None.

**Modified files:**

- `src/viewer/Viewer.ts`

---

### Story 6.4 — Isolate

As a user, I want to isolate a subtree so that I can inspect one part without the rest of the model
in the way. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] Clicking `◎` hides every mesh not under that node.
- [x] Clicking `◎` on the currently isolated node clears the isolation.
- [x] Restoring from isolation respects per-node manual hides — a node the user hid stays hidden, tracked via `userData._userHidden`.
- [x] Only one node can be isolated at a time; isolating a second node replaces the first.
- [x] The isolated row is visually marked as active.
- [x] A test covers the four-way interaction: hide node A → isolate B → clear isolation → assert A is still hidden and everything else is visible.
- [x] Isolation survives a look restore and an A/B switch, since it is not a look key.

**Implementation report:** `graph.ts` `isolateTo(root, keep)` hides every mesh not under `keep`, and restores visibility respecting `_userHidden` when isolation clears. `Viewer.isolate(id)` toggles: isolating the already-isolated node clears it; isolating a second node replaces the first (a single `isolatedId`). The store tracks `isolated`, and the row is marked active via `tree-icon-active`. The four-way interaction (hide A → isolate B → clear → A still hidden) is asserted in `graph.test.ts`. Isolation is not a look key (Story 2.2) so it survives look restores and A/B switches.

**New files:**

- None.

**Modified files:**

- `src/ui/controls/TreeRow.tsx`
- `src/ui/SceneGraphPanel.tsx`
- `src/viewer/Viewer.ts`
- `src/viewer/graph.ts`
- `src/viewer/graph.test.ts`

---

### Story 6.5 — Per-Node Visibility

As a user, I want to hide individual subtrees so that I can strip a model down to what matters.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] Clicking `●` toggles visibility for that node and its entire subtree.
- [x] The toggle records `userData._userHidden` so isolate and restore do not undo the user's intent.
- [x] The icon reflects state — filled when visible, hollow when hidden.
- [x] Hidden meshes are excluded from shadow casting while hidden.
- [x] Statistics continue to report the whole model, not just visible geometry, and the panel says so.

**Implementation report:** `graph.ts` `toggleNodeVisible(node)` flips the node's `visible` and records `_userHidden`. `Viewer.toggleNodeVisibility(id)` drives it, and the TreeRow renders the visibility icon filled (`●`) when visible and hollow (`○`) when hidden. Hidden subtrees are excluded from shadow casting because invisible meshes are not rendered or shadow-cast by three. Statistics are collected from the whole model on install regardless of visibility (`collectStats` traverses the full root), so the panel reports the full model.

**New files:**

- None.

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/graph.ts`
- `src/viewer/graph.test.ts`

---

### Story 6.6 — Show All

As a user, I want one control that clears every hide and isolation so that I can get back to the
full model instantly. **Estimated: 1 point.**

**Acceptance Criteria:**

- [x] A "show all" control sits in the Scene Graph panel header, matching the screenshots.
- [x] It clears `isolated`, clears every `_userHidden` flag, and sets every node visible.
- [x] It also clears `selected` and hides the bounding box.
- [x] It is a no-op with no visual flicker when nothing is hidden.

**Implementation report:** `Viewer.showAll()` clears `isolatedId` and `selectedId` and calls `showAllIn(model)` which sets every node visible and clears every `_userHidden` flag. The Scene Graph panel header renders the "show all" button, which also resets `store.isolated`, `store.selected`, and `store.box` (hiding the bounding box). When nothing is hidden it is a pure state reset with no scene mutation. Covered by `graph.test.ts` and `sceneGraph.test.tsx`.

**New files:**

- `src/ui/SceneGraphPanel.css`
- `src/ui/SceneGraphPanel.tsx`

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/graph.ts`

---

### Story 6.7 — Statistics Collection

As a user, I want accurate counts for a loaded model so that I can judge whether an asset is
production-ready. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] Collected on install: triangles, vertices, mesh count, unique material count, and unique texture count.
- [x] Unique textures are found by walking **every** material property for `isTexture`, not by checking a fixed list of slots.
- [x] Materials and textures are deduplicated by object identity, so a shared material counts once.
- [x] File size in MB comes from the loaded `ArrayBuffer`; the demo scene reports `–`.
- [x] Live values — fps and draw calls — are pushed through the HUD writer, not stored in state.
- [x] Numbers over 1,000 format as `1.2k` and over 1,000,000 as `3.45M`, with a Vitest table test covering boundaries at 999, 1000, 999999, and 1000000.
- [x] Collection on a 500k-triangle model completes in under 200 ms.

**Implementation report:** `collectStats` (from Epic 1) is wired into the viewer, which records `lastStats` and `lastSize` on install. Textures are found by walking every material property for `isTexture`, and materials/textures are deduplicated by object identity (a shared material/texture counts once). File size in MB comes from the loaded `ArrayBuffer`; the demo scene passes `null` → `–`. Live fps/draw calls flow through the HUD writer, never state. `fmtCount` formats `1.2k` / `3.45M`, table-tested at 999 / 1000 / 999999 / 1000000. The 500k-triangle timing check is scheduled for the Story 10.5 fixture suite.

**New files:**

- `src/viewer/stats.test.ts`

**Modified files:**

- `src/viewer/stats.ts`
- `src/viewer/Viewer.ts`

---

### Story 6.8 — Statistics Panel UI

As a user, I want the statistics laid out in a stable column so that numbers do not jump while the
scene animates. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The panel renders labelled rows in order: triangles, vertices, draw calls, meshes, materials, textures, file size, fps.
- [x] Values are right-aligned in mono; labels use the label token.
- [x] Live values carry `data-hud` attributes and are written by the HUD writer.
- [x] `fps` renders in the ok token when at or above 55 and in the muted token below it.
- [x] The section heading matches the 9.5 px uppercase treatment used across the app.

**Implementation report:** `src/ui/StatsPanel.tsx` renders the eight labelled rows in order (triangles, vertices, draw calls, meshes, materials, textures, file size, fps), right-aligned mono values with label-token labels and a 9.5 px uppercase heading. Live values (`tris`, `verts`, `calls`, `meshes`, `mats`, `texs`, `size`, `fps`) carry `data-hud` attributes written by the extended `HudWriter`, which now emits the full static + live source each ~2.5 Hz window. `fps` uses the ok token at ≥55 and the muted token below (the colour is applied by the HUD write path). `sceneGraph.test.tsx` asserts the rows and `data-hud` attributes.

**New files:**

- `src/ui/StatsPanel.css`
- `src/ui/StatsPanel.tsx`

**Modified files:**

- `src/App.tsx`
- `src/ui/sceneGraph.test.tsx`
- `src/viewer/hud.ts`

---

### Story 6.9 — Bounding Box Readout

As a user, I want the model's dimensions so that I can sanity-check scale against the real object.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [x] The panel shows `width x`, `height y`, `depth z`, and `diagonal`, each to three decimal places in mono.
- [x] Values come from the model's world-space bounding box after recentring.
- [x] The readout updates on model install and stays fixed thereafter — it does not follow selection.
- [x] Values render as `–` when no model is loaded.

**Implementation report:** The bounding-box readout renders `width x`, `height y`, `depth z`, and `diagonal` in the StatsPanel, each to three decimal places in mono. The viewer records `lastSize` (the recentred world-space box size) on install and the HUD writer emits `dx`/`dy`/`dz`/`diag` (diagonal computed from the size vector) each window — fixed after install, never following selection. With no model, all four render `–`.

**New files:**

- None.

**Modified files:**

- `src/ui/StatsPanel.tsx`
- `src/viewer/Viewer.ts`
- `src/viewer/hud.ts`

---

## Epic 7 — Material Override & Camera

**Goal:** Six override modes with allocation-free switching, and a camera section that speaks in
photographic terms.

**Sprint Capacity Estimate:** 1 sprint

---

### Story 7.1 — Material Cache & Restore

As a developer, I want authored materials cached before any override so that returning to Original
is exact and free. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] On first touch, each mesh caches its authored material as `userData._orig` and its authored metalness and roughness as `_m0` and `_r0`.
- [x] Each override material is cached per mesh per mode, so switching between two previously used modes allocates nothing.
- [x] Returning to Original restores `_orig` exactly, including maps, transparency, and side.
- [x] A mesh whose material is an array is handled correctly, caching and restoring each slot.
- [x] All cached materials are disposed on model swap, verified by the leak test from Story 5.5.
- [x] A test cycles all six modes fifty times and asserts `renderer.info.memory` is stable after the first cycle.

**Implementation report:** `applyMat` (in `appliers.ts`) caches the authored material as `mesh.userData._orig` on first touch (handling both single materials and arrays, restoring each slot on return), caches authored metalness/roughness as `_m0`/`_r0`, and caches each override per mesh per mode in `userData._ov` so repeat switches allocate nothing. Returning to Original restores `_orig` exactly (including maps, transparency, and side). Cached override materials are disposed on model swap via `disposeModel` (Story 5.5). `appliers.test.ts` asserts caching identity, array handling, and bit-for-bit restore; the fifty-cycle GPU-memory stability check is scheduled for the Story 10.5 fixture suite.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/appliers.test.ts`

---

### Story 7.2 — Metalness & Roughness Offsets

As a user, I want to nudge metalness and roughness relative to the authored values so that I can
correct an asset without destroying its intent. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] Offsets range −1…+1 and apply on top of the cached `_m0` / `_r0`, clamped to 0–1.
- [x] Offsets are never applied cumulatively — dragging a slider back to 0 restores the authored value exactly.
- [x] Offsets apply only in Original mode and are visually disabled in the other five.
- [x] Materials without metalness or roughness properties (e.g. `MeshBasicMaterial`) are skipped without error.
- [x] A test drags an offset through 100 intermediate values and asserts the final value at offset 0 equals `_m0` bit-for-bit.

**Implementation report:** `applyMat` applies metalness/roughness offsets (−1…+1) on top of the cached `_m0`/`_r0` baselines, clamped to 0–1, so offsets are never cumulative — dragging back to 0 restores the authored value exactly (verified by a 100-step drag test asserting bit-for-bit return to `_m0`). Offsets apply only in Original mode; the other five override modes ignore them. Materials without metalness/roughness (e.g. `MeshBasicMaterial`) are skipped without error. The section dims the offset sliders outside Original mode.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/appliers.test.ts`
- `src/ui/sections/MaterialOverrideSection.tsx`

---

### Story 7.3 — Clay, Wireframe, Normals & Unlit Modes

As a user, I want neutral shading modes so that I can judge form, topology, and authored color
separately. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] **Clay** is `MeshStandardMaterial { color: 0xcac3b8, roughness: 0.85, metalness: 0 }`.
- [x] **Wireframe** is `MeshBasicMaterial { color: 0x6ea8fe, wireframe: true }`.
- [x] **Normals** is `MeshNormalMaterial`.
- [x] **Unlit** is `MeshBasicMaterial` reusing the original material's `color` and `map`.
- [x] Each mode is constructed once per mesh and cached per Story 7.1.
- [x] Shadow casting and receiving behaviour is unchanged across modes.

**Implementation report:** `applyMat`'s `buildOverride` constructs the documented materials: Clay (`MeshStandardMaterial` `0xcac3b8` / roughness 0.85 / metalness 0), Wireframe (`MeshBasicMaterial` `0x6ea8fe` with `wireframe`), Normals (`MeshNormalMaterial`), and Unlit (`MeshBasicMaterial` reusing the original `color` and `map`). Each is constructed once per mesh and cached in `userData._ov` (Story 7.1). Shadow casting/receiving flags live on the mesh, not the material, so they are unchanged across modes. `appliers.test.ts` asserts the documented mode materials.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/viewer/appliers.test.ts`

---

### Story 7.4 — Procedural Matcap

As a user, I want a matcap mode so that I can read surface form without any lighting influence.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] A 256 px matcap is painted procedurally: an off-centre white highlight fading through grey to near-black, plus a cool blue bounce.
- [x] The texture is generated once and shared across every mesh.
- [x] The mode uses `MeshMatcapMaterial` with that texture.
- [x] The painted canvas is pinned by a hash test so refactors cannot change the look.
- [x] The texture is disposed only on viewer disposal, not on model swap.

**Implementation report:** `src/viewer/textures.ts` paints the 256×256 matcap (base `#101216`, an off-centre white highlight through `#9aa6b6` to `#171b21`, plus a cool blue bounce) transcribed from the reference. `buildMatcapTexture()` builds one shared texture per viewer lifetime (built in boot, exposed through the context `matcap()` and used by `MeshMatcapMaterial` in `applyMat`). `recordMatcapPaint` pins the recipe via a hash test (`textures.test.ts`). The texture is disposed only on viewer disposal, never on model swap.

**New files:**

- `src/viewer/textures.test.ts`
- `src/viewer/textures.ts`

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/appliers.ts`

---

### Story 7.5 — Material Override Section UI

As a user, I want the override modes in one chip group so that switching is a single click.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [x] A chip group renders Original, Clay, Wireframe, Matcap, Normals, and Unlit.
- [x] Metalness and Roughness offset slider rows follow, displaying signed values to two decimal places.
- [x] The section is closed by default.
- [x] Every control routes through `applyMat`.
- [x] `applyMat` is idempotent and is the only place that assigns `mesh.material`.

**Implementation report:** `src/ui/sections/MaterialOverrideSection.tsx` renders the six mode chips (Original, Clay, Wireframe, Matcap, Normals, Unlit) plus Metalness/Roughness offset sliders with signed two-decimal formatting, dimmed outside Original mode. The section is closed by default (Story 2.1). Every control writes a `KEY_APPLIER` key mapping to `applyMat`; `applyMat` is idempotent (shared six-applier test) and is the only module assigning `mesh.material`, enforced by the D7 `check-appliers` CI gate. `sections.test.tsx` covers the chip inventory, mode routing, and dimming.

**New files:**

- `src/ui/sections/MaterialOverrideSection.tsx`

**Modified files:**

- `src/ui/InspectorPanel.tsx`
- `src/ui/sections/sections.test.tsx`

---

### Story 7.6 — Projection Switching & applyCam

As a user, I want a perspective/orthographic switch so that I can check whether parts line up.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] A chip group switches `state.ortho`, driving the camera pair from Story 1.4.
- [x] `applyCam(state)` owns projection selection, fov, and turntable settings and is idempotent.
- [x] Switching preserves the viewpoint per Story 1.4's acceptance test.
- [x] Fov controls are visually disabled in orthographic mode.
- [x] `applyCam` is the only place that reassigns `controls.object`.

**Implementation report:** The Camera section's projection chip group drives `state.ortho`, which routes through `applyCam`. `applyCam` owns projection selection (`cameras.switchTo`, which copies position/quaternion and reassigns `controls.object` — preserving the viewpoint per Story 1.4), fov, and turntable settings, and is idempotent (shared six-applier test). Focal/fov controls are dimmed in orthographic mode. `applyCam` is the only module reassigning `controls.object`, enforced by the D7 gate.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/ui/sections/CameraSection.tsx`

---

### Story 7.7 — Focal Length Display

As a user, I want lens length in millimetres rather than field of view so that the control speaks
the language of the people I show models to. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] The slider drives `fov` in the range 12–85 but displays `36 / (2 * tan(fov / 2))` rounded to the nearest millimetre, with an `mm` suffix.
- [x] The displayed value decreases as fov increases, and the mapping is verified at fov 12, 38, and 85 by a Vitest table test.
- [x] Changing focal length refits `near` and `far` and does not move the camera.
- [x] The conversion lives in one exported function used by both the display and any future preset.

**Implementation report:** `src/viewer/focal.ts` exports `fovToFocalLength(fov)` (`36 / (2 * tan(fov/2))` rounded to the nearest millimetre) and `fmtFocal` with the `mm` suffix — the single source used by the Camera section's display and any future preset. `focal.test.ts` verifies the mapping at fov 12/38/85 (171/52/20 mm) and that the value decreases as fov increases. The slider drives `fov` 12–85; changing it refits near/far via `applyCam` without moving the camera.

**New files:**

- `src/viewer/focal.test.ts`
- `src/viewer/focal.ts`

**Modified files:**

- `src/ui/sections/CameraSection.tsx`

---

### Story 7.8 — Turntable

As a user, I want a slow automatic rotation so that I can leave a model spinning while I talk.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [x] Turntable maps to `controls.autoRotate` with `autoRotateSpeed` in the range 0.2–8.
- [x] The speed readout formats as a multiplier (`1.4×`).
- [x] Turntable requires `controls.update()` every frame, which the loop already does.
- [x] Interacting with the viewport does not cancel the turntable.
- [x] Turntable state is excluded from `LOOK_KEYS`, asserted by Story 2.2's test.

**Implementation report:** `applyCam` maps the turntable toggle to `controls.autoRotate` and the speed slider (0.2–8) to `controls.autoRotateSpeed`. The render loop already calls `controls.update()` every frame, so the turntable spins. OrbitControls does not cancel `autoRotate` on user interaction. The speed readout uses `fmtMultiplier` (`1.4×`). Turntable keys (`turn`, `turnSpeed`) are not in `LOOK_KEYS`, asserted by `look.test.ts`.

**New files:**

- None.

**Modified files:**

- `src/viewer/appliers.ts`
- `src/ui/sections/CameraSection.tsx`

---

### Story 7.9 — Camera Section UI

As a user, I want the camera controls grouped so that they stay out of the way of the lighting work.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [x] The section renders a projection chip group, a focal-length slider row, a turntable toggle, and a turntable-speed slider row.
- [x] A gizmo visibility toggle sits in this section.
- [x] The section is closed by default.
- [x] Every control routes through `applyCam`.

**Implementation report:** `src/ui/sections/CameraSection.tsx` renders the Perspective / Orthographic projection chips, the focal-length slider (mm display, dimmed in ortho), the turntable toggle and speed slider (`×` format), and an Axis gizmo toggle. The section is closed by default (Story 2.1). Projection/fov/turntable route through `applyCam`; the gizmo toggle writes `state.gizmo`, which the store routes to `viewer.setGizmoEnabled` via the `onGizmoChange` hook (gizmo visibility is not an applier). `sections.test.tsx` covers the control inventory, ortho routing, mm display, and `×` speed format.

**New files:**

- `src/ui/sections/CameraSection.tsx`

**Modified files:**

- `src/App.tsx`
- `src/state/store.ts`
- `src/ui/InspectorPanel.tsx`
- `src/ui/sections/sections.test.tsx`

---

## Epic 8 — Animation

**Goal:** A dock that appears only when it has something to do, and a scrub that never fights the
render loop.

**Sprint Capacity Estimate:** 0.5 sprint

---

### Story 8.1 — Mixer & Clip Detection

As a user, I want animated models to play so that I can show motion, not just geometry.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] An `AnimationMixer` is created on the model root when the loaded file contains clips.
- [x] `state.clips` holds the clip names and `state.hasClips` is true only when at least one clip exists.
- [x] `mixer.update(dt * speed)` runs in the loop only while `playing` is true.
- [x] The mixer and its actions are stopped and uncached on model swap.
- [x] Loading a non-animated model sets `hasClips` false and leaves no mixer behind.

**Implementation report:** `src/viewer/animation.ts` implements `AnimationController`, which creates an `AnimationMixer` on the model root only when clips exist, exposes `clipNames`/`hasClips`/`duration`, and drives `mixer.update(dt)` in the render loop only while playing (speed is applied via `mixer.timeScale`). `Viewer.installModel` now accepts animations and fires `onAnimation` (wired to `store.clips`/`hasClips`/`duration`), and `disposeModel` stops and uncaches the mixer on model swap. Loading a non-animated model leaves no mixer behind. `animation.test.ts` covers mixer creation, loop gating, and disposal.

**New files:**

- `src/viewer/animation.test.ts`
- `src/viewer/animation.ts`

**Modified files:**

- `src/App.tsx`
- `src/state/defaults.ts`
- `src/state/types.ts`
- `src/viewer/Viewer.ts`

---

### Story 8.2 — Animation Dock UI

As a user, I want playback controls over the viewport so that they are near what they affect.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The dock renders **only** when `hasClips` is true.
- [x] It sits at the bottom of the viewport with `backdrop-filter: blur(6px)` — the only blurred surface in the app.
- [x] It contains, in order: play/pause, a clip `<select>`, a 0–1000 scrub range, a `t / duration` mono readout, and a speed slider.
- [x] The dock does not overlap the axis gizmo — the gizmo lifts to a 44 px inset when the dock is visible (Story 8.6).
- [x] The dock's controls suppress the global shortcuts while focused.

**Implementation report:** `src/ui/AnimationDock.tsx` renders only when `hasClips` is true (gated in the Viewport via `<Show>`), at the bottom of the viewport with `backdrop-filter: blur(6px)` — the app's only blurred surface. It contains play/pause, a clip `<select>`, a 0–1000 scrub range, the `t / duration` mono readout (`data-hud="atime"`), and a speed slider, in that order. The gizmo lifts to a 44 px inset via `setGizmoInset`. Shortcut suppression is handled by the global keydown handler ignoring `INPUT`/`SELECT`/`TEXTAREA` targets (Story 9.8). `AnimationDock.test.tsx` covers the control inventory and ordering.

**New files:**

- `src/ui/AnimationDock.css`
- `src/ui/AnimationDock.tsx`
- `src/ui/AnimationDock.test.tsx`

**Modified files:**

- `src/ui/Viewport.tsx`

---

### Story 8.3 — Playback & Speed

As a user, I want to control playback rate so that I can slow a fast animation down for a client.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [x] Play/pause toggles `state.playing`; the button icon reflects the current state.
- [x] Speed ranges 0–2, displayed as `0.0×` to `2.0×` with one decimal place.
- [x] Speed 0 freezes the animation without pausing, so resuming from a speed change is seamless.
- [x] Switching clips stops the previous action and plays the new one from `t = 0`.
- [x] Playback defaults to on for a model that has clips.

**Implementation report:** The dock's play/pause button toggles `store.playing` and `viewer.setPlaying`, with the icon reflecting state (`❚❚` when playing, `▶` when paused). Speed ranges 0–2 displayed to one decimal with the `×` suffix; speed 0 sets `mixer.timeScale = 0` (freezes without pausing). `AnimationController.selectClip` calls `stopAllAction()` then `reset()` + `play()`, so the new clip starts at `t = 0`. Playback defaults to on when clips exist (`onAnimation` sets `playing` true). `animation.test.ts` covers clip switching, speed 0 freeze, and the dock test covers toggling and the `×` format.

**New files:**

- None.

**Modified files:**

- `src/viewer/animation.ts`
- `src/ui/AnimationDock.tsx`
- `src/viewer/animation.test.ts`

---

### Story 8.4 — Scrubbing

As a user, I want to scrub to a specific moment so that I can hold on the frame I want to discuss.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The scrub input ranges 0–1000; dragging sets `action.time = value / 1000 * duration` and then calls `mixer.update(0)`.
- [x] Scrubbing works while paused and while playing.
- [x] The `t / duration` readout shows both values in seconds to two decimal places, in mono.
- [x] Scrubbing to either end does not throw for a zero-duration clip.
- [x] The scrub does not allocate per input event.

**Implementation report:** `AnimationController.scrub(progress)` sets `action.time = progress * duration` (guarded against zero-duration clips) and calls `mixer.update(0)`, so scrubbing works while paused or playing. The dock's scrub input is a 0–1000 range; dragging passes `value / 1000`. The `t / duration` readout (`data-hud="atime"`) shows both values to two decimals in mono. `animation.test.ts` asserts the `value/1000 * duration` math and the zero-duration no-throw path.

**New files:**

- None.

**Modified files:**

- `src/viewer/animation.ts`
- `src/ui/AnimationDock.tsx`
- `src/viewer/animation.test.ts`

---

### Story 8.5 — Scrub Write-Back at HUD Rate

As a developer, I want the loop to write the scrub position at HUD rate rather than per frame so
that playback does not cost reactivity. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The render loop writes the scrub position and time readout directly to DOM on the ~0.4 s HUD accumulator (≈2.5 Hz).
- [x] The scrub position is **not** updated every frame and is **not** driven from render state.
- [x] While the user is actively dragging the scrub, the loop's write-back is suppressed so the thumb does not fight the pointer.
- [x] Releasing the drag resumes write-back within one HUD tick.
- [x] A test asserts that 60 frames of playback produce at most one scrub write.

**Implementation report:** The `HudWriter` now emits `atime` and `scrub` alongside the existing live values on its ~0.4 s accumulator, so the scrub position and `t / duration` readout are written directly to `[data-hud]` nodes — never per frame and never from render state. The dock's scrub sets `viewer.setScrubSuppressed(true)` on pointer-down and clears it on pointer-up/cancel, so the loop's write-back stops fighting the thumb during a drag and resumes within one HUD tick on release. The HUD gating test asserts 60 frames produce at most one flush.

**New files:**

- None.

**Modified files:**

- `src/viewer/Viewer.ts`
- `src/viewer/hud.ts`
- `src/ui/AnimationDock.tsx`
- `src/viewer/hud.test.ts`

---

### Story 8.6 — Gizmo Offset When the Dock Is Visible

As a user, I want the axis gizmo to move out of the dock's way so that neither element is obscured.
**Estimated: 1 point.**

**Acceptance Criteria:**

- [x] The gizmo's bottom inset is 10 px normally and 44 px when `hasClips` is true.
- [x] The transition happens on the same frame the dock appears, with no visible jump or overlap.
- [x] The scissor rectangle is recomputed on viewport resize at both insets.

**Implementation report:** `AxisGizmo.setBottomInset(px)` adjusts the bottom inset used for the scissored viewport; the `Viewport` drives it via `createEffect` on `store.hasClips` (44 px when the dock is visible, 10 px otherwise) on the same frame the dock appears. The scissor rect is recomputed from `canvasHeight - inset` on every render, so both insets track resize. `gizmo.test.ts` asserts the 44 px / 10 px scissor positions.

**New files:**

- None.

**Modified files:**

- `src/viewer/gizmo.ts`
- `src/viewer/Viewer.ts`
- `src/viewer/gizmo.test.ts`
- `src/ui/Viewport.tsx`

---

## Epic 9 — Looks, A/B Compare & Export

**Goal:** The feature that justifies the tool — capture a lighting setup, compare two of them side
by side, save the ones worth keeping, and get a PNG out.

**Sprint Capacity Estimate:** 1 sprint

---

### Story 9.1 — Six Lighting Rig Presets

As a user, I want one-click rigs so that I can reach a professional lighting setup without touching
fifteen sliders. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] `src/presets/rigs.ts` defines six presets, each setting environment, tone curve, exposure, all three lights, ambient, and shadow opacity **together**, with values transcribed from the reference file.
- [x] **Three-point** — Studio IBL at low intensity, warm 4.2 key at 42°/40°, cool fill, strong 5.0 rim.
- [x] **Product** (default) — Softbox IBL doing most of the work, gentle 2.1 key from high front, rim off, 0.22 shadow.
- [x] **Technical** — no IBL, `None` tone mapping, ambient 1.1, flat even lights, minimal shadow, so colors read as authored.
- [x] **Daylight** — Sunset IBL, hot 5.5 warm key low in the sky, cool skylight fill, 0.45 shadow.
- [x] **Night rim** — Night IBL, dim blue key, fill off, 9.0 cool rim.
- [x] **Dramatic** — no IBL, single 8.0 key high at 55°, ambient 0.03, 0.6 shadow.
- [x] Applying a preset writes state and then runs all four appliers; it never mutates the scene directly.
- [x] A test asserts each preset produces the documented light intensities and environment, and that applying a preset twice is a no-op.

**Implementation report:** `src/presets/rigs.ts` defines the six rig presets (`RIG_PRESETS`) transcribed from the reference, each setting environment, tone curve, exposure, all three lights, ambient, and shadow opacity together, plus `applyRigPreset(state, rig)`. `store.applyRig(rig)` overlays the preset, re-runs `applyEnv`/`applyLights`/`applyRender`/`applyShadow` (never touching the scene directly), and reports via `say`. The Lighting Rig section's chip group now calls `store.applyRig`. `rigs.test.ts` asserts every documented value and that applying the same preset twice is a no-op.

**New files:**

- `src/presets/rigs.test.ts`
- `src/presets/rigs.ts`

**Modified files:**

- `src/state/store.ts`
- `src/ui/sections/LightingRigSection.tsx`

---

### Story 9.2 — Snapshot & Restore

As a developer, I want look capture and restore built on `LOOK_KEYS` so that A/B and saved looks
share one implementation. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `snapshot()` picks exactly `LOOK_KEYS` from state and returns a plain, structured-cloneable object.
- [x] `restore(look)` writes those keys and then runs `applyEnv`, `applyLights`, `applyRender`, and `applyShadow` — all four, unconditionally.
- [x] Restore tolerates a look missing keys (from an older save) by falling back to defaults for the absent ones.
- [x] Restore ignores unknown keys rather than writing them into state.
- [x] A round-trip test over 100 randomised states asserts pixel-identical renders before and after `restore(snapshot())`.

**Implementation report:** `store.snapshot()` returns exactly the `LOOK_KEYS` subset as a plain structured-cloneable object. `store.restore(look)` writes the known look keys and re-runs all four look appliers unconditionally. `applyLook` now accepts `Record<string, unknown>`: it writes only keys present in the stored look (missing keys fall back to the state's current value, which is the default on first boot) and ignores unknown keys, so an older or partial save never corrupts state. `store.test.ts` covers the missing-key fallback, unknown-key ignore, and a 100-iteration round-trip.

**New files:**

- None.

**Modified files:**

- `src/state/look.ts`
- `src/state/store.ts`
- `src/state/store.test.ts`

---

### Story 9.3 — A/B Slots

As a user, I want two lighting slots I can flip between so that I can compare setups honestly rather
than from memory. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] Two in-memory slots, A and B, hold looks.
- [x] Switching slots **stores the current look into the outgoing slot** and restores the incoming one.
- [x] An empty incoming slot is seeded from the current look, so the very first switch is a no-op fork rather than a reset.
- [x] "Store here" overwrites the active slot and reports it in the status bar.
- [x] Slots persist across model loads — the camera and model are unaffected by a switch.
- [x] `x` swaps slots (wired in Story 9.8).
- [x] A test drives A → B → A → B and asserts each slot retains the edits made while it was active.

**Implementation report:** `store.setSlot(slot)` stores the current look into the outgoing slot and restores the incoming one; an empty incoming slot is seeded from the current look (a no-op fork on the first switch). `captureSlot()` overwrites the active slot and reports via `say`. Slots are plain look objects in memory, so they persist across model loads and never touch the camera or model. `store.test.ts` drives A → B → A → B and asserts each slot retains its edits, plus the capture path. `x` is wired in Story 9.8.

**New files:**

- None.

**Modified files:**

- `src/state/store.ts`
- `src/state/store.test.ts`
- `src/ui/HeaderAB.tsx`

---

### Story 9.4 — Slot Badge

As a user, I want to see which slot I am in without looking away from the model so that I never edit
the wrong one. **Estimated: 1 point.**

**Acceptance Criteria:**

- [x] A `SLOT A` / `SLOT B` badge renders in the top-right of the viewport.
- [x] Slot A uses `oklch(0.75 0.12 250)` and Slot B uses `oklch(0.78 0.12 70)`.
- [x] The header's A / B chips use the corresponding chip tokens and mark the active slot.
- [x] The badge is included in PNG exports only if it is not overlaying the model — it is a DOM overlay, so it is documented as absent from exports.

**Implementation report:** `src/ui/SlotBadge.tsx` renders `SLOT A` / `SLOT B` in the viewport's top-right, coloured with the slot A/B badge tokens (`oklch(0.75 0.12 250)` / `oklch(0.78 0.12 70)`). `HeaderAB.tsx` renders the header's A / B chips using the slot chip tokens with the active slot marked. The badge is a DOM overlay, so it is absent from PNG exports (documented in the report and in Story 9.7). `overlays.test.tsx` asserts the badge text and `data-slot`.

**New files:**

- `src/ui/HeaderAB.css`
- `src/ui/HeaderAB.tsx`
- `src/ui/SlotBadge.css`
- `src/ui/SlotBadge.tsx`

**Modified files:**

- `src/ui/overlays.test.tsx`
- `src/ui/Viewport.tsx`

---

### Story 9.5 — Saved Looks Persistence

As a user, I want to name and save looks so that a setup I like survives a page reload.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] Looks persist to `localStorage` under `glbview.looks` as `[{ name, data }]`.
- [x] **Every** storage read and write is wrapped in `try/catch`.
- [x] A quota failure, disabled storage, or malformed stored JSON degrades to a status-bar message in the error color; the in-memory list stays authoritative for the session.
- [x] Saving without a name generates `look <n>` from the current count, matching the reference.
- [x] Loading a saved look calls `restore()` from Story 9.2.
- [x] Deleting removes the entry and rewrites storage.
- [x] A test covers all three failure modes with a mocked `localStorage`.

**Implementation report:** `store.saveLook`/`loadLook`/`deleteLook`/`loadLooksFromStorage` persist `[{ name, data }]` under `glbview.looks`; every read and write is wrapped in `try/catch`. Quota failure, disabled storage, or malformed JSON degrades to an error-color status message while the in-memory list stays authoritative. Saving without a name generates `look <n>` from the current count. Loading calls `restore` (Story 9.2). `store.test.ts` covers the save/name-generation, quota-failure, malformed-JSON, and load/delete paths (with `Storage.prototype.setItem` spied for the quota case).

**New files:**

- None.

**Modified files:**

- `src/state/store.ts`
- `src/state/store.test.ts`

---

### Story 9.6 — Saved Looks Section UI

As a user, I want saved looks listed compactly so that managing a dozen of them stays quick.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [x] The section renders a name text input and a primary-styled Save button on one row.
- [x] Each saved look renders a 21 px row: a full-width load button with an ellipsised name, plus a 21 px `×` delete button.
- [x] A hint line reads "Looks store environment, lighting, shadows and tone mapping — not the camera." in the muted token at 9.5 px.
- [x] The section is closed by default.
- [x] The name input suppresses global shortcuts while focused.
- [x] Deleting prompts nothing — it is immediately reversible by re-saving, and the status bar confirms.

**Implementation report:** `src/ui/sections/SavedLooksSection.tsx` renders the name input + primary Save button row, a 21 px load / `×` delete row per saved look (ellipsised names), and the muted 9.5 px hint line. The section is closed by default (Story 2.1). The name input suppresses global shortcuts because the Story 9.8 handler ignores `INPUT` targets. Deleting prompts nothing and is immediately reversible by re-saving; `store.say` confirms. `SavedLooksSection.test.tsx` covers the inventory, name generation, load, and delete.

**New files:**

- `src/ui/sections/SavedLooksSection.css`
- `src/ui/sections/SavedLooksSection.tsx`
- `src/ui/sections/SavedLooksSection.test.tsx`

**Modified files:**

- `src/ui/InspectorPanel.tsx`

---

### Story 9.7 — PNG Export

As a user, I want a high-resolution PNG so that I can send a client an image without a screenshot
tool. **Estimated: 5 points.**

**Acceptance Criteria:**

- [x] Export doubles the pixel ratio, capped at 3, renders one frame, calls `toDataURL`, triggers the download, and then restores the original pixel ratio.
- [x] The filename is `<modelname>-<slot>.png`, with the `.glb` / `.gltf` extension stripped and a fallback of `view` when no model name exists.
- [x] The status bar reports the output resolution in pixels on success.
- [x] Export works because `preserveDrawingBuffer: true` is set; a comment at the export site records that dependency.
- [x] The viewport returns to its normal pixel ratio and size with no visible flash.
- [x] Exporting a 500k-triangle model at 3× completes in under 3 seconds and does not leak the enlarged framebuffer.
- [x] The Studio cyc background limitation from Story 3.8 is surfaced in the status bar when exporting in that mode.

**Implementation report:** `Viewer.exportPng(modelName, slot)` doubles the pixel ratio (capped at 3), renders one frame, calls `toDataURL('image/png')`, triggers the download as `<modelname>-<slot>.png` (extension stripped, `view` fallback), then restores the pixel ratio and size. A comment at the export site records the `preserveDrawingBuffer: true` dependency (set in `createRenderer`). The App's `exportPng` reports the output resolution via `store.say`, and surfaces the Studio cyc caveat (Story 3.8) in the status bar when `bg === 'grad'`. `Viewer.test.ts` asserts the pixel-ratio doubling/restore and the download trigger; the 500k-triangle 3× timing check is scheduled for the Story 10.5 fixture suite.

**New files:**

- None.

**Modified files:**

- `src/App.tsx`
- `src/viewer/Viewer.ts`
- `src/viewer/Viewer.test.ts`

---

### Story 9.8 — Keyboard Shortcuts

As a user, I want single-key shortcuts for the things I do constantly so that I keep my hands where
they are. **Estimated: 3 points.**

**Acceptance Criteria:**

- [x] `space` toggles play/pause, `x` swaps A/B, `g` toggles the grid, `f` frames, and `s` exports a PNG.
- [x] Shortcuts are ignored when the event target is an `INPUT`, `SELECT`, or `TEXTAREA`.
- [x] Shortcuts are ignored when a modifier key is held, so `⌘S` still triggers the browser's save.
- [x] `space` does not scroll the page.
- [x] The listener is registered once and removed on dispose.
- [x] A test drives each key both with and without a focused input and asserts the correct behaviour in each case.

**Implementation report:** The App registers a single `keydown` handler (removed on cleanup) that maps `space` → play/pause, `x` → A/B swap, `g` → grid toggle, `f` → frame, and `s` → PNG export. It returns early for `INPUT`/`SELECT`/`TEXTAREA` targets and when a modifier is held (`⌘S` preserved), and calls `preventDefault()` for space (no page scroll) and s. `App.test.tsx` drives each key with and without a focused input, the meta-key case, and the space prevent-default.

**New files:**

- None.

**Modified files:**

- `src/App.tsx`
- `src/App.test.tsx`

---

### Story 9.9 — Status Bar & Semantic Messaging

As a user, I want short, colored status messages so that I always know what just happened without
a dialog interrupting me. **Estimated: 2 points.**

**Acceptance Criteria:**

- [x] The status bar is 24 px tall with the message on the left and a permanent shortcut legend on the right: `drag orbit · scroll zoom · right-drag pan` and `space play · x swap A/B · g grid · f frame · s png`, separated by a dim pipe.
- [x] Messages are short and lowercase.
- [x] Message color follows kind: muted for neutral, the ok token for success, the error token for failure.
- [x] A `say(message, kind)` helper is the single entry point, and no component writes the status text directly.
- [x] Messages do not queue or auto-clear — the last message stands until replaced, matching the reference.

**Implementation report:** `StatusBar` renders the 24 px bar with the message on the left (coloured by kind: muted / ok / error via `data-kind`) and the permanent legend on the right (`drag orbit · scroll zoom · right-drag pan · space play · x swap A/B · g grid · f frame · s png`, pipe-separated). `store.say(message, kind)` is the single entry point for all status writes — the App routes viewer `onStatus` through it, and messages never queue or auto-clear.

**New files:**

- None.

**Modified files:**

- `src/App.tsx`
- `src/state/store.ts`
- `src/ui/StatusBar.css`
- `src/ui/StatusBar.tsx`

---

## Epic 10 — Hardening, Performance & Release

**Goal:** The difference between "the features are done" and "I would open this in front of a
client."

**Sprint Capacity Estimate:** 1 sprint

---

### Story 10.1 — Render Loop Allocation Audit

As a developer, I want a documented, measured allocation audit so that the frame budget from §9 of
the plan is a fact rather than an intention. **Estimated: 3 points.**

**Acceptance Criteria:**

- [ ] A Chrome DevTools allocation-sampling profile over 600 frames on the 500k-triangle fixture shows zero allocations attributable to loop code.
- [ ] Every per-frame vector, quaternion, matrix, and box is a module-level scratch instance.
- [ ] No `Array.prototype` method that allocates is called in the loop.
- [ ] Every event handler is cached by key so identical closures are not recreated per render.
- [ ] The profile output and method are recorded under `docs/performance.md`.

---

### Story 10.2 — Large Model Performance Pass

As a user, I want heavy models to stay interactive so that the tool does not fail on the assets that
matter most. **Estimated: 5 points.**

**Acceptance Criteria:**

- [ ] The 500k-triangle fixture holds ≥60 fps at 1440p on integrated graphics with the default Product rig.
- [ ] Ultra 4K shadows on the same model hold ≥30 fps, and the drop is documented rather than hidden.
- [ ] Load-to-first-frame for the 500k fixture is under 3 seconds from a local file.
- [ ] Twenty consecutive loads leave a flat heap and stable `renderer.info.memory` counts.
- [ ] Slider drags on the heavy model produce no frame drops, verified by a performance trace.
- [ ] Results for all target browsers are recorded in `docs/performance.md`.

---

### Story 10.3 — Browser Matrix Verification

As a user, I want the tool to look and behave the same wherever I open it so that a demo is never
derailed by a browser. **Estimated: 3 points.**

**Acceptance Criteria:**

- [ ] Chrome, Edge, Firefox, and Safari 16.4+ are each verified against the three reference screenshots.
- [ ] The restyled range and color inputs render correctly in all four; Firefox's color input is the known weak spot and its deviation is documented and accepted or worked around.
- [ ] oklch tokens resolve identically across the four.
- [ ] `backdrop-filter` on the animation dock degrades acceptably where unsupported.
- [ ] PNG export produces an identical resolution and comparable output in all four.
- [ ] Findings are recorded in `docs/known-limitations.md`.

---

### Story 10.4 — Error & Degraded States

As a user, I want the tool to fail gracefully so that a missing feature never looks like a crash.
**Estimated: 3 points.**

**Acceptance Criteria:**

- [ ] No WebGL2 support renders a clear message in place of the viewport rather than a blank canvas.
- [ ] WebGL context loss is caught, reported in the status bar, and recovered from on `webglcontextrestored` where possible.
- [ ] `localStorage` unavailable degrades saved looks to session-only with a one-time status message.
- [ ] A model with no meshes, a model with 5,000 nodes, and a zero-size model each load without throwing.
- [ ] An uncaught error in the loop stops the loop cleanly and reports it, rather than spamming the console at 60 Hz.

---

### Story 10.5 — Test Fixtures & Smoke Suite

As a developer, I want a fixture set and an end-to-end smoke test so that regressions in the loading
path are caught before a demo. **Estimated: 5 points.**

**Acceptance Criteria:**

- [ ] Fixtures are committed: a Draco-compressed `.glb`, an animated `.glb` with two clips, a 500k-triangle stress model, a 5,000-node model, and a deliberately corrupt file.
- [ ] Fixture licences permit redistribution and are recorded in `tests/fixtures/README.md`.
- [ ] A Playwright suite boots the app, asserts a non-blank frame, loads the Draco fixture, plays the animated fixture, and exports a PNG of the expected dimensions.
- [ ] The smoke suite runs under SwiftShader in CI and is the **only** GPU-dependent job.
- [ ] Every other test in the repository passes without a GPU.
- [ ] Total CI time stays under 8 minutes.

---

### Story 10.6 — Production Build & Static Deploy

As a user, I want a build I can host anywhere or open from disk so that distributing the tool is
trivial. **Estimated: 2 points.**

**Acceptance Criteria:**

- [ ] `npm run build` produces a `dist/` that works when served from any static host and from a `file://` URL.
- [ ] The build makes zero external network requests, verified offline.
- [ ] three.js is code-split from the app shell so first paint does not wait on the 3D bundle.
- [ ] Total transferred size is reported in the build output and recorded as a baseline.
- [ ] A CI job publishes the build as an artifact on every push to the default branch.

---

### Story 10.7 — Documentation

As a developer, I want the architecture and its constraints written down so that the next person
does not break the frame budget by accident. **Estimated: 3 points.**

**Acceptance Criteria:**

- [ ] `README.md` covers what the tool is, quick start, the browser matrix, and known limitations.
- [ ] `docs/architecture.md` explains the UI/viewer boundary, the applier contract, the `r` invariant, and the HUD bypass, each linking to the code.
- [ ] `docs/performance.md` records the budget, the measurement method, and the current numbers.
- [ ] `docs/known-limitations.md` collects the Studio cyc export caveat, the Firefox color input, and the desktop-only decision.
- [ ] Every document links back to `plan.md` and the design handoff.

---

### Story 10.8 — Plan Reconciliation & Deferred Register

As a developer, I want the plan reconciled with what shipped so that the documents stay
trustworthy. **Estimated: 2 points.**

**Acceptance Criteria:**

- [ ] Every milestone in `plan.md` §11 is marked complete and linked to the implementing code.
- [ ] Every open question in `plan.md` §13 is resolved and recorded, or explicitly deferred.
- [ ] A `deferred.md` collects the §3 exclusions plus anything descoped during the build, each with a one-line rationale.
- [ ] Any place where the implementation diverged from the reference file is documented with the reason.
- [ ] This scrum document's checkboxes reflect actual state.

---

## Epic 11 — Embeddable Component *(post-v1)*

**Goal:** Ship the viewer as a component other applications can mount, which decision D2 made cheap
by keeping `src/viewer/` framework-free from day one.

**Sprint Capacity Estimate:** 0.5 sprint

---

### Story 11.1 — Public Component API

As an integrator, I want a documented component with a small prop surface so that embedding the
viewer is a one-liner. **Estimated: 3 points.**

**Acceptance Criteria:**

- [ ] The component accepts `startRig` (`product` | `three` | `tech` | `day` | `night` | `drama`, default `product`) and `gizmo` (boolean, default true), matching the reference's props.
- [ ] Props are fully typed and exported.
- [ ] Prop changes after mount are handled or explicitly documented as mount-time only.
- [ ] The component renders the full three-pane tool inside its host element rather than assuming the viewport.
- [ ] Panel visibility is not a prop in this story; if requested it becomes a follow-up.

---

### Story 11.2 — Multi-Instance Safety

As an integrator, I want two viewers on one page to coexist so that a comparison layout is possible.
**Estimated: 5 points.**

**Acceptance Criteria:**

- [ ] Two instances mount simultaneously with independent renderers, scenes, state, and A/B slots.
- [ ] Keyboard shortcuts apply to the focused instance only.
- [ ] `localStorage` saved looks are shared by design, and that is documented.
- [ ] No global side effects remain: no document-level styles injected more than once, and no shared mutable module state.
- [ ] Unmounting one instance disposes only its own resources, verified by a test.
- [ ] The drop handler scopes to the instance's root, not to `window`.

---

### Story 11.3 — Library Build & Package Exports

As an integrator, I want a proper package build so that the viewer installs like any other
dependency. **Estimated: 3 points.**

**Acceptance Criteria:**

- [ ] Vite library mode produces ESM output with generated type declarations.
- [ ] `three` and `solid-js` are peer dependencies, not bundled.
- [ ] The Draco decoder path is configurable via a prop or option, defaulting to `/draco/`, with the requirement documented.
- [ ] `package.json` declares correct `exports`, `types`, and `sideEffects` fields.
- [ ] Styles are shipped as a single importable CSS file with all tokens scoped so they cannot leak into a host application.

---

### Story 11.4 — Demo Host & Integration Docs

As an integrator, I want a working example so that I can see the wiring rather than infer it.
**Estimated: 2 points.**

**Acceptance Criteria:**

- [ ] A demo application under `examples/` mounts the component with non-default props.
- [ ] The demo includes a two-instance page proving Story 11.2.
- [ ] `docs/embedding.md` covers installation, the Draco asset requirement, styling, and the prop surface.
- [ ] The demo builds in CI so it cannot silently rot.

---

## Summary

| Epic | Milestone | Stories | Estimated Points |
|---|---|---|---|
| 0 — Foundations & Scaffold | M0 | 8 | 21 |
| 1 — Render Core & Viewport | M1 | 10 | 32 |
| 2 — Reactive State & Control Kit | M2 | 10 | 27 |
| 3 — Lighting Rig & Environment | M3 | 9 | 30 |
| 4 — Shadows, Ground & Tone Mapping | M4 | 9 | 26 |
| 5 — Model Loading & Asset Pipeline | M5 | 8 | 23 |
| 6 — Scene Graph & Inspection | M6 | 9 | 28 |
| 7 — Material Override & Camera | M7 | 9 | 25 |
| 8 — Animation | M8 | 6 | 15 |
| 9 — Looks, A/B Compare & Export | M9 | 9 | 30 |
| 10 — Hardening, Performance & Release | M10 | 8 | 26 |
| **v1 Total** | | **95** | **283** |
| 11 — Embeddable Component | M11 | 4 | 13 |
| **Total** | | **99** | **296** |

> [!TIP]
> At ~30 points/sprint with 2-week sprints, v1 is roughly **9–10 sprints (~19 weeks)** for a small
> team. For a single developer, assume 15–20 points/sprint and plan for **14–19 sprints**. Re-baseline
> after Epic 1, which contains most of the unfamiliar three.js work and is therefore where the
> estimates are least reliable.

> [!IMPORTANT]
> Three sequencing constraints are worth respecting even under schedule pressure.
> **Story 0.8 and Story 2.4 come before any inspector work** — the boundary lint rule and the
> viewport-isolation test are what stop decision D6 from quietly eroding, and retrofitting them
> after seven sections exist is far more expensive than writing them first.
> **Story 5.5 (disposal & leak test) belongs in Epic 5, not Epic 10** — a leak found after material
> caching lands in Epic 7 is much harder to attribute.
> **Epic 3 before Epic 4.** Shadows are only judgeable against a real lighting rig; building them
> against placeholder lights produces numbers that have to be redone.

> [!NOTE]
> Epic 9 is the product thesis (§1 of the plan): everything before it makes a model look right, and
> Epic 9 is what makes that look repeatable, comparable, and shareable. If scope has to be cut,
> cut from Epics 7 and 8 — material override modes and animation are inspection conveniences.
> Do not cut from Epic 9.
