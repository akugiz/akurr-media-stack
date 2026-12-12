import {esc} from "./helpers.js?v=0.1.36";

const librarySortOptions = [
  ["", "Title A–Z"],
  ["title-desc", "Title Z–A"],
  ["year-desc", "Newest year"],
  ["year-asc", "Oldest year"],
];

function libraryYear(row) {
  const year = Number(row.year);
  return Number.isInteger(year) && year > 0 ? year : null;
}

function libraryGenres(row) {
  return Array.isArray(row.genres) ? row.genres : [];
}

export function filterLibraryRows(rows, query, filters) {
  const term = query.trim().toLowerCase();
  const filtered = rows.filter(row => {
    if (!row.title.toLowerCase().includes(term)) return false;
    if (filters.download === "downloaded" && !row.has_file) return false;
    if (filters.download === "no-files" && row.has_file) return false;
    if (filters.download === "missing-episodes" && row.category !== "missing") return false;
    if (filters.monitoring && filters.monitoring !== (row.monitored ? "monitored" : "unmonitored")) return false;
    if (filters.year && Number(filters.year) !== libraryYear(row)) return false;
    return !filters.genre || libraryGenres(row).includes(filters.genre);
  });

  switch (filters.recentlyAdded ? "recently-added" : filters.sort) {
    case "title-desc": return filtered.sort((a, b) => b.title.localeCompare(a.title, undefined, {sensitivity: "base"}));
    case "year-desc": return filtered.sort((a, b) => (libraryYear(b) || 0) - (libraryYear(a) || 0));
    case "year-asc": return filtered.sort((a, b) => (libraryYear(a) ?? Number.MAX_SAFE_INTEGER) - (libraryYear(b) ?? Number.MAX_SAFE_INTEGER));
    case "recently-added": return filtered.sort((a, b) => (Date.parse(b.added) || 0) - (Date.parse(a.added) || 0));
    default: return filtered;
  }
}

function libraryFilterSelect(key, label, options, value = "", disabled = false) {
  return `<label class="field">${label}<select data-change="library-filter" data-filter="${key}"${disabled ? " disabled" : ""}>${options.map(([id, name]) =>
    `<option value="${esc(id)}" ${id === value ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>`;
}

export function renderLibraryFilters(rows, service, filters) {
  const series = service === "sonarr";
  const years = new Set(rows.map(libraryYear).filter(year => year != null));
  const genres = new Set(rows.flatMap(libraryGenres));
  if (filters.year) years.add(Number(filters.year));
  if (filters.genre) genres.add(filters.genre);
  const downloadOptions = [
    ["", "Any download status"],
    ["downloaded", series ? "Has downloaded episodes" : "Downloaded"],
    ["no-files", series ? "No downloaded episodes" : "No file"],
  ];
  if (series) downloadOptions.push(["missing-episodes", "Missing monitored episodes"]);
  return `<section id="library-filters" class="library-filters" aria-label="Library filters" data-live-key="library-filters">
    ${libraryFilterSelect("download", "Download status", downloadOptions, filters.download)}
    ${libraryFilterSelect("monitoring", "Monitoring", [["", "All titles"], ["monitored", "Monitored"], ["unmonitored", "Unmonitored"]], filters.monitoring)}
    ${libraryFilterSelect("year", "Year", [["", "Any year"], ...[...years].sort((a, b) => b - a).map(year => [String(year), year])], filters.year)}
    ${libraryFilterSelect("genre", "Genre", [["", "Any genre"], ...[...genres].sort((a, b) => a.localeCompare(b)).map(genre => [genre, genre])], filters.genre)}
    ${libraryFilterSelect("sort", "Sort by", librarySortOptions, filters.sort, filters.recentlyAdded)}
    <button class="text-button" type="button" data-action="reset-library-filters" ${Object.keys(filters).length ? "" : "disabled"}>Reset filters</button>
  </section>`;
}
