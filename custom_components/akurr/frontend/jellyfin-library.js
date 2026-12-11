import {empty, esc, icon, poster} from "./helpers.js?v=0.1.14";

const JELLYFIN_SORT_OPTIONS = [
  ["title", "Title A–Z"], ["added", "Recently added"], ["year", "Newest release"], ["rating", "Highest rated"],
];
const JELLYFIN_POSTER_PATH = /^\/api\/akurr\/[a-z0-9_-]+\/jellyfin\/posters\/[a-f0-9]{32}\?authSig=[a-z0-9._%-]+$/i;

export function newJellyfinLibrary() {
  return {query: "", libraryId: "", genreId: "", sort: "title", request: 0};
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

export function renderJellyfinLibrary(state, savedCategories, clearButton) {
  const {libraries = [], genres = []} = state.options || {};
  const categories = jellyfinShortcuts(savedCategories, libraries);
  const selected = (libraryId, genreId) => state.libraryId === libraryId && state.genreId === genreId;
  const categoryButton = (index, label, active) =>
    `<button class="tab ${active ? "active" : ""}" type="button" data-action="jellyfin-category" data-category="${index}" aria-pressed="${active}">${esc(label)}</button>`;
  const controls = `<div class="tabs jellyfin-categories" data-scroll="jellyfin-categories" role="group" aria-label="Movie categories">
      ${categoryButton("all", "All movies", selected("", "") && !state.query)}
      ${categories.map((category, index) => categoryButton(index, category.name, selected(category.library_id || "", category.genre_id || ""))).join("")}
    </div>
    <div class="jellyfin-toolbar">
      <div class="filter-input">${icon("search")}<input type="text" data-input="jellyfin-query" data-focus="jellyfin-query" aria-label="Search Jellyfin movies" placeholder="Search movies…" maxlength="200" value="${esc(state.query)}">${clearButton}</div>
      <label class="field">Library<select data-change="jellyfin-library"><option value="">All libraries</option>${jellyfinFilterOptions(libraries, state.libraryId)}</select></label>
      <label class="field">Genre<select data-change="jellyfin-genre"><option value="">All genres</option>${jellyfinFilterOptions(genres, state.genreId)}</select></label>
      <label class="field">Sort by<select data-change="jellyfin-sort">${JELLYFIN_SORT_OPTIONS.map(([value, name]) =>
        `<option value="${value}" ${value === state.sort ? "selected" : ""}>${name}</option>`).join("")}</select></label>
    </div>`;
  const reload = `<button class="button" data-action="jellyfin-retry">Reload library</button>`;
  const optionWarning = state.optionsError ? `<div class="jellyfin-warning" role="status">${esc(state.optionsError)} ${reload}</div>` : "";
  if (state.error) return `${controls}<div class="inline-error" role="alert">${esc(state.error)}</div>${reload}`;
  if (state.loading || !state.page) return `${controls}${optionWarning}${empty("Loading Jellyfin movies…", "", "refresh")}`;

  const {movies, offset, total, page_size: size} = state.page;
  if (!total) return `${controls}${optionWarning}${empty("No movies match", "Choose another category or clear the search.", "film")}`;
  const pager = total > size ? `<div class="pagination" aria-label="Movie library pages">
    <button class="button" data-action="jellyfin-page" data-offset="${Math.max(0, offset - size)}" ${offset <= 0 ? "disabled" : ""}>Previous</button>
    <span>Page ${Math.floor(offset / size) + 1} of ${Math.ceil(total / size)}</span>
    <button class="button" data-action="jellyfin-page" data-offset="${offset + size}" ${offset + size >= total ? "disabled" : ""}>Next</button>
  </div>` : "";
  return `${controls}${optionWarning}
    <p class="discover-label" role="status">${offset + 1}–${Math.min(offset + size, total)} of ${total} movies</p>
    <div class="library-grid">${movies.map(movie => `<button class="media-tile" data-action="jellyfin-movie" data-movie-id="${esc(movie.id)}" data-live-key="jellyfin-${esc(movie.id)}" title="${esc(movie.title)}">
      ${jellyfinPoster(movie)}<strong>${esc(movie.title)}</strong><small>${[movie.year, movie.rating ? `★ ${movie.rating.toFixed(1)}` : ""].filter(Boolean).map(esc).join(" · ")}</small>
    </button>`).join("")}</div>${pager}`;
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
  const facts = [movie.year, movie.minutes ? `${movie.minutes} min` : "", movie.content_rating, movie.rating ? `★ ${movie.rating.toFixed(1)}` : ""].filter(Boolean);
  return `<div class="media-detail">${jellyfinPoster(movie)}<div class="detail-copy">
    <h3>${esc(movie.title)}</h3><div class="detail-meta">${facts.map(value => `<span>${esc(value)}</span>`).join("")}</div>
    ${movie.overview ? `<p>${esc(movie.overview)}</p>` : ""}
    ${fields.length ? `<dl class="movie-file-info">${fields.map(([name, value]) => `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>` : ""}
  </div></div>
  ${dialog.loading ? `<p class="discover-label" role="status">Loading movie details…</p>` : ""}
  ${dialog.detailsError ? `<div class="inline-error" role="alert">${esc(dialog.detailsError)}</div><button class="button" data-action="jellyfin-movie-retry">Reload details</button>` : ""}
  ${playback}`;
}
