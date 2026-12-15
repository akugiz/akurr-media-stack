import {age, bytes, empty, esc, icon, poster} from "./helpers.js?v=0.2.0-beta.1";
import {managerFolderName} from "./library-filters.js?v=0.2.0-beta.1";

function tvMovieControls(dialog, pending) {
  const {tvMovies, tvMovie, tvError, tvMessage} = dialog;
  const label = dialog.resumeProfile ? "Resume on TV" : "Play on TV";
  const picker = tvMovies?.length ? `<label class="field">Jellyfin version<select data-change="tv-movie" ${pending ? "disabled" : ""}>
      <option value="">Choose a version</option>
      ${tvMovies.map(movie => `<option value="${esc(movie.id)}" ${movie.id === tvMovie ? "selected" : ""}>${esc(movie.filename || movie.name)}</option>`).join("")}
    </select></label>` : "";
  const button = `<button class="button primary" data-action="play-on-tv" ${pending || (tvMovies?.length && !tvMovie) ? "disabled" : ""}>${icon("play")} ${pending ? "Starting…" : label}</button>`;
  const notice = `${tvError ? `<p class="inline-error" role="alert">${esc(tvError)}</p>` : ""}
    ${tvMessage ? `<p class="discover-label" role="status">${esc(tvMessage)}</p>` : ""}`;
  return {picker, button, notice};
}

export function renderPlayOnTv(dialog, pending) {
  const {picker, button, notice} = tvMovieControls(dialog, pending);
  return `<section class="request-form" aria-label="Jellyfin playback">
    ${picker}
    <div class="form-footer"><small>Jellyfin playback</small>${button}</div>
    ${notice}
  </section>`;
}

export function renderLibraryDialog(d, {canManage, connected, showPlayback, pending}) {
  const r = d.row;
  const movie = d.service === "radarr";
  const playback = showPlayback ? tvMovieControls(d, pending) : null;
  const status = r.has_file ? "Downloaded" : r.monitored ? "Monitored" : "Unmonitored";
  const note = r.moving ? "Sonarr is moving this series." : d.saveMessage;
  return `<div class="library-info">
    <div class="media-detail library-summary">
      ${poster(r)}
      <div class="detail-copy">
        <h3>${esc(r.title)}</h3>
        <div class="detail-meta">${esc(r.year || "")} <span class="tag${r.has_file ? " good" : ""}">${status}</span></div>
        <dl class="title-profile">
          <div><dt>Quality profile</dt><dd>${esc(r.quality_profile || "Unavailable")}</dd></div>
          <div title="${esc(r.root_folder)}"><dt>Folder:</dt><dd>${esc(managerFolderName(r.root_folder) || "Unavailable")}</dd></div>
        </dl>
        ${r.episodes != null ? `<p>${esc(r.episodes)} of ${esc(r.total_episodes)} episodes downloaded · ${esc(r.missing_episodes)} missing</p>` : ""}
      </div>
      ${r.overview ? `<p class="library-overview">${esc(r.overview)}</p>` : ""}
    </div>
    ${playback?.picker || ""}
    <div class="library-actions" role="group" aria-label="${movie ? "Movie" : "Series"} actions">
      ${playback?.button || ""}
      ${canManage ? `<button class="button" data-action="edit-title" ${d.deleting || r.moving || !connected ? "disabled" : ""}>
        ${icon("edit")} ${movie ? "Edit movie" : "Edit series"}</button>` : ""}
      <button class="button${playback ? "" : " primary"}" data-action="find-library-releases" ${d.deleting ? "disabled" : ""}>${icon("search")} Find releases</button>
    </div>
    ${note ? `<div class="title-save-note" role="status">${icon(r.moving ? "clock" : "check")} ${esc(note)}</div>` : ""}
    ${playback?.notice || ""}
    ${renderDownloadedFiles(d, canManage)}
  </div>`;
}

export function canSaveTitle(d) {
  if (!d.options || d.saving || d.loading) return false;
  const {profiles, folders, profile_id, root_id} = d.options;
  if (!profiles.some(p => p.id === d.profileId) || !folders.some(f => f.id === d.rootId)) return false;
  return root_id === d.rootId ? profile_id !== d.profileId : ["move", "path"].includes(d.fileChoice);
}

export function renderTitleEditor(d) {
  const tv = d.service === "sonarr";
  const manager = tv ? "Sonarr" : "Radarr";
  const disabled = d.saving ? "disabled" : "";
  const heading = `<h3>${esc(d.row.title)}</h3>
    <p class="discover-label">${tv ? "Changes apply to the whole series, including all seasons." : "Choose where Radarr stores this movie and which qualities it looks for."}</p>`;
  const error = d.error ? `<p class="inline-error" role="alert">${esc(d.error)}</p>` : "";
  const reload = d.error ? `<button class="button" data-action="reload-title-options" ${disabled}>Reload settings</button>` : "";
  const cancel = `<button class="button" data-action="back-library" ${disabled}>Cancel</button>`;
  if (!d.options) return `<section class="title-editor">${heading}
    ${d.loading ? '<p class="discover-label" role="status">Loading folders and profiles…</p>' : error}
    <div class="form-footer">${cancel}${reload}</div></section>`;
  const options = d.options;
  const folder = options.folders.find(f => f.id === d.rootId);
  const changing = folder && d.rootId !== options.root_id;
  const option = (id, name, selected) => `<option value="${id}"${id === selected ? " selected" : ""}>${esc(name)}</option>`;
  const save = d.saving ? "Saving…" : !changing ? "Save changes" : d.fileChoice === "move" ? "Save and move files"
    : d.fileChoice === "path" ? "Save without moving" : "Save changes";
  return `<section class="title-editor" aria-label="Library settings">${heading}
    <div class="form-grid">
      <label class="field">Root folder<select data-change="title-root" data-focus="title-root" ${disabled}>
        ${options.folders.map(f => option(f.id, f.path, d.rootId)).join("")}
      </select></label>
      <label class="field">Quality profile<select data-change="title-profile" data-focus="title-profile" ${disabled}>
        ${options.profiles.map(p => option(p.id, p.name, d.profileId)).join("")}
      </select></label>
    </div>
    <div class="title-paths">
      <div class="movie-file-path"><span>Current folder</span><code>${esc(options.path)}</code></div>
      ${changing ? `<div class="movie-file-path"><span>New folder</span><code>${esc(folder.destination)}</code></div>` : ""}
    </div>
    ${changing ? `<label class="field title-file-choice">Existing files
      <select data-change="title-files" data-focus="title-files" ${disabled}>
        ${option("", "Choose what to do with files", d.fileChoice)}
        ${option("move", tv ? "Move all seasons and files" : "Move movie files", d.fileChoice)}
        ${option("path", "Update the path only", d.fileChoice)}
      </select></label>
      <p class="discover-label" role="status">${d.fileChoice === "path"
        ? "Files will stay in their current location. They may appear missing unless you have already moved them."
        : d.fileChoice === "move" ? manager + " will move the files in the background." : "Review the new folder before saving."}</p>` : ""}
    ${error}
    <div class="form-footer">${cancel}${reload}
      <button class="button primary" data-action="save-title" ${canSaveTitle(d) ? "" : "disabled"}>${icon("check")} ${save}</button>
    </div>
  </section>`;
}

function audioLabel(track) {
  return [track.language, track.codec, track.channels > 0 ? `${track.channels} ch` : ""]
    .filter(Boolean).join(" · ") || track.title;
}

export function groupEpisodeFiles(files) {
  const seasons = new Map();
  for (const file of files) {
    const episodes = file.episodes;
    const codes = episodes.map(ep => `S${String(ep.season).padStart(2, "0")}E${String(ep.episode).padStart(2, "0")}`);
    const titles = episodes.map(ep => ep.title).filter(Boolean);
    const label = [codes.join(" + "), titles.join(" / ")].filter(Boolean).join(" · ");
    for (const season of new Set(episodes.map(ep => ep.season))) {
      if (!seasons.has(season)) seasons.set(season, []);
      seasons.get(season).push({file, label, number: episodes.find(ep => ep.season === season).episode});
    }
  }
  for (const choices of seasons.values()) choices.sort((a, b) => a.number - b.number);
  return seasons;
}

function renderEpisodeFilePicker(dialog, choices, selected) {
  const seasons = [...dialog.fileSeasons.keys()].sort((a, b) => a - b);
  return `<div class="episode-file-picker">
    <label class="field">Season<select data-change="file-season" data-focus="file-season">
      ${seasons.map(number => `<option value="${esc(number)}" ${number === dialog.fileSeason ? "selected" : ""}>${esc(seasonLabel(number))}</option>`).join("")}
    </select></label>
    <label class="field">Episode<select data-change="file-episode" data-focus="file-episode">
      ${choices.map(choice => `<option value="${esc(choice.file.id)}" ${choice === selected ? "selected" : ""}>${esc(choice.label)}</option>`).join("")}
    </select></label>
  </div>`;
}

function renderDownloadedFiles(dialog, canManage) {
  const movie = dialog.service === "radarr";
  const manager = movie ? "Radarr" : "Sonarr";
  const files = dialog.files || [];
  const error = dialog.fileError ? `<div class="inline-error" role="alert">${esc(dialog.fileError)}</div>` : "";
  const refresh = dialog.fileError ? `<button class="button" data-action="${movie ? "movie" : "episode"}-files-retry" ${dialog.loadingFiles || dialog.deleting ? "disabled" : ""}>Refresh files</button>` : "";
  const replace = movie && canManage && (dialog.row.has_file || files.length)
    ? `<button class="button" data-action="open-replacement-imports" ${dialog.deleting ? "disabled" : ""}>${icon("download")} Import replacement</button>` : "";
  const choices = dialog.fileSeasons?.get(dialog.fileSeason) || [];
  const selected = choices.find(choice => choice.file.id === dialog.episodeFileId) || choices[0];
  const visible = movie ? files : selected ? [selected.file] : [];
  let summary = "";
  let content = "";
  if (dialog.loadingFiles) content = `<p role="status">Loading ${movie ? "movie" : "episode"} files…</p>`;
  else if (!dialog.fileError && !visible.length) content = movie ? "<p>No downloaded file in Radarr.</p>" : "<p>No downloaded episodes in Sonarr.</p>";
  else if (!movie && selected) {
    const total = files.every(file => Number.isFinite(file.size)) ? " · " + bytes(files.reduce((sum, file) => sum + file.size, 0)) : "";
    summary = `<span class="discover-label">${files.length} ${files.length === 1 ? "file" : "files"}${total}</span>`;
    content = renderEpisodeFilePicker(dialog, choices, selected);
  }
  if (!dialog.loadingFiles) content += visible.map(file => {
    const audio = file.audio?.map(audioLabel).filter(Boolean).join(" / ");
    const fields = [
      ["Quality", file.quality],
      ["Size", Number.isFinite(file.size) ? bytes(file.size) : ""],
      ["Video", [file.resolution, file.video_codec, file.dynamic_range].filter(Boolean).join(" · ")],
      ["Audio", audio],
      ["Languages", file.languages?.join(", ")],
      ["Added", age(file.date_added)],
    ].filter(([, value]) => value);
    const confirming = movie && dialog.confirmFile?.id === file.id;
    const filename = `<strong class="movie-file-name">${esc(file.name)}</strong>`;
    const showName = visible.length > 1 || !fields.length;
    return `<article class="movie-file" data-live-key="movie-file-${esc(file.id)}">
      ${showName ? filename : ""}
      ${fields.length ? `<dl class="movie-file-info">${fields.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>` : ""}
      <details class="file-more" data-live-key="file-more-${esc(file.id)}" data-preserve-open${confirming ? " open" : ""}>
        <summary aria-label="File details for ${esc(file.name)}">File details ${icon("chevronDown")}</summary>
        ${showName ? "" : filename}
        ${file.subtitles ? `<div class="movie-file-path"><span>Subtitles</span>${esc(file.subtitles)}</div>` : ""}
        ${file.path ? `<div class="movie-file-path"><span>${manager} path</span><code>${esc(file.path)}</code></div>` : ""}
        ${movie && canManage && !dialog.fileError ? confirming ? `
          <div class="file-confirm" role="group" aria-label="Confirm file deletion">
            <strong>Delete ${esc(file.name)}?</strong>
            <p>Radarr will remove this file and keep the movie in your library.</p>
            <div class="file-actions">
              <button class="button" data-action="cancel-file-delete" ${dialog.deleting ? "disabled" : ""}>Cancel</button>
              <button class="button danger" data-action="confirm-file-delete" ${dialog.deleting ? "disabled" : ""}>${dialog.deleting ? "Deleting…" : "Delete file"}</button>
            </div>
          </div>` : `<div class="file-actions"><button class="button danger-outline" data-action="select-file-delete" data-file-id="${esc(file.id)}" ${dialog.deleting ? "disabled" : ""}>${icon("trash")} Delete file</button></div>` : ""}
      </details>
    </article>`;
  }).join("");
  return `<section class="movie-files" data-live-key="movie-files">
    <div class="section-head"><h2>Downloaded files</h2>${replace}${summary}</div>
    ${error}${refresh}${content}
  </section>`;
}

function seasonLabel(number) {
  return number === 0 ? "Specials" : `Season ${number}`;
}

export function sonarrSeasonNumbers(episodes) {
  return [...new Set(episodes.map(episode => episode.season))].sort((a, b) => a - b);
}

export function renderSonarrPicker(dialog) {
  const back = `<button class="back-button" data-action="back-library">← ${esc(dialog.row.title)}</button>`;
  if (dialog.loading) return back + empty("Loading seasons and episodes…", "", "refresh");
  if (dialog.error) return `${back}<div class="inline-error" role="alert">${esc(dialog.error)}</div>`;
  const rows = dialog.rows || [];
  if (!rows.length) return back + empty("No episodes found", "", "tv");

  const seasons = sonarrSeasonNumbers(rows);
  const selected = dialog.seasonNumber;
  const episodes = rows.filter(episode => episode.season === selected);
  const downloaded = episodes.filter(episode => episode.has_file).length;
  return `${back}<div class="season-picker-actions">
    <label class="field">Season<select data-change="sonarr-season">
      ${seasons.map(number => `<option value="${esc(number)}" ${number === selected ? "selected" : ""}>${esc(seasonLabel(number))}</option>`).join("")}
    </select></label>
    <button class="button primary" data-action="season-releases">${icon("search")} ${selected === 0 ? "Search specials" : "Search full season"}</button>
  </div>
  <p class="discover-label" role="status">${downloaded} of ${episodes.length} downloaded</p>
  <div class="section-head"><h2>Single episodes</h2></div>
  ${episodes.map(episode => `<div class="episode-row" data-live-key="episode-${esc(episode.id)}">
    <div class="episode-copy">
      <strong>S${esc(String(episode.season).padStart(2, "0"))}E${esc(String(episode.episode).padStart(2, "0"))} · ${esc(episode.title)}</strong>
      <small>${episode.has_file ? "Downloaded" : episode.monitored ? "Monitored" : "Unmonitored"}</small>
    </div>
    <button class="button" data-action="episode-releases" data-episode-id="${esc(episode.id)}">Search episode</button>
  </div>`).join("")}`;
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

export function visibleReleases(rows, indexers, sort, releaseType = "all") {
  const filtered = rows.map((row, index) => ({row, index}))
    .filter(({row}) => releaseType === "all" || Boolean(row.full_season) === (releaseType === "season_packs"))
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

function sonarrLibraryReview(row) {
  const {season, episode, existing, missing, file_count, qualities} = row.replace_library;
  const scope = episode == null ? seasonLabel(season) :
    `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`;
  const coverage = `Replace ${existing} episode${existing === 1 ? "" : "s"}` +
    (missing ? ` and add ${missing} missing episode${missing === 1 ? "" : "s"}` : "");
  const current = [qualities.join(", "), `${file_count} file${file_count === 1 ? "" : "s"}`].filter(Boolean).join(" · ");
  return `<strong>Replace ${esc(scope)}?</strong>
    ${episode == null ? `<p>${esc(coverage)}.</p>` : ""}
    <div class="replacement-qualities">
      <div><small>In your library</small><strong>${esc(current)}</strong></div>
      <div><small>New release</small><strong>${esc([row.quality, bytes(row.size)].filter(Boolean).join(" · "))}</strong></div>
    </div>
    <p>You can keep watching while the release downloads. Sonarr replaces files on import. If it holds the download, check Activity.</p>`;
}

function renderReleaseReplacement(row, review, pending) {
  const file = row.replace_file;
  const queued = row.replace_options?.find(item => item.id === review.queueId);
  const count = queued?.episode_count;
  const warning = count ? `Sonarr will remove the old download and its partial files only after confirming the new release for ${count === 1 ? "this episode" : count === 2 ? "both episodes" : `all ${count} episodes`}.` :
    queued?.completed ? "Radarr will remove this completed download and its files after confirming the new release." :
    "Radarr will remove the old download and its partial files only after confirming the new release. Progress won’t transfer.";
  const options = (row.replace_options || []).map(item => ({id: String(item.id), name: item.title}));
  if (file) options.push({id: `file-${file.id}`, name: file.name});
  const key = review.fileId != null ? `file-${review.fileId}` : String(review.queueId);
  const selected = options.find(item => item.id === key);
  const details = review.library ? sonarrLibraryReview(row) : `<strong>${review.fileId != null ? "Replace library file" : "Replace queued download"}</strong>
    ${options.length > 1 ? `<label class="field">${file ? "Item to replace" : "Download to replace"}<select data-change="replace-queue-item" ${pending ? "disabled" : ""}>
      ${options.map(item => `<option value="${esc(item.id)}" ${item.id === key ? "selected" : ""}>${esc(item.name)}</option>`).join("")}
    </select></label>` : `<p>${esc(selected?.name)}</p>`}
    <p>${review.fileId != null ? "Your current file stays available during the download. If Radarr holds the finished download for review, use Import replacement in the movie details." : esc(warning)}</p>`;
  return `<div class="file-confirm release-replace" role="group" aria-label="Confirm replacement">
    ${details}
    ${review.error ? `<p class="inline-error" role="alert">${esc(review.error)}</p>` : ""}
    <div class="file-actions">
      <button type="button" class="button" data-action="cancel-release-replace" ${pending ? "disabled" : ""}>Cancel</button>
      <button type="button" class="button danger" data-action="confirm-release-replace" ${pending || (!review.library && !selected) ? "disabled" : ""}>${pending ? "Replacing…" : "Grab &amp; replace"}</button>
    </div>
  </div>`;
}

function renderImportReasons(reasons) {
  return reasons.length ? `<ul class="import-reasons">${reasons.map(reason => `<li>${esc(reason)}</li>`).join("")}</ul>` : "";
}

export function renderReplacementImports(dialog) {
  const tv = dialog.service === "sonarr";
  const back = dialog.queueId
    ? `<button type="button" class="back-button" data-action="close-dialog">← Activity</button>
       <div class="section-head"><h2>${esc(dialog.row.title)}</h2></div>`
    : `<button type="button" class="back-button" data-action="back-library">← ${esc(dialog.row.title)}</button>`;
  if (dialog.loading) return back + empty("Checking completed downloads…", "", "refresh");
  if (dialog.submitted) return `${back}<p class="discover-label" role="status">${esc(dialog.submitted)}</p>`;
  const error = dialog.error ? `<p class="inline-error" role="alert">${esc(dialog.error)}</p>` : "";
  const rows = dialog.choices || [];
  const candidateReasons = new Set(rows.flatMap(row => row.rejections || []));
  const messages = (dialog.messages || []).filter(reason => !candidateReasons.has(reason));
  const content = rows.map((row, index) => {
    const currentQuality = row.current_quality ? ` (${esc(row.current_quality)})` : "";
    const title = row.current ? `Replace ${esc(row.current)}${currentQuality}?` : "Import this movie?";
    const detail = tv ? "Sonarr will import the files listed above and replace the existing episodes. This can lower the quality." :
      row.current ? "Radarr will replace the library file with this download." :
      "Radarr will copy this download into your movie library.";
    return `<article class="movie-file release-replace">
      <strong class="movie-file-name">${esc(row.name)}</strong>
      <div class="release-details">${[row.quality, bytes(row.size), row.languages?.join(" · "), row.release].filter(Boolean).map(value => `<span>${esc(value)}</span>`).join("")}</div>
      ${tv ? `<ul class="episode-import-files">${row.files.map(file => `<li>
        <strong>${esc(file.episodes)} · ${esc(file.quality)} · ${esc(bytes(file.size))}</strong>
        <small>${esc(file.name)}</small></li>`).join("")}</ul>` : ""}
      ${renderImportReasons(row.rejections || [])}
      ${dialog.selection === index ? `<div class="file-confirm" role="group" aria-label="Confirm ${tv ? "episode" : "movie"} import">
        <strong>${title}</strong>
        <p>${detail}</p>
        <div class="file-actions"><button type="button" class="button" data-action="cancel-import-replacement" ${dialog.importing ? "disabled" : ""}>Cancel</button>
        <button type="button" class="button ${row.current ? "danger" : "primary"}" data-action="confirm-import-replacement" ${dialog.importing ? "disabled" : ""}>
          ${dialog.importing ? "Sending…" : row.current ? "Import and replace" : "Import movie"}</button></div>
      </div>` : `<div class="file-actions"><button type="button" class="button" data-action="review-import-replacement" data-index="${index}" ${dialog.importing ? "disabled" : ""}>${row.current ? "Review replacement" : "Review import"}</button></div>`}
    </article>`;
  }).join("");
  const emptyState = tv ? empty("Review this download in Sonarr", "Akurr can only replace matching files held for a quality downgrade.", "download") : dialog.queueId
    ? empty("No matching movie file can be imported here", "Open the completed download in Radarr to review its files.", "download")
    : empty("No completed downloads ready", "Check again after Radarr finishes the download.", "download");
  return `${back}${error}${renderImportReasons(messages)}${content || (error ? "" : emptyState)}
    <div class="file-actions"><button type="button" class="button" data-action="reload-replacement-imports" ${dialog.importing ? "disabled" : ""}>Check again</button></div>`;
}

export function hasReleaseWarning(row) {
  return Boolean(row.rejected || row.rejections?.length);
}

function renderReleaseWarning(row, service) {
  const reasons = row.rejections?.length ? row.rejections : [];
  if (!row.unavailable && !hasReleaseWarning(row)) return "";
  const label = row.unavailable ? "Download unavailable" : `${service} warning`;
  return `<div class="release-warning${row.unavailable ? " unavailable" : ""}" role="note" aria-label="${label}">
    ${icon("alert")}<div>
      ${row.unavailable ? `<strong>${label}</strong> · ${esc(row.unavailable)}` : ""}
      ${reasons.length ? `<ul class="rejections">${reasons.map(reason => `<li>${esc(reason)}</li>`).join("")}</ul>` :
        row.unavailable ? "" : `${service} flagged this release without giving a reason.`}
    </div>
  </div>`;
}

function renderGrabReview(dialog, index, service, scope) {
  const target = [dialog.row?.title, scope].filter(Boolean).join(" · ");
  return `<div class="file-confirm grab-review" role="group" aria-label="Confirm download">
    <strong>${esc(target || "Check the selected release")}</strong>
    <p>Check that the release matches. You may need to import it manually in ${service}.${dialog.queueId ? " The original download will stay in the queue." : ""}</p>
    <div class="file-actions">
      <button type="button" class="button" data-action="cancel-release-grab" data-index="${index}">Cancel</button>
      <button type="button" class="button warning-action" data-action="confirm-release-grab" data-index="${index}">${icon("download")} Download anyway</button>
    </div>
  </div>`;
}

export function renderReleases(dialog, canDownload, pending, sent) {
  const rows = dialog.rows || [];
  const queued = dialog.queueId != null;
  if (!rows.length && queued && dialog.service === "radarr") {
    return empty("No other movie releases found", "Your original download is unchanged.", "search");
  }
  if (!rows.length) return empty("No releases found", "Check the manager's indexers and try again.", "search");
  const sort = dialog.releaseSort || "seeders_desc";
  const releaseType = dialog.releaseType || "all";
  const tvQueue = dialog.service === "sonarr" && queued;
  const scopeRows = tvQueue ? rows.filter(row => Boolean(row.full_season) === (releaseType === "season_packs")) : rows;
  const qualities = [...new Set(scopeRows.map(row => row.quality).filter(Boolean))].sort();
  const indexers = releaseIndexers(scopeRows);
  const selected = dialog.releaseIndexers;
  const results = visibleReleases(rows, selected, sort, releaseType)
    .filter(({row}) => !dialog.releaseQuality || row.quality === dialog.releaseQuality);
  const sortOptions = [["seeders_desc", "Seeders, high to low"], ["seeders_asc", "Seeders, low to high"], ["manager", "Manager order"]];
  const typeOptions = [["all", "All releases"], ["season_packs", "Full-season packs"], ["episodes", "Episode releases"]];
  const service = dialog.service === "radarr" ? "Radarr" : "Sonarr";
  let scope = "";
  if (dialog.episode) scope = `S${String(dialog.episode.season).padStart(2, "0")}E${String(dialog.episode.episode).padStart(2, "0")}`;
  else if (dialog.seasonNumber != null) scope = seasonLabel(dialog.seasonNumber);
  else if (tvQueue) scope = dialog.row.episode;
  if (tvQueue && !scopeRows.length) return releaseType === "season_packs"
    ? empty("No season packs found", "Choose This episode to search for a separate download.", "search")
    : empty("No episode releases found", "Choose Season packs to search the whole season.", "search");
  const noPacks = releaseType === "season_packs" && !rows.some(row => row.full_season);
  const resultCount = results.length === scopeRows.length
    ? `${results.length} ${results.length === 1 ? "release" : "releases"}`
    : `${results.length} of ${scopeRows.length} releases`;
  const finished = (queued || dialog.service === "sonarr") && dialog.replacementNotice;
  return `<div class="release-filters">
    <label class="field">Sort releases<select data-change="release-sort">
      ${sortOptions.map(([id, label]) => `<option value="${id}" ${sort === id ? "selected" : ""}>${label}</option>`).join("")}
    </select></label>
    ${queued ? `<label class="field">Quality<select data-change="release-quality">
      <option value="">All qualities</option>
      ${qualities.map(name => `<option value="${esc(name)}" ${dialog.releaseQuality === name ? "selected" : ""}>${esc(name)}</option>`).join("")}
    </select></label>` : dialog.service === "sonarr" ? `<label class="field">Release type<select data-change="release-type">
      ${typeOptions.map(([id, label]) => `<option value="${id}" ${releaseType === id ? "selected" : ""}>${label}</option>`).join("")}
    </select></label>` : ""}
    <div class="release-indexers">
      <span class="discover-label">Indexers</span>
      <div class="release-indexer-list" role="group" aria-label="Indexers to show">
        <button type="button" class="button" data-action="all-release-indexers" aria-pressed="${!selected}">All</button>
        ${indexers.map(name => `<button type="button" class="button" data-action="release-indexer" data-indexer="${esc(name)}"
          aria-pressed="${Boolean(selected?.has(name))}">${esc(name)}</button>`).join("")}
      </div>
    </div>
  </div>
  <p class="discover-label" role="status">${scope ? `${esc(scope)} · ` : ""}${resultCount} · Download through ${service}</p>
  ${results.map(({row, index}) => {
    const grabbing = pending.has(row.token);
    const grabbed = sent.has(row.token);
    const tvLibrary = dialog.service === "sonarr" && !tvQueue && row.replace_library;
    const warned = hasReleaseWarning(row);
    const actionable = canDownload && row.token && !row.unavailable && !row.grabError && !finished;
    const canReplace = actionable && !grabbed && (queued
      ? row.replace_options?.some(option => option.id === dialog.queueId)
      : tvLibrary || row.replace_options?.length || row.replace_file);
    const review = canReplace && dialog.replacement?.index === index ? dialog.replacement : null;
    const canGrab = actionable && !tvLibrary && !(queued && review);
    const confirmGrab = canGrab && warned && !grabbing && !grabbed && dialog.grabReview === row.token;
    const notice = dialog.replacementNotice?.index === index ? dialog.replacementNotice : null;
    return `<div class="release-search-row" data-live-key="release-${index}">
    <strong class="release-title">${esc(row.title)}</strong>
    <div class="release-details"><span>${esc(indexerName(row))}</span><span>${esc(row.quality)}</span><span>${esc(bytes(row.size))}</span><span class="seeders${seederCount(row) === 0 ? " no-seeders" : ""}">↑ ${seederCount(row) ?? "—"} seeders</span>${row.full_season ? '<span class="tag warn">Full season</span>' : ""}</div>
    ${renderReleaseWarning(row, service)}
    ${row.grabError ? `<p class="inline-error" role="alert">${esc(row.grabError)}</p>` : ""}
    ${confirmGrab ? renderGrabReview(dialog, index, service, scope) : `<div class="release-search-bottom">
      ${warned || row.unavailable || row.grabError ? "" : '<span class="tag good">Accepted by profile</span>'}
      <div class="release-grab-actions">
        ${canReplace && !review ? `<button type="button" class="button${queued || tvLibrary ? " primary" : ""}" data-action="review-release-replace" data-index="${index}" ${grabbing || dialog.replacing ? "disabled" : ""}>${queued ? "Replace…" : "Grab &amp; replace"}</button>` : ""}
        ${canGrab ? `<button type="button" class="button ${warned || queued ? "" : "primary"}" data-action="grab-release" data-index="${index}" ${grabbing || grabbed || review || dialog.replacing ? "disabled" : ""}>${grabbing ? "Sending…" : grabbed ? "Sent" : queued ? "Download separately" : icon("download") + " Download"}</button>` : ""}
      </div>
    </div>`}
    ${review ? renderReleaseReplacement(row, review, grabbing) : ""}
    ${notice ? `<p class="${notice.warning ? "inline-error" : "discover-label"}" role="status">${esc(notice.message)}</p>` : ""}
  </div>`;
  }).join("") || (noPacks
    ? empty("No full-season packs found", "Choose All releases to see the other results from Sonarr.", "search")
    : empty("No matching releases", queued ? "Try another quality or indexer." : "Change the release type or indexer filters.", "search"))}`;
}
