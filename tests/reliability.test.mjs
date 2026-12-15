import test from "node:test";
import assert from "node:assert/strict";
import {lastUpdateText, requestRefreshInterval} from "../custom_components/akurr/frontend/card-state.js";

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

function server(entry, services = {seerr: {connected: true, data: {movies: [], tv: []}}}) {
  const snapshot = {entry_id: entry, services, permissions: {manage: true, request: true}};
  let send;
  return {
    snapshot, send: data => send(data),
    user: {id: "owner", is_admin: true},
    connection: {
      subscribeMessage: async cb => {
        send = cb;
        cb(snapshot);
        return () => {};
      },
    },
    callWS: async message => message.type === "akurr/entries" ? [{entry_id: entry}] : {},
  };
}

async function connect(t, hass) {
  const card = new AkurrCard();
  t.after(() => card.disconnectedCallback());
  card.setConfig({title: "Akurr"});
  card.hass = hass;
  await card._connect();
  assert.equal(card._error, null);
  return card;
}

test("a server switch drops open details and rejects late searches and old subscriptions", async t => {
  const first = server("A");
  const card = await connect(t, first);
  const deferred = Promise.withResolvers();
  first.callWS = () => deferred.promise;
  card._query = "First";
  const search = card._runSearch();
  assert.ok(card._searching);
  card._dialog = {kind: "media", row: {id: 123}};
  card._sent.add(123);
  card.hass = server("B");
  await card._connect();
  first.send(first.snapshot);
  deferred.resolve({results: [{id: 123}]});
  await search;
  assert.equal(card._entryId, "B");
  assert.equal(card._data.entry_id, "B");
  assert.equal(card._dialog, null);
  assert.equal(card._query, "");
  assert.equal(card._searchData, null);
  assert.equal(card._searching, false);
  assert.equal(card._sent.size, 0);
});

test("repeated reloads clear old data and keep the original subscription usable", async t => {
  const hass = server("A");
  const card = await connect(t, hass);
  for (const title of ["New", "Newer"]) {
    card._query = "Old";
    hass.send({entry_id: "A", reloading: true});
    assert.equal(card._data, null);
    assert.equal(card._query, "");
    hass.send({...hass.snapshot, title});
    assert.equal(card._data.title, title);
    assert.equal(card._error, null);
  }
});

test("the fastest unfinished request determines the refresh interval", () => {
  function interval(...progress) {
    return requestRefreshInterval({rows: progress.map(progress => ({progress}))});
  }
  const partial = {stage: "ready", partial: true};
  assert.equal(interval({stage: "ready"}, {stage: "reported"}, {stage: "multiple"}), 0);
  assert.equal(interval(partial), 60000);
  assert.equal(interval(partial, {stage: "downloading"}), 15000);
  assert.equal(interval({stage: "importing"}, partial), 15000);
  assert.equal(requestRefreshInterval({unavailable: 1, rows: []}), 60000);
  assert.equal(requestRefreshInterval({error: "offline"}), 45000);
});

test("a queued or downloaded Radarr movie blocks duplicates but leaves 4K separate", async t => {
  const radarr = {connected: true, data: {downloaded_movie_ids: [4], queue: {movie_progress: {7: 0}}}};
  const card = await connect(t, server("A", {radarr, seerr: {connected: true, data: {}}}));
  for (const id of [4, 7]) {
    const row = {id, media_type: "movie", media_status: 1};
    assert.ok(card._discoverStatus(row).blocked);
    assert.ok(card._discoverStatus(row).managerOnly);
    assert.equal(card._discoverStatus(row, true).blocked, false);
  }
  radarr.connected = false;
  assert.equal(card._discoverStatus({id: 4, media_type: "movie"}).blocked, false);
});

test("Jellyfin-only search opens the library and expired posters renew on the same page", async t => {
  const card = await connect(t, server("A", {jellyfin: {connected: true, data: {}}}));
  assert.equal(card._canSeeTab("seerr"), false);
  assert.match(card.shadowRoot.innerHTML, /Open library/i);
  const calls = [];
  card._ws = async (_, args) => {
    if (args.kind === "jellyfin_options") return {libraries: [], genres: []};
    calls.push(args);
    return {offset: args.offset, total: 130, page_size: 48, movies: []};
  };
  card._query = "Test";
  await card._runSearch();
  assert.equal(card._page, "jellyfin");
  assert.equal(calls[0].movie_query, "Test");
  await card._loadJellyfinPage(48);
  card._ensureJellyfinLibrary();
  assert.equal(calls.length, 2);
  card._jellyfinLibrary.loadedAt -= 56 * 60000;
  card._ensureJellyfinLibrary();
  assert.equal(calls.length, 3);
  assert.equal(calls[2].offset, 48);
  assert.equal(calls[2].movie_query, "Test");
});

test("artwork failures back off, then retry while the cover is still visible", async t => {
  const card = await connect(t, server("A", {jellystat: {connected: true, data: {}}}));
  card._visiblePlaybackCovers = () => ["poster"];
  let attempts = 0;
  card._ws = async () => {
    if (++attempts === 1) throw Error("offline");
    return {poster: "cover"};
  };
  await card._loadPlaybackPosters();
  await card._loadPlaybackPosters();
  assert.equal(attempts, 1);
  assert.ok(card._posterRetryAt.get("poster") > Date.now());
  card._posterRetryAt.set("poster", Date.now() - 1);
  await card._loadPlaybackPosters();
  assert.equal(card._playbackPosters.get("poster"), "cover");
  assert.equal(card._posterRetryAt.size, 0);
});

test("offline and never connected are distinct from healthy services", async t => {
  const service = {connected: false, last_success: "2026-01-02T03:04:05Z", data: {}};
  const card = await connect(t, server("A", {radarr: service}));
  assert.ok(card._canSeeTab("radarr"));
  assert.ok(card.shadowRoot.innerHTML.includes("Queue unavailable"));
  service.data.queue = {total: 0};
  card._render();
  assert.ok(card.shadowRoot.innerHTML.includes("Last known"));
  service.connected = true;
  card._render();
  assert.ok(!card.shadowRoot.innerHTML.includes("Last known"));
  service.connected = false;
  assert.match(lastUpdateText(service), /^Last updated /);
  assert.equal(lastUpdateText({...service, connected: true}), "");
  assert.equal(lastUpdateText({...service, data: null}), "");
});

test("changing the admin player clears the old TV, volume and wake controls", () => {
  const editor = AkurrCard.getConfigElement();
  editor._render = editor._emitConfig = () => {};
  editor._config = {jellyfin_device_id: "A", tv_volume_entity: "speaker", webos_tv_entity: "tv",
    tv_wake_automation: "wake", webos_app_source: "app", jellyfin_resume_profile: "viewer"};
  editor._change({target: {dataset: {key: "jellyfin_device_id"}, value: "B"}});
  assert.deepEqual(editor._config, {jellyfin_device_id: "B", jellyfin_resume_profile: "viewer"});
});
