import {empty, esc} from "./helpers.js?v=0.1.29";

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
