# Desktop releases

[GitHub Releases](https://github.com/s4njee/glbviewer/releases/latest) is the public download page. The desktop release workflow builds a Linux x64 AppImage and Debian package, a Windows x64 setup executable, and one macOS disk image for Apple silicon and Intel. It publishes them together with `SHA256SUMS.txt` only after the source checks and all platform jobs pass.

## Test the pipeline

Run **Desktop release** from the repository’s Actions tab, or run `gh workflow run release.yml --ref main`. Leave the release-tag field empty to build downloadable workflow artifacts without publishing a release.

## Publish a version

1. Set the same version in the npm package and lockfile, Tauri configuration, and Cargo package and lockfile. If `Cargo.lock` changes, regenerate the native notice inventory with `scripts/native-notices.mjs` and the media plugin source identified in the [notice inventory](notices-inventory.md).
2. Update [release notes](release-notes.md), commit, and push the source branch. Run the normal checks before tagging.
3. Push a matching `vX.Y.Z` tag. The workflow builds the tagged source, stages the assets in a draft, and publishes after verifying the complete download set.
4. Open the release and check the public downloads. The README uses stable latest-release asset names, so its links follow the newly published version.

If a GitHub Actions step needs fixing after a tag was pushed but before the release was published, fix the workflow on `main` and run `gh workflow run release.yml --ref main -f release_tag=vX.Y.Z`. The updated workflow will still build the original tagged source. For changes to the application itself, create a new version. The workflow does not replace assets on a published release.

Windows installers are currently unsigned, and macOS packages are ad-hoc signed but not Apple-notarized. Public GitHub downloads are separate from the [signed AppImage updater](signed-updates.md).
