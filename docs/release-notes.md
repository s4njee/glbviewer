# GLB Viewer 0.1.1 Linux release candidate

This candidate focuses on the path from a glTF asset to a reproducible preview in three.js.

- Open a single GLB or a glTF project with companion geometry and textures. Imports stay inside the chosen project and tell you when a texture or extension is missing.
- Load Draco, Meshopt, and KTX2/Basis assets without fetching decoder code from the internet.
- Switch between the model's authored coordinates and a fitted preview. Export reusable look JSON or generate a three.js module for the current preview.
- Cancel long exports, enter exact inspector values by keyboard, and keep the current model when a replacement fails.
- Upgrade a local 0.1.0 installation without losing saved looks. Version 0.1.1 migrates them to a versioned document and leaves the original copy readable on rollback. Looks added after upgrading are not transferred to the older app. Export look JSON before downgrading if you need those additions later.

The AMD64 `.deb` was tested with WebKitGTK on Ubuntu 24.04, and the release binary was exercised on KDE Wayland. Windows and macOS installers have not been verified. FBX, OBJ, STL, and USDZ remain secondary formats. The generated three.js setup does not include procedural viewer environments or viewer-only material overrides.

The packaged demo is generated from this project's fixture code. The private workspace model is not included. See the project's release test record for remaining gates.
