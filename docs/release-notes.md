# GLB Viewer 0.1.1

This release brings the Tauri desktop viewer to Linux, Windows, and macOS.

- Open a single GLB or a glTF project with companion geometry and textures. Imports stay inside the chosen project and tell you when a texture or extension is missing.
- Load Draco, Meshopt, and KTX2/Basis assets without fetching decoder code from the internet.
- Switch between the model's authored coordinates and a fitted preview. Export reusable look JSON or generate a three.js module for the current preview.
- Cancel long exports, enter exact inspector values by keyboard, and keep the current model when a replacement fails.
- Watch open files and their sidecars, inspect meshes in a searchable scene tree, and validate glTF assets locally with the Khronos validator.
- Preview HDR/EXR lighting and authored cameras, save orbit bookmarks, and share exact-size review exports and portable sessions.
- Upgrade a local 0.1.0 installation without losing saved looks. Version 0.1.1 migrates them to a versioned document and leaves the original copy readable on rollback. Looks added after upgrading are not transferred to the older app. Export look JSON before downgrading if you need those additions later.

## Choose a download

| Platform                       | Asset                              |
| ------------------------------ | ---------------------------------- |
| Linux x64, portable            | `GLB-Viewer-linux-x64.AppImage`    |
| Debian/Ubuntu x64              | `GLB-Viewer-linux-x64.deb`         |
| Windows x64                    | `GLB-Viewer-windows-x64-setup.exe` |
| macOS, Apple silicon and Intel | `GLB-Viewer-macos-universal.dmg`   |

The Windows installer is unsigned. The macOS app is ad-hoc signed but not Apple-notarized. The operating system may show a security warning or block first launch. `SHA256SUMS.txt` contains checksums for all four downloads. This release does not configure in-app automatic updates.

FBX, OBJ, STL, and USDZ remain secondary formats. The generated three.js setup does not include procedural viewer environments or viewer-only material overrides.

The packaged demo is generated from this project's fixture code. The private workspace model is not included. See the project's release test record for remaining gates.
