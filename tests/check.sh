#!/usr/bin/bash
# Runs every suite in its own headless GNOME Shell and compares the results.
# Needs gnome-shell, dbus-broker, python3-gobject and GTK 4. Your session is not touched.
#   tests/check.sh [suite...]
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
glib-compile-schemas --strict "$HERE/../src/schemas" || exit 1
[ $# -gt 0 ] || set -- text terminal desktop russian
fail=0
run() {
    file=$HERE/suites/$1.txt
    [ "$1" = russian ] && export SOURCES="[('xkb','ru'),('xkb','us')]"
    "$HERE/run.sh" "$TMP/$1" "$(head -1 "$file")" "$(sed 1d "$file" | cut -d'|' -f1 | paste -sd' ')" > "$TMP/$1.out" 2>&1
}
# Two at a time: a busy machine delays the simulated key presses.
while [ $# -gt 0 ]; do
    run "$1" & [ $# -gt 1 ] && run "$2" & wait
    for s in "$1" ${2:-}; do
        python3 -I - "$HERE/suites/$s.txt" "$TMP/$s.out" "$s" <<'P' || fail=1
import sys
want = [l.rstrip("\n").split("|", 1) for l in open(sys.argv[1])][1:]
lines = open(sys.argv[2]).read().splitlines()
got = [l for l in lines if not l.startswith(("(", "LOG", "END"))]
bad = [l for l in lines if l.startswith("LOG")]
for i, (combo, exp) in enumerate(want):
    act = got[i][20:].strip() if i < len(got) and got[i].split()[0] == combo else "<not run>"
    if act != exp.strip():
        bad.append(f"{combo}: expected '{exp.strip()}', got '{act}'")
print(f"{sys.argv[3]}: {len(want) - len([b for b in bad if ': expected' in b])}/{len(want)} passed")
for b in bad: print("  ", b)
sys.exit(bool(bad))
P
    done
    shift; [ $# -gt 0 ] && shift
done
exit $fail
