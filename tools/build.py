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
    "helpers.js", "appearance.js", "overview-styles.js", "styles.js",
    "live-view.js", "downloads.js", "library-dialogs.js", "library-filters.js",
    "playback-stats.js", "playback-view.js", "jellyfin-library.js",
    "rating-providers.js", "request-progress.js", "discover-view.js",
    "release-options.js", "release-settings.js", "feed-view.js",
    "overview-options.js", "overview-view.js", "editor.js", "card-state.js",
    "akurr-card.js",
)

# Only named source files belong in a release. Local settings, logs, backups,
# virtual environments and temporary files may live anywhere in the checkout.
PACKAGE_FILES = (
    ".github/workflows/check.yml", ".gitignore", "CHANGELOG.md", "LICENSE",
    "README.md", "hacs.json", "package.json", "demo/demo-data.js",
    "docs/DOWNLOADS.md", "docs/JELLYFIN.md", "docs/LIVE_TESTING.md",
    "docs/REQUESTS.md", "docs/SETTINGS.md",
    "tests/frontend.test.mjs", "tests/reliability.test.mjs",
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


def build_preview():
    OUTPUT.mkdir(exist_ok=True)
    files = [source_file(ROOT, f"{COMPONENT}/frontend/{name}") for name in FRONTEND_MODULES]
    files.append(source_file(ROOT, "demo/demo-data.js"))
    code = "\n".join(re.sub(r"^import .*?;\s*$", "", p.read_text(encoding="utf-8"), flags=re.M).replace("export ", "") for p in files)
    html = '''<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Akurr · Design preview</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b1118;color:#eaf1f4;font:14px ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}.preview-bar{max-width:1512px;margin:0 auto;padding:24px 28px 20px;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}.preview-title{font-size:11px;letter-spacing:1.4px;font-weight:650}.preview-title small{display:block;color:#7e92a2;letter-spacing:0;font-size:11px;font-weight:400;margin-top:5px}.preview-controls{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.preview-controls button,.preview-controls select{font:inherit;font-size:11px;background:#1a2530;color:#d8e6e9;border:1px solid #334352;border-radius:8px;padding:8px 11px;cursor:pointer}.preview-controls button.active{background:#b2edc6;color:#10271b;border-color:#b2edc6}.preview-frame{max-width:1456px;margin:0 auto 30px;width:calc(100% - 56px);transition:width .25s}.preview-frame.phone{width:min(390px,calc(100% - 24px))}.preview-note{font-size:11px;text-align:center;color:#718796;margin:20px auto 30px;max-width:650px;line-height:1.7;padding:0 20px}button:focus-visible,select:focus-visible{outline:2px solid #b2edc6;outline-offset:3px}@media(max-width:600px){.preview-bar{padding:18px 14px}.preview-frame{width:calc(100% - 16px)}.preview-title{font-size:10px}}
</style>
<header class="preview-bar"><div class="preview-title">AKURR / DESIGN PREVIEW<small>One integration. One card. Your whole media stack.</small></div><div class="preview-controls"><button id="desktop" class="active" aria-pressed="true">Desktop</button><button id="phone" aria-pressed="false">Phone</button><select id="role" aria-label="Preview user permissions"><option value="admin">Admin view</option><option value="requester">Household requester</option><option value="viewer">View only</option></select><button id="offline">Test offline service</button></div></header>
<div class="preview-frame" id="frame"><akurr-card id="card"></akurr-card></div>
<p class="preview-note">Interactive preview with sample data. Pause a transfer, search for Dune, choose a TV season or open Playback to see a live stream. Actions here only change the preview.</p>
<script type="module">
__CODE__
const demo=createDemoHass();
const card=document.getElementById("card");
card.setConfig({title:"Akurr",default_page:"overview",show_popular:true,show_service_status:true,jellyfin_device_id:"demo-tv",jellyfin_resume_profile:demoJellyfinProfile.id,webos_tv_entity:"media_player.demo_tv"});
card.hass=demo;
for(const name of ["desktop","phone"]){document.getElementById(name).onclick=()=>{
  document.getElementById("frame").classList.toggle("phone",name==="phone");
  for(const other of ["desktop","phone"]){document.getElementById(other).classList.toggle("active",other===name);document.getElementById(other).setAttribute("aria-pressed",String(other===name));}
};}
document.getElementById("role").onchange=e=>demo.setRole(e.target.value);
document.getElementById("offline").onclick=()=>demo.toggleOffline();
window.akurrPreview={card,demo};
</script></html>'''
    # Prevent any future sample title from terminating the inline module.
    html = html.replace("__CODE__", code.replace("</script", "<\\/script"))
    target = OUTPUT / "akurr-preview.html"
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
