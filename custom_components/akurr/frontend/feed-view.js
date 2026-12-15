import {esc,safeUrl,bytes,age,feedMediaTitle,icon,poster,empty} from "./helpers.js?v=0.2.0-beta.1";
import {releaseTabs,releaseLanguages,feedKey} from "./release-options.js?v=0.2.0-beta.1";

export function feedManager(category, animationManager) {
  return category === "movies" ? "radarr" : category === "tv" ? "sonarr" : animationManager;
}

function feedSelect(key, label, all, choices, value) {
  return `<label class="release-select"><select aria-label="${label}" data-change="feed-${key}">
    <option value="">${all}</option>${choices.map(([id,text])=>`<option value="${esc(id)}" ${id===value?"selected":""}>${esc(text)}</option>`).join("")}
  </select>${icon("chevronDown")}</label>`;
}

function renderFeedFilters({category,tabs,filters,options,groups,languages,admin,showHelp,filterOpen,canSwitch,direct,manager,rows}) {
  const edit = admin ? `<button type="button" class="button edit-releases" data-action="edit-releases" aria-label="How to edit releases" aria-expanded="${!!showHelp}">${icon("settings")} How to edit</button>` : "";
  const help = admin && showHelp ? '<p class="discover-label">Open Edit dashboard → Edit card → Releases. Choose Add indexer or change the categories next to an indexer, then save the card.</p>' : "";
  if (!tabs.length) return `<div class="feed-blank">${empty("No categories selected",admin?
    "Choose an indexer and tick the categories you want to see.":"Ask an admin to select categories for this card.","spark")}${edit}${help}</div>`;
  const trackers = options.filter(item => !filters.indexer || filters.indexer===item.id).map(source =>
    `<div class="category-group"><strong>${esc(source.name)}</strong><div>${groups.filter(group=>group.key.startsWith(source.id+"/")).map(group =>
      `<label class="toggle"><input type="checkbox" data-change="tracker" value="${esc(group.key)}" ${filters.groups.includes(group.key)?"checked":""}>${esc(group.label)}</label>`).join("")}</div></div>`).join("");
  const applied = filters.groups.length || filters.indexer || filters.language;
  return `<div class="toolbar feed-toolbar">
    <div class="tabs" role="group" aria-label="Release categories">
      ${tabs.map(id=>`<button type="button" class="tab ${category===id?"active":""}" aria-pressed="${category===id}"
        data-action="feed-category" data-category="${id}">${releaseTabs[id]}</button>`).join("")}
    </div>
    ${edit}
  </div>
  ${help}
  <div class="feed-toolbar-filters">
    ${feedSelect("indexer","Indexer","All indexers",options.map(item=>[item.id,item.name]),filters.indexer)}
    ${feedSelect("language","Language","All languages",languages.map(code=>[code,releaseLanguages[code]||code]),filters.language)}
  </div>
  <details class="category-filter release-advanced" ${filterOpen?"open":""}>
    <summary data-action="filter-toggle">Tracker categories${canSwitch?" &amp; options":""}${filters.groups.length?` · ${filters.groups.length} selected`:""}</summary>
    ${canSwitch ? `<label class="field feed-setting">Release action<select data-change="feed-mode">
      <option value="seerr" ${direct ? "" : "selected"}>Open in Seerr</option>
      <option value="direct" ${direct ? "selected" : ""}>Grab exact release</option>
    </select></label>` : ""}
    <div class="category-options">${trackers}</div>
  </details>
  ${direct && category === "animation" ? `<label class="field feed-setting">Send animation releases to<select data-change="animation-manager">
    <option value="radarr" ${manager === "radarr" ? "selected" : ""}>Radarr · movies</option>
    <option value="sonarr" ${manager === "sonarr" ? "selected" : ""}>Sonarr · series</option>
  </select></label>` : ""}
  <div class="release-totals"><span role="status">${rows.length} release${rows.length===1?"":"s"} · Newest first</span>
    ${applied?`<button type="button" data-action="clear-feed">Clear filters</button>`:""}</div>`;
}

function feedAction(row, index, {direct, canRequest, connected, manager, managerConnected, pending, sent}) {
  if (direct) {
    const key = feedKey(row);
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
  if (!options.tabs.length) return renderFeedFilters(options);
  const releases = rows.map((row, index) => {
    const link = safeUrl(row.details_url);
    const title = esc(feedMediaTitle(row.title, options.category !== "movies"));
    return `<div class="release-row feed-release" data-live-key="feed-${esc(row.indexer_id)}-${esc(row.id)}">${poster(row)}<div class="release-content">
      ${link ? `<a class="release-title" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(row.title)}</a>` : `<strong class="release-title">${esc(row.title)}</strong>`}
      <div class="release-source"><span class="indexer-name">${esc(row.group.source)}</span>
        <span>${esc(row.group.label)}</span>
        <span class="release-languages" title="${esc(row.languages.map(code=>releaseLanguages[code]||code).join(", "))}">${esc(row.languages.join(" / ") || "Language unknown")}</span>
      </div>
      <div class="release-details"><span>${esc(age(row.published))}</span><span>${esc(bytes(row.size))}</span>
        <span class="seeders">${esc(row.seeders ?? "—")} seeders</span>
      </div>
    </div><div class="release-action feed-actions">
      ${feedAction(row, index, options)}
      <button type="button" class="button" data-action="feed-copy-title" data-title="${title}" aria-label="Copy title for ${title}">${icon("copy")} Copy title</button>
    </div></div>`;
  }).join("");
  const note = options.direct ? "Only grab an exact release if the title is already monitored in Radarr or Sonarr."
    : options.canRequest && !options.connected ? "Seerr is offline. Requests will be available when it reconnects." : "";
  return `${renderFeedFilters(options)}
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
