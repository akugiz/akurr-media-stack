// Keep Home independent of the current Library page, search and filters.
export function newHomeLibrary() {
  const shelf = () => ({
    items: [], total: 0, loading: false, error: null, loadedAt: null, retryAt: 0, failures: 0,
  });
  return {type: "movie", movie: shelf(), tv: shelf()};
}

export async function loadHomeLibrary(card, force = false) {
  const home = card._homeLibrary;
  const type = home?.type;
  const available = () => card.ownerDocument?.visibilityState !== "hidden" &&
    card._homeLibraryEnabled() && card._service("jellyfin")?.connected;
  if ((type !== "movie" && type !== "tv") || !available()) return;

  const shelf = home[type];
  const now = Date.now();
  if (shelf.loading) return;
  if (!force && (now < shelf.retryAt || (shelf.loadedAt != null && now - shelf.loadedAt < 300000))) return;

  const generation = card._generation;
  const current = () => generation === card._generation && home === card._homeLibrary &&
    shelf === home[type] && available();
  const key = type === "tv" ? "shows" : "movies";
  shelf.loading = true;
  try {
    const page = await card._ws("data", {
      kind: `jellyfin_${key}`, offset: 0, movie_query: "", movie_sort: "added",
    });
    if (!current()) return;
    if (!Array.isArray(page?.[key])) throw new Error("Jellyfin returned an invalid library page.");
    Object.assign(shelf, {
      items: page[key].slice(0, 12), total: page.total ?? page[key].length,
      loadedAt: Date.now(), error: null, retryAt: 0, failures: 0,
    });
  } catch (error) {
    if (!current()) return;
    // Let normal card updates retry after 30 seconds, backing off to five minutes.
    const delay = Math.min(300000, 30000 * 2 ** shelf.failures);
    Object.assign(shelf, {
      items: [], total: 0, loadedAt: null, error: error?.message || "Could not load recently added titles.",
      retryAt: Date.now() + delay, failures: shelf.failures + 1,
    });
  } finally {
    shelf.loading = false;
    if (current() && home.type === type) card._render({live: true});
  }
}
