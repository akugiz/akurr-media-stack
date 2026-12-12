import {empty, esc} from "./helpers.js?v=0.1.28";

export const DISCOVER_TYPES = {all: "All", movie: "Movies", tv: "TV shows"};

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

function exploreEntries(data, type) {
  const movies = data.movies || [];
  const shows = data.tv || [];
  const entries = [];
  for (let index = 0; index < Math.max(movies.length, shows.length); index++) {
    if (type !== "tv" && movies[index]) entries.push({row: movies[index], source: "popular-movie", index});
    if (type !== "movie" && shows[index]) entries.push({row: shows[index], source: "popular-tv", index});
  }
  return entries;
}

function exploreSelect(key, label, options, selected) {
  return `<label class="field">${label}<select data-change="explore-filter" data-filter="${key}">${options.map(([value, name]) =>
    `<option value="${esc(value)}" ${value === selected ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>`;
}

export function renderExplore(data, {type, filters, filtersOpen}, {tile, availability}) {
  const entries = exploreEntries(data, type);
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
  const resultCount = rows.length === entries.length ? rows.length : `${rows.length} of ${entries.length}`;
  return `<div class="toolbar explore-toolbar" data-live-key="explore-toolbar">
    ${renderDiscoverTypeTabs("explore-type", type)}
    <button type="button" class="button library-filter-button" data-action="toggle-explore-filters" aria-expanded="${filtersOpen}"${filtersOpen ? ' aria-controls="explore-filters"' : ""}>Filters${count ? `<span class="count-badge">${count}</span>` : ""}</button>
  </div>${panel}
  <p class="discover-label explore-count" role="status">${resultCount} popular ${entries.length === 1 ? "title" : "titles"}</p>
  ${rows.length ? `<div class="library-grid">${rows.map(({row, source, index}) => tile(row, source, index, type === "all")).join("")}</div>`
    : empty("No matching titles", "Try changing the media type or filters, or search for a title.", "search")}`;
}
