"""Build a single-file design preview and an installable source ZIP (stdlib only)."""

import json
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT.parent / "outputs"
COMPONENT = "custom_components/akurr"

# This order also defines the standalone preview's module order.
FRONTEND_MODULES = (
    "helpers.js", "appearance.js", "overview-styles.js", "cinema-styles.js", "styles.js",
    "live-view.js", "downloads.js", "library-dialogs.js", "library-filters.js",
    "playback-stats.js", "playback-view.js", "jellyfin-library.js",
    "rating-providers.js", "request-progress.js", "discover-view.js",
    "release-options.js", "release-settings.js", "feed-view.js",
    "overview-options.js", "overview-view.js", "home-library.js", "cinema.js",
    "editor.js", "card-state.js", "akurr-card.js",
)

# Only named source files belong in a release. Local settings, logs, backups,
# virtual environments and temporary files may live anywhere in the checkout.
PACKAGE_FILES = (
    ".github/workflows/check.yml", ".gitignore", "CHANGELOG.md", "LICENSE",
    "README.md", "hacs.json", "package.json",
    "demo/cover-art.js", "demo/panorama.js", "demo/demo-data.js", "demo/preview.html",
    "docs/DOWNLOADS.md", "docs/JELLYFIN.md", "docs/LIVE_TESTING.md",
    "docs/REQUESTS.md", "docs/SETTINGS.md",
    "tests/frontend.test.mjs", "tests/reliability.test.mjs", "tests/cinema.test.mjs",
    "tests/test_backend.py", "tests/test_homeassistant.py", "tests/test_package.py",
    "tests/test_phone_recovery.py", "tests/test_polling.py", "tests/test_reliability.py",
    "tools/build.py", "tools/verify.py",
    *(f"{COMPONENT}/{name}" for name in (
        "__init__.py", "api.py", "config_flow.py", "const.py", "coordinator.py",
        "feed.py", "jellyfin_library.py", "jellyfin_posters.py", "manager.py",
        "media_player.py", "models.py", "notifications.py", "phone_volume.py",
        "playback.py", "request_progress.py", "sensor.py", "tv_playback.py",
        "websocket.py", "manifest.json", "strings.json", "translations/en.json",
        "brand/icon.png", "brand/icon@2x.png",
    )),
    *(f"{COMPONENT}/frontend/{name}" for name in FRONTEND_MODULES),
)


def source_file(root, name):
    """Reject missing files and links, including links in parent directories."""
    path = root.resolve() / name
    if path.resolve() != path or not path.is_file():
        raise ValueError(f"Expected a regular release file at {name}")
    return path


def archive_path(root, output):
    manifest = source_file(root, f"{COMPONENT}/manifest.json")
    version = json.loads(manifest.read_text(encoding="utf-8"))["version"]
    if not isinstance(version, str) or not re.fullmatch(r"[0-9][0-9A-Za-z.+_-]*", version):
        raise ValueError("Invalid Akurr manifest version")
    return output / f"akurr-v{version}.zip"


def preview_html(root):
    """Assemble the page from the same modules and sample assets shipped in the ZIP."""
    template = source_file(root, "demo/preview.html").read_text(encoding="utf-8")
    if template.count("__CODE__") != 1:
        raise ValueError("Expected one __CODE__ placeholder in demo/preview.html")
    scripts = (
        "demo/cover-art.js", "demo/panorama.js",
        *(f"{COMPONENT}/frontend/{name}" for name in FRONTEND_MODULES),
        "demo/demo-data.js",
    )
    modules = []
    for name in scripts:
        source = source_file(root, name).read_text(encoding="utf-8")
        modules.append(re.sub(r"^import .*?;\s*$", "", source, flags=re.M).replace("export ", ""))
    # Prevent any future sample title from terminating the inline module.
    code = re.sub(r"</script", r"<\\/script", "\n".join(modules), flags=re.I)
    return template.replace("__CODE__", code)


def build_preview(root=ROOT, output=OUTPUT):
    html = preview_html(root)
    output.mkdir(exist_ok=True)
    target = output / "akurr-preview.html"
    target.write_text(html, encoding="utf-8")
    return target


def build_zip(root=ROOT, output=OUTPUT):
    target = archive_path(root, output)
    files = [(name, source_file(root, name)) for name in PACKAGE_FILES]
    output.mkdir(exist_ok=True)
    with ZipFile(target, "w", ZIP_DEFLATED) as archive:
        for name, path in files:
            archive.write(path, name)
    return target


if __name__ == "__main__":
    print(build_preview())
    print(build_zip())
