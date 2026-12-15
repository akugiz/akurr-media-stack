"""Validate deliverable syntax, JSON metadata and ZIP contents."""

import ast
import json
from pathlib import Path
import re
import shutil
import struct
import subprocess
import tempfile
from zipfile import ZipFile

if __package__:
    from . import build
else:
    import build


def verify_zip(root=build.ROOT, output=build.OUTPUT):
    """Check the complete archive against the intended source, including its icons."""
    with ZipFile(build.archive_path(root, output)) as archive:
        names = archive.namelist()
        if len(set(names)) != len(names):
            raise ValueError("Duplicate entries in release ZIP")
        if set(names) != set(build.PACKAGE_FILES):
            missing = sorted(set(build.PACKAGE_FILES) - set(names))
            extra = sorted(set(names) - set(build.PACKAGE_FILES))
            raise ValueError(f"Unexpected release contents. Missing {missing}, extra {extra}")
        for name in names:
            # Reading every member also verifies the ZIP checksums.
            if archive.read(name) != build.source_file(root, name).read_bytes():
                raise ValueError(f"Release ZIP differs from source for {name}")
        for filename, size in (("icon.png", 256), ("icon@2x.png", 512)):
            icon = archive.read(f"{build.COMPONENT}/brand/{filename}")
            if not icon.startswith(b"\x89PNG\r\n\x1a\n") or icon[16:24] != struct.pack(">II", size, size):
                raise ValueError(f"Expected a {size}×{size} PNG for {filename}")


def verify_preview(root, output, node):
    html = (output / "akurr-preview.html").read_text(encoding="utf-8")
    if html != build.preview_html(root):
        raise ValueError("Standalone preview differs from source")
    script = re.search(r'<script type="module">(.*?)</script>', html, re.S)
    if not script or re.search(r"^\s*import\s", script.group(1), re.M):
        raise ValueError("Preview must contain a self-contained module")
    if node:
        with tempfile.TemporaryDirectory() as folder:
            module = Path(folder) / "preview.mjs"
            module.write_text(script.group(1), encoding="utf-8")
            subprocess.run([node, "--check", str(module)], check=True)


def verify():
    verify_zip()
    node = shutil.which("node")
    for name in build.PACKAGE_FILES:
        path = build.ROOT / name
        if path.suffix == ".py":
            ast.parse(path.read_text(encoding="utf-8"), filename=name)
        elif path.suffix == ".json":
            json.loads(path.read_text(encoding="utf-8"))
        elif node and path.suffix in (".js", ".mjs"):
            subprocess.run([node, "--check", str(path)], check=True)
    verify_preview(build.ROOT, build.OUTPUT, node)
    if not node:
        print("Node.js unavailable. JavaScript syntax checks skipped.")
    print("Release ZIP, Python, JSON and standalone preview verified.")


if __name__ == "__main__":
    verify()
