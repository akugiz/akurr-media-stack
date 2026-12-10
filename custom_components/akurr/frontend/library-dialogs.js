import {age, bytes, empty, esc, icon} from "./helpers.js?v=0.1.3";

function audioLabel(track) {
  return [track.language, track.codec, track.channels > 0 ? `${track.channels} ch` : ""]
    .filter(Boolean).join(" · ") || track.title;
}

export function renderMovieFiles(dialog, canDelete) {
  const files = dialog.files || [];
  const error = dialog.fileError ? `<div class="inline-error" role="alert">${esc(dialog.fileError)}</div>` : "";
  const refresh = dialog.fileError ? `<button class="button" data-action="movie-files-retry" ${dialog.loadingFiles || dialog.deleting ? "disabled" : ""}>Refresh files</button>` : "";
  let content = "";
  if (dialog.loadingFiles) content = `<p role="status">Loading movie files…</p>`;
  else if (!dialog.fileError && !files.length) content = "<p>No downloaded file in Radarr.</p>";
  if (!dialog.loadingFiles) content += files.map(file => {
    const audio = file.audio?.map(audioLabel).filter(Boolean).join(" / ");
    const fields = [
      ["Quality", file.quality],
      ["Size", Number.isFinite(file.size) ? bytes(file.size) : ""],
      ["Video", [file.resolution, file.video_codec, file.dynamic_range].filter(Boolean).join(" · ")],
      ["Audio", audio],
      ["Languages", file.languages?.join(", ")],
      ["Subtitles", file.subtitles],
      ["Added", age(file.date_added)],
    ].filter(([, value]) => value);
    const confirming = dialog.confirmFile?.id === file.id;
    return `<article class="movie-file" data-live-key="movie-file-${esc(file.id)}">
      <strong class="movie-file-name">${esc(file.name)}</strong>
      ${fields.length ? `<dl class="movie-file-info">${fields.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>` : ""}
      ${file.path ? `<div class="movie-file-path"><span>Radarr path</span><code>${esc(file.path)}</code></div>` : ""}
      ${canDelete && !dialog.fileError ? confirming ? `
        <div class="file-confirm" role="group" aria-label="Confirm file deletion">
          <strong>Delete ${esc(file.name)}?</strong>
          <p>Radarr will remove this file and keep the movie in your library.</p>
          <div class="file-actions">
            <button class="button" data-action="cancel-file-delete" ${dialog.deleting ? "disabled" : ""}>Cancel</button>
            <button class="button danger" data-action="confirm-file-delete" ${dialog.deleting ? "disabled" : ""}>${dialog.deleting ? "Deleting…" : "Delete file"}</button>
          </div>
        </div>` : `<div class="file-actions"><button class="button danger-outline" data-action="select-file-delete" data-file-id="${esc(file.id)}" ${dialog.deleting ? "disabled" : ""}>Delete file</button></div>` : ""}
    </article>`;
  }).join("");
  return `<section class="movie-files"><div class="section-head"><h2>Downloaded files</h2>${refresh}</div>${error}${content}</section>`;
}

function indexerName(release) {
  return typeof release.indexer === "string" && release.indexer.trim() ? release.indexer : "Unknown indexer";
}

export function releaseIndexers(rows) {
  return [...new Set(rows.map(indexerName))].sort((a, b) => a.localeCompare(b));
}

function seederCount(release) {
  return Number.isFinite(release.seeders) && release.seeders >= 0 ? release.seeders : null;
}

export function visibleReleases(rows, indexers, sort) {
  const filtered = rows.map((row, index) => ({row, index}))
    .filter(({row}) => !indexers || indexers.has(indexerName(row)));
  if (sort === "manager") return filtered;
  const direction = sort === "seeders_asc" ? 1 : -1;
  return filtered.sort(({row: a}, {row: b}) => {
    const first = seederCount(a);
    const second = seederCount(b);
    if (first === null) return second === null ? 0 : 1;
    if (second === null) return -1;
    return direction * (first - second);
  });
}

export function renderReleases(dialog, canDownload, pending, sent) {
  const rows = dialog.rows || [];
  if (!rows.length) return empty("No releases found", "Check the manager's indexers and try again.", "search");
  const sort = dialog.releaseSort || "seeders_desc";
  const indexers = releaseIndexers(rows);
  const selected = dialog.releaseIndexers;
  const results = visibleReleases(rows, selected, sort);
  const sortOptions = [["seeders_desc", "Seeders, high to low"], ["seeders_asc", "Seeders, low to high"], ["manager", "Manager order"]];
  const service = dialog.service === "radarr" ? "Radarr" : "Sonarr";
  return `<div class="release-filters">
    <label class="field">Sort releases<select data-change="release-sort">
      ${sortOptions.map(([id, label]) => `<option value="${id}" ${sort === id ? "selected" : ""}>${label}</option>`).join("")}
    </select></label>
    <details class="release-indexers" ${dialog.indexersOpen ? "open" : ""}>
      <summary data-action="toggle-release-indexers">Indexers · ${selected ? `${selected.size} of ${indexers.length}` : "All"}</summary>
      <div class="release-indexer-list" role="group" aria-label="Indexers to show">
        ${indexers.map(name => `<label class="toggle"><input type="checkbox" data-change="release-indexer" value="${esc(name)}" ${!selected || selected.has(name) ? "checked" : ""}>${esc(name)}</label>`).join("")}
        ${selected ? `<button class="button" data-action="all-release-indexers">Show all indexers</button>` : ""}
      </div>
    </details>
  </div>
  <p class="discover-label" role="status">${results.length}${results.length !== rows.length ? ` of ${rows.length}` : ""} releases · Download through ${service}${dialog.episode ? ` · S${esc(dialog.episode.season)}E${esc(dialog.episode.episode)}` : ""}</p>
  ${results.map(({row, index}) => `<div class="release-search-row" data-live-key="release-${index}">
    <strong class="release-title">${esc(row.title)}</strong>
    <div class="release-details"><span>${esc(indexerName(row))}</span><span>${esc(row.quality)}</span><span>${esc(bytes(row.size))}</span><span class="seeders">↑ ${seederCount(row) ?? "—"} seeders</span>${row.full_season ? '<span class="tag warn">Full season</span>' : ""}</div>
    ${row.rejections?.length ? `<p class="rejections">${row.rejections.map(esc).join(" · ")}</p>` : ""}
    <div class="release-search-bottom">
      <span class="tag ${row.rejected ? "warn" : "good"}">${row.rejected ? "Profile rejection" : "Accepted by profile"}</span>
      ${canDownload && row.token ? `<button class="button ${row.rejected ? "" : "primary"}" data-action="grab-release" data-index="${index}" ${pending.has(row.token) || sent.has(row.token) ? "disabled" : ""}>${pending.has(row.token) ? "Sending…" : sent.has(row.token) ? "Sent" : icon("download") + " Download"}</button>` : ""}
    </div>
  </div>`).join("") || empty("No matching releases", "Choose an indexer or show all indexers.", "search")}`;
}
