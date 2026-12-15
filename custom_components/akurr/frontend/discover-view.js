import {renderRequestProgress} from "./request-progress.js?v=0.2.0-beta.1";
import {age, empty, esc, eta, icon, JELLYFIN_POSTER_PATH, poster, safeUrl} from "./helpers.js?v=0.2.0-beta.1";
import {ratingProviderIcon, ratingProviderLinks} from "./rating-providers.js?v=0.2.0-beta.1";

export const DISCOVER_TYPES = {all: "All", movie: "Movies", tv: "TV shows"};
export const EXPLORE_PAGE_SETTINGS = {
  explore_page_size: {label: "Titles per page", initial: 12, max: 48},
  explore_max_pages: {label: "Maximum pages", initial: 5, max: 10},
};

export function explorePageSetting(config, key) {
  const {initial, max} = EXPLORE_PAGE_SETTINGS[key];
  const raw = config?.[key];
  const value = typeof raw === "string" && raw.trim() ? Number(raw) : raw;
  return Number.isInteger(value) ? Math.max(1, Math.min(value, max)) : initial;
}

export function explorePagination(config) {
  return {
    pageSize: explorePageSetting(config, "explore_page_size"),
    maxPages: explorePageSetting(config, "explore_max_pages"),
  };
}

export function exploreMediaTypes(type) {
  return type === "all" ? ["movie", "tv"] : [type];
}

const EXPLORE_STATUSES = [
  ["", "Any status"], ["available", "Available"], ["in-progress", "In progress"],
  ["requested", "Requested"], ["partial", "Partly available"], ["not-requested", "Not requested"],
];
const EXPLORE_SORTS = [["", "Popular"], ["rating", "Highest rated"], ["year", "Newest year"], ["title", "Title A–Z"]];

export function renderDiscoverTypeTabs(action, selected) {
  return `<div class="tabs" role="group" aria-label="Media type">${Object.entries(DISCOVER_TYPES).map(([type, label]) =>
    `<button type="button" class="tab ${type === selected ? "active" : ""}" data-action="${action}"
      data-kind="${type}" aria-pressed="${type === selected}">${label}</button>`).join("")}</div>`;
}

const REQUEST_STATUSES = {1: "Pending", 2: "Requested", 3: "Declined", 4: "Failed", 5: "Completed"};

function requestSelect(key, label, options, value) {
  return `<select data-change="requests-filter" data-filter="${key}" aria-label="${label}">
    ${Object.entries(options).map(([id, name]) =>
      `<option value="${id}" ${value === id ? "selected" : ""}>${name}</option>`).join("")}
  </select>`;
}

function requestSummary(row) {
  const tv = row.media_type === "tv";
  const numbers = row.seasons || [];
  const seasons = numbers.length ? `${numbers.length === 1 ? "Season" : "Seasons"} ${numbers.join(", ")}` : "";
  const meta = [row.year, tv ? "TV series" : "Movie", row.is_4k && "4K"].filter(Boolean).join(" · ");
  const stage = row.progress?.stage;
  const badge = {ready: "Ready", downloading: "In progress", importing: "Importing", waiting: "Waiting",
    approved: "Approved", unavailable: "Unavailable", failed: "Failed", offline: "Check Jellyfin",
    multiple: "Select a copy", reported: "Available"}[stage] || REQUEST_STATUSES[row.request_status] || "Unknown";
  const tone = stage === "ready" || (!stage && row.request_status === 5) ? "good" :
    [1, 3, 4].includes(row.request_status) || ["offline", "failed", "unavailable"].includes(stage) ? "warn" : "";
  return `${poster(row)}<span class="request-copy">
    <span class="request-meta">${esc(meta)} <span class="tag ${tone}">${esc(badge)}</span></span>
    <strong>${esc(row.title)}</strong>
    ${seasons ? `<span class="request-numbers">${esc(seasons)}</span>` : ""}
  </span>`;
}

function requestCard(row, index, personal) {
  const tv = row.media_type === "tv";
  const backdrop = safeUrl(row.backdrop);
  const available = (row.is_4k ? row.media_status_4k : row.media_status) === 5;
  const action = available || [3, 4].includes(row.request_status) ? "Select seasons" : "Request more";
  const trailer = renderTitleTrailer(row);
  const actions = tv || trailer ? `<div class="request-actions">
      ${tv ? `<button type="button" class="button request-more" data-action="request-more" data-index="${index}"
        aria-label="${action} for ${esc(row.title)}">${action} ${icon("arrow")}</button>` : ""}
      ${trailer}
    </div>` : "";
  if (personal) return renderRequestProgress(row, index, personal, requestSummary(row), actions);
  const requested = age(row.requested_at);
  const updated = age(row.updated_at);
  return `<article class="request-card" data-live-key="seerr-request-${esc(row.request_id)}">
    ${backdrop ? `<img class="request-backdrop" alt="" src="${esc(backdrop)}" loading="lazy" referrerpolicy="no-referrer">` : ""}
    <button type="button" class="request-summary" data-action="request-details" data-index="${index}"
      aria-label="View details for ${esc(row.title)}">${requestSummary(row)}</button>
    <div class="request-info">
      ${requested ? `<span>Requested <time datetime="${esc(row.requested_at)}">${esc(requested)}</time></span>` : ""}
      ${updated && updated !== requested ? `<span>Updated <time datetime="${esc(row.updated_at)}">${esc(updated)}</time></span>` : ""}
      ${row.profile ? `<span>Profile <b>${esc(row.profile)}</b></span>` : ""}
    </div>
    ${actions}
  </article>`;
}

export function renderSeerrBrowse(history, options = {}) {
  const personal = history?.personal;
  const tabs = `<div class="toolbar seerr-tabs personal-tabs">
    <div class="tabs" role="group" aria-label="Seerr views">
      <button type="button" class="tab ${history ? "" : "active"}" data-action="seerr-discover" aria-pressed="${!history}">Discover</button>
      <button type="button" class="tab ${personal ? "active" : ""}" data-action="${options.admin ? "my-requests" : "seerr-requests"}" aria-pressed="${Boolean(personal)}">My requests</button>
      ${options.admin ? `<button type="button" class="tab ${history && !personal ? "active" : ""}" data-action="seerr-requests" aria-pressed="${Boolean(history && !personal)}">All requests</button>` : ""}
    </div>
  </div>`;
  if (!history) return tabs;
  const {type, status, sort, rows, page, pages, loading, error} = history;
  const filtered = type !== "all" || status !== "all";
  const content = loading && !rows.length ? empty("Loading requests…", "", "refresh") :
    rows.length ? (personal ? `<div class="my-request-list">${rows.map((row, i) =>
      requestCard(row, i, {...options, stale: Boolean(error), busy: options.busy || loading})).join("")}</div>` :
      rows.map((row, i) => requestCard(row, i)).join("")) : error || history.unavailable ? "" :
      filtered ? empty("No matching requests", "Try another type or status.", "search") :
        empty("No requests yet", personal ? "New requests you send from Akurr appear here. Older shared requests stay with the administrator." :
        "Your Seerr requests will appear here.", "tv");
  return tabs + `<section class="request-history${personal ? " my-requests" : ""}" aria-label="${personal ? "My requests" : "Seerr requests"}" aria-busy="${loading}" tabindex="-1">
    <div class="request-filters">
      ${requestSelect("type", "Media type", {...DISCOVER_TYPES, all: "All types"}, type)}
      ${personal ? "" : requestSelect("status", "Request status", {all: "All statuses", pending: "Pending", approved: "Requested", completed: "Completed", failed: "Failed"}, status)}
      ${requestSelect("sort", "Sort requests", {newest: "Newest", oldest: "Oldest", ...(!personal ? {modified: "Updated"} : {})}, sort)}
    </div>
    ${history.unavailable ? '<div class="journey-note" role="status">Some requests could not be verified in Seerr. They may have been removed.</div>' : ""}
    ${error ? `<div class="inline-error" role="alert">${esc(error)} <button type="button" class="button" data-action="requests-refresh">Retry</button></div>` : ""}
    ${content}
    ${pages > 1 ? `<nav class="pagination" aria-label="Request pages">
      <button type="button" class="button" data-action="requests-page" data-page="${page - 1}" ${loading || page <= 1 ? "disabled" : ""}>Previous</button>
      <span>${page} / ${pages}</span>
      <button type="button" class="button" data-action="requests-page" data-page="${page + 1}" ${loading || page >= pages ? "disabled" : ""}>Next</button>
    </nav>` : ""}
  </section>`;
}

function exploreEntries(catalogues, type) {
  const movies = type === "tv" ? [] : catalogues.movie?.rows || [];
  const shows = type === "movie" ? [] : catalogues.tv?.rows || [];
  const entries = [];
  for (let index = 0; index < Math.max(movies.length, shows.length); index++) {
    if (movies[index]) entries.push({row: movies[index], source: "explore-movie", index});
    if (shows[index]) entries.push({row: shows[index], source: "explore-tv", index});
  }
  return entries;
}

function exploreSelect(key, label, options, selected) {
  return `<label class="field">${label}<select data-change="explore-filter" data-filter="${key}">${options.map(([value, name]) =>
    `<option value="${esc(value)}" ${value === selected ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>`;
}

export function renderExplore({type, filters, filtersOpen, catalogues, page: requestedPage}, {pageSize, maxPages, tile, availability}) {
  const entries = exploreEntries(catalogues, type);
  const rows = entries.filter(({row}) =>
    (!filters.year || String(row.year) === filters.year) && (!filters.status || availability(row) === filters.status));
  switch (filters.sort) {
    case "rating": rows.sort((a, b) => (Number(b.row.rating) || 0) - (Number(a.row.rating) || 0)); break;
    case "year": rows.sort((a, b) => (Number(b.row.year) || 0) - (Number(a.row.year) || 0)); break;
    case "title": rows.sort((a, b) => a.row.title.localeCompare(b.row.title, undefined, {sensitivity: "base"})); break;
  }

  const count = Object.keys(filters).length;
  const years = new Set(entries.map(({row}) => String(row.year)).filter(year => /^[0-9]{4}$/.test(year)));
  if (filters.year) years.add(filters.year);
  const yearOptions = [["", "Any year"], ...[...years].sort((a, b) => b - a).map(year => [year, year])];
  const panel = filtersOpen ? `<section id="explore-filters" class="library-filters explore-filters" aria-label="Explore filters">
    ${exploreSelect("status", "Status", EXPLORE_STATUSES, filters.status)}
    ${exploreSelect("year", "Year", yearOptions, filters.year)}
    ${exploreSelect("sort", "Sort by", EXPLORE_SORTS, filters.sort)}
    <button class="text-button" type="button" data-action="reset-explore-filters" ${count ? "" : "disabled"}>Reset filters</button>
  </section>` : "";
  const toolbar = `<div class="toolbar explore-toolbar" data-live-key="explore-toolbar">
    ${renderDiscoverTypeTabs("explore-type", type)}
    <button type="button" class="button library-filter-button" data-action="toggle-explore-filters" aria-expanded="${filtersOpen}"${filtersOpen ? ' aria-controls="explore-filters"' : ""}>Filters${count ? `<span class="count-badge">${count}</span>` : ""}</button>
  </div>${panel}`;
  const selectedCatalogues = exploreMediaTypes(type).map(kind => catalogues[kind]);
  if (selectedCatalogues.some(catalogue => !catalogue || catalogue.loading)) {
    return toolbar + empty("Loading popular titles…", "", "refresh");
  }
  const errors = [...new Set(selectedCatalogues.map(catalogue => catalogue.error).filter(Boolean))];
  const retry = errors.length ? `<div class="inline-error" role="alert">${esc(errors.join(" · "))}</div>
    <button class="button" type="button" data-action="retry-explore">Retry Explore</button>` : "";
  if (!rows.length) return toolbar + (retry || empty("No matching titles", "Try changing the media type or filters, or search for a title.", "search"));

  const total = Math.min(rows.length, pageSize * maxPages);
  const pages = Math.ceil(total / pageSize);
  const page = Math.min(requestedPage, pages);
  const start = (page - 1) * pageSize;
  const end = Math.min(start + pageSize, total);
  const pager = pages > 1 ? `<nav class="pagination explore-pagination" aria-label="Explore pages">
    <button type="button" class="button" data-action="explore-page" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Previous</button>
    <span>Page ${page} of ${pages}</span>
    <button type="button" class="button" data-action="explore-page" data-page="${page + 1}" ${page >= pages ? "disabled" : ""}>Next</button>
  </nav>` : "";
  return `${toolbar}${retry}
    <p id="explore-results" class="discover-label explore-count" role="status" tabindex="-1">${start + 1}–${end} of ${total} popular ${total === 1 ? "title" : "titles"}</p>
    <div class="library-grid">${rows.slice(start, end).map(({row, source, index}) => tile(row, source, index, type === "all")).join("")}</div>
    ${pager}`;
}

export function renderTitleRatings(dialog, showUnavailable = true) {
  const {row, details = {}} = dialog;
  const ratings = {...dialog.radarrRatings, ...dialog.ratings};
  const tmdb = Number(details.tmdb_score || row.rating || ratings.tmdbScore);
  const hasTomatoesSplit = Number.isFinite(ratings.criticsScore) || Number.isFinite(ratings.audienceScore);
  const hasTomatoes = hasTomatoesSplit || Number.isFinite(ratings.rottenTomatoesScore);
  const scores = [
    ["tmdb", "TMDB", 0 < tmdb && tmdb <= 10 && `${tmdb.toFixed(1)}/10`],
    ["imdb", "IMDb", Number.isFinite(ratings.imdbScore) && `${ratings.imdbScore.toFixed(1)}/10`],
    ["rotten-tomatoes", "Rotten Tomatoes critics", Number.isFinite(ratings.criticsScore) && `${Math.round(ratings.criticsScore)}%`],
    ["rotten-tomatoes", "Rotten Tomatoes audience", Number.isFinite(ratings.audienceScore) && `${Math.round(ratings.audienceScore)}%`],
    ["rotten-tomatoes", "Rotten Tomatoes", !hasTomatoesSplit && hasTomatoes && `${Math.round(ratings.rottenTomatoesScore)}%`],
    ["metacritic", "Metacritic", Number.isFinite(ratings.metacriticScore) && `${Math.round(ratings.metacriticScore)}/100`],
    ["trakt", "Trakt", Number.isFinite(ratings.traktScore) && `${ratings.traktScore.toFixed(1)}/10`],
  ].filter(([, , value]) => value);
  const links = ratingProviderLinks(row, details, ratings);
  const status = dialog.ratingsLoading ? "Checking ratings…" :
    showUnavailable && !hasTomatoes && !Number.isFinite(ratings.imdbScore) ? "IMDb and Rotten Tomatoes scores unavailable for this title." : "";
  if (!scores.length && !status) return "";
  return `<div data-live-key="discover-rating-panel">
    ${scores.length ? `<ul class="discover-ratings" aria-label="Ratings">${scores.map(([provider, name, value]) =>
      `<li><a class="discover-rating-link" href="${esc(links[provider])}" target="_blank" rel="noopener noreferrer"
        aria-label="${esc(`${name} ${value}, opens in a new tab`)}">
        <span class="discover-rating-provider">${ratingProviderIcon(provider)}<span>${name}</span></span>
        <span class="discover-rating-score"><strong>${esc(value)}</strong><span aria-hidden="true">↗</span></span>
      </a></li>`).join("")}</ul>` : ""}
    ${status ? `<p class="discover-rating-status" role="status">${status}</p>` : ""}
  </div>`;
}

export function renderTitleFacts(info, className = "discover-facts") {
  const fields = info.filter(([, value]) => value);
  return fields.length ? `<dl class="movie-file-info ${className}">${fields.map(([name, value]) =>
    `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>` : "";
}

export function renderTitleCast(cast = []) {
  if (!cast.length) return "";
  return `<section class="discover-cast" aria-label="Cast"><h4>Cast</h4>
    <ul>${cast.map(({name, character, portrait}) => {
      const image = JELLYFIN_POSTER_PATH.test(portrait || "") ? portrait : safeUrl(portrait);
      return `<li>${image ? `<img src="${esc(image)}" alt="" width="44" height="60" loading="lazy" referrerpolicy="no-referrer">` : ""}
        <div><strong>${esc(name)}</strong>${character ? `<span>${esc(character)}</span>` : ""}</div></li>`;
    }).join("")}</ul></section>`;
}

export function renderTitleTrailer(row, key = row.youtube_trailer_id) {
  const direct = typeof key === "string" && /^[A-Za-z0-9_-]{11}$/.test(key);
  const title = typeof row.title === "string" ? row.title.trim() : "";
  if (!direct && (!title || title === "Unknown title" || /^(Movie|TV series) #\d+$/.test(title))) return "";
  const label = direct ? "Watch trailer" : "Find trailer";
  const query = [title, row.year, row.media_type === "tv" ? "TV series" : "movie", "official trailer"].filter(Boolean).join(" ");
  const url = direct ? `https://www.youtube.com/watch?v=${key}`
    : `https://www.youtube.com/results?${new URLSearchParams({search_query: query})}`;
  return `<a class="button discover-trailer" href="${esc(url)}" target="_blank" rel="noopener noreferrer"
    aria-label="${label} for ${esc(title)} on YouTube, opens in a new tab" title="${label} on YouTube">
    ${icon(direct ? "play" : "search")} ${label} <span aria-hidden="true">↗</span>
  </a>`;
}

export function seerrRequestState(dialog, status) {
  const tv = dialog.row.media_type === "tv";
  const seasons = dialog.options?.seasons || [];
  const selected = seasons.filter(number => dialog.seasons?.has(number));
  const more = tv && (dialog.seasonPicker || dialog.requestedSeasons?.get(dialog.is4k)?.size > 0 ||
    dialog.options?.has_requested_seasons || status.availability !== "not-requested");
  // The series badge describes the whole show. Only the season choices decide
  // which additional seasons can be submitted for this version.
  const disabled = dialog.loading || dialog.sending || dialog.sent ||
    (tv ? !selected.length : status.blocked);
  return {tv, seasons, selected, more, disabled};
}

function renderSeasonChoices(dialog, {seasons}) {
  if (!seasons.length) return '<p class="discover-label">No unrequested seasons available.</p>';
  return `<fieldset class="request-seasons">
    <legend>Requestable seasons</legend>
    <div class="season-list">${seasons.map(number => `<label class="season-choice">
      <input type="checkbox" data-change="season" value="${number}" ${dialog.seasons.has(number) ? "checked" : ""} ${dialog.sending ? "disabled" : ""}>
      Season ${number}</label>`).join("")}</div>
  </fieldset>`;
}

export function renderSeerrRequest(dialog, status) {
  const state = seerrRequestState(dialog, status);
  const {tv, selected, more, seasons, disabled} = state;
  const options = dialog.options || {};
  const lock = dialog.sending ? "disabled" : "";
  const summary = selected.length === 1 ? `Season ${selected[0]} selected` :
    selected.length ? `${selected.length} seasons selected` : "Select a season";
  const action = dialog.sending ? "Sending…" : dialog.sent && !seasons.length ? "Request sent" :
    !tv && status.blocked ? esc(status.label) : tv && !seasons.length ? "No seasons left" :
    icon("check") + (more ? " Request more" : " Send request");
  const error = dialog.error ? `<div class="inline-error" role="alert">${esc(dialog.error)}</div>` : "";
  const controls = `<div class="form-grid">
    <label class="field">Quality profile<select data-change="profile" ${lock}>
      <option value="">Seerr default</option>
      ${(options.profiles || []).map(p => `<option value="${esc(p.id)}" ${String(dialog.profile) === String(p.id) ? "selected" : ""}>${esc(p.name)}</option>`).join("")}
    </select></label>
    <label class="field">Root folder<select data-change="folder" ${lock}>
      <option value="">Seerr default</option>
      ${(options.folders || []).map(f => `<option value="${esc(f)}" ${dialog.folder === f ? "selected" : ""}>${esc(f)}</option>`).join("")}
    </select></label>
  </div>`;
  return `${dialog.seasonPicker ? `<div class="request-summary">${requestSummary(dialog.row)}</div>${renderTitleTrailer(dialog.row)}` : ""}
  <div class="request-form seerr-request">
    <label class="toggle"><input type="checkbox" data-change="request-4k" ${dialog.is4k ? "checked" : ""} ${lock}>Request 4K version</label>
    ${dialog.loading ? empty("Loading request options…", "", "refresh") : !dialog.options ?
      `${error}<button class="button" data-action="retry-request-options">Retry</button>` :
      `${status.managerOnly ? '<p class="discover-label" role="status">Radarr already has this movie or download. Refresh its status before requesting it again. You can check 4K separately.</p>' : ""}
      ${options.warning ? `<p class="discover-label">${esc(options.warning)}</p>` : ""}
      ${controls}
      ${tv ? renderSeasonChoices(dialog, state) : ""}
      ${error}
      ${dialog.sent && dialog.tracked === false ? '<p class="discover-label" role="status">Seerr accepted your request, but Akurr could not save it to My requests.</p>' : ""}
      ${dialog.sent && dialog.tracked ? '<button class="button" data-action="track-request">Track in My requests</button>' : ""}
      <div class="form-footer">
        <small aria-live="polite">${tv && seasons.length ? summary : "Sent through your configured Seerr account."}</small>
        <button class="button primary" data-action="send-request" ${disabled ? "disabled" : ""}>${action}</button>
      </div>`}
  </div>`;
}

export function renderDiscoverDetails(dialog, {label, tone}) {
  const {row, details = {}} = dialog;
  const tv = row.media_type === "tv";
  const episodeMinutes = details.episode_minutes || [];
  const episodeRange = episodeMinutes.length > 1 ? `${episodeMinutes[0]}–${episodeMinutes.at(-1)}` : episodeMinutes[0];
  const runtime = tv
    ? episodeRange && `${episodeRange} min per episode`
    : details.runtime_minutes && eta(details.runtime_minutes * 60);
  const facts = [row.year, tv ? "TV series" : "Movie", runtime, details.certification].filter(Boolean);
  const seriesLength = [
    details.seasons && `${details.seasons} ${details.seasons === 1 ? "season" : "seasons"}`,
    details.episodes && `${details.episodes} ${details.episodes === 1 ? "episode" : "episodes"}`,
  ].filter(Boolean).join(" · ");
  const info = [
    ["Genres", details.genres?.join(", ")],
    [tv ? "Created by" : "Directed by", (tv ? details.creators : details.directors)?.join(", ")],
    ["Series length", seriesLength],
  ];
  return `<section class="discover-details" data-live-key="discover-details" aria-label="Title details">
    <div class="media-detail discover-title-summary">${poster(row)}<div class="detail-copy">
      <h3>${esc(row.title)}</h3>
      <div class="detail-meta">${facts.map(value => `<span>${esc(value)}</span>`).join("")}<span class="tag ${tone}">${esc(label)}</span></div>
      <p>${esc(details.overview || row.overview || "No overview available.")}</p>
      ${dialog.detailsLoading ? "" : renderTitleTrailer(row, details.youtube_trailer_id)}
    </div></div>
    ${dialog.detailsLoading ? '<p class="discover-label" role="status">Loading title details…</p>' :
      dialog.detailsError ? '<p class="discover-label" role="status">Extra title details are unavailable.</p>' : ""}
    ${renderTitleFacts(info)}
    ${renderTitleRatings(dialog)}
    ${renderTitleCast(details.cast)}
  </section>`;
}
