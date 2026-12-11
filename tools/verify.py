"""Validate deliverable syntax, JSON metadata and ZIP contents."""

import ast
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT.parent / "outputs"
for path in ROOT.rglob("*.py"):
    ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
for path in ROOT.rglob("*.json"):
    json.loads(path.read_text(encoding="utf-8"))
node = shutil.which("node")
if node:
    for path in (ROOT / "custom_components" / "akurr" / "frontend").glob("*.js"):
        subprocess.run([node, "--check", str(path)], check=True)
    html = (OUTPUT / "akurr-preview.html").read_text(encoding="utf-8")
    module = re.search(r'<script type="module">(.*?)</script>', html, re.S).group(1)
    assert not re.search(r"^import ", module, re.M), "Preview must be self-contained"
    with tempfile.TemporaryDirectory() as folder:
        script = Path(folder) / "preview.mjs"
        script.write_text(module, encoding="utf-8")
        subprocess.run([node, "--check", str(script)], check=True)
with ZipFile(OUTPUT / "akurr-v0.1.13.zip") as archive:
    assert archive.testzip() is None
    assert "custom_components/akurr/manifest.json" in archive.namelist()
    assert "custom_components/akurr/frontend/akurr-card.js" in archive.namelist()
    assert "custom_components/akurr/frontend/live-view.js" in archive.namelist()
    assert "custom_components/akurr/frontend/library-dialogs.js" in archive.namelist()
    assert "custom_components/akurr/frontend/playback-view.js" in archive.namelist()
    assert "custom_components/akurr/frontend/jellyfin-library.js" in archive.namelist()
    assert "custom_components/akurr/jellyfin_posters.py" in archive.namelist()
    assert "README.md" in archive.namelist()
    assert not any("__pycache__" in name for name in archive.namelist())
print("Python, JSON, frontend modules, standalone preview and ZIP verified.")
