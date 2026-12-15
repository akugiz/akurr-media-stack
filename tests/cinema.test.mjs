import test from "node:test";
import assert from "node:assert/strict";
import {setImmediate as settle} from "node:timers/promises";

class Element {
  isConnected = false;
  dataset = {};
  style = {setProperty() {}, removeProperty() {}};
  attachShadow() {
    return this.shadowRoot = {
      innerHTML: "", querySelectorAll: () => [], querySelector: () => null, addEventListener() {},
    };
  }
}
globalThis.HTMLElement = Element;
globalThis.HTMLInputElement = class extends Element {};
globalThis.HTMLImageElement = class extends Element {};
const registry = new Map();
globalThis.customElements = {get: name => registry.get(name), define: (name, value) => registry.set(name, value)};
globalThis.window = {customCards: []};
globalThis.document = {createElement: name => new (registry.get(name) || Element)()};
const {AkurrCard} = await import("../custom_components/akurr/frontend/akurr-card.js");

const cinema = {card_layout: "cinema"};
const feature = /class="[^"]*\bcine-feature\b/;
const recent = /class="[^"]*\bcine-recent\b/;
const markup = card => card.shadowRoot.innerHTML.split("</style>").at(-1);
const click = (card, action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
const movie = {id: "a".repeat(32), title: "New arrival", year: 2026};
const series = {id: "b".repeat(32), title: "New series", year: 2025};
const resume = {id: "c".repeat(32), title: "Halfway there", media_type: "movie", progress: 50};

function server() {
  const calls = [];
  const snapshot = {
    entry_id: "home", permissions: {manage: false, request: true},
    services: {
      jellyfin: {connected: true, data: {}},
      seerr: {connected: true, data: {movies: [{id: 42, media_type: "movie", title: "Popular choice"}], tv: []}},
    },
  };
  let send;
  return {
    snapshot, calls, send: data => send(data),
    user: {id: "viewer", is_admin: false},
    connection: {
      subscribeMessage: async cb => {
        send = cb;
        cb(snapshot);
        return () => {};
      },
    },
    movies: () => ({movies: [movie], total: 1}),
    async callWS(message) {
      if (message.type === "akurr/entries") return [{entry_id: "home"}];
      calls.push(message);
      if (message.action === "play_on_tv") return {device: "Assigned TV", item_id: message.jellyfin_item};
      switch (message.kind) {
        case "jellyfin_movies": return this.movies();
        case "jellyfin_shows": return {shows: [series], total: 1};
        case "jellyfin_resume": return [resume];
        case "jellyfin_movie": return {...resume, genres: [], files: []};
        case "tv_playback_status": return null;
        case "seerr_requests": return {results: [], total_pages: 1};
        default: throw Error("Unexpected call: " + JSON.stringify(message));
      }
    },
  };
}

async function connect(t, config, hass = server(), visibility = "visible") {
  const card = new AkurrCard();
  t.after(() => card.disconnectedCallback());
  card.ownerDocument = {visibilityState: visibility};
  card.setConfig(config);
  card.hass = hass;
  card.isConnected = true;
  await card._connect();
  await settle();
  assert.equal(card._error, null);
  return card;
}

test("new cards use Cinema, while saved and explicit Classic cards make no Home library requests", async t => {
  const stub = AkurrCard.getStubConfig();
  assert.equal(stub.card_layout, "cinema");
  const fresh = await connect(t, stub);
  assert.match(markup(fresh), feature);
  assert.match(markup(fresh), /Popular choice/);
  assert.match(markup(fresh), recent);
  assert.match(markup(fresh), /New arrival/);
  for (const config of [{}, {card_layout: "classic"}]) {
    const saved = await connect(t, config);
    assert.doesNotMatch(markup(saved), feature);
    assert.doesNotMatch(markup(saved), recent);
    assert.match(markup(saved), /Popular choice/);
    assert.deepEqual(saved._hass.calls, []);
  }
  assert.match(markup(fresh), recent);
});

test("the Overview editor can switch layouts even when hidden, preserving user and section choices", () => {
  const editor = AkurrCard.getConfigElement();
  const config = {
    title: "Family", show_overview: false, show_popular: false, compact: true,
    overview_sections: {continue_watching: false, downloads: false, now_playing: true},
    tab_visibility: {jellyfin: {mode: "users", users: ["viewer"]}},
    jellyfin_device_id: "tv", jellyfin_resume_profile: "d".repeat(32),
  };
  editor.setConfig(structuredClone(config));
  const overview = markup(editor).split('data-settings-section="overview"')[1]?.split("</details>")[0];
  assert.ok(overview?.includes('data-key="card_layout"'));
  const changes = [];
  editor.dispatchEvent = event => changes.push(event);
  for (const value of ["cinema", "classic"]) {
    editor._change({target: {dataset: {key: "card_layout"}, type: "radio", value, checked: true}});
    const event = changes.at(-1);
    assert.equal(event.type, "config-changed");
    const saved = event.detail.config;
    assert.equal(saved.card_layout, value);
    for (const [key, expected] of Object.entries(config)) assert.deepEqual(saved[key], expected, key);
  }
  assert.equal(changes.length, 2);
});

test("Classic section presets preserve a Cinema-only Recently added preference", () => {
  const editor = AkurrCard.getConfigElement();
  editor.dispatchEvent = () => {};
  editor.setConfig(cinema);
  const toggle = /<input[^>]*data-overview-section="recently_added"[^>]*>/;
  assert.match(markup(editor).match(toggle)[0], /checked/);
  editor._change({target: {dataset: {overviewSection: "recently_added"}, checked: false}});
  const select = value => editor._change({target: {dataset: {key: "card_layout"}, type: "radio", value, checked: true}});
  select("classic");
  assert.doesNotMatch(markup(editor), toggle);
  editor._editOverview({dataset: {overviewPreset: "all"}});
  select("cinema");
  assert.doesNotMatch(markup(editor).match(toggle)[0], /checked/);
});

test("Cinema prefers the linked resume title and respects disabled sections and legacy popular settings", async t => {
  const hass = server();
  hass.snapshot.assigned_tv = {jellyfin_resume_profile: "d".repeat(32)};
  const card = await connect(t, {...cinema, overview_sections: {recently_added: false}}, hass);
  assert.match(markup(card), feature);
  assert.match(markup(card), /Halfway there/);
  assert.doesNotMatch(markup(card), recent);
  assert.doesNotMatch(markup(card), /data-action="home-resume"/);
  assert.deepEqual(hass.calls.map(call => call.kind), ["jellyfin_resume"]);
  card.setConfig({...cinema, show_popular: false, overview_sections: {continue_watching: false, recently_added: false}});
  assert.doesNotMatch(markup(card), feature);
  assert.doesNotMatch(markup(card), /Halfway there|Popular choice/);
  assert.equal(hass.calls.length, 1);
});

test("the Home resume shortcut uses the member's assigned TV and stops working after unlinking", async t => {
  const hass = server();
  const profile = "d".repeat(32);
  hass.snapshot.assigned_tv = {jellyfin_resume_profile: profile, jellyfin_device_id: "assigned-tv"};
  const card = await connect(t, {...cinema, jellyfin_device_id: "admin-tv", jellyfin_resume_profile: "e".repeat(32)}, hass);
  assert.match(markup(card), /data-action="home-resume"/);
  await click(card, "home-resume", {itemId: resume.id});
  const actions = () => hass.calls.filter(call => call.type === "akurr/action");
  assert.deepEqual(actions(), [{
    type: "akurr/action", entry_id: "home", action: "play_on_tv", device_id: "assigned-tv",
    jellyfin_item: resume.id, jellyfin_profile: profile,
  }]);
  hass.send({...hass.snapshot, assigned_tv: undefined});
  assert.doesNotMatch(markup(card), /data-action="home-resume"|Halfway there/);
  await click(card, "home-resume", {itemId: resume.id});
  assert.equal(actions().length, 1);
});

test("switching Recently added between movies and TV keeps Library searches, filters and page separate", async t => {
  const card = await connect(t, cinema);
  for (const state of Object.values(card._jellyfinLibraries)) {
    Object.assign(state, {query: "Nature", libraryId: "e".repeat(32), genreId: "f".repeat(32),
      sort: "rating", filtersOpen: true, page: {offset: 48, total: 98}});
  }
  const before = structuredClone(card._jellyfinLibraries);
  await click(card, "home-type", {kind: "tv"});
  await settle();
  assert.equal(card._homeLibrary.type, "tv");
  assert.match(markup(card), /New series/);
  assert.doesNotMatch(markup(card), /New arrival/);
  assert.deepEqual(card._homeLibrary.tv.items, [series]);
  await click(card, "home-type", {kind: "movie"});
  await settle();
  assert.match(markup(card), /New arrival/);
  assert.deepEqual(card._homeLibrary.movie.items, [movie]);
  assert.deepEqual(card._jellyfinLibraries, before);
  assert.equal(card._jellyfinView, "movie");
  assert.deepEqual(card._hass.calls.map(call => call.kind), ["jellyfin_movies", "jellyfin_shows"]);
  for (const call of card._hass.calls) {
    assert.equal(call.movie_sort, "added");
    assert.equal(call.movie_query, "");
    assert.equal(call.offset, 0);
    assert.equal(call.genre_id, undefined);
    assert.equal(call.library_id, undefined);
  }
});

test("hidden dashboards wait to fetch, and hidden Jellyfin tabs cannot open the Home shelf", async t => {
  const hass = server();
  const card = await connect(t, cinema, hass, "hidden");
  assert.deepEqual(hass.calls, []);
  card.ownerDocument.visibilityState = "visible";
  card._onPlaybackVisibility();
  await settle();
  assert.match(markup(card), /New arrival/);
  card.setConfig({...cinema, tab_visibility: {jellyfin: {mode: "admins"}}});
  assert.doesNotMatch(markup(card), recent);
  assert.doesNotMatch(markup(card), /New arrival/);
  await click(card, "home-type", {kind: "tv"});
  await click(card, "home-item", {itemId: movie.id});
  assert.equal(card._dialog, null);
  assert.equal(hass.calls.length, 1);
});

test("Home waits after a Jellyfin error and Retry can recover immediately", async t => {
  const hass = server();
  hass.movies = () => { throw Error("Library temporarily unavailable"); };
  const card = await connect(t, cinema, hass);
  assert.match(markup(card), /data-action="home-retry"/);
  hass.send(hass.snapshot);
  assert.equal(hass.calls.length, 1);
  hass.movies = () => ({movies: [movie], total: 1});
  await click(card, "home-retry");
  await settle();
  assert.equal(hass.calls.length, 2);
  assert.match(markup(card), /New arrival/);
  assert.doesNotMatch(markup(card), /data-action="home-retry"/);
});

test("late Jellyfin replies cannot populate a retired Home shelf or overwrite a reloaded account", async t => {
  const hass = server();
  const pending = Promise.withResolvers();
  hass.movies = () => pending.promise;
  const card = await connect(t, cinema, hass);
  assert.equal(hass.calls.length, 1);
  hass.send({entry_id: "home", reloading: true});
  hass.movies = () => ({movies: [movie], total: 1});
  hass.send(hass.snapshot);
  await settle();
  assert.match(markup(card), /New arrival/);
  pending.resolve({movies: [{...movie, title: "Old account"}], total: 1});
  await settle();
  assert.deepEqual(card._homeLibrary.movie.items, [movie]);
  assert.doesNotMatch(markup(card), /Old account/);
});

test("switching to Classic discards a pending Cinema reply and disables old shelf controls", async t => {
  const hass = server();
  const pending = Promise.withResolvers();
  hass.movies = () => pending.promise;
  const card = await connect(t, cinema, hass);
  assert.equal(hass.calls.length, 1);
  card.setConfig({card_layout: "classic"});
  pending.resolve({movies: [movie], total: 1});
  await settle();
  await click(card, "home-type", {kind: "tv"});
  assert.doesNotMatch(markup(card), recent);
  assert.deepEqual(card._homeLibrary.movie.items, []);
  assert.equal(hass.calls.length, 1);
});

test("My requests follows Seerr visibility and current permissions even for a stale button", async t => {
  const hass = server();
  const card = await connect(t, cinema, hass);
  assert.match(markup(card), /data-action="home-requests"/);
  hass.send({...hass.snapshot, permissions: {manage: false, request: false}});
  assert.doesNotMatch(markup(card), /data-action="home-requests"/);
  await click(card, "home-requests");
  hass.send(hass.snapshot);
  card.setConfig({...cinema, tab_visibility: {seerr: {mode: "hidden"}}});
  assert.doesNotMatch(markup(card), /data-action="home-requests"|Popular choice/);
  await click(card, "home-requests");
  assert.equal(card._page, "overview");
  assert.equal(hass.calls.some(call => call.kind === "seerr_requests"), false);
  card.setConfig(cinema);
  await click(card, "home-requests");
  assert.equal(card._page, "seerr");
  assert.equal(card._requests.personal, true);
  assert.equal(hass.calls.at(-1).kind, "seerr_requests");
  assert.equal(hass.calls.at(-1).personal, true);
});
