import {TRACKER_GROUPS,esc,safeUrl,bytes,age,isLithuanian,feedMediaTitle,icon,poster,empty} from "./helpers.js?v=0.1.58";

const FEED_CATEGORIES = {movies: "Movies", tv: "TV shows", animation: "Animacija"};

export function feedManager(category, animationManager) {
  return category === "movies" ? "radarr" : category === "tv" ? "sonarr" : animationManager;
}

function renderFeedFilters({category, ltOnly, trackerIds, filterOpen, canSwitch, direct, manager}) {
  const trackers = Object.entries(TRACKER_GROUPS[category]).map(([group, ids]) => `
    <div class="category-group"><strong>${group}</strong><div>
      ${Object.entries(ids).map(([id, label]) => `<label class="toggle">
        <input type="checkbox" data-change="tracker" value="${id}" ${trackerIds.has(id) ? "checked" : ""}>${label}
      </label>`).join("")}
    </div></div>`).join("");
  return `<div class="toolbar">
    <div class="tabs" role="group" aria-label="Release categories">
      ${Object.entries(FEED_CATEGORIES).map(([id, label]) => `<button class="tab ${category === id ? "active" : ""}"
        data-action="feed-category" data-category="${id}">${label}</button>`).join("")}
    </div>
    <label class="toggle"><input type="checkbox" data-change="lt" ${ltOnly ? "checked" : ""}>Lithuanian only</label>
  </div>
  <details class="category-filter" ${filterOpen ? "open" : ""}>
    <summary data-action="filter-toggle">Tracker categories${canSwitch ? " &amp; options" : ""} · ${trackerIds.size ? trackerIds.size + " selected" : "All"}</summary>
    ${canSwitch ? `<label class="field feed-setting">Release action<select data-change="feed-mode">
      <option value="seerr" ${direct ? "" : "selected"}>Open in Seerr</option>
      <option value="direct" ${direct ? "selected" : ""}>Grab exact release</option>
    </select></label>` : ""}
    <div class="category-options">${trackers}</div>
  </details>
  ${direct && category === "animation" ? `<label class="field feed-setting">Send animation releases to<select data-change="animation-manager">
    <option value="radarr" ${manager === "radarr" ? "selected" : ""}>Radarr · movies</option>
    <option value="sonarr" ${manager === "sonarr" ? "selected" : ""}>Sonarr · series</option>
  </select></label>` : ""}`;
}

function feedAction(row, index, {direct, canRequest, connected, manager, managerConnected, pending, sent}) {
  if (direct) {
    const key = `feed:${row.id}`;
    const label = manager === "radarr" ? "Radarr" : "Sonarr";
    return `<button type="button" class="button" data-action="feed-grab" data-index="${index}"
      ${pending.has(key) || sent.has(key) || !row.id || !managerConnected ? "disabled" : ""}>
      ${pending.has(key) ? "Sending…" : sent.has(key) ? "Sent to " + label : icon("download") + " Grab via " + label}
    </button>`;
  }
  return canRequest ? `<button type="button" class="button primary" data-action="feed-seerr" data-index="${index}" ${connected ? "" : "disabled"}>
    ${icon("search")} Open in Seerr</button>` : "";
}

export function renderFeed(rows, options) {
  const releases = rows.map((row, index) => {
    const link = safeUrl(row.details_url);
    const title = esc(feedMediaTitle(row.title, options.category !== "movies"));
    return `<div class="release-row feed-release">${poster(row)}<div class="release-content">
      ${link ? `<a class="release-title" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(row.title)}</a>` : `<strong class="release-title">${esc(row.title)}</strong>`}
      <div class="release-details"><span>${esc(age(row.published))}</span><span>${esc(bytes(row.size))}</span>
        <span class="seeders">↑ ${esc(row.seeders ?? "—")} seeders</span>${isLithuanian(row.title) ? '<span class="tag good">LT</span>' : ""}
      </div>
    </div><div class="release-action feed-actions">
      ${feedAction(row, index, options)}
      <button type="button" class="button" data-action="feed-copy-title" data-title="${title}" aria-label="Copy title for ${title}">${icon("copy")} Copy title</button>
    </div></div>`;
  }).join("");
  const note = options.direct ? "Only grab an exact release if the title is already monitored in Radarr or Sonarr."
    : options.canRequest && !options.connected ? "Seerr is offline. Requests will be available when it reconnects." : "";
  return `${renderFeedFilters(options)}
    <div class="discover-label feed-count">${rows.length} releases · Latest 50 per category · Updated every 15 minutes</div>
    ${note ? `<p class="discover-label" role="status">${note}</p>` : ""}
    <div class="panel">${releases || empty("No matching releases", "Try another category or language filter.", "spark")}</div>`;
}

function normalizedFeedTitle(title) {
  return title.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function matchFeedTitle(search) {
  const expected = normalizedFeedTitle(search.query);
  if (!expected || (!search.year && search.pages > 1)) return null;
  const matches = search.rows.filter(row => normalizedFeedTitle(row.title) === expected &&
    (!search.year || String(row.year) === search.year));
  return matches.length === 1 ? matches[0] : null;
}

export function renderFeedSearch(search, connected, statusFor) {
  const {loading, query, release, rows, page, pages, error} = search;
  const form = `<p class="discover-label feed-source">${esc(release)}</p>
    <form class="feed-search" data-feed-search>
      <input type="search" data-input="feed-query" data-focus="feed-query" aria-label="Title to search in Seerr"
        placeholder="Movie or TV title" value="${esc(query)}" minlength="2" maxlength="200" required>
      <button type="submit" class="button primary" ${loading || !connected ? "disabled" : ""}>${icon("search")} Search</button>
    </form>`;
  if (!connected) return form + '<p class="inline-error" role="alert">Seerr is offline. Try again when it reconnects.</p>';
  if (loading) return form + '<p class="discover-label" role="status">Searching Seerr…</p>';
  if (error) return form + `<p class="inline-error" role="alert">${esc(error)}</p>`;
  if (!rows) return form + '<p class="discover-label">Enter at least two characters to search Seerr.</p>';
  const results = rows.map((row, i) => {
    const {label, tone} = statusFor(row);
    return `<button type="button" class="feed-match" data-action="feed-match" data-index="${i}">
      ${poster(row, "mini")}<span><strong>${esc(row.title)}</strong>
        <small>${row.media_type === "tv" ? "TV series" : "Movie"}${row.year ? " · " + esc(row.year) : ""}</small>
      </span><span class="tag ${tone}">${esc(label)}</span>
    </button>`;
  }).join("");
  return form + `<p class="discover-label" role="status">${rows.length ? "Choose a title to review in Seerr." : "No matches on this page. Try another title."}</p>
    ${results ? `<div class="feed-matches">${results}</div>` : ""}
    ${pages > 1 ? `<div class="feed-pages">
      <button type="button" class="button" data-action="feed-page" data-page="${page - 1}" ${page <= 1 ? "disabled" : ""}>Previous</button>
      <span>${page} / ${pages}</span>
      <button type="button" class="button" data-action="feed-page" data-page="${page + 1}" ${page >= pages ? "disabled" : ""}>Next</button>
    </div>` : ""}`;
}
