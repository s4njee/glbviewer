# README screenshots

The gallery is captured from the running Linux desktop app. The capture script generates the Asteria GLB locally, opens it through the native file picker, and uses the viewer’s own controls for the lighting, inspection, and animation views. No workspace models or personal application settings are used.

## Refresh the gallery

Build the release binary, then use a private X11 display large enough for a 1440×960 logical window at the detected device scale. The capture needs `node`, `tauri-driver`, `WebKitWebDriver`, and `xdotool`.

```sh
npm ci
npm run desktop:release -- --no-bundle -- --locked

launcher=$(mktemp)
printf '#!/bin/sh\nexec node scripts/capture-readme.mjs\n' > "$launcher"
chmod +x "$launcher"
GDK_BACKEND=x11 GDK_SCALE=1 GDK_DPI_SCALE=1 GTK_USE_PORTAL=0 \
  dbus-run-session -- kwin_wayland --virtual --xwayland --no-lockscreen \
  --socket "glb-readme-$$" --scale 1 --width 3400 --height 2300 \
  --exit-with-session "$launcher"
rm -- "$launcher"
```

Run from the repository root. The script writes the three PNGs used by the main README. Set `GLB_SCREENSHOT_DIRECTORY` to capture to a staging directory first, or `GLB_VIEWER_BINARY` to use a different local release binary. Review each image before committing it.
