# Signed Linux updates

The update panel is explicit. It does not contact a server at startup and it shows release notes before offering installation. AppImage updates are verified with the public key built into the current app. The advertised version must also match the version in the signature. Linux system packages and normal local builds use the manual path.

## Build a candidate

1. Generate and safely retain a Tauri updater signing key. Never put the private key in the repository, installer, build output, or update feed. For key lifecycle and the CLI, use the [Tauri updater signing guide](https://v2.tauri.app/plugin/updater/#signing-updates).
2. Configure `GLB_UPDATE_PUBLIC_KEY`, `GLB_UPDATE_ENDPOINT` (the HTTPS URL of `latest.json`), `GLB_UPDATE_ARTIFACT_BASE` (the HTTPS directory holding the AppImage, including a trailing slash), and `TAURI_SIGNING_PRIVATE_KEY`. When applicable, supply `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`. Set the same app version in the Tauri, Rust, and npm package files, and update the release notes.
3. Run `npm run desktop:release:signed`. Alternatively use the **Signed Linux update candidate** workflow with the same variables and environment secrets. It builds artifacts for review and does not publish a release.
4. In staging, put the `.AppImage` and `.sig` at the intended artifact location. Publish `latest.json` only after both assets are available. Check the previous signed AppImage against the staging feed. A `.deb` install cannot receive an AppImage update.

If local bundling fails in `linuxdeploy`, use `npm run desktop:release:signed -- --verbose` for the packaging log. On the tested KDE host, `NO_STRIP=1` bypassed a failure in linuxdeploy’s bundled `strip`. The release workflow uses an Ubuntu runner to build the distribution candidate.

The signed build requires HTTPS, forbids unauthenticated downgrade, and binds the signed artifact to its release version. The temporary probe uses loopback HTTP and a separate throwaway key, neither of which ships in normal or signed release candidates.

## Recover

If an update fails, keep using the current executable. If a published update is bad, take the manifest out of rotation, retain the current and previous signed installers, and test the fix as a strictly newer version. Anyone who already updated can quit the app and manually replace the AppImage with the previous verified copy. For `.deb`, use the operating system package manager and the previous official package instead. Back up the app profile and review session JSON before a rollback that would cross schema versions.

## Run the local probe

On KDE Linux with a virtual KWin display and `tauri-driver` installed, run `node scripts/signed-update-probe.mjs`. It creates a version-bound signing key, an isolated loopback feed and a disposable installation slot. It exercises no release, bad content, wrong release version, a verified replacement and a manual rollback. This is an integration probe of the updater and its filesystem swap, not a hosted AppImage upgrade or release publication.
