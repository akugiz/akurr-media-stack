import {age, bytes, esc, eta, icon} from "./helpers.js?v=0.2.0-beta.1";

function transferBar(progress) {
  if (!Number.isFinite(progress.percent)) return "";
  const value = Math.max(0, Math.min(100, Math.floor(progress.percent)));
  const size = Number.isFinite(progress.downloaded) && Number.isFinite(progress.size)
    ? `${bytes(progress.downloaded)} of ${bytes(progress.size)}` : "";
  const time = eta(progress.eta);
  return `<div class="track" role="progressbar" aria-label="Download progress" aria-valuenow="${value}" aria-valuemin="0" aria-valuemax="100">
      <span style="width:${value}%"></span></div>
    <div class="journey-meta"><span>${esc(size)}</span>${time !== "—" ? `<span>${esc(time)} left</span>` : ""}</div>`;
}

function requestStep(mode, glyph, label, detail = "", value = "") {
  return `<li class="journey-step ${mode}" ${mode === "current" ? 'aria-current="step"' : ""}>
    <span class="journey-icon">${icon(mode === "done" ? "check" : glyph)}</span>
    <div><div class="journey-label"><span>${esc(label)}</span>${value ? `<span>${esc(value)}</span>` : ""}</div>${detail}</div>
  </li>`;
}

function requestSteps(progress) {
  const {stage, percent, folder} = progress;
  const stopped = {pending: "Waiting for approval", declined: "Request declined", failed: "Download failed",
    unknown: "Checking request status", unavailable: "No longer available"};
  if (Object.hasOwn(stopped, stage)) {
    const waiting = stage === "pending" || stage === "unknown";
    return requestStep(waiting ? "current" : "issue", waiting ? "clock" : "alert", stopped[stage]);
  }
  const transfer = stage === "downloading";
  const started = stage !== "approved";
  const downloaded = started && !transfer;
  const imported = downloaded && stage !== "importing";
  const ready = stage === "ready";
  const percentLabel = transfer && Number.isFinite(percent) ? `${Math.max(0, Math.min(100, Math.floor(percent)))}%` : "";
  const end = {ready: progress.partial ? "Episodes ready in Jellyfin" : "Ready in Jellyfin",
    reported: "Seerr reports this title is available", offline: "Could not check Jellyfin", multiple: "Several copies in Jellyfin"};
  return requestStep("done", "check", "Request approved") +
    requestStep(started ? "done" : "current", "clock", started ? "Download started" : "Waiting for download") +
    requestStep(downloaded ? "done" : transfer ? "current" : "later", "download",
      downloaded ? "Download complete" : "Downloading", transfer ? transferBar(progress) : "", percentLabel) +
    requestStep(imported ? "done" : stage === "importing" ? "current" : "later", "upload",
      imported ? "Imported" : "Importing", stage === "importing" && folder ? `<small>Saving to ${esc(folder)}</small>` : "") +
    requestStep(ready ? "done" : imported ? "current" : "later", "tv", end[stage] || "Waiting for Jellyfin");
}

export function renderRequestProgress(row, index, options, summary, actions) {
  const progress = row.progress || {stage: "unknown"};
  const ready = progress.stage === "ready" && /^[a-f0-9]{32}$/.test(progress.item_id || "");
  const tv = row.media_type === "tv";
  const label = tv ? "Choose episode" : "Play on my TV";
  const device = options.device || (options.canPlay ? "My TV" : "");
  const meta = [age(row.requested_at), row.profile].filter(Boolean).map(esc).join(" · ");
  const canLaunch = ready && !options.busy && !options.stale && options.library && (tv || options.canPlay);
  const note = options.stale ? "Refresh to check this request." :
    progress.stage === "reported" || (!options.library && ready) ? "Connect Jellyfin and link a profile to check your library." :
    progress.stage === "multiple" ? "Open your Jellyfin library to choose a copy." :
    ready && !options.canPlay ? "Link a TV in the card settings to play." : "";
  return `<article class="my-request" data-live-key="personal-request-${esc(row.request_id)}">
    <button type="button" class="request-summary" data-action="request-details" data-index="${index}"
      aria-label="View details for ${esc(row.title)}">${summary}</button>
    <div class="journey-meta">${device ? `<span>${icon("tv")} ${esc(device)}</span>` : ""}<span>${meta}</span></div>
    <ol class="journey" aria-label="Request progress">${requestSteps(progress)}</ol>
    <div class="journey-buttons">
      <button type="button" class="button journey-play ${canLaunch ? "primary" : ""}" data-action="request-play"
        data-request-id="${esc(row.request_id)}" ${canLaunch ? "" : "disabled"}>${icon(tv ? "queue" : "play")} ${label}</button>
      ${note ? `<span class="journey-note">${note}</span>` : ""}
      ${actions}
    </div>
  </article>`;
}
