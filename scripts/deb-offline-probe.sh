#!/bin/sh
# Run inside a disposable Ubuntu container with the package under /fixture.
set -eu
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ] || [ ! -f /.dockerenv ]; then
  printf 'Usage in a disposable Docker container: sh deb-offline-probe.sh /fixture/viewer.deb [/fixture/previous.deb]\n' >&2
  exit 2
fi

artifact=$1
# These tools are needed for the test, not shipped with the application.
export PATH=/opt/probe:$PATH
export GLB_VIEWER_BINARY=/usr/bin/glb-viewer
export LIBGL_ALWAYS_SOFTWARE=1
export GDK_BACKEND=x11
# The test container itself has no external network. Its OCI sandbox prevents
# the nested WebKit sandbox from creating namespaces on some hosts.
export WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1
user=ubuntu
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
chmod 0755 "$scratch"
install -d -m 0700 -o "$user" "$scratch/profile"

check_launcher() {
  entry=/usr/share/applications/com.s4njee.glbviewer.desktop
  test -x "$GLB_VIEWER_BINARY"
  grep -Fx 'Exec=glb-viewer' "$entry"
  grep -Fx 'Icon=glb-viewer' "$entry"
  grep -Fx 'StartupWMClass=com.s4njee.glbviewer' "$entry"
  test -s /usr/share/icons/hicolor/128x128/apps/glb-viewer.png
  grep -Fx 'NoDisplay=true' '/usr/share/applications/GLB Viewer.desktop'
  test -s /usr/share/doc/glb-viewer/native-rust-linux.txt
}

smoke() {
  runuser -u "$user" -- env GLB_SMOKE_PROFILE="$scratch/profile" GLB_SMOKE_SETTINGS="$1" \
    GLB_DRIVER_PORT="$2" dbus-run-session -- xvfb-run -a -s '-screen 0 1760x1100x24' \
      node /probe/scripts/desktop-smoke.mjs
}

if [ "$#" -eq 2 ]; then
  previous=$2
  old_version=$(dpkg-deb -f "$previous" Version)
  new_version=$(dpkg-deb -f "$artifact" Version)
  dpkg --compare-versions "$new_version" gt "$old_version"
  dpkg -i "$previous"
  smoke seed-legacy 4544
  dpkg -i "$artifact"
  test "$(dpkg-query -W -f='${Version}' glb-viewer)" = "$new_version"
  check_launcher
  smoke verify-migrated 4546
  dpkg -i "$previous"
  test "$(dpkg-query -W -f='${Version}' glb-viewer)" = "$old_version"
  smoke verify-rollback 4548
  printf 'Offline upgrade %s → %s and rollback preserved the saved look and exposure.\n' "$old_version" "$new_version"
else
  dpkg -i "$artifact"
  check_launcher
  smoke seed 4544
  smoke verify 4546
fi

test -x "$GLB_VIEWER_BINARY"
test -f '/usr/share/applications/GLB Viewer.desktop'

dpkg --purge glb-viewer
test ! -e "$GLB_VIEWER_BINARY"
test ! -e '/usr/share/applications/GLB Viewer.desktop'
test ! -e /usr/share/applications/com.s4njee.glbviewer.desktop
printf 'Offline Debian package install, saved-look persistence, and uninstall passed.\n'
