# GLB Viewer — Developer Handoff

A full-featured, DCC-style glTF/GLB inspector: three.js viewport with a scene-graph
tree on the left, a properties inspector on the right, and a status bar below.
Intended use is showing models to clients, so the lighting/environment controls are
the heart of the tool.

Contents of this folder:

- `README.md` — this spec
- `GLB Viewer.dc.html` — the working reference implementation (opens directly in a browser)
- `support.js` — runtime the reference file needs (do not port; it is only there so the reference runs)
- `screenshots/` — reference renders, if present

The reference file is the source of truth for numbers. Everything below explains the
intent, so the implementation can be rebuilt in React/Vue/Svelte without reverse-engineering.

---

## 1. Stack

- **three.js 0.184** (`WebGLRenderer`, `PMREMGenerator`, `GLTFLoader`, `DRACOLoader`, `OrbitControls`)
- Draco decoder from `https://www.gstatic.com/draco/versioned/decoders/1.5.7/`
- No UI framework requirement. The reference uses a React-like class with a single
  state object; any framework works as long as the viewport is **not** re-created on
  state change. Only one `WebGLRenderer` for the lifetime of the page.
- Fonts: **IBM Plex Sans** (UI) + **IBM Plex Mono** (all numbers, IDs, readouts).
  Numeric readouts are mono so columns don't jitter while dragging a slider.

---

## 2. Layout

```
┌───────────────────────────────────────────────── 38px header ─┐
│ GLB·VIEW │ Open .glb │ Demo scene │ filename …  COMPARE A B … │
├──────────┬──────────────────────────────────┬─────────────────┤
│ 238px    │ 1fr  viewport                    │ 292px           │
│ scene    │                                  │ inspector       │
│ graph    │  · view buttons (top-left)       │ (scrolls)       │
│ ─────    │  · SLOT badge  (top-right)       │                 │
│ stats    │  · axis gizmo  (bottom-right)    │                 │
│ ─────    │  · animation dock (bottom)       │                 │
│ bbox     │                                  │                 │
├──────────┴──────────────────────────────────┴─────────────────┤
│ 24px status bar: status message … shortcut legend             │
└───────────────────────────────────────────────────────────────┘
```

- Root: `position:fixed; inset:0; display:grid; grid-template-rows:38px 1fr 24px`.
- Middle row: `grid-template-columns:238px 1fr 292px`, every track `min-height:0`
  so the two panels scroll internally instead of growing the page.
- Desktop only. No responsive breakpoints; below ~1100px the tool is not usable and
  that is acceptable for the intended audience.
- `user-select:none` on the root — this is a tool, not a document.
- `overflow:hidden` on `html,body`.

### Density

Deliberately dense/pro. Control rows are 20–21px tall. Labels 10.5px, section
headings 9.5px uppercase with `letter-spacing:.11em`, readouts 10px mono.
Row grid for a labelled slider: `grid-template-columns:60px 1fr 38px; gap:7px`
(label / slider / right-aligned value).

---

## 3. Color tokens

Neutral greys are literal hex (a cool, slightly blue-leaning dark grey ramp).
Accent and semantic colors are oklch so they stay in gamut when nudged.

| Role | Value |
|---|---|
| App background / root | `#131519` |
| Panel background (header, asides, footer) | `#191c21` |
| Viewport background (behind canvas) | `#0e1013` |
| Panel divider / border | `#23272e` |
| Control border | `#2c323a` |
| Strong control border | `#343a43` |
| Chip (off) background | `#1e2228` |
| Button background | `#22262c` |
| Input background | `#1b1f24` |
| Text primary | `#d6dae0` |
| Text secondary | `#c3c9d2` |
| Label | `#7f8792` |
| Section heading | `#9aa1ab` |
| Muted / hint | `#5f6773` |
| Scrollbar thumb | `#31363e` |
| **Accent** (selection, active chip, primary button) | `oklch(0.45 0.11 250)` — chip active `oklch(0.42 0.11 250)`, primary button bg `oklch(0.34 0.07 250)` / border `oklch(0.42 0.09 250)`, toggle on `oklch(0.58 0.13 250)` |
| Slot A | `oklch(0.75 0.12 250)` badge, `oklch(0.45 0.11 250)` chip |
| Slot B | `oklch(0.78 0.12 70)` badge, `oklch(0.45 0.11 70)` chip |
| Status ok | `oklch(0.72 0.12 155)` |
| Status error | `oklch(0.68 0.15 25)` |
| Axis X / Y / Z | `#e0554f` / `#7cc36a` / `#5b8ff9` |

Radii: 3px on nearly everything, 2px inside a segmented group, 4px on group shells.
No shadows anywhere except the animation dock's `backdrop-filter: blur(6px)` over
the viewport.

### Custom control styling

`input[type=range]` and `input[type=color]` are restyled (see the `<style>` block in
the reference): 3px track `#31363e`, 10px round thumb `#cdd3db` turning accent on
hover; color swatch is a 15–16px rounded rect with a 1px `#333940` border. Sliders
use `cursor:ew-resize`.

---

## 4. Component inventory

**Chip** — segmented option button. `flex:1 1 <basis>`, 4px vertical padding, 9.5px
label, 1px `#2c323a` border. Active = accent bg + `#eaf1fb` text; inactive =
`#1e2228` + `#8d949e`. Used for env presets, rigs, shadow quality, material mode,
camera projection, background mode.

**Toggle** — 20×11px pill, 7px white knob at `left:2px` (off) / `left:11px` (on),
track `#343a43` → `oklch(0.58 0.13 250)`. Label sits to the right, whole thing is
one button.

**Slider row** — label / range / mono value, as above. The value string carries its
own unit (`1.15`, `40°`, `38mm`, `1.4×`, `-0.0008`).

**Section** — heading button with a `+`/`−` marker on the right, collapsible body.
Sections and their default open state: Environment (open), Lighting Rig (open),
Shadows & Ground (open), Tone Mapping (open), Material Override (closed),
Camera (closed), Saved Looks (closed).

**Tree row** — 20px tall, `padding-left: 6 + depth*11` px, kind dot (5px square,
accent for mesh, `#4d545d` for group), name (ellipsised), triangle count in mono,
then two 14px icon buttons: isolate `◎` and visibility `●`. Selected row gets
`oklch(0.34 0.07 250)`. Hidden node's name drops to `#5b626c`.

---

## 5. Three.js scene

### Renderer

```js
new THREE.WebGLRenderer({ antialias:true, alpha:true, preserveDrawingBuffer:true,
                          powerPreference:'high-performance' })
setPixelRatio(Math.min(devicePixelRatio, 2))
outputColorSpace = SRGBColorSpace
shadowMap.enabled = true
```

`preserveDrawingBuffer` is required for PNG export. Resize is driven by a
`ResizeObserver` on the viewport host, not `window.onresize`.

### Cameras

Two cameras kept in sync; switching copies position + quaternion from the outgoing
one and reassigns `controls.object`.

- Perspective: `fov` 12–85 (displayed as **focal length**, `36 / (2*tan(fov/2))` mm), near `r/400`, far `r*400`
- Orthographic: frustum half-height `max(distanceToTarget * 0.42, r * 1.1)`, `near -2000`, `far 4000`

`OrbitControls` with `enableDamping`, `dampingFactor 0.075`, `rotateSpeed 0.85`.
Turntable = `autoRotate` + `autoRotateSpeed` (0.2–8).

`r` throughout is the model's bounding-sphere radius (`box.getSize().length()/2`),
clamped to a 0.001 minimum. **Every distance in the scene is expressed in units of
`r`** so the rig behaves identically for a 2cm ring and a 40m building.

### Lighting rig

Three `DirectionalLight`s (key, fill, rim) plus an `AmbientLight`. Each light is
positioned from **azimuth / elevation / distance-multiplier** rather than raw xyz —
this is the single most important detail to preserve:

```js
const a = az * Math.PI/180, e = el * Math.PI/180, d = r * dist; // dist = 4
light.position.set(d*cos(e)*sin(a), d*sin(e), d*cos(e)*cos(a));
light.target.position.set(0, r*0.45, 0);   // aim slightly above the floor
light.target.updateMatrixWorld();
```

Ranges: key/fill intensity 0–12, rim 0–16, ambient 0–3, azimuth 0–360°,
elevation −20…89°. Each light has an on/off toggle and a color swatch.
Only the **key** casts shadows.

Shadow camera is refit to the model each time: `left/right/top/bottom = ±r*2.4`,
`near 0.01`, `far r*14`.

Optional light-position helpers: wireframe spheres at each light, scaled `r*0.09`,
colored amber / blue / white for key / fill / rim.

### Environment

`PMREMGenerator` output assigned to `scene.environment`.

- **Studio** — `RoomEnvironment` from three's addons, `fromScene(env, 0.04)`
- **Softbox, Sunset, Overcast, Night** — procedurally painted 1024×512 equirect
  canvases (vertical gradient + a hot spot; softbox also paints two white
  rectangles as visible panels), `EquirectangularReflectionMapping`, then PMREM
- **None** — `scene.environment = null`

Controls: intensity 0–4 (`scene.environmentIntensity`), rotation 0–360°
(`scene.environmentRotation`/`backgroundRotation` as `Euler(0, rad, 0)`),
blur 0–1 (`scene.backgroundBlurriness`).

Background modes: **Env** (show the environment map), **Color** (flat, from a color
input), **Studio cyc** — `scene.background = null` and instead paint the host div
`radial-gradient(120% 100% at 50% 8%, #2a2f38 0%, #171a1f 46%, #0c0e11 100%)`,
which reads as a photographic cyclorama through the transparent canvas.

### Ground

- `GridHelper` sized `r*4.4` with 24 divisions, `#3a424c` / `#252b32`, opacity 0.75
- Shadow catcher: `PlaneGeometry` + `ShadowMaterial`, `receiveShadow`, scaled `r*6.6`, opacity 0–1
- Contact shadow: separate plane at `y = 0.002` with a radial-gradient canvas
  texture (`rgba(0,0,0,.85)` → transparent), `depthWrite:false`, opacity 0.55,
  scaled `max(size.x,size.z)*1.9`. This is a cheap AO fake and should stay
  independent of the real shadow toggle.

Shadow quality maps to map size and filter: Hard → 1024 + `BasicShadowMap`;
Soft → 2048 + `PCFSoftShadowMap`; Ultra 4K → 4096 + `PCFSoftShadowMap`.
Also exposed: `shadow.radius` 0–12, `shadow.bias` −0.005…0.
When map size changes, dispose the old `shadow.map` and null it so three rebuilds it.

### Tone mapping

Select: AgX (default), ACES Filmic, Khronos Neutral, Reinhard, Cineon, Linear, None.
Exposure 0–3, default 1.1. Changing either flags `material.needsUpdate` across the
scene.

### Material override

Per-mesh: cache the authored material as `userData._orig` on first touch, and cache
each override material per mode so switching back and forth is free.

- **Original** — restore `_orig`, then apply the metalness/roughness **offsets**
  (−1…+1) on top of the authored values, clamped to 0–1. Authored baselines are
  cached as `_m0` / `_r0` so offsets are never applied cumulatively.
- **Clay** — `MeshStandardMaterial { color:0xcac3b8, roughness:0.85, metalness:0 }`
- **Wireframe** — `MeshBasicMaterial { color:0x6ea8fe, wireframe:true }`
- **Matcap** — `MeshMatcapMaterial` with a procedurally painted 256px matcap
  (off-centre white highlight → grey → near-black, plus a cool blue bounce)
- **Normals** — `MeshNormalMaterial`
- **Unlit** — `MeshBasicMaterial` reusing the original `color` + `map`

### Axis gizmo

A separate mini scene (three cylinders + tip spheres, X/Y/Z colors) rendered in a
76×76 scissored viewport in the **bottom-right** of the canvas, inset 10px, lifted
to 44px when the animation dock is visible. Its camera copies the main camera's
quaternion and sits at `(0,0,3.4)` rotated by it. Remember `clearDepth()` before,
and reset `setScissorTest(false)` + full viewport after.

---

## 6. Model loading

Accept `.glb` / `.gltf` from a hidden file input **and** from a drop anywhere on the
app root. While dragging, overlay the viewport with a dashed accent border and
"Drop .glb / .gltf to load".

`GLTFLoader.parse(arrayBuffer, '', onLoad, onError)` with `DRACOLoader` attached.
On error, surface the message in the status bar in the error color — never fail
silently.

### On install

1. Dispose the previous model (geometries, materials, cached override materials) and
   stop the old mixer.
2. `castShadow = receiveShadow = true` on every mesh.
3. Recentre: subtract the bbox centre, then lift by `size.y/2` so the model **sits on
   the floor at y=0**. Recompute `r`.
4. Rebuild grid / catcher / contact-shadow scale from the new `r`.
5. Build the scene-graph list, collect stats, refit lights and shadow camera, then frame.

### Stats collected

triangles, vertices, mesh count, unique materials, unique textures (walk every
material property for `isTexture`), file size in MB, live FPS, draw calls
(`renderer.info.render.calls`). Bounding box readout: x/y/z extents + diagonal, 3dp.

Big numbers format as `1.2k` / `3.45M`.

### Demo scene

Because an empty viewport looks broken, a small procedural scene loads on boot:
a low cylinder plinth, a metal `TorusKnotGeometry`, a red near-smooth sphere, and a
matte cube — chosen to read the lighting (a metal, a glossy dielectric, a matte, and
a shadow-receiving base). Keep something equivalent, and keep the "Demo scene"
button so it can be recalled.

### Empty state

Only shown if there is genuinely no model: a 120×82 dashed diagonal-hatched
rectangle and `drop a .glb here — or load the demo scene` in mono.

---

## 7. Scene graph behaviour

Flattened depth-first list, cap ~400 rows. Skip the root; include meshes and any
node with children. Indent by depth (capped at 6).

- **Click row** — select, draw the bounding box around that node, force the bbox toggle on
- **`◎` isolate** — hide every mesh not under this node; clicking the active isolate clears it. Restoring respects per-node manual hides (`userData._userHidden`)
- **`●` visibility** — toggle that subtree, and record `_userHidden` so isolate/restore doesn't undo it
- **show all** — clear both isolation and manual hides

---

## 8. Animation

Only render the dock when the loaded file has clips.

`AnimationMixer` on the model root; `mixer.update(dt * speed)` in the loop while
playing. Dock: play/pause, clip `<select>`, a 0–1000 scrub range, `t / duration`
mono readout, and a speed slider 0–2 (`0.0×`–`2.0×`).

Scrubbing sets `action.time = value/1000 * duration` then `mixer.update(0)`.
The loop writes the scrub position back each HUD tick (~2.5Hz) — do not update it
every frame, and do not drive it from render state.

---

## 9. A/B compare and saved looks

A "look" is this key set — **camera and model are deliberately excluded**:

```
env, envInt, envRot, bg, bgCol, bgBlur, tone, exposure, rig,
keyOn, keyInt, keyAz, keyEl, keyCol,
fillOn, fillInt, fillAz, fillEl, fillCol,
rimOn, rimInt, rimAz, rimEl, rimCol,
ambInt, shadow, shQuality, shOpacity, shRadius, shBias, contact, grid
```

- **A/B**: two in-memory slots. Switching stores the current look into the outgoing
  slot and restores the incoming one; an empty incoming slot is seeded from the
  current look so the first switch is a no-op fork. A colored `SLOT A|B` badge sits
  in the viewport corner. "Store here" overwrites the active slot.
- **Saved Looks**: named entries persisted to `localStorage` under `glbview.looks`
  as `[{name, data}]`. Name field, Save button, then a list of load / `×` delete rows.
  Wrap all storage access in try/catch.

Restoring a look must re-run all four appliers: environment, lights, render, shadows.

---

## 10. Lighting presets

Each rig sets the environment, tone curve, exposure, all three lights, ambient and
shadow opacity together. Ship these six (values in the reference file):

| Rig | Character |
|---|---|
| **Three-point** | Studio IBL at low intensity, warm 4.2 key at 42°/40°, cool fill, strong 5.0 rim. Classic. |
| **Product** (default) | Softbox IBL doing most of the work, gentle 2.1 key from high front, rim off, light 0.22 shadow. Catalogue look. |
| **Technical** | No IBL, `None` tone mapping, high ambient 1.1, flat even lights, barely any shadow. For inspection — colors read as authored. |
| **Daylight** | Sunset IBL, hot 5.5 warm key low in the sky, cool skylight fill, heavy 0.45 shadow. |
| **Night rim** | Night IBL, dim blue key, fill off, 9.0 cool rim. |
| **Dramatic** | No IBL, single 8.0 key high at 55°, ambient 0.03, 0.6 shadow. |

---

## 11. Interaction details

- Orbit = drag, zoom = scroll, pan = right-drag (OrbitControls defaults).
- View buttons FRONT / BACK / LEFT / RIGHT / TOP / ISO reposition the camera along a
  unit direction at the **current** distance from the target, preserving zoom.
  Iso is `(0.82, 0.52, 1)` normalised. Top is `(0, 1, 0.001)` — the epsilon avoids
  a degenerate up-vector.
- **Frame** fits the model: `dist = r / sin(fov/2) * 0.95` along the iso direction,
  target at the bbox centre, then refit near/far.
- **Export PNG** doubles pixel ratio (capped at 3), renders once, `toDataURL`,
  downloads as `<modelname>-<slot>.png`, then restores the ratio. Report the output
  resolution in the status bar.
- Shortcuts (ignored while an input/select/textarea has focus):
  `space` play/pause · `x` swap A/B · `g` grid · `f` frame · `s` PNG.
  The status bar's right side is a permanent legend for these.
- Status bar messages are short, lowercase, and semantic-colored:
  `dim` for neutral, green for success, red for failure.

---

## 12. Notes for implementation

- Keep the render loop free of allocations and of framework state writes. HUD text
  is written **directly to DOM nodes** (`[data-hud="tris"]` etc.) on a ~0.4s
  accumulator, never through component state — re-rendering the panel at 60fps
  will drop frames on large models.
- Every value change funnels through one of four idempotent appliers
  (`applyEnv`, `applyLights`, `applyShadow`, `applyRender`) plus `applyMat` /
  `applyCam`. Reuse them for presets, A/B restore, and saved looks; don't duplicate
  the assignment logic per control.
- Cache event handlers by key so identical closures aren't recreated per render.
- Dispose aggressively on model swap — a viewer people leave open all day leaks
  otherwise. Also dispose the PMREM render target when the environment changes.
- If this ships as an embeddable component, the two obvious props are the starting
  rig (`product` | `three` | `tech` | `day` | `night` | `drama`) and whether the axis
  gizmo shows; both exist in the reference.

### Not built (likely next asks)

Post-processing (SSAO/bloom), UV/texture inspector, per-material editing (as opposed
to global override), KTX2/Meshopt support, glTF variants and cameras from the file,
turntable video export, and URL-shareable state.
