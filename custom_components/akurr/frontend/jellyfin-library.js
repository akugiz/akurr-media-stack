import {empty, esc, eta, icon, JELLYFIN_POSTER_PATH, percent, poster} from "./helpers.js?v=0.1.34";

const JELLYFIN_SORT_OPTIONS = [
  ["title", "Title A–Z"], ["year", "Newest release"], ["rating", "Highest rated"],
];

export function newJellyfinLibrary(mediaType = "movie") {
  return {mediaType, query: "", libraryId: "", genreId: "", sort: "title", filtersOpen: false, recentlyAdded: false, request: 0};
}

export function jellyfinShortcuts(saved, libraries = []) {
  if (!Array.isArray(saved)) return libraries.map(library => ({name: library.name, library_id: library.id, genre_id: ""}));
  return saved.filter(category => typeof category?.name === "string" && category.name.trim() &&
    (category.library_id || category.genre_id));
}

function jellyfinPoster(row) {
  if (!JELLYFIN_POSTER_PATH.test(row.poster || "")) return poster(row);
  return `<div class="poster">${icon("film")}<img src="${esc(row.poster)}" alt="${esc(row.title)} poster" loading="lazy" referrerpolicy="no-referrer"></div>`;
}

function jellyfinFilterOptions(options, selected) {
  const missing = selected && !options.some(option => option.id === selected);
  return options.map(({id, name}) => `<option value="${esc(id)}" ${id === selected ? "selected" : ""}>${esc(name)}</option>`).join("") +
    (missing ? `<option value="${esc(selected)}" selected>Saved filter</option>` : "");
}

export function renderJellyfinLibrary(state, savedCategories, clearButton, {nowPlaying, continueWatching}) {
  const tv = state.mediaType === "tv";
  const labels = tv ? {items: "TV shows", item: "show", search: "TV shows"} : {items: "movies", item: "movie", search: "movies"};
  const switcher = `<div class="toolbar jellyfin-switcher"><div class="tabs" role="group" aria-label="Jellyfin library view">
    ${[["movie", "Movies"], ["tv", "TV shows"]].map(([type, label]) =>
      `<button type="button" class="tab ${type === state.mediaType ? "active" : ""}" data-action="jellyfin-view"
        data-media-type="${type}" aria-pressed="${type === state.mediaType}">${label}</button>`).join("")}
    </div></div>`;
  const {libraries = [], genres = []} = state.options || {};
  const categories = jellyfinShortcuts(tv ? undefined : savedCategories, libraries);
  const {offset, total, page_size: size} = state.page || {};
  const count = total && !state.loading && !state.error
    ? `${offset + 1}–${Math.min(offset + size, total)} of ${total} ${total === 1 ? labels.item : labels.items}`
    : "";
  const filterCount = [state.libraryId, state.genreId, state.sort !== "title"].filter(Boolean).length;
  const selected = (libraryId, genreId) => state.libraryId === libraryId && state.genreId === genreId;
  const categoryButton = (index, label, active) =>
    `<button class="tab ${active ? "active" : ""}" type="button" data-action="jellyfin-category" data-category="${index}" aria-pressed="${active}">${esc(label)}</button>`;
  const filters = state.filtersOpen ? `<section id="jellyfin-filters" class="library-filters" aria-label="Jellyfin filters">
    <label class="field">Library<select data-change="jellyfin-library"><option value="">All libraries</option>${jellyfinFilterOptions(libraries, state.libraryId)}</select></label>
    <label class="field">Genre<select data-change="jellyfin-genre"><option value="">All genres</option>${jellyfinFilterOptions(genres, state.genreId)}</select></label>
    <label class="field">Sort by<select data-change="jellyfin-sort"${state.recentlyAdded ? " disabled" : ""}>${JELLYFIN_SORT_OPTIONS.map(([value, name]) =>
      `<option value="${value}" ${value === state.sort ? "selected" : ""}>${name}</option>`).join("")}</select></label>
    <button class="text-button" type="button" data-action="reset-jellyfin-filters" ${filterCount ? "" : "disabled"}>Reset filters</button>
  </section>` : "";
  const controls = `${switcher}<div class="tv-playback" data-live-key="tv-library-playback">${nowPlaying}</div>${continueWatching}
    <div class="tabs jellyfin-categories" data-scroll="jellyfin-categories" role="group" aria-label="${tv ? "TV show" : "Movie"} categories">
      ${categoryButton("all", `All ${labels.items}`, selected("", "") && !state.query)}
      ${categories.map((category, index) => categoryButton(index, category.name, selected(category.library_id || "", category.genre_id || ""))).join("")}
    </div>
    <div class="library-search jellyfin-toolbar">
      <div class="filter-input">${icon("search")}<input type="text" data-input="jellyfin-query" data-focus="jellyfin-query" aria-label="Search Jellyfin ${labels.search}" placeholder="Search ${labels.search}…" maxlength="200" value="${esc(state.query)}">${clearButton}</div>
      <button type="button" class="button library-filter-button" data-action="toggle-jellyfin-filters" aria-expanded="${state.filtersOpen}"${state.filtersOpen ? ' aria-controls="jellyfin-filters"' : ""}>Filters${filterCount ? `<span class="count-badge">${filterCount}</span>` : ""}</button>
    </div>${filters}
    <div class="jellyfin-results-toolbar" data-live-key="jellyfin-results-toolbar">
      <span class="discover-label" role="status">${count}</span>
      <button type="button" class="button jellyfin-recent" data-action="jellyfin-recent" aria-pressed="${state.recentlyAdded}">${icon("clock")}Recently added</button>
    </div>`;
  const reload = `<button class="button" data-action="jellyfin-retry">Reload library</button>`;
  const optionWarning = state.optionsError ? `<div class="jellyfin-warning" role="status">${esc(state.optionsError)} ${reload}</div>` : "";
  if (state.error) return `${controls}<div class="inline-error" role="alert">${esc(state.error)}</div>${reload}`;
  if (state.loading || !state.page) return `${controls}${optionWarning}${empty(`Loading Jellyfin ${labels.items}…`, "", "refresh")}`;

  const items = tv ? state.page.shows : state.page.movies;
  if (!total) return `${controls}${optionWarning}${empty(`No ${labels.items} match`, "Try clearing the search or changing your filters.", tv ? "tv" : "film")}`;
  const pager = total > size ? `<div class="pagination" aria-label="${tv ? "TV show" : "Movie"} library pages">
    <button class="button" data-action="jellyfin-page" data-offset="${Math.max(0, offset - size)}" ${offset <= 0 ? "disabled" : ""}>Previous</button>
    <span>Page ${Math.floor(offset / size) + 1} of ${Math.ceil(total / size)}</span>
    <button class="button" data-action="jellyfin-page" data-offset="${offset + size}" ${offset + size >= total ? "disabled" : ""}>Next</button>
  </div>` : "";
  return `${controls}${optionWarning}
    <div class="library-grid">${items.map(item => `<button class="media-tile" data-action="jellyfin-${labels.item}" data-item-id="${esc(item.id)}" data-live-key="jellyfin-${esc(item.id)}" title="${esc(item.title)}">
      ${jellyfinPoster(item)}<strong>${esc(item.title)}</strong><small>${[item.year, item.rating ? `★ ${item.rating.toFixed(1)}` : ""].filter(Boolean).map(esc).join(" · ")}</small>
    </button>`).join("")}</div>${pager}`;
}

function episodeNumber(episode) {
  return [
    episode.season_number == null ? "" : `S${String(episode.season_number).padStart(2, "0")}`,
    episode.episode_number == null ? "" : `E${String(episode.episode_number).padStart(2, "0")}`,
  ].join("");
}

export function renderContinueWatching({items = [], error}) {
  if (!items.length && !error) return "";
  const tiles = items.map(item => {
    const title = item.series || item.title;
    const subtitle = item.series ? [episodeNumber(item), item.title].filter(Boolean).join(" · ") : `Watched ${eta(item.played_seconds)}`;
    const progress = percent(item.progress);
    return `<button type="button" class="media-tile" data-action="jellyfin-resume" data-item-id="${esc(item.id)}"
      data-live-key="jellyfin-resume-${esc(item.id)}" title="${esc([title, subtitle].filter(Boolean).join(" · "))}">
      ${jellyfinPoster(item)}
      ${item.progress == null ? "" : `<div class="track" role="progressbar" aria-label="Watched" aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></div>`}
      <strong>${esc(title)}</strong><small>${esc(subtitle)}</small>
    </button>`;
  }).join("");
  return `<section class="resume-shelf" data-live-key="continue-watching">
    <div class="section-head"><h2>Continue Watching</h2></div>
    ${error ? `<div class="jellyfin-warning" role="status">${esc(error)} <button class="button" data-action="jellyfin-refresh-resume">Retry</button></div>` : ""}
    ${tiles ? `<div class="posters" data-scroll="continue-watching">${tiles}</div>` : ""}
  </section>`;
}

export function renderJellyfinMovie(dialog, playback) {
  const movie = dialog.details || dialog.row;
  const video = movie.video || {};
  const format = [video.codec?.toUpperCase(), video.width && video.height ? `${video.width}×${video.height}` : ""].filter(Boolean).join(" · ");
  const fields = [
    ["Genres", movie.genres?.join(", ")],
    ["Video", format],
    ["Audio languages", movie.audio?.join(", ")],
  ].filter(([, value]) => value);
  const facts = [movie.series, episodeNumber(movie), movie.year, movie.minutes ? `${movie.minutes} min` : "", movie.content_rating, movie.rating ? `★ ${movie.rating.toFixed(1)}` : ""].filter(Boolean);
  return `<div class="media-detail">${jellyfinPoster(movie)}<div class="detail-copy">
    <h3>${esc(movie.title)}</h3><div class="detail-meta">${facts.map(value => `<span>${esc(value)}</span>`).join("")}</div>
    ${movie.overview ? `<p>${esc(movie.overview)}</p>` : ""}
    ${fields.length ? `<dl class="movie-file-info">${fields.map(([name, value]) => `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>` : ""}
  </div></div>
  ${dialog.loading ? `<p class="discover-label" role="status">Loading movie details…</p>` : ""}
  ${dialog.detailsError ? `<div class="inline-error" role="alert">${esc(dialog.detailsError)}</div><button class="button" data-action="jellyfin-movie-retry">Reload details</button>` : ""}
  ${dialog.resumeProfile ? `<p class="discover-label">Saved position ${esc(eta(movie.played_seconds))}</p>` : ""}
  ${playback}`;
}

export function renderJellyfinShow(dialog, canPlay, pending) {
  const show = dialog.details || dialog.row;
  const seasons = show.seasons || [];
  const nextEpisode = dialog.nextEpisode;
  const playEpisode = (episode, label, primary = false) => canPlay ? `<button class="button ${primary ? "primary" : ""}"
    type="button" data-action="jellyfin-play-episode" data-item-id="${esc(episode.id)}" ${pending ? "disabled" : ""}>
    ${icon("play")} ${dialog.startingEpisode === episode.id ? "Starting…" : label}</button>` : "";
  const episodeRow = (episode, next = false) => `<div class="episode-row" data-live-key="jellyfin-${next ? "next" : "episode"}-${esc(episode.id)}">
    <div class="episode-copy"><strong>${esc(episode.title)}</strong><small>${esc(episodeNumber(episode))}</small></div>
    ${playEpisode(episode, next ? "Play next episode" : "Play on TV", next)}
  </div>`;
  return `${renderJellyfinMovie({row: show}, "")}
    ${dialog.loading ? `<p role="status" class="discover-label">Loading seasons…</p>` : ""}
    ${dialog.detailsError ? `<p role="alert" class="inline-error">${esc(dialog.detailsError)}</p>
      <button class="button" data-action="jellyfin-show-retry">Reload series</button>` : ""}
    ${dialog.tvError ? `<p role="alert" class="inline-error">${esc(dialog.tvError)}</p>` : ""}
    ${dialog.tvMessage ? `<p role="status" class="discover-label">${esc(dialog.tvMessage)}</p>` : ""}
    ${nextEpisode && canPlay ? `<section class="request-form" aria-label="Next episode">${episodeRow(nextEpisode, true)}</section>` : ""}
    ${seasons.length ? `<section class="request-form">
      <label class="field">Season<select data-change="jellyfin-season">${seasons.map(season =>
        `<option value="${esc(season.id)}" ${season.id === dialog.seasonId ? "selected" : ""}>${esc(season.name)}</option>`).join("")}</select></label>
      ${dialog.episodesLoading ? `<p role="status" class="discover-label">Loading episodes…</p>` :
        dialog.episodeError ? `<p class="inline-error" role="alert">${esc(dialog.episodeError)}</p><button class="button" data-action="jellyfin-episodes-retry">Reload episodes</button>` :
        dialog.episodes?.length ? dialog.episodes.map(episode => episodeRow(episode)).join("") : `<p class="discover-label">No playable episodes in this season.</p>`}
    </section>` : !dialog.loading && !dialog.detailsError ? `<p class="discover-label">No seasons in this Jellyfin library.</p>` : ""}`;
}
