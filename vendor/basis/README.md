# Basis Universal transcoder for KTX2

These are local build outputs from [Basis Universal `v1_50_0_2`](https://github.com/BinomialLLC/basis_universal/tree/v1_50_0_2), built with Emscripten 6.0.8. The upstream source archive used to build them has SHA-256 `0ef344cc7e3373ca9c15de2bd80512ea4ea17e09ed895febdf9e70f6c789bc27`. The accompanying license files are copied from the upstream source and toolchain.

The stock three.js wrapper uses dynamic JavaScript evaluation. It hangs during worker initialization in the packaged app, whose content policy allows WebAssembly but not JavaScript eval. The replacement keeps the three.js worker API and enables Emscripten's static bindings instead. See the [upstream issue](https://github.com/mrdoob/three.js/issues/34389).

With the matching Emscripten toolchain active, unpack the upstream release and run `sh scripts/rebuild-basis.sh /path/to/basis_universal-1_50_0_2` from the project root. Use `npm run desktop:release -- --no-bundle -- --locked` and `npm run desktop:smoke` to verify the replacement against a real compressed texture.
