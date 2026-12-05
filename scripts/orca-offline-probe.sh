#!/bin/sh
# Run the installed viewer and an actual Orca process in a private X11 session.
# Speech Dispatcher uses ALSA's null output. Assert Orca's utterances, not audio.
set -eu

if [ "${1:-}" = '--session' ]; then
  unset NO_AT_BRIDGE
  /usr/bin/python3 -c 'from gi.repository import Gio; Gio.Settings.new("org.gnome.desktop.interface").set_boolean("toolkit-accessibility", True); Gio.Settings.sync()'
  dbus-update-activation-environment DISPLAY XAUTHORITY XDG_RUNTIME_DIR
  openbox > "$XDG_RUNTIME_DIR/wm.log" 2>&1 &
  cp -r /etc/speech-dispatcher "$XDG_RUNTIME_DIR/speech-config"
  printf '\nAudioOutputMethod "alsa"\nAudioALSADevice "null"\nDefaultModule espeak-ng\n' >> "$XDG_RUNTIME_DIR/speech-config/speechd.conf"
  speech-dispatcher -C "$XDG_RUNTIME_DIR/speech-config" -d -t 0 -L "$XDG_RUNTIME_DIR" > "$XDG_RUNTIME_DIR/speechd.log" 2>&1
  orca --debug-file="$GLB_SMOKE_ORCA_LOG" --enable=speech --disable=braille > "$XDG_RUNTIME_DIR/orca.log" 2>&1 &
  orca_pid=$!
  trap 'kill "$orca_pid" 2>/dev/null || true' EXIT
  count=0
  until test -s "$GLB_SMOKE_ORCA_LOG"; do
    kill -0 "$orca_pid" 2>/dev/null || exit 1
    count=$((count + 1))
    test "$count" -le 80 || exit 1
    sleep 0.125
  done
  node /probe/scripts/desktop-smoke.mjs
  exit
fi

if [ "$#" -ne 1 ] || [ ! -f /.dockerenv ]; then
  printf 'Usage in the disposable Orca Docker image: sh orca-offline-probe.sh /fixture/viewer.deb\n' >&2
  exit 2
fi

XDG_RUNTIME_DIR=$(mktemp -d)
chown ubuntu "$XDG_RUNTIME_DIR"
trap 'rm -rf "$XDG_RUNTIME_DIR"' EXIT
export XDG_RUNTIME_DIR
export PATH=/opt/probe:$PATH GLB_VIEWER_BINARY=/usr/bin/glb-viewer GLB_SMOKE_NATIVE_DIALOGS=1
export GLB_SMOKE_ORCA_LOG="$XDG_RUNTIME_DIR/orca-debug.txt"
export GTK_USE_PORTAL=0 GDK_BACKEND=x11 LIBGL_ALWAYS_SOFTWARE=1
# The test container is disconnected from all external networks. Its outer
# OCI sandbox can prevent the WebKit subprocess from making another namespace.
export WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1
dpkg -i "$1"
orca --version
outcome=0
display=1800x1100x24
if [ "${GLB_SMOKE_NATIVE_SMALL:-}" = 1 ]; then
  export GDK_SCALE=2
  display=3000x2000x24
fi
runuser -u ubuntu -- dbus-run-session -- xvfb-run -a -s "-screen 0 $display" sh "$0" --session || outcome=$?
if [ -d /probe-output ] && [ -f "$GLB_SMOKE_ORCA_LOG" ]; then
  cp "$GLB_SMOKE_ORCA_LOG" /probe-output/orca-debug.txt
  cp "$XDG_RUNTIME_DIR/orca.log" "$XDG_RUNTIME_DIR/speechd.log" /probe-output/
fi
exit "$outcome"
