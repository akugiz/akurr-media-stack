"""Build a single-file design preview and an installable source ZIP (stdlib only)."""

from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "custom_components" / "akurr" / "frontend"
OUTPUT = ROOT.parent / "outputs"
OUTPUT.mkdir(exist_ok=True)


def build_preview():
    files = [FRONTEND / "helpers.js", FRONTEND / "appearance.js", FRONTEND / "overview-styles.js", FRONTEND / "styles.js", FRONTEND / "live-view.js", FRONTEND / "downloads.js", FRONTEND / "library-dialogs.js", FRONTEND / "library-filters.js", FRONTEND / "playback-stats.js", FRONTEND / "playback-view.js", FRONTEND / "jellyfin-library.js", FRONTEND / "rating-providers.js", FRONTEND / "request-progress.js", FRONTEND / "discover-view.js",
             FRONTEND / "release-options.js", FRONTEND / "release-settings.js", FRONTEND / "feed-view.js", FRONTEND / "overview-options.js", FRONTEND / "overview-view.js", FRONTEND / "editor.js", FRONTEND / "akurr-card.js", ROOT / "demo" / "demo-data.js"]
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


def build_zip():
    target = OUTPUT / "akurr-v0.1.74.zip"
    with ZipFile(target, "w", ZIP_DEFLATED) as archive:
        for path in sorted(ROOT.rglob("*")):
            if not path.is_file() or any(p in ("__pycache__", ".git", "node_modules", ".venv") for p in path.relative_to(ROOT).parts):
                continue
            if path.suffix in (".pyc", ".zip"):
                continue
            archive.write(path, path.relative_to(ROOT).as_posix())
    return target


if __name__ == "__main__":
    print(build_preview())
    print(build_zip())
