# glbviewer

A browser-based 3D model viewer built for **showing a model to a client on someone else's screen, fast, without leaving the browser**.

The lighting and environment controls _are_ the feature. This is a presentation tool, not a scene editor — you load a model, dial in a look, and share the result.

![The viewer with the procedural demo scene loaded](docs/screenshots/01-hero.png)

---

## Features

**Loading** — `.glb` · `.gltf` · `.fbx` · `.obj` · `.stl` · `.usdz`, from a file picker or dropped anywhere on the app. Draco decoding is vendored and self-hosted; every non-glTF parser is code-split and fetched only when a file of that type is opened. A procedural demo scene loads on boot so there is always something on screen.

**Look** — the core of the tool:

- Six environments (Studio `RoomEnvironment` plus four procedurally painted equirects, and None) with intensity and rotation
- Three background modes: the environment itself, a flat colour, or a studio cyc backdrop
- A three-light rig (key / fill / rim) plus ambient, each placed by azimuth + elevation, each with its own colour and on/off toggle
- Six rig presets — Three-point, Product, Technical, Daylight, Night rim, Dramatic
- Shadows at three quality tiers with softness and bias, a shadow catcher, and an independent contact shadow
- Seven tone-mapping curves with exposure

**Inspection** — a flattened scene-graph tree with per-node select, isolate, and visibility; a live statistics panel (triangles, vertices, draw calls, meshes, materials, textures, file size, fps) and a bounding-box readout.

**Camera** — perspective (focal length in mm) or orthographic, six canned views, frame-to-fit, and a turntable.

**Sharing** — A/B look slots to flip between two treatments, named looks persisted to `localStorage`, PNG export at up to 3× pixel ratio, and animated GIF / WebP export.

---

## Material override

Six modes — Original (with metalness and roughness offsets), Clay, **Wireframe**, Matcap, Normals, and Unlit — applied across the whole model without touching its authored materials.

![Wireframe material override applied to the demo scene](docs/screenshots/02-wireframe.png)

---

## Keyframe breakdown

Break an animated clip into _N_ evenly spaced poses and get a clickable filmstrip. Click a thumbnail to park the model on that pose, step through with `←` / `→`, or export the set as PNGs.

![An animated GLB broken down into eight keyframes](docs/screenshots/03-keyframes.png)

---

## Animated export

Record a loop and encode it in the browser — the active animation clip when the model has one, a 360° turntable otherwise.

Both encoders are written from scratch with no dependencies, because the platform provides neither:

- **GIF** — median-cut palette, Floyd–Steinberg dithering, and LZW, streaming so a long export never holds raw frames in memory
- **WebP** — the browser's own still-WebP encoder per frame, re-containered into an animated RIFF/ANMF file

![The animated export panel configured for a 30-frame GIF](docs/screenshots/04-animated-export.png)

---

## Getting started

Requires Node 18+ and a browser with WebGL2. The layout targets desktop — roughly 1100 px wide and up.

```bash
npm install
```

```bash
npm run dev
```

```bash
npm run check
```

`check` is the full gate: TypeScript, ESLint, Prettier, an architectural boundary check, and the test suite (289 tests).

---

## Keyboard shortcuts

| Key     | Action                          |
| ------- | ------------------------------- |
| `space` | play / pause the animation      |
| `←` `→` | step through the keyframe strip |
| `x`     | swap the A/B look slot          |
| `g`     | toggle the ground grid          |
| `f`     | frame the model                 |
| `s`     | export a PNG                    |

---

## Architecture

Three rules hold the codebase together:

**The viewer core is framework-free.** Everything under `src/viewer/` is plain TypeScript and three.js with no Solid imports, so it is testable without a GPU — tests inject a fake renderer and a fake model parser.

**Every scene mutation flows through one of six appliers.** `applyEnv`, `applyLights`, `applyShadow`, `applyRender`, `applyMat`, and `applyCam` are the only places that assign to a three.js object outside construction. Each is idempotent. A build step greps `src/ui/` and `src/state/` for three.js property assignment and fails if any appear.

**State is one flat object with a single setter.** A write routes to exactly one applier through a key→applier table, so a control declares what it drives purely by the key it sets.

```
src/
  viewer/     three.js core — appliers, loaders, animation, keyframes, gizmo
  export/     GIF and animated-WebP encoders
  state/      flat store, defaults, look serialisation
  ui/         Solid components — panels, inspector sections, controls
  presets/    lighting rig presets
```

Built with [Solid](https://www.solidjs.com/), [three.js](https://threejs.org/), Vite, and Vitest.
