# GLB Viewer — Original Feature Backlog

> Historical snapshot. Defects, implementation status, and estimates below are from the original browser-viewer review. See [the active production backlog](../backlog.md) for current priorities.

> Candidate work **beyond** the committed plan. Everything here is a proposal, not a commitment.
>
> **Relationship to the existing docs.** [`plan.md`](../plan.md) defines v1 scope and its §3 exclusions;
> [`scrum.md`](../scrum.md) tracks Epics 0–11. Epics 0–9 are implemented and fully checked; Epic 10
> (hardening/perf/docs/release) and Epic 11 (embeddable component) are planned but unstarted. **This
> backlog deliberately does not duplicate those twelve stories.** It also does not re-open the
> §13 open questions.
>
> **Scope flags.** Items marked ⚠️ **breaks a §3 exclusion** contradict a decision that was made
> deliberately. They are listed because the exclusion was a _v1 timing_ call, not a permanent
> verdict — but each needs an explicit reversal, recorded in `deferred.md` (Story 10.8), before
> it enters a sprint.
>
> **Sizing** uses the same Fibonacci scale as `scrum.md`. Sizes assume the existing architecture
> (applier contract, `LOOK_KEYS`, `ViewerSceneContext`) is reused rather than reworked.

---

## The lens

The product thesis in [`plan.md`](../plan.md) §1 is sharp and worth holding onto:

> The lighting and environment controls **are** the feature. This is a tool for showing a model to
> a client on someone else's screen, fast, without leaving the browser.

Two structural commitments follow from it and should gate every item below:

1. **A look is portable; a camera is not.** Anything that makes looks more shareable, more
   reproducible, or more comparable is on-thesis. Anything that turns the tool into a scene editor
   is not.
2. **Every distance is in units of `r`.** A feature that needs an absolute scene unit is a smell
   and probably needs redesigning.

The backlog is ordered by how directly each theme serves that thesis: **A–C are the core bet**,
D–F are leverage, G–H are reach.

---

## 0. Defects found during this review — not features

These surfaced while surveying the code. They are listed first because two of them mean a shipped
panel is silently dead at runtime, and no feature below is worth building on top of that.

| ID      | Defect                                                   | Detail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **X-1** | **Stats panel and animation-time readout never update.** | `HudWriter` caches its `[data-hud]` nodes once in the constructor ([hud.ts:39](../src/viewer/hud.ts)), called from `Viewer.boot()` ([Viewer.ts:148](../src/viewer/Viewer.ts)). But `boot()` runs inside `Viewport`'s `onMount` _before_ `setViewer()` resolves ([Viewport.tsx:28-33](../src/ui/Viewport.tsx)), and both `StatsPanel` ([App.tsx:171-174](../src/App.tsx)) and `AnimationDock` ([Viewport.tsx:57](../src/ui/Viewport.tsx)) are gated behind `Show when={viewer()}`. They mount after the cache is built, so they never receive a write. The existing tests assert the attributes _exist_, which they do — the tests pass and the feature doesn't work. Fix: re-resolve nodes lazily, or invalidate the cache on a mount signal. **Size 3.** |
| **X-2** | **Scrub thumb never tracks playback.**                   | `HudSource.scrub` is produced ([Viewer.ts:167](../src/viewer/Viewer.ts)) and written ([hud.ts:72](../src/viewer/hud.ts)), but no element carries `data-hud="scrub"` and the scrub `<input>` has no `value` binding ([AnimationDock.tsx:52-62](../src/ui/AnimationDock.tsx)). `HudWriter.write` sets `textContent`, which is wrong for an input regardless. This is Story 8.5's stated outcome, unrealised. **Size 2.**                                                                                                                                                                                                                                                                                                                                    |
| **X-3** | **Duplicate DOM ids across slider rows.**                | The slider `id` is derived from the label alone ([SliderRow.tsx:18-22](../src/ui/controls/SliderRow.tsx)), so ids collide — four `slider-Intensity`, three each of `slider-Azimuth`/`slider-Elevation`, two `slider-Speed`. Every duplicate label points at the first match, so clicking a label focuses the wrong control. Needs a section-scoped or generated id. **Size 2.**                                                                                                                                                                                                                                                                                                                                                                           |
| **X-4** | **Dimmed controls are still live.**                      | `.dim-group.dimmed` is opacity-only ([Section.css:77-79](../src/ui/controls/Section.css)). Shadow parameters with shadows off, metalness/roughness outside Original mode, and focal length in orthographic all _look_ disabled and still accept input. Needs `disabled` + `aria-disabled`. **Size 2.**                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **X-5** | **Look-name input read via global query.**               | `SavedLooksSection` reaches for its own input with `document.querySelector('[data-look-name]')` ([SavedLooksSection.tsx:16](../src/ui/sections/SavedLooksSection.tsx)). Correct today, broken the moment Epic 11 puts two viewers on a page. Use a ref. **Size 1.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

---

## A. Make the look genuinely portable

The plan calls a look portable, but today it can only travel between two in-memory slots and a
`localStorage` list on one machine. This theme closes that gap, and it is the highest-value cluster
in the backlog because it directly extends the stated thesis rather than adding surface area.

### A-1 — Look export / import as a file — **size 3**

_As a lighting artist, I want to export a look as a small `.json` file so I can send it to a
colleague or check it into a project repo._

`Look` is already exactly 32 declared keys ([look.ts:10-43](../src/state/look.ts)) with a
tolerant `applyLook` that ignores unknown keys and defaults missing ones
([look.ts:65-73](../src/state/look.ts)) — the hard part is done. Add a `version` field on write
(which also settles §13 Q2 in passing) and a download/upload pair next to the existing saved-looks
list. No backend, so this does not touch exclusion #9.

### A-2 — Shareable look URL — **size 3** ⚠️ breaks §3 exclusion #7

_As someone sending a client a link, I want the URL to carry the look so they open on the exact
setup I approved._

32 keys compress to a short base64 fragment. Read `#look=` on boot, write it on change (debounced).
The exclusion was written against "URL-shareable **state**" — the full-state version is genuinely
out of scope (model, camera, selection), but the _look_ subset is small, versionable, and reuses
A-1's serializer. Worth reconsidering as the narrower feature.

### A-3 — Look diffing against A/B — **size 5**

_As a reviewer, I want to see which of the 32 values actually differ between slot A and slot B._

A/B compare today is a flip with no explanation. A diff list ("key intensity 3.2 → 5.0, env
studio → softbox") turns the comparison into something a client can be talked through. Pure state
work — no viewer changes.

### A-4 — Dirty-state indicator on slots — **size 2**

_As a user, I want to know I've edited away from the stored slot before I lose the edit._

Compare the live look to `slots[current]` and mark the badge. Complements A-3, and defuses the §13
Q4 "empty slot reads as a broken button" worry by making slot state visible at all times.

### A-5 — Reset to defaults / reset section — **size 2**

`defaultState()` exists but is never re-invoked from the UI. A per-section reset affordance plus a
global "reset look" is the cheapest confidence-builder in the whole backlog: it makes experimenting
safe.

### A-6 — Undo / redo for look changes — **size 5**

_As a user tuning a rig, I want to step back one change._

Scope it to the 32 look keys only — not model load, not selection. `store.set` is already a single
choke point that no-ops on unchanged values ([store.ts:131-142](../src/state/store.ts)), so a
bounded ring buffer of `(key, prev, next)` plus coalescing of slider drags gets there without a
state-model rewrite.

### A-7 — Saved-look management: rename, reorder, duplicate, confirm-delete — **size 3**

Today looks are auto-named `look N`, can't be renamed or reordered, and delete is immediate with no
confirmation ([store.ts:210-242](../src/state/store.ts)). Once A-1 makes looks worth keeping, the
list needs to be manageable.

---

## B. Deepen the lighting and environment story

This is the declared feature. It is also the area where the current implementation is thinnest
relative to its ambition: all six environments are LDR — four are painted on a 1024×512 canvas and
one is `RoomEnvironment` ([environment.ts](../src/viewer/environment.ts)).

### B-1 — Load a custom HDRI (`.hdr` / `.exr`) — **size 5**

_As a lighting artist, I want to drop in the studio HDRI my client's brand guide specifies._

The single biggest capability gap. `RGBELoader`/`EXRLoader` feed the existing `PMREMGenerator`
pipeline directly, and the per-preset render-target cache with `liveTargetCount`
([environment.ts:169-217](../src/viewer/environment.ts)) already has the disposal discipline to
handle it. Drop-to-load reuses the existing drop plumbing. Not excluded by §3 — it's the natural
extension of the thesis.

### B-2 — Environment preview strip — **size 3**

_As a user, I want to see what an environment looks like before I commit to it._

Render each equirect to a small thumbnail beside its chip. The canvases already exist; this is
mostly layout. Turns a six-way blind segmented control into a visual picker.

### B-3 — Per-light shadow casting — **size 3**

Only the key light casts ([lights.ts:41-73](../src/viewer/lights.ts)). A per-light cast toggle
(with the tier budget made explicit in the UI) unlocks two-shadow product setups, which is a common
ask for exactly the client-demo use case this tool targets.

### B-4 — Light temperature in Kelvin — **size 2**

Colour is RGB-only today. A Kelvin slider that drives the same colour value speaks the language
photographers and lighting artists actually use. Additive: keep the swatch, add the mode.

### B-5 — Interactive light placement in the viewport — **size 8**

_As a user, I want to drag the key light where I want it instead of solving for azimuth._

The helper spheres already exist and carry `userData.light` back-references
([lights.ts:57-71](../src/viewer/lights.ts)). Add a `Raycaster` and drag-to-reposition that writes
back to the store's azimuth/elevation — the store stays the single source of truth, so this is a
new _input method_, not a second state path. Note: this is the one item that edges toward
"authoring", so it needs a deliberate call.

### B-6 — Rig preset thumbnails and user-defined rigs — **size 3**

`applyRigPreset` is a pure merge over flat patches ([rigs.ts:189-196](../src/presets/rigs.ts)), so
"save current lights as a rig" is nearly free once A-1's serialization exists.

### B-7 — Background image / logo plate — **size 3**

_As someone presenting to a client, I want their brand colour or a backdrop image behind the model._

A fourth background mode alongside env/color/grad. Also fixes a real limitation: the current
"studio cyc" is a CSS gradient and therefore **absent from PNG exports**
([App.tsx:91-93](../src/App.tsx)) — a scene-space backdrop would export correctly.

---

## C. Presentation and hand-off

The job is showing a model to someone else. Right now the only artefact that leaves the tool is a
2× PNG.

### C-1 — Export options: resolution, transparency, filename — **size 3**

`exportPng` hardcodes a 2× multiplier capped at 3× and reports `w*2, h*2` regardless — so the
**reported dimensions are wrong whenever the cap clips the doubling**
([Viewer.ts:340-359](../src/viewer/Viewer.ts)). Fixing that alongside a resolution picker
(1×/2×/4×, or explicit pixel dimensions), a transparent-background option, and a timestamped
filename also resolves §13 Q3.

### C-2 — Contact-sheet export — **size 5**

_As a user, I want one image with the model from six angles, all in the same look._

Reuses the canned views ([cameras.ts:8-16](../src/viewer/cameras.ts)) and the export path. Very high
perceived value for very little new machinery — arguably the single best value-per-point item in the
backlog.

### C-3 — A/B side-by-side or wipe comparison — **size 8**

Today A/B is temporal (flip between slots). A split-screen or draggable wipe makes the comparison
simultaneous, which is how these decisions actually get made in a review. Needs a second render pass
with a scissor rect — the gizmo pass ([gizmo.ts](../src/viewer/gizmo.ts)) already proves the pattern
works in this render loop.

### C-4 — Turntable video / GIF export — **size 8** ⚠️ breaks §3 exclusion #6

`MediaRecorder` over the canvas with `autoRotate` already implemented
([appliers.ts:247-248](../src/viewer/appliers.ts)) makes this cheaper than the exclusion assumed.
Worth revisiting once C-1 lands.

### C-5 — Presentation mode — **size 3**

Hide both panels, header, and status bar; leave the viewport, turntable, and A/B swap on a keypress.
A one-key "now I'm showing the client" state. Note this is close to the panel-visibility props that
Story 11.1 explicitly punted to a follow-up — build it here and Epic 11 inherits it.

---

## D. Inspection and diagnostics

### D-1 — Click-to-select in the viewport — **size 5**

There is **no `Raycaster` anywhere in the codebase**; selection is list-only
([Viewer.ts:381-386](../src/viewer/Viewer.ts)). Clicking the thing you're looking at is the single
most expected interaction missing from the tool. Shares infrastructure with B-5.

### D-2 — Scene-graph search, filter, and collapse — **size 3**

The tree is flat, depth-capped at 6, and hard-capped at 400 rows
([graph.ts:4-32](../src/viewer/graph.ts)). A filter box makes the cap tolerable; collapsible branches
make it mostly unnecessary.

### D-3 — Material inspector (read-only) — **size 5**

_As someone diagnosing why a model looks wrong, I want to see what the material actually declares._

Read-only avoids §3 exclusion #3 (per-material **editing**) entirely while delivering most of the
diagnostic value: base colour, metalness, roughness, which maps are bound, which glTF extensions are
present. `collectStats` already walks every material property looking for `isTexture`
([stats.ts:17-57](../src/viewer/stats.ts)), so the traversal exists.

### D-4 — Model health report — **size 5**

_As a client-facing operator, I want to know before the meeting that this model has 4K textures it
doesn't need._

Flag oversized textures, non-power-of-two maps, missing normals/UVs, degenerate geometry, unusually
deep hierarchies, missing tangents. This is the kind of thing that makes the tool a gatekeeper in a
pipeline rather than just a viewer, and it composes with the existing stats collection.

### D-5 — glTF extension and validation readout — **size 3**

Surface which extensions the file uses (`KHR_materials_transmission`, `_variants`, etc.) and warn
when one isn't honoured. Directly relevant: `applyMat`'s override modes downcast to
`MeshStandardMaterial` ([appliers.ts:210](../src/viewer/appliers.ts)) and `unlit` preserves only
`color` + `map`, so physical-material extensions are silently dropped on override — users currently
have no way to know that.

### D-6 — Per-object statistics — **size 2**

Stats are whole-scene only. Showing triangles/materials for the selected node answers "which part of
this model is expensive?" — the actual question people bring to a stats panel.

### D-7 — Wireframe-over-shaded and UV-checker modes — **size 3**

Existing override modes are mutually exclusive replacements. A wireframe _overlay_ and a UV-checker
texture are the two most-requested inspection modes and slot straight into the `applyMat` switch.
(A full UV inspector remains out per §3 #2 — a checker map is not that.)

---

## E. Camera and composition

### E-1 — Use cameras authored in the file — **size 3** ⚠️ breaks §3 exclusion #5

`GLTFLoader` already returns `gltf.cameras`; they're discarded. When an artist has framed a hero
shot, ignoring it is a real loss for the demo use case.

### E-2 — Camera bookmarks — **size 3**

Six canned views exist ([cameras.ts:8-16](../src/viewer/cameras.ts)) but a user can't save their own.
Store position + quaternion + target per bookmark. Note this stays deliberately **outside** `Look` —
the "a camera is not portable" invariant holds, and bookmarks are per-session.

### E-3 — Focus-on-selection — **size 2**

`frame()` frames the whole model ([cameras.ts:112-127](../src/viewer/cameras.ts)). Framing the
selected node instead (`F` on selection, the universal DCC binding) is a small change to an existing
function with an outsized effect on navigating large models.

### E-4 — Depth-of-field / focus pull — **size 8** ⚠️ breaks §3 exclusion #1

Requires a post-processing stack, which is the exclusion's whole point. Listed only because DOF is
the one post effect that materially changes how a product render reads to a client. If
post-processing is ever reopened, this is the item that justifies it — not bloom.

### E-5 — Turntable easing and axis choice — **size 2**

`autoRotate` is constant-speed Y-only. Ease-in/out and a choice of axis make a recorded turntable
(C-4) look intentional rather than mechanical.

---

## F. Workflow

### F-1 — Load from URL — **size 3**

Nothing in the codebase calls `loader.load()` or `fetch` — there is no `?model=` path. This is the
difference between "email them a link" and "email them a file plus instructions". Pairs naturally
with A-2.

### F-2 — Multi-file `.gltf` support — **size 5**

`loader.parse(buffer, '', …)` passes an empty resource path
([loader.ts:32-39](../src/viewer/loader.ts)), so a `.gltf` with sidecar `.bin` and textures fails,
and a multi-file drop takes only the first model file
([App.tsx:76-83](../src/App.tsx)). Since `.gltf` is already in the `accept` filter, users will hit
this and read it as a bug, not a limitation. Fix by building a blob-URL resource map from the
dropped file set.

### F-3 — KTX2 and Meshopt support — **size 5** ⚠️ breaks §3 exclusion #4

Both are mainstream in production glTF now; a viewer that can't open them will hit files it can't
show. The vendoring script ([scripts/vendor-draco.mjs](../scripts/vendor-draco.mjs)) already
establishes the self-hosted-decoder pattern, so the marginal cost is much lower than when the
exclusion was written.

### F-4 — Recent files — **size 3**

Re-opening requires re-finding the file every time. `IndexedDB` holds the buffers; `localStorage`
already holds looks, so the persistence habit exists. (Watch the storage budget on large models —
cap the list and evict.)

### F-5 — Additional formats: OBJ / FBX / STL / USDZ — **size 5**

Only `.glb`/`.gltf` are accepted ([App.tsx:13](../src/App.tsx)). Each extra loader is largely
mechanical against the existing `GltfParser` seam ([loader.ts:10-17](../src/viewer/loader.ts)), but
each adds bundle weight — worth doing lazily and on demand, and worth confirming there's real
demand before doing at all.

### F-6 — Resizable and collapsible panels — **size 3**

The shell is a fixed `238px 1fr 292px` grid. Draggable dividers with persisted widths is standard for
this class of tool, and cheap.

### F-7 — Full shortcut map, plus a `?` overlay — **size 2**

Five shortcuts exist ([App.tsx:102-129](../src/App.tsx)) and the status bar advertises them via a
**hardcoded string** ([StatusBar.tsx:13-29](../src/ui/StatusBar.tsx)) that will drift the moment a
binding changes. Derive the legend from one binding table, and render a `?` overlay from the same
source.

---

## G. Accessibility and input

Worth treating as one epic rather than scattered fixes — the current gaps compound, and it is
markedly cheaper to fix them together.

### G-1 — Keyboard-navigable scene graph — **size 3**

Tree rows are plain `<div>`s with `onClick`, no `role`, no `tabindex`, no `aria-selected`
([TreeRow.tsx:22-28](../src/ui/controls/TreeRow.tsx)) — the entire left panel is unreachable by
keyboard. Needs `role="tree"`/`treeitem` with arrow-key navigation.

### G-2 — Roving tabindex and focus management on chips and toolbars — **size 3**

`Segmented` arrow keys change the _value_ without moving focus
([Chip.tsx:44-49](../src/ui/controls/Chip.tsx)), so arrowing through the rig control fires
`applyRig` at every step — a real performance and correctness problem, not only an a11y one. The
view `role="toolbar"` ([Viewport.tsx:60](../src/ui/Viewport.tsx)) has no arrow-key handling at all.

### G-3 — Labels and live regions — **size 2**

The animation dock's scrub, speed, and clip select have no accessible names
([AnimationDock.tsx:45-79](../src/ui/AnimationDock.tsx)); the status bar is a plain `<span>` with no
`aria-live`, so status changes are never announced; the two `<aside>`s have no landmark labels.

### G-4 — Numeric entry on sliders — **size 3**

Every value is drag-only. Click-to-type (and shift-drag for fine control) is what makes a value
reproducible — which matters a lot given A-1's premise that looks should be portable and exact.

### G-5 — Reduced-motion and high-contrast support — **size 2**

Honour `prefers-reduced-motion` for turntable and damping; verify the oklch ramp against
`prefers-contrast`. Note [`plan.md`](../plan.md) §4 states oklch has no fallback ramp and none is
planned — this item does not change that, it checks the existing ramp holds up.

---

## H. Reach

Lower priority — these change the product's boundaries rather than deepening it, and each deserves
evidence of demand first.

### H-1 — Touch and tablet input — **size 5** ⚠️ breaks §3 exclusion #8

Not a responsive rewrite: `OrbitControls` already handles touch, so this is about hit targets and
the drag-heavy sliders (see G-4). An iPad is a plausible client-demo device.

### H-2 — WebXR "view in AR/VR" — **size 8**

`renderer.xr` is untouched. For product visualisation this is a genuinely differentiating demo
moment, and three.js does most of the work. Speculative — needs a real user asking.

### H-3 — Model comparison (two models at once) — **size 13** ⚠️ breaks §3 exclusion #10

"Does the new revision match the approved one?" is a real question this tool is otherwise
well-shaped to answer. Costly — multi-model touches install, disposal, stats, and the scene graph —
and it directly contradicts a scoping decision. Listed for completeness; not recommended soon.

### H-4 — Annotations and hotspots — **size 8**

Pin a labelled marker to a point on the model, for walking a client through features. Would need
persistence and a place in the look/URL story. A different product direction — flag it as such
before anyone starts.

---

## Recommended first slice

If the goal is maximum value for roughly one sprint, and assuming Epic 10 lands first:

| Order | Item                       | Size | Rationale                                                         |
| ----- | -------------------------- | ---- | ----------------------------------------------------------------- |
| 1     | **X-1, X-2**               | 5    | A shipped panel is dead at runtime. Everything else waits.        |
| 2     | **A-1** Look export/import | 3    | Makes the core thesis real; settles §13 Q2 on the way.            |
| 3     | **B-1** Custom HDRI        | 5    | Largest capability gap in the declared feature area.              |
| 4     | **D-1** Click-to-select    | 5    | The most-expected missing interaction in the tool.                |
| 5     | **C-1** Export options     | 3    | Fixes the wrong-dimensions bug and unblocks C-2.                  |
| 6     | **A-5** Reset to defaults  | 2    | Cheapest possible confidence-builder for experimentation.         |
| 7     | **X-3, X-4, X-5**          | 5    | Clears the correctness debt that Epic 11 would otherwise inherit. |

**Total: 28 points.** Deliberately excluded from the first slice: everything ⚠️-flagged (needs a
scope reversal first), and everything in H (needs demand evidence first).

---

## Notes for whoever schedules this

- **The ⚠️ items are the interesting conversation.** Four of them — A-2 (look URL), C-4 (turntable
  video), E-1 (authored cameras), F-3 (KTX2/Meshopt) — are meaningfully cheaper now than when the
  exclusion was written, because the architecture that would have made them expensive got built
  anyway. Each is worth a five-minute re-decision rather than an automatic no.
- **Theme G should be one epic, not seven tickets.** The gaps share fixtures, share review, and are
  substantially cheaper together.
- **The applier seam holds up well.** Most of B, C, and E is "add a `State` key, add a `KEY_APPLIER`
  row, extend one applier" — plus a `PATTERNS` entry in
  [`scripts/check-appliers.mjs`](../scripts/check-appliers.mjs). Sizes above assume that stays true;
  if an item needs a seventh applier, say so in the ticket.
- **Watch `Look`'s 32-key tuple.** Several items here (B-3 per-light shadows, B-4 Kelvin, B-7
  backdrop image) add look-bearing state. Each addition is a schema change that A-1's `version`
  field has to handle — decide the migration story once, in A-1, rather than six times.
