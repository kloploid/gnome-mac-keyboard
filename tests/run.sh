#!/usr/bin/bash
# tests/run.sh <temp dir> <window app-id> <space-separated shortcuts>
# Runs the extension in a separate headless GNOME Shell and prints what each shortcut did.
set -u
HERE=$(cd "$(dirname "$0")" && pwd); T=$1; APP=$2; LIST=$3; rm -rf "$T"; mkdir -p "$T"/{config,data/gnome-shell/extensions,cache,state,run}; chmod 700 "$T/run"
cp -r "$HERE/../src" "$T/data/gnome-shell/extensions/mac-keyboard@kloploid.github.io"; cp -r "$HERE/driver@local" "$T/data/gnome-shell/extensions/"
systemd-socket-activate -E XDG_RUNTIME_DIR -E DBUS_SESSION_BUS_ADDRESS -l "$T/run/bus" dbus-broker-launch --scope user --config-file "$HERE/bus.conf" > "$T/bus.log" 2>&1 & BUS=$!
export HOME=$T XDG_CONFIG_HOME=$T/config XDG_DATA_HOME=$T/data XDG_CACHE_HOME=$T/cache XDG_STATE_HOME=$T/state XDG_RUNTIME_DIR=$T/run GSETTINGS_BACKEND=keyfile
unset WAYLAND_DISPLAY DISPLAY; export DBUS_SESSION_BUS_ADDRESS=unix:path=$T/run/bus; sleep .4
gsettings set org.gnome.desktop.input-sources sources "${SOURCES:-[('xkb','us'),('xkb','ru'),('xkb','ee')]}"
gsettings set org.gnome.shell enabled-extensions "['driver@local','mac-keyboard@kloploid.github.io']"; gsettings set org.gnome.shell welcome-dialog-last-shown-version '99'
eval "${PRE:-}"
timeout "${LIMIT:-55}" gnome-shell --headless --no-x11 --unsafe-mode --virtual-monitor 1280x800 --wayland-display "lab$$" >> "$T/shell.log" 2>&1 & P=$!
ev(){ gdbus call --session -d org.gnome.Shell -o /org/gnome/Shell -m org.gnome.Shell.Eval "$1" 2>&1 | cut -c1-600; }
for i in $(seq 1 25); do ev 1 2>/dev/null | grep -q true && break; sleep .4; done
export WAYLAND_DISPLAY="lab$$" GDK_BACKEND=wayland; ${CLIENT:-python3 "$HERE/client.py" "$APP"} >> "$T/shell.log" 2>&1 & C=$!
for i in $(seq 1 60); do ev "global.get_window_actors().map(a => a.meta_window.title).join()" | grep -q lab && break; sleep .3; done; sleep .6
ev "['mac-keyboard@kloploid.github.io','driver@local'].map(u => { const e = Main.extensionManager.lookup(u); return u + ' state=' + e?.state + ' ' + (e?.error ?? ''); }).join('; ')"
ev "Main.extensionManager.lookup('driver@local').stateObj.run('$LIST'.split(' ')); 0" >/dev/null
for i in $(seq 1 100); do grep -q 'T| > END' "$T/shell.log" && break; sleep .4; done
eval "${POST:-}" >> "$T/post.txt" 2>&1
kill $C $P 2>/dev/null; wait $P 2>/dev/null; kill $BUS 2>/dev/null
python3 -I "$HERE/report.py" "$T/shell.log"
