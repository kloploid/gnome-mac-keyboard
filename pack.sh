#!/usr/bin/bash
# Builds the extension zip. The same sources always give the same file.
set -euo pipefail
cd "$(dirname "$0")"
python3 -I - <<'P'
import json, pathlib, zipfile
src = pathlib.Path("src")
name = json.loads((src / "metadata.json").read_text())["uuid"] + ".shell-extension.zip"
files = sorted(p for p in src.rglob("*") if p.is_file() and p.name != "gschemas.compiled")
with zipfile.ZipFile(name, "w", zipfile.ZIP_DEFLATED) as z:
    for path in files + [pathlib.Path("LICENSE")]:
        info = zipfile.ZipInfo(str(path.relative_to(src) if path in files else path), (2026, 1, 1, 0, 0, 0))
        info.external_attr = 0o644 << 16
        info.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(info, path.read_bytes())
print(name)
P
