// State shared by connection changes, integration reloads and account switches.
export function resetConnectionState(card) {
  ++card._generation;
  ++card._dialogSeq;
  clearTimeout(card._toastTimer);
  clearTimeout(card._requestTimer);
  card._resetSearch();
  card._resetJellyfin();
  Object.assign(card, {
    _data: null, _dialog: null, _toast: null, _explore: null, _requests: null,
    _searchType: "all", _feedState: null, _feedCategory: "movies", _directFeed: false,
    _feedFilters: {indexer: "", language: "", groups: []}, _visibleFeed: [],
    _libraries: {}, _visibleLibrary: [], _libraryQuery: "", _libraryRootFolders: {},
    _libraryFilters: {radarr: {}, sonarr: {}}, _selectedManagerCategories: {},
    _loadingLibraries: new Map(), _libraryErrors: {}, _libraryRefreshAt: {},
    _torrentSelection: null, _torrentQuery: "", _torrentFilter: "all",
    _pending: new Set(), _sent: new Set(),
  });
}

export async function searchMedia(card, page, live) {
  clearTimeout(card._searchTimer);
  const query = card._query.trim();
  if (!card._canSeeTab("seerr") || !card._service("seerr")) {
    if (live || !card._canSeeTab("jellyfin") || !card._service("jellyfin")) return;
    card._resetSearch();
    card._jellyfinLibrary.query = query;
    card._page = "jellyfin";
    return card._loadJellyfinPage();
  }
  const generation = card._generation;
  const seq = ++card._searchSeq;
  const current = () => generation === card._generation && seq === card._searchSeq;
  if (!live) card._page = "seerr";
  if (query.length < 2) {
    card._searchData = card._searchError = null;
    card._searching = false;
    card._render();
    return;
  }
  card._requests = null;
  card._searching = true;
  card._searchError = null;
  card._render();
  try {
    const data = await card._ws("data", {kind: "search", query, page});
    if (current()) card._searchData = data;
  } catch (error) {
    if (current()) card._searchError = error.message || "Search failed.";
  } finally {
    if (current()) {
      card._searching = false;
      card._render();
    }
  }
}

export function requestRefreshInterval(history) {
  if (history.error) return 45000;
  let interval = history.unavailable ? 60000 : 0;
  for (const {progress} of history.rows) {
    if (progress?.stage === "ready" && progress.partial) interval = 60000;
    else if (!["declined", "failed", "ready", "unavailable", "reported", "multiple"].includes(progress?.stage)) {
      return 15000;
    }
  }
  return interval;
}

export function lastUpdateText(service) {
  if (service?.connected || !service?.data) return "";
  const time = Date.parse(service.last_success);
  return Number.isFinite(time) ? "Last updated " + new Date(time).toLocaleString() : "Showing the last successful update.";
}
