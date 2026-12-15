import {bytes, esc, eta, feedMediaTitle, icon, percent, poster} from "./helpers.js?v=0.2.0-beta.1";

const TRANSFER_STATES = {
  stalledDL: "Stalled", stalledUP: "Seeding", forcedDL: "Downloading", forcedUP: "Seeding",
  queuedDL: "Queued", queuedUP: "Queued", checkingDL: "Checking", checkingUP: "Checking",
  checkingResumeData: "Checking", allocating: "Allocating", moving: "Moving",
  metaDL: "Getting metadata", forcedMetaDL: "Getting metadata", missingFiles: "Missing files",
};

function transferStatus(torrent) {
  if (torrent.group === "paused") return "Paused";
  if (torrent.group === "errors") return torrent.state === "missingFiles" ? "Missing files" : "Error";
  return TRANSFER_STATES[torrent.state] || ({downloading: "Downloading", seeding: "Seeding"})[torrent.group] || "Waiting";
}

export function transferTitle(torrent, media) {
  const name = String(torrent.name || "");
  const episode = name.match(/(?:^|[\s._(-])(s\d{1,2}(?:e\d{1,3})*|\d{1,2}x\d{2,3})(?=$|[\s._)-])/i)?.[1];
  const tv = media ? media.service === "sonarr" : Boolean(episode || /tv|sonarr|series/i.test(torrent.category));
  const quality = name.match(/\b(2160p|1080[pi]|720p|480p|4k)\b/i)?.[1] ||
    name.match(/(?:^|[_\s.-])(bluray|bdrip|web[- .]?dl|webrip|uhd|remux)(?=$|[_\s.-])/i)?.[1];
  const year = media?.year || name.match(/[\s._[(-]((?:19|20)\d{2})(?=$|[\s._\])-])/)?.[1];
  const title = media?.title || (quality || episode ? feedMediaTitle(name, tv) : name) || "Unnamed torrent";
  const label = tv && episode ? episode.toUpperCase() : year && !title.includes(String(year)) ? year : "";
  const format = /^\d{3,4}[ip]$/i.test(quality) ? quality.toLowerCase() : quality?.toUpperCase();
  return {title, label, quality: format, media_type: tv ? "tv" : "movie", poster: media?.poster};
}

function transferControl(torrent, name, selection, pending, disabled) {
  const hash = esc(torrent.hash);
  if (selection) return `<label class="torrent-check">
    <input type="checkbox" data-change="select-torrent" data-hash="${hash}" aria-label="Select ${name}"
      ${selection.has(torrent.hash) ? "checked" : ""} ${torrent.hash ? "" : "disabled"}>
  </label>`;
  const paused = torrent.group === "paused";
  const label = paused ? "Resume" : "Pause";
  return `<button type="button" class="icon-button transfer-toggle" data-action="torrent" data-hash="${hash}"
    data-control="${label.toLowerCase()}" title="${label} torrent" aria-label="${label} ${name}" ${disabled}>
    ${icon(pending ? "refresh" : paused ? "play" : "pause", pending ? "spin" : "")}</button>`;
}

export function renderTransfer(t, {media, manage, connected, pending, selection, full}) {
  const id = t.hash ? ` data-live-key="torrent:${esc(t.hash)}"` : "";
  const name = esc(t.name);
  const item = transferTitle(t, media);
  const progress = percent(Number(t.progress) * 100);
  const complete = progress === 100;
  const size = complete ? bytes(t.size) : `${bytes(t.downloaded)} / ${bytes(t.size)}`;
  const specs = [item.label, item.quality, size].filter(Boolean).join(" · ");
  const downloading = t.group === "downloading" && !complete;
  const remaining = downloading && t.eta > 0 ? eta(t.eta) : "—";
  const download = bytes(t.dlspeed, true);
  const upload = bytes(t.upspeed, true);
  const disabled = pending || !connected || !t.hash ? "disabled" : "";
  const details = [
    ["Downloaded", bytes(t.downloaded)], ["Uploaded", bytes(t.uploaded)],
    ["Ratio", Number.isFinite(t.ratio) && t.ratio >= 0 ? t.ratio.toFixed(2) : "—"],
    ["Download speed", download], ["Upload speed", upload], ["Category", t.category],
    ["Seeds", t.num_seeds], ["Peers", t.num_leechs], ["qBittorrent state", t.state],
  ].filter(([, value]) => value != null && value !== "");
  return `<article class="transfer-row${selection?.has(t.hash) ? " torrent-selected" : ""}" data-group="${esc(t.group)}"${id}>
    <details class="transfer" data-preserve-open>
      <summary class="transfer-head${manage ? " has-control" : ""}" title="${name}">
        ${poster(item, "transfer-cover")}
        <span class="transfer-heading">
          <strong>${esc(item.title)}</strong>
          <span class="transfer-spec">${esc(specs)}</span>
        </span>
        <span class="transfer-live">
          <span class="transfer-state">${esc(transferStatus(t))}</span>
          ${downloading ? `<span class="transfer-rate" aria-label="Download speed ${esc(download)}">↓ ${esc(download)}</span>` : ""}
          ${t.group === "seeding" || t.upspeed > 0 ? `<span class="transfer-rate${downloading ? " secondary-rate" : ""}" aria-label="Upload speed ${esc(upload)}">↑ ${esc(upload)}</span>` : ""}
        </span>
        <span class="transfer-progress">
          <span class="track" role="progressbar" aria-label="Download progress" aria-valuenow="${progress.toFixed(1)}" aria-valuemin="0" aria-valuemax="100">
            <span style="width:${progress}%"></span>
          </span><span>${complete ? 100 : Math.floor(progress)}%</span>
          ${remaining !== "—" ? `<span class="transfer-time">${esc(remaining)} left</span>` : ""}
        </span>
        ${icon("chevronDown", "transfer-chevron")}
      </summary>
      <div class="transfer-details">
        <strong>${name}</strong>
        <dl>${details.map(([key, value]) => `<div><dt>${key}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>
        ${manage && full && !selection ? `<button type="button" class="button danger-outline torrent-delete" data-action="review-torrent-delete"
          data-hash="${esc(t.hash)}" aria-label="Delete torrent ${name}" ${disabled}>${icon("trash")} Delete torrent</button>` : ""}
      </div>
    </details>
    ${manage ? transferControl(t, name, selection, pending, disabled) : ""}
  </article>`;
}
