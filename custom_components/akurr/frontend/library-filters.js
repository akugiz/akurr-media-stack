import {esc} from "./helpers.js?v=0.1.38";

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

export function managerFolderOptions(folders = []) {
  const names = folders.map(path => {
    const leaf = path.replace(/[\\/]+$/, "").split(/[\\/]/).at(-1)?.replace(/[_-]+/g, " ").trim();
    return leaf ? leaf[0].toUpperCase() + leaf.slice(1) : path;
  });
  const counts = new Map();
  for (const name of names) {
    const key = name.toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return folders.map((id, index) => {
    const name = names[index];
    return {id, name: counts.get(name.toLowerCase()) === 1 ? name : id};
  });
}

export function managerShortcuts(saved, folders) {
  if (!Array.isArray(saved)) {
    return managerFolderOptions(folders).map(({id, name}) => ({name, root_folder: id, genre: ""}));
  }
  return saved.filter(category => typeof category?.name === "string" && category.name.trim() &&
    (category.root_folder || category.genre));
}

export function renderManagerCategories(service, tab, categories, filters) {
  const label = service === "radarr" ? "movies" : "TV shows";
  const allLabel = ["activity", "library"].includes(tab) ? `All ${label}` : "All categories";
  const button = (index, name, category = {}) => {
    const active = tab !== "activity" && (filters.rootFolder || "") === (category.root_folder || "") &&
      (filters.genre || "") === (category.genre || "");
    return `<button type="button" class="tab ${active ? "active" : ""}" data-action="manager-category"
      data-category="${index}" aria-pressed="${active}">${esc(name)}</button>`;
  };
  return `<div class="tabs manager-categories" data-scroll="${service}-categories" data-live-key="${service}-categories"
    role="group" aria-label="${service === "radarr" ? "Movie" : "TV show"} categories">
    ${button("all", allLabel)}
    ${categories.map((category, index) => button(index, category.name, category)).join("")}
  </div>`;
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
    if (filters.rootFolder && filters.rootFolder !== row.root_folder) return false;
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

export function renderLibraryFilters(rows, service, filters, folders) {
  const series = service === "sonarr";
  const years = new Set(rows.map(libraryYear).filter(year => year != null));
  const genres = new Set(rows.flatMap(libraryGenres));
  const folderOptions = managerFolderOptions(folders).map(({id, name}) => [id, name]);
  if (filters.rootFolder && !folderOptions.some(([id]) => id === filters.rootFolder)) {
    folderOptions.push([filters.rootFolder, filters.rootFolder]);
  }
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
    ${folderOptions.length ? libraryFilterSelect("rootFolder", "Folder", [["", "All folders"], ...folderOptions], filters.rootFolder) : ""}
    ${libraryFilterSelect("year", "Year", [["", "Any year"], ...[...years].sort((a, b) => b - a).map(year => [String(year), year])], filters.year)}
    ${libraryFilterSelect("genre", "Genre", [["", "Any genre"], ...[...genres].sort((a, b) => a.localeCompare(b)).map(genre => [genre, genre])], filters.genre)}
    ${libraryFilterSelect("sort", "Sort by", librarySortOptions, filters.sort, filters.recentlyAdded)}
    <button class="text-button" type="button" data-action="reset-library-filters" ${Object.keys(filters).length ? "" : "disabled"}>Reset filters</button>
  </section>`;
}
