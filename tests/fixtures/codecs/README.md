# Compressed glTF smoke fixtures

These files contain original test geometry and colors, not imported models or encoder binaries. They are deliberately small so they can run in the packaged smoke test.

| File          | Expected asset                                                                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `draco.glb`   | One triangle compressed with the Draco encoder shipped by three.js, using `KHR_draco_mesh_compression`.                                                                                    |
| `meshopt.glb` | The synthetic panel from `scripts/make-smoke-fixtures.mjs`, with its vertex positions compressed using MeshoptEncoder 1.3.0 and `EXT_meshopt_compression`. The four-color PNG is embedded. |
| `basis.glb`   | The same synthetic panel, with its four-color image encoded as a 4 × 4 UASTC KTX2 image with Basis Universal 1.16.3 and embedded using `KHR_texture_basisu`.                               |
