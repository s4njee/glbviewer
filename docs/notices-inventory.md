# Bundled component notices

The files in this directory cover the viewer's JavaScript libraries, packaged web assets, and native Linux Rust components. The release uses the source and versions selected by the project's npm and Cargo lockfiles.

- Three.js and SolidJS license texts come from the installed npm packages. The Meshopt 1.1 decoder and fflate 0.8.2 notices correspond to the copies embedded in the selected Three.js release. [Meshoptimizer license](https://github.com/zeux/meshoptimizer/blob/v1.1/LICENSE.md) · [fflate license](https://github.com/101arrowz/fflate/blob/v0.8.2/LICENSE)
- The vendored Draco decoder was copied from the same Three.js release. [Draco license](https://github.com/google/draco/blob/1.5.7/LICENSE)
- IBM Plex Sans and Mono notices are copied from the pinned Fontsource npm packages.
- The offline glTF Validator worker ships with the pinned Khronos npm package's Apache 2.0 license and third-party notices. [Khronos glTF Validator](https://github.com/KhronosGroup/glTF-Validator)
- The replacement Basis Universal transcoder is a static-binding build of the upstream source. The accompanying Basis, Zstandard and Emscripten texts are copied from that source and toolchain. [Basis version and source](https://github.com/BinomialLLC/basis_universal/tree/v1_50_0_2)
- The release demo, README showcase model, and blue-cube vector icon are original project assets. The workspace model and reference image are excluded.
- `native-rust-linux.txt` lists the normal Linux AMD64 Cargo dependency graphs for the application and the bundled Tauri asset media plugin, with license text and pinned sources including the MPL-covered crates. The distribution supplies GTK, WebKitGTK, GStreamer and other dynamically linked system libraries separately. [Media plugin source at the packaged revision](https://github.com/tauri-apps/tauri-gstreamer-plugin/tree/17eb91d8402ed0286ed0be6a086acad8e10e6c15)
