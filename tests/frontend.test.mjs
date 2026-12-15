import test from "node:test";
import assert from "node:assert/strict";
import {esc,safeUrl,bytes,eta,percent,isLithuanian,feedMediaTitle,feedMediaInfo,copyText,mediaStatus,PAGES} from "../custom_components/akurr/frontend/helpers.js";
import {releaseIndexers, renderReleases, visibleReleases} from "../custom_components/akurr/frontend/library-dialogs.js";
import {filterLibraryRows} from "../custom_components/akurr/frontend/library-filters.js";
import {ratingProviderLinks} from "../custom_components/akurr/frontend/rating-providers.js";
import {renderDiscoverDetails} from "../custom_components/akurr/frontend/discover-view.js";
import {playbackReport, renderPlaybackStats} from "../custom_components/akurr/frontend/playback-stats.js";
import {renderTvPlayback} from "../custom_components/akurr/frontend/playback-view.js";
import {createDemoHass} from "../demo/demo-data.js";
import {execFileSync} from "node:child_process";
import {mkdtempSync, writeFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

// The card CSS plus a populated view can exceed the OS limit for a single data URL argument.
function renderInChrome(chrome, page) {
  const dir=mkdtempSync(join(tmpdir(),"akurr-layout-"));
  try {
    const file=join(dir,"card.html");
    writeFileSync(file,page);
    return execFileSync(chrome,["--headless","--disable-background-networking","--dump-dom",pathToFileURL(file).href],
      {encoding:"utf8",timeout:60000,stdio:"pipe"});
  } finally { rmSync(dir,{recursive:true,force:true}); }
}

test("titles are escaped before entering HTML",()=>{
  assert.equal(esc('<img src=x onerror="x">&\''),'&lt;img src=x onerror=&quot;x&quot;&gt;&amp;&#39;');
});
test("image and tracker links exclude credentials and executable URLs",()=>{
  for(const url of ["javascript:alert(1)","https://name:secret@tracker.test/a","https://tracker.test/a?apikey=secret","https://tracker.test/a?passkey=secret","//tracker.test/a"])
    assert.equal(safeUrl(url),"");
  assert.equal(safeUrl("https://torrent.ai/torrent/123"),"https://torrent.ai/torrent/123");
});
test("rating links use exact provider IDs or a safely encoded title search", () => {
  const movie = {id: 42, media_type: "movie", title: "Test & Film", year: 2025};
  const links = ratingProviderLinks(movie, {imdb_id: "tt34375721"}, {rottenTomatoesPath: "/m/test_film"});
  assert.deepEqual(links, {
    tmdb: "https://www.themoviedb.org/movie/42",
    imdb: "https://www.imdb.com/title/tt34375721/ratings/",
    "rotten-tomatoes": "https://www.rottentomatoes.com/m/test_film",
    metacritic: "https://www.metacritic.com/search/Test%20%26%20Film/",
    trakt: "https://trakt.tv/search/tmdb/42?id_type=movie",
  });
  const show = ratingProviderLinks({...movie, media_type: "tv"}, {}, {
    imdbId: "javascript:alert(1)", rottenTomatoesPath: "//outside.test/m/test_film",
  });
  assert.equal(show.tmdb, "https://www.themoviedb.org/tv/42");
  assert.equal(show.trakt, "https://trakt.tv/search/tmdb/42?id_type=show");
  assert.equal(show.imdb, "https://www.imdb.com/find/?q=Test%20%26%20Film%202025&s=tt");
  assert.equal(show["rotten-tomatoes"], "https://www.rottentomatoes.com/search?search=Test%20%26%20Film");
});
test("transfer values handle unknown, stalled and extreme measurements",()=>{
  assert.equal(bytes(undefined),"—");assert.equal(bytes(1024,true),"1 KiB/s");
  assert.equal(eta(8640000),"—");assert.equal(eta(61),"2 min");
  assert.equal(percent(-30),0);assert.equal(percent(120),100);
});
test("Lithuanian markers match languages without matching unrelated title fragments",()=>{
  for(const name of ["Movie LT/EN","Movie 2xLT","Movie.LTU.1080p","Movie.Lithuanian"])assert.ok(isLithuanian(name));
  for(const name of ["Salt.2010.EN","Walter.1080p","Movie.PL.EN"])assert.equal(isLithuanian(name),false);
});
test("Torrent.ai copy titles remove release details and preserve meaningful title numbers", () => {
  for (const [release, title, episodic] of [
    ["Back to the Future (1985) BDRip 1080p", "Back to the Future"],
    ["Before We Go (2014) LT/EN", "Before We Go"],
    ["Spider-Man: Brand New Day (2026) BD-Remux 1080p LT/RU/EN - LTSubs", "Spider-Man: Brand New Day"],
    ["The Dog Stars (2026) LT/RU/EN - LTSubs", "The Dog Stars"],
    ["The AI Doc: Or How I Became an Apocaloptimist (2026) WEB-DL 2160p LT/EN", "The AI Doc: Or How I Became an Apocaloptimist"],
    ["2001: A Space Odyssey (1968) BluRay 2160p", "2001: A Space Odyssey"],
    ["Blade Runner 2049 (2017) 1080p", "Blade Runner 2049"],
    ["1917.2019.1080p.BluRay", "1917"],
    ["Dune.Part.Two.2024.2160p.WEB-DL", "Dune Part Two"],
    ["Dr. Strangelove (1964)", "Dr. Strangelove"],
    ["The Simpsons.S38E10.1080p.WEB-DL.LT-EN", "The Simpsons", true],
    ["Time [2021] Season 1 1080p", "Time", true],
    ["Star Wars: Episode 1 (1999) 1080p", "Star Wars: Episode 1"],
  ]) assert.equal(feedMediaTitle(release, episodic), title);
  assert.deepEqual(feedMediaInfo("Modern.Family.2009.S02E03.WEB-DL.1080p.LT", true),
    {title: "Modern Family", year: "2009", season: 2});
  assert.deepEqual(feedMediaInfo("Simpsonai (1989) 2 sezonas LT/EN", true),
    {title: "Simpsonai", year: "1989", season: 2});
});

test("selection-based clipboard copy works on a local dashboard and restores focus", async () => {
  const events = [];
  const field = {style: {}, focus: () => events.push("focus"), select: () => events.push("select"), remove: () => events.push("remove")};
  const root = {
    ownerDocument: {createElement: () => field, execCommand: command => { events.push(command); return true; }},
    activeElement: {focus: () => events.push("restore")},
    append: () => events.push("append"),
  };
  assert.equal(await copyText(root, "Back to the Future"), true);
  assert.equal(field.value, "Back to the Future");
  assert.deepEqual(events, ["append", "focus", "select", "copy", "remove", "restore"]);
});
test("all requested service pages have unique identifiers",()=>{
  assert.equal(PAGES.length,8);assert.equal(new Set(PAGES.map(p=>p.id)).size,8);
  assert.equal(mediaStatus(5),"Available");assert.equal(mediaStatus(4),"Partly available");
});
test("preview controls update subscriptions and enforce the chosen preview role",async()=>{
  const hass=createDemoHass();let state;
  const unsubscribe=await hass.connection.subscribeMessage(s=>{state=s;});
  const first=state.services.qbittorrent.data.torrents[0];
  await hass.callWS({type:"akurr/action",action:"torrent",torrent_hash:first.hash,torrent_action:"pause"});
  assert.equal(state.services.qbittorrent.data.torrents[0].group,"paused");
  hass.setRole("viewer");assert.equal(state.permissions.manage,false);assert.equal(state.permissions.request,false);
  await assert.rejects(hass.callWS({type:"akurr/action",action:"torrent",torrent_hash:first.hash,torrent_action:"resume"}),/permission/);
  hass.toggleOffline();assert.equal(state.services.seerr.connected,false);assert.equal(state.services.radarr.connected,true);
  unsubscribe();
});

// Render the production component against a minimal DOM surface. This verifies
// templates and async actions; visual layout still needs a browser/HA check.
class TestElement {
  constructor(){
    this.isConnected = false;
    this.dataset = {};
    const properties = new Map();
    this.style = {
      setProperty: (key, value) => properties.set(key, value),
      removeProperty: key => properties.delete(key),
      getPropertyValue: key => properties.get(key) || "",
    };
  }
  attachShadow(){this.shadowRoot={innerHTML:"",activeElement:null,querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}};return this.shadowRoot;}
}
globalThis.HTMLElement=TestElement;
globalThis.HTMLInputElement=class extends TestElement{};
globalThis.HTMLImageElement=class extends TestElement{};
const registry=new Map();
globalThis.customElements={get:name=>registry.get(name),define:(name,value)=>registry.set(name,value)};
globalThis.window={customCards:[]};
globalThis.document={createElement:name=>registry.has(name)?new (registry.get(name))():new TestElement()};
const {AkurrCard}=await import("../custom_components/akurr/frontend/akurr-card.js");

async function connectedCard(){const card=new AkurrCard();card.setConfig({title:"Akurr"});card.hass=createDemoHass();await card._connect();return card;}

test("Akurr applies palette overrides and restores them after using the Home Assistant theme", () => {
  const card = new AkurrCard();
  const config = {accent: "#acdafe", colors: {background: "#152137", warning: "#f6b08c", panel: "invalid"}};
  card.setConfig(config);
  assert.equal(card.dataset.themeMode, "akurr");
  assert.equal(card.style.getPropertyValue("--om-bg"), "#152137");
  assert.equal(card.style.getPropertyValue("--om-accent"), "#acdafe");
  assert.equal(card.style.getPropertyValue("--om-warning"), "#f6b08c");
  assert.equal(card.style.getPropertyValue("--om-panel"), "");
  card.setConfig({...config, theme_mode: "home_assistant"});
  assert.equal(card.dataset.themeMode, "home_assistant");
  assert.equal(card.style.getPropertyValue("--om-bg"), "");
  assert.equal(card.style.getPropertyValue("--om-accent"), "");
  assert.equal(card.style.getPropertyValue("--om-warning"), "");
  card.setConfig(config);
  assert.equal(card.style.getPropertyValue("--om-bg"), "#152137");
  assert.equal(card.style.getPropertyValue("--om-accent"), "#acdafe");
  card.setConfig({colors: {accent: "#112233"}, accent: "#acdafe"});
  assert.equal(card.style.getPropertyValue("--om-accent"), "#112233");
  assert.equal(card.style.getPropertyValue("--om-bg"), "");
});

test("Appearance saves the theme choice, palette edits, and individual or full resets", () => {
  const editor = AkurrCard.getConfigElement();
  let saved;
  editor.dispatchEvent = event => { saved = event.detail.config; };
  editor.setConfig({accent: "#aabbcc", colors: {background: "#151c2d"}});
  const change = (dataset, value) => editor._change({target: {dataset, value}});
  const markup = () => editor.shadowRoot.innerHTML;
  assert.match(markup(), /data-settings-section="appearance"/);
  assert.match(markup(), /data-palette-color="accent" type="color" value="#aabbcc"/);
  change({paletteColor: "warning"}, "CCA966");
  assert.equal(saved.colors.warning, "#cca966");
  change({key: "theme_mode"}, "home_assistant");
  assert.equal(saved.theme_mode, "home_assistant");
  assert.equal(saved.colors.background, "#151c2d");
  assert.doesNotMatch(markup(), /data-palette-color=/);
  change({key: "theme_mode"}, "akurr");
  assert.match(markup(), /data-palette-color="warning" type="color" value="#cca966"/);
  change({paletteColor: "accent"}, "#ffabcc");
  assert.equal(saved.accent, undefined);
  assert.equal(saved.colors.accent, "#ffabcc");
  editor._setPaletteColor("warning", "");
  assert.equal(saved.colors.warning, undefined);
  editor._resetPalette();
  assert.equal(saved.colors, undefined);
  assert.match(markup(), /data-palette-color="accent" type="color" value="#b2edc6"/);
});

test("Play on TV uses the saved device and the selected Jellyfin movie version", async () => {
  const card = await connectedCard();
  const requests = [];
  const callWS = card._hass.callWS;
  const itemId = "c".repeat(32);
  const jellyfin = {connected: true, data: {}};
  card._data.services.jellyfin = jellyfin;
  card._hass.callWS = async message => {
    if (message.action !== "play_on_tv") return callWS(message);
    requests.push(message);
    return message.jellyfin_item ? {device: "LG TV"} : {movies: [{id: itemId, filename: "Lithuanian edition.mkv"}]};
  };
  const tvConfig = {jellyfin_device_id: "lg-device", webos_tv_entity: "media_player.lg_tv", webos_app_source: "Jellyfin"};
  card.setConfig(tvConfig);
  try {
    await card._loadLibrary("radarr");
    const movie = card._libraries.radarr.find(row => row.has_file);
    await card._openLibrary(movie, "radarr");
    assert.match(card.shadowRoot.innerHTML, /data-action="play-on-tv"/);
    await card._playOnTv();
    assert.match(card.shadowRoot.innerHTML, /Lithuanian edition.mkv/);
    assert.deepEqual(requests[0], {
      type: "akurr/action", entry_id: "akurr-demo", action: "play_on_tv", tmdb_id: movie.tmdb_id,
      device_id: "lg-device", tv_entity: "media_player.lg_tv", app_source: "Jellyfin",
    });
    card._change({target: {dataset: {change: "tv-movie"}, value: itemId}});
    await card._playOnTv();
    assert.equal(requests[1].jellyfin_item, itemId);
    assert.match(card.shadowRoot.innerHTML, /Play command sent to LG TV/);
    card.setConfig({...tvConfig, tv_wake_automation: "automation.wake_lg_tv"});
    await card._playOnTv();
    assert.equal(requests[2].wake_automation, "automation.wake_lg_tv");
    card.setConfig({...tvConfig, tv_wake_automation: "automation.wake_lg_tv", wake_tv_on_play: false});
    await card._playOnTv();
    assert.equal(requests[3].wake_tv, false);
    assert.equal(requests[3].wake_automation, undefined);
    await card._openMedia({id: movie.tmdb_id, title: movie.title, media_type: "movie", media_status: 5});
    assert.match(card.shadowRoot.innerHTML, /data-action="play-on-tv"/);
    card._hass.setRole("requester");
    card._data.services.jellyfin = jellyfin;
    card._render();
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="play-on-tv"/);
    await card._playOnTv();
    assert.equal(requests.length, 4);
  } finally {
    card.disconnectedCallback();
  }
});

test("the playback editor saves wake, volume and skip settings", async () => {
  const editor = AkurrCard.getConfigElement();
  const hass = createDemoHass();
  const automation = "automation.wake_lg_tv";
  hass.states[automation] = {entity_id: automation, state: "on", attributes: {friendly_name: "Wake LG TV"}};
  editor.setConfig({
    jellyfin_device_id: "demo-tv", webos_tv_entity: "media_player.lg_tv", webos_app_source: "Jellyfin",
  });
  editor.hass = hass;
  await editor._load();
  let saved;
  editor.dispatchEvent = event => { saved = event.detail.config; };

  assert.match(editor.shadowRoot.innerHTML, /data-key="wake_tv_on_play" checked/);
  assert.match(editor.shadowRoot.innerHTML, /Wake LG TV/);
  assert.match(editor.shadowRoot.innerHTML, /Use TV power action/);
  editor._change({target: {dataset: {key: "tv_wake_automation"}, value: automation}});
  assert.equal(saved.tv_wake_automation, automation);

  editor._change({target: {dataset: {key: "wake_tv_on_play"}, type: "checkbox", checked: false}});
  assert.equal(saved.wake_tv_on_play, false);
  assert.equal(saved.tv_wake_automation, automation);
  assert.doesNotMatch(editor.shadowRoot.innerHTML, /data-key="tv_wake_automation"/);

  editor._change({target: {dataset: {key: "wake_tv_on_play"}, type: "checkbox", checked: true}});
  assert.match(editor.shadowRoot.innerHTML, /value="automation[.]wake_lg_tv" selected/);
  assert.match(editor.shadowRoot.innerHTML, /data-key="jellyfin_resume_profile"[\s\S]*Erin/);
  editor._change({target: {dataset: {key: "jellyfin_resume_profile"}, value: "c".repeat(32)}});
  assert.equal(saved.jellyfin_resume_profile, "c".repeat(32));
  editor._change({target: {dataset: {key: "jellyfin_resume_profile"}, value: ""}});
  assert.equal(saved.jellyfin_resume_profile, undefined);

  assert.match(editor.shadowRoot.innerHTML, /data-key="tv_volume_entity"[\s\S]*Use selected TV/);
  editor._change({target: {dataset: {key: "tv_volume_entity"}, value: "media_player.demo_tv"}});
  assert.equal(saved.tv_volume_entity, "media_player.demo_tv");
  editor._change({target: {dataset: {key: "tv_volume_entity"}, value: ""}});
  assert.equal(saved.tv_volume_entity, undefined);

  assert.match(editor.shadowRoot.innerHTML, /data-key="jellyfin_skip_back_seconds"\s+value="10"/);
  assert.match(editor.shadowRoot.innerHTML, /data-key="jellyfin_skip_forward_seconds"\s+value="30"/);
  editor._change({target: {dataset: {key: "jellyfin_skip_back_seconds"}, value: "15"}});
  editor._change({target: {dataset: {key: "jellyfin_skip_forward_seconds"}, value: "60"}});
  assert.equal(saved.jellyfin_skip_back_seconds, 15);
  assert.equal(saved.jellyfin_skip_forward_seconds, 60);
  const invalid = {dataset: {key: "jellyfin_skip_back_seconds"}, value: "0"};
  editor._change({target: invalid});
  assert.equal(saved.jellyfin_skip_back_seconds, 10);
  assert.equal(invalid.value, "10");
});

test("the production card renders every service page and the full libraries",async()=>{
  const card=await connectedCard();
  try{
    for(const page of PAGES){card._nav(page.id);assert.ok(card.shadowRoot.innerHTML.includes(`data-page="${page.id}"`));assert.ok(card.shadowRoot.innerHTML.includes('aria-current="page"'));}
    card._managerTabs.radarr = "library";
    card._nav("radarr");
    await card._loadLibrary("radarr");
    assert.ok(card.shadowRoot.innerHTML.includes("Dune: Part Two"));
    card._managerTabs.sonarr = "missing";
    card._nav("sonarr");
    await card._loadLibrary("sonarr");
    assert.ok(card.shadowRoot.innerHTML.includes("series with missing monitored episodes"));
  }finally{card.disconnectedCallback();}
});

test("Jellyfin category filters open movie details and play the library item", async () => {
  const card = await connectedCard();
  const libraryId = "b".repeat(32), genreId = "2".repeat(32);
  const playback = [];
  const callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.action === "play_on_tv") playback.push(message);
    return callWS(message);
  };
  card.setConfig({jellyfin_device_id: "demo-tv", jellyfin_categories: [
    {name: "Lithuanian animation", library_id: libraryId, genre_id: genreId},
  ]});
  try {
    card._nav("jellyfin");
    await card._selectJellyfinCategory(0);
    const state = card._jellyfinLibrary;
    assert.equal(state.page.total, 1);
    assert.match(card.shadowRoot.innerHTML, /Lithuanian animation/);
    const movie = state.page.movies[0];
    assert.equal(movie.title, "The Wild Robot");
    await card._openJellyfinMovie(movie);
    assert.match(card.shadowRoot.innerHTML, /102 min/);
    assert.match(card.shadowRoot.innerHTML, /Lithuanian, English/);
    assert.match(card.shadowRoot.innerHTML, /<dt>File size<\/dt><dd>4\.7 GiB<\/dd>/);
    await card._playOnTv();
    assert.equal(playback[0].jellyfin_item, movie.id);
    assert.equal(playback[0].tmdb_id, undefined);
    card._closeDialog();
    await card._selectJellyfinCategory("all");
    assert.equal(state.page.total, 8);
    assert.equal(state.libraryId, "");
    assert.equal(state.genreId, "");
  } finally {
    card.disconnectedCallback();
  }
});

test("Jellyfin offers a title search when Seerr fails or the TV show has no TMDB ID", async () => {
  const card = await connectedCard();
  const movie = {id: "a".repeat(32), title: 'The 12 Dates & "More"', year: 2026};
  const show = {id: "b".repeat(32), title: "Test show", year: 2018, seasons: []};
  const callWS = card._hass.callWS, requests = [];
  card._hass.callWS = async message => {
    if (message.kind === "jellyfin_movie") return {...movie, tmdb_id: 123};
    if (message.kind === "jellyfin_show") return show;
    if (message.kind === "seerr_details") {
      requests.push(message.media_id);
      throw new Error("Offline");
    }
    return callWS(message);
  };
  const query = () => {
    const html = card.shadowRoot.innerHTML;
    assert.doesNotMatch(html, /Watch trailer|<iframe/);
    assert.match(html, /Find trailer/);
    return new URL(html.match(/class="button discover-trailer" href="([^"]+)"/)[1]).searchParams.get("search_query");
  };
  try {
    card._nav("jellyfin");
    await card._openJellyfinMovie(movie);
    assert.equal(query(), 'The 12 Dates & "More" 2026 movie official trailer');
    await card._openJellyfinShow(show);
    assert.equal(query(), "Test show 2018 TV series official trailer");
    assert.deepEqual(requests, [123]);
  } finally { card.disconnectedCallback(); }
});

test("Jellyfin shows local movie versions before loading the Seerr title credits and ratings", async () => {
  const card = await connectedCard();
  const url = "https://image.tmdb.org/t/p/w185/test-actor.jpg";
  const credits = Promise.withResolvers();
  const requested = Promise.withResolvers();
  const metadataRequests = [];
  const callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (["seerr_details", "ratings", "radarr_ratings"].includes(message.kind)) metadataRequests.push(message);
    if (message.kind === "seerr_details") {
      requested.resolve();
      return credits.promise;
    }
    return callWS(message);
  };
  card.setConfig({jellyfin_device_id: "demo-tv"});
  try {
    card._nav("jellyfin");
    await card._loadJellyfinPage();
    const movie = card._jellyfinLibrary.page.movies.find(row => row.title === "Dune: Part Two");
    const opening = card._openJellyfinMovie(movie);
    await requested.promise;
    let html = card.shadowRoot.innerHTML;
    assert.match(html, /Movie files/);
    assert.match(html, /1080p Blu-ray[\s\S]*6\.5 GiB[\s\S]*4K Blu-ray[\s\S]*24 GiB/);
    assert.match(html, /Denis Villeneuve/);
    assert.match(html, /Paul Atreides/);
    assert.match(html, /data-action="play-on-tv"/);
    assert.doesNotMatch(html, /Find trailer|Watch trailer/);
    credits.resolve({
      youtube_trailer_id: "Way9Dexny3w",
      directors: ["Denis Villeneuve"], tmdb_score: 8.1, imdb_id: "tt15239678",
      cast: [{name: "Actor & Actor", character: "Role <one>", portrait: url}],
    });
    await opening;
    html = card.shadowRoot.innerHTML;
    assert.deepEqual(metadataRequests.map(message => [message.kind, message.media_id]), [
      ["seerr_details", 693134], ["ratings", 693134], ["radarr_ratings", 693134],
    ]);
    assert.match(html, /Actor &amp; Actor[\s\S]*Role &lt;one&gt;/);
    assert.match(html, /href="https:\/\/www\.youtube\.com\/watch\?v=Way9Dexny3w" target="_blank" rel="noopener noreferrer"/);
    assert.match(html, /Watch trailer for Dune: Part Two on YouTube/);
    assert.doesNotMatch(html, /Find trailer/);
    assert.ok(html.includes(`src="${url}"`));
    assert.match(html, /aria-label="TMDB 8\.1\/10, opens in a new tab"/);
    assert.match(html, /aria-label="Rotten Tomatoes critics 91%, opens in a new tab"/);
    assert.match(html, /aria-label="Metacritic 79\/100, opens in a new tab"/);
    assert.doesNotMatch(html, /data-change="request-4k"/);
  } finally {
    credits.resolve({});
    card.disconnectedCallback();
  }
});

test("Jellyfin collapses filters and orders the filtered library with a separate Recently added toggle", async () => {
  const card = await connectedCard();
  const requests = [];
  const callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (["jellyfin_movies", "jellyfin_shows"].includes(message.kind)) requests.push(message);
    return callWS(message);
  };
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const change = (key, value) => card._change({target: {dataset: {change: key}, value}});
  const html = () => card.shadowRoot.innerHTML;
  const genreId = "4".repeat(32);
  try {
    card._nav("jellyfin");
    await card._loadJellyfinPage();
    assert.match(html(), /data-action="toggle-jellyfin-filters" aria-expanded="false"/);
    assert.doesNotMatch(html(), /id="jellyfin-filters"/);
    const requestCount = requests.length;
    click("toggle-jellyfin-filters");
    assert.match(html(), /id="jellyfin-filters"/);
    assert.doesNotMatch(html(), /<option value="added"/);
    assert.equal(requests.length, requestCount);

    await change("jellyfin-genre", genreId);
    await change("jellyfin-sort", "rating");
    assert.equal(card._jellyfinLibrary.page.movies[0].title, "Interstellar");
    await click("jellyfin-recent");
    assert.match(html(), /data-action="jellyfin-recent" aria-pressed="true"/);
    assert.match(html(), /data-change="jellyfin-sort" disabled/);
    assert.equal(requests.at(-1).movie_sort, "added");
    assert.equal(requests.at(-1).genre_id, genreId);
    assert.equal(requests.at(-1).offset, 0);
    assert.equal(card._jellyfinLibrary.page.movies[0].title, "Dune: Part Two");

    click("toggle-jellyfin-filters");
    assert.match(html(), /aria-expanded="false">Filters<span class="count-badge">2/);
    click("jellyfin-view", {mediaType: "tv"});
    await card._loadJellyfinPage();
    assert.equal(requests.at(-1).movie_sort, "title");
    assert.equal(requests.at(-1).kind, "jellyfin_shows");
    await click("jellyfin-recent");
    assert.equal(requests.at(-1).movie_sort, "added");
    click("jellyfin-view", {mediaType: "movie"});
    await click("jellyfin-recent");
    assert.match(html(), /data-action="jellyfin-recent" aria-pressed="false"/);
    assert.equal(requests.at(-1).movie_sort, "rating");
    assert.equal(card._jellyfinLibrary.page.movies[0].title, "Interstellar");

    click("toggle-jellyfin-filters");
    await click("reset-jellyfin-filters");
    assert.equal(requests.at(-1).movie_sort, "title");
    assert.equal(requests.at(-1).genre_id, undefined);
    assert.equal(card._jellyfinLibrary.page.total, 8);
  } finally {
    card.disconnectedCallback();
  }
});

test("the TV remote keeps the title and controls outside the collapsed stream details", () => {
  const tv = {
    id: "session", item_id: "movie", title: "Movie & more", paused: true, can_seek: true,
    device: "Living room TV", user: "Viewer", client: "Jellyfin for webOS", method: "Direct Play",
    position: 180, duration: 720, video: {mode: "direct", source: {codec: "h264", height: 1080}},
  };
  const markup = renderTvPlayback(tv, {showCover: true, volume: {level: 4, set: true, muted: false}});
  const [player, info] = markup.split('<details class="tv-details"');
  assert.match(player, /Movie &amp; more/);
  assert.match(player, /Paused/);
  assert.match(player, /data-control="resume"[^>]+aria-label="Resume"/);
  assert.match(player, /aria-valuetext="3:00 of 12:00"[^>]+--tv-fill:25%/);
  assert.match(player, /data-change="tv-volume"[^>]+--tv-fill:4%/);
  assert.match(player, /aria-label="Mute"/);
  assert.match(player, /data-control="stop"[^>]+aria-label="Stop playback"/);
  assert.doesNotMatch(player, /previous_episode|next_episode|H264|Viewer|webOS/);
  assert.match(info, /^[^>]*data-preserve-open>/);
  assert.doesNotMatch(info.split(">")[0], /\sopen\b/);
  assert.match(info, /<summary[^>]*>[\s\S]+Living room TV[\s\S]+Direct Play[\s\S]+Stream details[\s\S]*<\/summary>/);
  assert.match(info, /Viewer · Jellyfin for webOS[\s\S]*H264 · 1080p/);
});

test("the audio menu handles sparse indexes, duplicate labels, unsupported players and untrusted titles", () => {
  const tracks = [{index: 0, label: "English & <notes>"}, {index: 6, label: "English & <notes>"}];
  const session = {title: "Film", audio_tracks: tracks, audio_index: 0, audio_revision: "a".repeat(64)};
  const enabled = renderTvPlayback(session, {});
  assert.match(enabled, /<option value="0" selected>English &amp; &lt;notes&gt; · Track 0/);
  assert.match(enabled, /<option value="6">English &amp; &lt;notes&gt; · Track 6/);
  assert.doesNotMatch(enabled, /<notes>|<select[^>]*disabled/);
  assert.doesNotMatch(renderTvPlayback({...session, audio_tracks: tracks.slice(0, 1)}, {}), /tv-audio/);
  assert.match(renderTvPlayback({...session, audio_revision: null}, {}), /<select[^>]*disabled[\s\S]*Jellyfin app on your TV/);
  assert.match(renderTvPlayback({...session, audio_index: null}, {}), /disabled selected>Choose a track/);
  assert.match(renderTvPlayback(session, {readError: "offline"}), /<select[^>]*disabled/);
});

test("TV audio changes wait for the playing session, work without seeking and recover on timeout", async () => {
  const card = await connectedCard();
  const callWS = card._hass.callWS;
  const actions = [];
  let playing = {id: "tv-session", item_id: "c".repeat(32), title: "Movie", can_seek: false, paused: true,
    audio_tracks: [{index: 1, label: "English"}, {index: 4, label: "Lithuanian"}],
    audio_index: 1, audio_revision: "a".repeat(64)};
  let reject = false;
  card._hass.callWS = async message => {
    if (message.kind === "tv_playback_status") return playing;
    if (message.action === "tv_playback_control") {
      actions.push(message);
      if (reject) throw new Error("Audio change failed");
      return {ok: true};
    }
    return callWS(message);
  };
  const choose = (value, revision = playing.audio_revision) =>
    card._change({target: {dataset: {change: "tv-audio", revision}, value}});
  try {
    card.setConfig({jellyfin_device_id: "demo-tv"});
    card.isConnected = true;
    card._nav("jellyfin");
    const state = card._tvPlaybackRefresh;
    const refresh = () => { clearTimeout(state.timer); return card._refreshTvPlayback(state); };
    await new Promise(resolve => setImmediate(resolve));
    await choose("1");
    await choose("5");
    await choose("4", "stale");
    assert.equal(actions.length, 0);
    await choose("4");
    assert.deepEqual(actions[0], {
      type: "akurr/action", entry_id: "akurr-demo", device_id: "demo-tv", action: "tv_playback_control",
      jellyfin_item: playing.item_id, playback_session: playing.id, playback_control: "set_audio",
      audio_index: 4, audio_revision: playing.audio_revision,
    });
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /Switching audio/);
    await choose("4");
    assert.equal(actions.length, 1);
    playing = {...playing, audio_index: 4};
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /value="4" selected>Lithuanian/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Switching audio/);
    await choose("1");
    state.audioSwitch.until = Date.now() - 1;
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /did not confirm/);
    assert.match(card.shadowRoot.innerHTML, /value="4" selected>Lithuanian/);
    reject = true;
    await choose("1");
    assert.match(card.shadowRoot.innerHTML, /Audio change failed/);
    assert.equal(state.audioSwitch, null);
    reject = false;
    await choose("1");
    playing = null;
    await refresh();
    assert.equal(state.audioSwitch, null);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /tv-audio" data-|Switching audio/);
  } finally {
    card.isConnected = false;
    card.disconnectedCallback();
  }
});

test("one collapsed Audio & subtitles row handles a single subtitle, Off and separate TV capabilities", () => {
  const session = {title: "Film", method: "Direct Play", device: "TV", client: "webOS",
    subtitle_tracks: [{index: 0, label: "Lithuanian <CC>"}], subtitle_index: -1,
    subtitle_revision: "b".repeat(64), audio_label: "English & <notes>"};
  const onlySubtitles = renderTvPlayback(session, {});
  assert.match(onlySubtitles, /data-live-key="tv-tracks" data-preserve-open>[\s\S]*Audio &amp; subtitles/);
  assert.match(onlySubtitles, /English &amp; &lt;notes&gt;[\s\S]*<option value="-1" selected>Off<\/option><option value="0">Lithuanian &lt;CC&gt;/);
  assert.doesNotMatch(onlySubtitles, /data-change="tv-audio"|<CC>|<notes>|<select[^>]*disabled/);
  const both = renderTvPlayback({...session, audio_index: 1, audio_revision: "a".repeat(64),
    audio_tracks: [{index: 1, label: "English"}, {index: 4, label: "French"}], subtitle_revision: null}, {});
  const [tracks, info] = both.split("</details>");
  assert.equal((both.match(/<details/g) || []).length, 2);
  assert.match(tracks, /data-change="tv-audio"[^>]*>[\s\S]*data-change="tv-subtitle"[^>]*disabled[\s\S]*Change subtitles in the Jellyfin app on your TV/);
  assert.doesNotMatch(tracks, /data-change="tv-audio"[^>]*disabled/);
  assert.match(info, /data-live-key="stream-info"[\s\S]*Direct Play/);
  assert.doesNotMatch(renderTvPlayback({...session, subtitle_tracks: []}, {}), /tv-tracks/);
});

test("TV subtitles support Off, reject stale selections and follow the assigned TV without changing audio", async () => {
  const card = await connectedCard();
  const callWS = card._hass.callWS;
  const actions = [];
  let playing = {id: "tv-session", item_id: "c".repeat(32), title: "Movie", can_seek: false, paused: true,
    audio_tracks: [{index: 1, label: "English"}, {index: 4, label: "Lithuanian"}],
    audio_index: 1, audio_revision: "a".repeat(64), subtitle_index: -1, subtitle_revision: "b".repeat(64),
    subtitle_tracks: [{index: 7, label: "Lithuanian"}]};
  card._hass.callWS = async message => {
    if (message.kind === "tv_playback_status") return playing;
    if (message.action === "tv_playback_control") {
      actions.push(message);
      return {ok: true};
    }
    return callWS(message);
  };
  const choose = (value, revision = playing.subtitle_revision) =>
    card._change({target: {dataset: {change: "tv-subtitle", revision}, value}});
  try {
    card.setConfig({jellyfin_device_id: "demo-tv"});
    card.isConnected = true;
    card._nav("jellyfin");
    const state = card._tvPlaybackRefresh;
    const refresh = () => { clearTimeout(state.timer); return card._refreshTvPlayback(state); };
    await new Promise(resolve => setImmediate(resolve));
    await choose("-1");
    await choose("-2");
    await choose("4");
    await choose("7", "stale");
    assert.equal(actions.length, 0);
    await choose("7");
    await choose("7");
    const command = {type: "akurr/action", entry_id: "akurr-demo", device_id: "demo-tv", action: "tv_playback_control",
      jellyfin_item: playing.item_id, playback_session: playing.id, playback_control: "set_subtitle",
      subtitle_index: 7, subtitle_revision: playing.subtitle_revision};
    assert.deepEqual(actions, [command]);
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /Switching subtitles/);
    playing = {...playing, subtitle_index: 7};
    await refresh();
    assert.equal(state.subtitleSwitch, null);
    assert.match(card.shadowRoot.innerHTML, /value="1" selected>English[\s\S]*value="7" selected>Lithuanian/);
    await choose("-1");
    assert.deepEqual(actions[1], {...command, subtitle_index: -1});
    playing = {...playing, subtitle_index: -1};
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /value="-1" selected>Off/);
    await choose("7");
    state.subtitleSwitch.until = Date.now() - 1;
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /Check the subtitle track on your TV/);
    assert.match(card.shadowRoot.innerHTML, /value="-1" selected>Off/);
    await choose("7");
    playing = {...playing, subtitle_revision: "f".repeat(64)};
    await refresh();
    assert.equal(state.subtitleSwitch, null);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Switching subtitles/);
  } finally {
    card.isConnected = false;
    card.disconnectedCallback();
  }
});

test("episode controls flank the skips and play button, including with missing TV capabilities", () => {
  const tv = {id: "tv", title: "Series", series_id: "show", episode: "S01E01", position: 0, duration: 3600};
  const markup = renderTvPlayback(tv, {
    episodeChoices: {next: {title: 'A "special" episode'}}, skipBack: 1, skipForward: 120,
    volume: {muted: true, error: "Could not unmute"},
  });
  assert.deepEqual([...markup.matchAll(/data-control="([^"]+)"/g)].map(match => match[1]),
    ["stop", "previous_episode", "skip_back", "pause", "skip_forward", "next_episode", "volume_mute"]);
  assert.match(markup, /aria-label="Previous episode"[^>]+disabled/);
  assert.match(markup, /aria-label="Next episode"[^>]+title="A &quot;special&quot; episode"/);
  assert.match(markup, /aria-label="Skip back 1 second" disabled/);
  assert.match(markup, /aria-label="Skip forward 120 seconds" disabled/);
  assert.match(markup, /role="progressbar"/);
  assert.match(markup, /aria-label="Unmute"/);
  assert.match(markup, /role="alert">Could not unmute/);
  assert.doesNotMatch(markup, /<details|data-change="tv-seek"|data-change="tv-volume"|playback-cover/);
  const sparse = renderTvPlayback({title: "Stream", device: "Bedroom TV"}, {});
  assert.doesNotMatch(sparse, /<details|data-action="tv-volume"|NaN|undefined|tv-timeline/);
  assert.match(sparse, /Bedroom TV/);
});

test("TV power requires a fresh confirmation for the paired screen, with cancel and double-click protection", async () => {
  const card = await connectedCard();
  const entity = "media_player.demo_tv";
  const config = {jellyfin_device_id: "demo-tv", webos_tv_entity: entity, tv_volume_entity: "media_player.soundbar"};
  const callWS = card._hass.callWS;
  const actions = [];
  let session = {id: "tv-session", item_id: "a".repeat(32), title: "Movie", can_seek: false, paused: true};
  let fail = false;
  card._hass.callWS = async message => {
    if (message.kind === "tv_playback_status") return session;
    if (message.action === "tv_playback_control") {
      actions.push(message);
      if (fail) throw new Error("TV permission denied");
      return {ok: true};
    }
    return callWS(message);
  };
  const click = action => card._click({target: {closest: () => ({dataset: {action}})}});
  try {
    card.setConfig(config);
    card.isConnected = true;
    card._nav("jellyfin");
    const state = card._tvPlaybackRefresh;
    const refresh = () => {clearTimeout(state.timer); return card._refreshTvPlayback(state);};
    await new Promise(resolve => setImmediate(resolve));
    assert.match(card.shadowRoot.innerHTML, /aria-label="Turn off TV"/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="tv-power-confirm"/);
    await click("tv-power-confirm");
    await click("tv-power");
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /Turn off Living room TV\?[\s\S]*>Cancel<[\s\S]*data-action="tv-power-confirm"/);
    await click("tv-power-cancel");
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Turn off Living room TV\?/);
    await click("tv-power-confirm");
    await click("tv-power");
    state.powerPrompt.expires = Date.now() - 1;
    await click("tv-power-confirm");
    await click("tv-power");
    session = {...session, item_id: "b".repeat(32)};
    await refresh();
    assert.equal(state.powerPrompt, null);
    await click("tv-power-confirm");
    await click("tv-power");
    card._hass.states[entity].state = "off";
    await click("tv-power-confirm");
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="tv-power"/);
    card._hass.states[entity].state = "on";
    await click("tv-power");
    card.setConfig({...config, webos_tv_entity: undefined});
    await click("tv-power-confirm");
    assert.equal(actions.length, 0);
    card.setConfig(config);
    fail = true;
    await click("tv-power");
    await click("tv-power-confirm");
    assert.match(card.shadowRoot.innerHTML, /TV permission denied/);
    await click("tv-power-confirm");
    assert.equal(actions.length, 1);
    fail = false;
    await click("tv-power");
    await Promise.all([click("tv-power-confirm"), click("tv-power-confirm")]);
    assert.equal(actions.length, 2);
    assert.deepEqual(actions[1], {type: "akurr/action", entry_id: "akurr-demo", device_id: "demo-tv",
      action: "tv_playback_control", jellyfin_item: session.item_id, playback_session: session.id,
      playback_control: "turn_off", confirmed_tv: entity});
    assert.match(card.shadowRoot.innerHTML, /Turning off TV/);
    session = null;
    await refresh();
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="tv-power"|Turning off TV/);
  } finally {
    card.isConnected = false;
    card.disconnectedCallback();
  }
});

test("power uses the paired television only and hides for unsupported, unpaired and unavailable screens", async () => {
  const card = await connectedCard();
  const entity = "media_player.demo_tv";
  const screen = card._hass.states[entity];
  try {
    card.setConfig({jellyfin_device_id: "demo-tv", tv_volume_entity: entity});
    assert.equal(card._tvPowerTarget(), null);
    card.setConfig({jellyfin_device_id: "demo-tv", webos_tv_entity: entity});
    for (const state of ["off", "unavailable", "unknown", "standby"]) {
      screen.state = state;
      assert.equal(card._tvPowerTarget(), null);
    }
    screen.state = "on";
    screen.attributes.supported_features = 4;
    assert.equal(card._tvPowerTarget(), null);
    screen.attributes.supported_features = 256;
    assert.equal(card._tvPowerTarget().entity, entity);
    card._data.permissions.manage = false;
    assert.equal(card._tvPowerTarget(), null);
    const assigned = "media_player.bedroom";
    card._data.assigned_tv = {jellyfin_device_id: "member-tv", tv_power_entity: assigned};
    card._hass.states[assigned] = {state: "on", attributes: {supported_features: 256, friendly_name: "Bedroom <TV>"}};
    assert.equal(card._tvPowerTarget().entity, assigned);
    const markup = renderTvPlayback({title: "Film"}, {power: card._tvPowerTarget(), confirmOff: true});
    assert.match(markup, /Turn off Bedroom &lt;TV&gt;\?/);
    assert.doesNotMatch(markup, /Bedroom <TV>|Living room TV/);
  } finally {
    card.disconnectedCallback();
  }
});

test("the TV remote fits narrow cards and keeps play centred with volume on either layout", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const remote = renderTvPlayback({
    title: "Test show", episode: "S01E01 · Pilot", series_id: "series", device: "Living room TV",
    duration: 7200, position: 1800, can_seek: true, client: "Jellyfin", method: "Direct Play",
    audio_revision: "a".repeat(64), audio_index: 1,
    audio_tracks: [{index: 1, label: "A very long audio description".repeat(6)}, {index: 3, label: "Lithuanian"}],
    subtitle_revision: "b".repeat(64), subtitle_index: 8,
    subtitle_tracks: [{index: 8, label: "A long subtitle label".repeat(8)}],
    video: {mode: "direct", source: {codec: "hevc", height: 1080}},
  }, {showCover: true, volume: {level: 4, muted: false, set: true},
    power: {name: "Living room TV".repeat(6)}, confirmOff: true});
  // Measure the production HTML and container queries in an isolated shadow root.
  const page = `<!doctype html><div id="host"></div><script>
    const host = document.getElementById("host");
    const root = host.attachShadow({mode:"open"});
    root.innerHTML = ${JSON.stringify(`<style>${styles}</style><div class="tv-playback">${remote}</div>`)};
    const get = selector => root.querySelector(selector);
    const rect = selector => get(selector).getBoundingClientRect();
    const results = [248, 280, 340, 460, 598, 610, 710, 860].map(width => {
      host.style.width = width + "px";
      const panel = rect(".tv-player");
      const play = rect(".tv-play");
      const stop = rect(".tv-stop");
      const power = rect(".tv-power");
      const cancel = rect('[data-action="tv-power-cancel"]');
      const turnOff = rect('[data-action="tv-power-confirm"]');
      const volume = rect(".tv-volume");
      const buttons = [...root.querySelectorAll(".tv-transport button")].map(b => b.getBoundingClientRect());
      const tracks = get(".tv-tracks");
      const info = get('[data-live-key="stream-info"]');
      const closed = [tracks, info].every(row => !row.open && row.offsetHeight === row.querySelector("summary").offsetHeight);
      tracks.querySelector("summary").click();
      const tracksOpen = tracks.open && !info.open && rect(".tv-player").height > panel.height;
      info.querySelector("summary").click();
      const expanded = tracksOpen && tracks.open && info.open && rect(".tv-diagnostics").height > 0;
      const fits = get(".tv-player").scrollWidth <= panel.width &&
        ["tv-audio", "tv-subtitle"].every(id => {
          const menu = rect('[data-change="' + id + '"]');
          return menu.height >= 44 && menu.left >= panel.left && menu.right <= panel.right;
        }) &&
        stop.width >= 44 && stop.height >= 44 && stop.bottom <= rect(".tv-timeline").top &&
        power.width >= 44 && power.height >= 44 && power.left >= stop.right && power.right <= panel.right &&
        cancel.height >= 44 && turnOff.height >= 44 && cancel.right <= turnOff.left && turnOff.right <= panel.right &&
        stop.left >= rect(".tv-header").right && (width < 600 || stop.left >= volume.right) &&
        buttons.every((b, i) =>
          b.width >= 40 && b.height >= 44 && (!i || b.left >= buttons[i-1].right));
      info.open = false;
      tracks.open = false;
      return {width, height:panel.height, fits, expanded, closed,
        centred:Math.abs(play.left + play.width/2 - panel.left - panel.width/2) < 1,
        volumeFits:rect(".tv-volume input").width >= 40 &&
          (width < 600 ? volume.top >= play.bottom : volume.bottom <= rect(".tv-timeline").top)};
    });
    document.body.textContent = JSON.stringify(results);
  </script>`;
  const output = renderInChrome(chrome, page);
  const sizes = JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null");
  assert.equal(sizes?.length, 8);
  t.diagnostic(sizes.map(({width, height}) => `Remote ${width} × ${height}`).join(", "));
  assert.deepEqual(sizes.filter(s => !s.fits || !s.centred || !s.volumeFits || !s.closed || !s.expanded), []);
});

test("the library and movie dialog show the live TV remote with seeking and volume", async () => {
  const card = await connectedCard();
  const callWS = card._hass.callWS;
  const callService = card._hass.callService;
  const itemId = "1".padStart(32, "0");
  const coverPath = `/api/akurr/akurr-demo/jellyfin/posters/${itemId}?authSig=`;
  const entity = "media_player.demo_tv";
  const requests = [], reads = [], services = [];
  let playing = null;
  card.setConfig({jellyfin_device_id: "demo-tv", webos_tv_entity: entity, jellyfin_resume_profile: "c".repeat(32)});
  card._hass.callService = (...args) => { services.push(args); return callService(...args); };
  card._hass.callWS = async message => {
    if (message.kind === "tv_playback_status") {
      reads.push(message);
      if (!playing) return null;
      const {poster, ...session} = playing;
      return message.cached_poster_id === session.poster_id ? session : {...session, poster};
    }
    if (message.action === "play_on_tv") return {device: "Living room TV", item_id: itemId};
    if (message.action === "tv_playback_control") {
      requests.push(message);
      if (message.playback_control === "stop") playing = null;
      if (message.playback_control === "pause") playing = {...playing, paused: true};
      if (message.playback_control === "resume") playing = {...playing, paused: false};
      if (message.playback_control === "seek") playing = {...playing, position: message.position_seconds};
      return {ok: true};
    }
    return callWS(message);
  };
  const click = control => card._click({target: {closest: () => ({dataset: {action: "tv-playback-control", control}})}});
  const refresh = async () => {
    const state = card._tvPlaybackRefresh;
    clearTimeout(state.timer);
    await card._refreshTvPlayback(state);
  };
  try {
    card.isConnected = true;
    card._nav("jellyfin");
    await card._loadJellyfinResume(true);
    await card._openJellyfinMovie({id: itemId, title: "Dune: Part Two"});
    await card._playOnTv();
    assert.match(card.shadowRoot.innerHTML, /Starting on TV/);
    playing = {
      id: "current-tv-session", item_id: itemId, title: "Dune: Part Two", client: "Jellyfin for webOS",
      poster_id: itemId, poster: coverPath + "signed-poster",
      paused: false, can_seek: true, position: 72, duration: 5400, method: "Transcoding",
      video: {mode: "direct", source: {codec: "hevc", width: 1920, height: 1080}},
      audio: {mode: "transcoding", source: {codec: "dts"}, output: {codec: "aac", channels: 2}},
      stream_bitrate: 3600000, encoding_fps: 124, transcode_reasons: ["AudioCodecNotSupported"],
    };
    await refresh();
    const markup = card.shadowRoot.innerHTML;
    for (const label of [/Now playing on TV/, /Transcoding/, /DTS.*AAC/, /124 fps/, /data-tv-range-value>1:12<\/span>[\s\S]*?<span>1:30:00<\/span>/,
      /Skip back 10 seconds/, /Skip forward 30 seconds/, /data-control="pause"/, /data-change="tv-seek"/,
      /data-change="tv-volume"/, /aria-label="Volume down"/, /aria-label="Volume up"/, /24%/]) assert.match(markup, label);
    assert.ok(markup.includes(`src="${coverPath}signed-poster"`));
    assert.equal(reads.at(-1).cached_poster_id, undefined);
    assert.match(markup, /data-live-key="tv-library-playback">[\s\S]*Now playing on TV[\s\S]*Continue Watching/);
    assert.match(markup, /class="panel tv-library-remote"/);
    assert.match(markup, /class="playback-track playback-track-direct"><div class="playback-track-head"><strong>Video/);
    assert.match(markup, /class="playback-track"><div class="playback-track-head"><strong>Audio<\/strong><span class="tag warn">Transcoding/);
    assert.doesNotMatch(markup, /data-action="play-on-tv"/);
    assert.ok(reads.every(message => message.device_id === "demo-tv" && message.jellyfin_item === undefined));

    await click("pause");
    await refresh();
    assert.equal(reads.at(-1).cached_poster_id, itemId);
    assert.ok(card.shadowRoot.innerHTML.includes(`src="${coverPath}signed-poster"`));
    assert.match(card.shadowRoot.innerHTML, /data-control="resume"/);
    await click("resume");
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /data-control="pause"/);
    card.setConfig({...card._config, jellyfin_skip_back_seconds: 15, jellyfin_skip_forward_seconds: 60});
    assert.match(card.shadowRoot.innerHTML, /aria-label="Skip back 15 seconds"/);
    assert.match(card.shadowRoot.innerHTML, /aria-label="Skip forward 60 seconds"/);
    await click("skip_back");
    await click("skip_forward");
    const readout = {textContent: ""};
    const fills = {};
    const timeline = {dataset: {change: "tv-seek"}, valueAsNumber: 145, max: "5400", setAttribute() {},
      style: {setProperty: (key, value) => { fills[key] = value; }},
      closest: () => ({querySelector: () => readout})};
    card._input({target: timeline});
    assert.equal(readout.textContent, "2:25");
    assert.equal(fills["--tv-fill"], `${100 * 145 / 5400}%`);
    playing = {...playing, position: 74};
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /value="145"/);
    assert.equal(requests.length, 4);
    await card._change({target: timeline});
    assert.deepEqual(requests.map(message => message.playback_control), ["pause", "resume", "skip_back", "skip_forward", "seek"]);
    assert.deepEqual(requests.slice(2, 4).map(message => message.skip_seconds), [15, 60]);
    assert.equal(requests.at(-1).position_seconds, 145);
    for (const message of requests) {
      assert.equal(message.device_id, "demo-tv");
      assert.equal(message.jellyfin_item, itemId);
      assert.equal(message.playback_session, "current-tv-session");
    }
    playing = {...playing, can_seek: false};
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /aria-label="Skip forward 60 seconds" disabled/);
    await click("skip_forward");
    assert.equal(requests.length, 5);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-change="tv-seek"/);

    await card._change({target: {dataset: {change: "tv-volume"}, valueAsNumber: 32}});
    const volumeClick = control => card._click({target: {closest: () => ({dataset: {action: "tv-volume", control}})}});
    await volumeClick("volume_down");
    await volumeClick("volume_up");
    await volumeClick("volume_mute");
    assert.match(card.shadowRoot.innerHTML, /Unmute/);
    const tv = card._hass.states[entity];
    card.hass = {...card._hass, states: {...card._hass.states, [entity]: {...tv, attributes: {...tv.attributes, supported_features: 1024}}}};
    assert.match(card.shadowRoot.innerHTML, /aria-label="Volume up"/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-change="tv-volume"/);
    await volumeClick("volume_up");
    card.hass = {...card._hass, states: {...card._hass.states, [entity]: {...tv, attributes: {...tv.attributes, supported_features: 4, volume_level: 0.41}}}};
    assert.match(card.shadowRoot.innerHTML, /aria-label="Volume down"/);
    assert.match(card.shadowRoot.innerHTML, /data-change="tv-volume"/);
    await volumeClick("volume_down");
    assert.deepEqual(services, [
      ["media_player", "volume_set", {entity_id: entity, volume_level: 0.32}],
      ["media_player", "volume_down", {entity_id: entity}],
      ["media_player", "volume_up", {entity_id: entity}],
      ["media_player", "volume_mute", {entity_id: entity, is_volume_muted: true}],
      ["media_player", "volume_up", {entity_id: entity}],
      ["media_player", "volume_set", {entity_id: entity, volume_level: 0.40}],
    ]);
    card._tvPlaybackRefresh.posterRefreshAt = 0;
    playing = {...playing, poster: coverPath + "renewed-poster"};
    await refresh();
    assert.equal(reads.at(-1).cached_poster_id, undefined);
    assert.ok(card.shadowRoot.innerHTML.includes(`src="${coverPath}renewed-poster"`));
    assert.equal(card.shadowRoot.innerHTML.split('data-control="stop"').length - 1, 2);
    await click("stop");
    assert.equal(requests.at(-1).playback_control, "stop");
    await refresh();
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-control="stop"/);
    assert.match(card.shadowRoot.innerHTML, /data-action="play-on-tv"/);
    await card._playOnTv();
    playing = {id: "second-session", item_id: itemId, title: "Dune: Part Two", paused: false, can_seek: true};
    await refresh();
    card._closeDialog();
    assert.match(card.shadowRoot.innerHTML, /Now playing on TV/);
    assert.ok(card._tvPlaybackRefresh);
    card._nav("overview");
    assert.equal(card._tvPlaybackRefresh, null);
  } finally {
    card.disconnectedCallback();
  }
});

test("Stop targets the displayed paused episode and waits for Jellyfin to finish playback", async () => {
  const card = await connectedCard();
  const episode = {id: "tv-session", item_id: "b".repeat(32), series_id: "c".repeat(32),
    title: "Test show", episode: "S01E02", paused: true, can_seek: false};
  let playing = episode;
  let reject = true;
  const actions = [], services = [];
  const callWS = card._hass.callWS;
  card._hass.callService = (...args) => services.push(args);
  card._hass.callWS = async message => {
    if (message.kind === "tv_playback_status") return playing;
    if (message.kind === "tv_episode_neighbors") return {previous: {title: "Pilot"}, next: null};
    if (message.action === "tv_playback_control") {
      actions.push(message);
      if (reject) throw new Error("TV rejected the stop command");
      return {ok: true};
    }
    return callWS(message);
  };
  const click = control => card._click({target: {closest: () => ({dataset: {action: "tv-playback-control", control}})}});
  try {
    card.setConfig({jellyfin_device_id: "demo-tv", webos_tv_entity: "media_player.demo_tv"});
    card.isConnected = true;
    card._nav("jellyfin");
    const state = card._tvPlaybackRefresh;
    const refresh = () => { clearTimeout(state.timer); return card._refreshTvPlayback(state); };
    await new Promise(resolve => setImmediate(resolve));
    await click("stop");
    assert.match(card.shadowRoot.innerHTML, /TV rejected the stop command/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Stopping…/);
    reject = false;
    await click("stop");
    assert.deepEqual(actions.at(-1), {
      type: "akurr/action", entry_id: "akurr-demo", device_id: "demo-tv", action: "tv_playback_control",
      jellyfin_item: episode.item_id, playback_session: episode.id, playback_control: "stop",
    });
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /Stopping…/);
    assert.match(card.shadowRoot.innerHTML, /data-control="stop"[^>]+disabled/);
    await click("stop");
    await click("previous_episode");
    assert.equal(actions.length, 2);
    state.stopUntil = Date.now() - 1;
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /Try Stop again/);
    await click("stop");
    playing = null;
    await refresh();
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-control="stop"|Stopping…|Try Stop again/);
    assert.equal(state.stopUntil, null);
    assert.deepEqual(services, []);
  } finally {
    card.isConnected = false;
    card.disconnectedCallback();
  }
});

test("the TV remote switches episodes across seasons and stays with the open Jellyfin series", async () => {
  const card = await connectedCard();
  const seriesId = (100).toString(16).padStart(32, "0");
  const episode = (id, name, season, number) => ({
    id: id.repeat(32), title: name, series_id: seriesId, season_number: season, episode_number: number,
  });
  const first = episode("a", "Finale", 1, 7);
  const next = episode("b", "Season premiere", 2, 1);
  const requests = [];
  let playing = first;
  const callWS = card._hass.callWS;
  card._hass.callWS = async message => {
    if (message.kind === "tv_playback_status") {
      return {id: "tv-session", item_id: playing.id, series_id: seriesId, title: "Breaking Bad",
        episode: playing.title, position: 0, duration: 3600, paused: false, can_seek: false};
    }
    if (message.kind === "tv_episode_neighbors") {
      return playing.id === first.id ? {previous: null, next} : {previous: first, next: null};
    }
    if (message.action === "tv_playback_control") {
      requests.push(message);
      return {item_id: message.playback_control === "next_episode" ? next.id : first.id};
    }
    return callWS(message);
  };
  const click = control => card._click({target: {closest: () => ({dataset: {action: "tv-playback-control", control}})}});
  const refresh = async () => {
    const state = card._tvPlaybackRefresh;
    clearTimeout(state.timer);
    await card._refreshTvPlayback(state);
  };
  try {
    card.setConfig({jellyfin_device_id: "demo-tv"});
    card.isConnected = true;
    card._nav("jellyfin");
    await card._openJellyfinShow({id: seriesId, title: "Breaking Bad"});
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /data-control="previous_episode"\s+disabled/);
    assert.match(card.shadowRoot.innerHTML, /data-control="next_episode"\s+title="S02E01 · Season premiere"\s*>/);
    assert.match(card.shadowRoot.innerHTML, /data-live-key="tv-playback">\s*<section[^>]*aria-label="TV playback"/);
    await click("previous_episode");
    assert.equal(requests.length, 0);
    await click("next_episode");
    assert.deepEqual(requests[0], {
      type: "akurr/action", entry_id: "akurr-demo", device_id: "demo-tv", action: "tv_playback_control",
      jellyfin_item: first.id, playback_session: "tv-session", playback_control: "next_episode",
    });
    assert.match(card.shadowRoot.innerHTML, /Starting episode/);
    await click("next_episode");
    assert.equal(requests.length, 1);

    playing = next;
    await refresh();
    assert.match(card.shadowRoot.innerHTML, /data-control="previous_episode"\s+title="S01E07 · Finale"\s*>/);
    assert.match(card.shadowRoot.innerHTML, /data-control="next_episode"\s+disabled/);
    await click("previous_episode");
    assert.equal(requests[1].jellyfin_item, next.id);
    assert.equal(requests[1].playback_control, "previous_episode");
  } finally { card.disconnectedCallback(); }
});

test("Jellyfin browses TV seasons, plays the next episode and resumes the chosen profile", async () => {
  const card = await connectedCard();
  const profile = "c".repeat(32);
  const playback = [];
  const callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.action === "play_on_tv") playback.push(message);
    return callWS(message);
  };
  const click = dataset => card._click({target: {closest: () => ({dataset})}});
  card.setConfig({default_page: "radarr", jellyfin_device_id: "demo-tv", jellyfin_resume_profile: profile});
  try {
    card._nav("jellyfin");
    const movieLibrary = card._jellyfinLibrary;
    movieLibrary.query = "Interstellar";
    await card._loadJellyfinPage();
    assert.equal(movieLibrary.page.movies[0].title, "Interstellar");

    click({action: "jellyfin-view", mediaType: "tv"});
    await card._loadJellyfinPage();
    assert.match(card.shadowRoot.innerHTML, /Search Jellyfin TV shows/);
    const show = card._jellyfinLibrary.page.shows.find(row => row.title === "Breaking Bad");
    await click({action: "jellyfin-show", itemId: show.id});
    const dialog = card._dialog;
    assert.equal(dialog.showPanel, "episodes");
    assert.match(card.shadowRoot.innerHTML, /jellyfin-series-detail" data-panel="episodes"/);
    assert.match(card.shadowRoot.innerHTML, /Watch trailer for Breaking Bad on YouTube/);
    assert.match(card.shadowRoot.innerHTML, /watch[?]v=XZ8daibM3AE/);
    click({action: "jellyfin-show-panel", panel: "info"});
    assert.match(card.shadowRoot.innerHTML, /jellyfin-series-detail" data-panel="info"/);
    assert.equal(card.shadowRoot.innerHTML.match(/Watch trailer for Breaking Bad/g)?.length, 1);
    assert.match(card.shadowRoot.innerHTML, /45–50 min per episode/);
    assert.match(card.shadowRoot.innerHTML, /Vince Gilligan/);
    assert.match(card.shadowRoot.innerHTML, /Bryan Cranston/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-change="request-4k"/);
    click({action: "jellyfin-show-panel", panel: "episodes"});
    await card._change({target: {dataset: {change: "jellyfin-season"}, value: dialog.details.seasons[1].id}});
    assert.equal(dialog.episodes[0].season_number, 2);
    assert.match(card.shadowRoot.innerHTML, /S02E01 · 2 GiB/);
    assert.match(card.shadowRoot.innerHTML, /Play next episode/);
    await click({action: "jellyfin-play-episode", itemId: dialog.nextEpisode.id});
    assert.equal(playback[0].jellyfin_item, dialog.nextEpisode.id);
    assert.equal(playback[0].media_type, "tv");
    assert.equal(playback[0].jellyfin_profile, undefined);
    await click({action: "jellyfin-play-episode", itemId: dialog.episodes[0].id});
    assert.equal(playback[1].jellyfin_item, dialog.episodes[0].id);
    card._closeDialog();

    click({action: "jellyfin-view", mediaType: "movie"});
    assert.equal(card._jellyfinLibrary.query, "Interstellar");
    card._nav("overview");
    assert.match(card.shadowRoot.innerHTML, /Continue Watching/);
    const resume = card._jellyfinResume.items.find(item => item.media_type === "tv");
    click({action: "jellyfin-resume", itemId: resume.id});
    assert.match(card.shadowRoot.innerHTML, /Resume on TV/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Watch trailer|Find trailer/);
    await card._playOnTv();
    assert.equal(playback[2].jellyfin_item, resume.id);
    assert.equal(playback[2].jellyfin_profile, profile);
    assert.equal(playback[2].media_type, "tv");
    card._hass.setRole("viewer");
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Continue Watching|Resume on TV/);
  } finally {
    card.disconnectedCallback();
  }
});

test("the editor can rename, add, reorder and remove Jellyfin categories", async () => {
  const editor = AkurrCard.getConfigElement();
  editor.setConfig({title: "Akurr"});
  editor.hass = createDemoHass();
  await editor._load();
  let saved;
  editor.dispatchEvent = event => { saved = event.detail.config; };
  editor._editCategories("customize");
  assert.deepEqual(saved.jellyfin_categories.map(category => category.name), ["Movies", "Lithuanian movies"]);
  editor._change({target: {dataset: {categoryField: "name", categoryIndex: "1"}, value: "Lithuanian"}});
  editor._editCategories("up", 1);
  editor._editCategories("add");
  editor._change({target: {dataset: {categoryField: "name", categoryIndex: "2"}, value: "Action"}});
  editor._change({target: {dataset: {categoryField: "genre_id", categoryIndex: "2"}, value: "1".repeat(32)}});
  editor._editCategories("remove", 1);
  assert.deepEqual(saved.jellyfin_categories.map(category => category.name), ["Lithuanian", "Action"]);
  assert.equal(saved.jellyfin_categories[1].genre_id, "1".repeat(32));
});

test("Playback report uses local calendar days, actual play time and known playback methods", () => {
  const now = new Date(2026, 2, 31, 14);
  const event = (day, hour, duration, method, viewer = 0) => ({
    viewer, user: "Alex", title: "Series", episode: "S01E01", device: "Bedroom", duration, method,
    date: new Date(2026, 2, day, hour).toISOString(),
  });
  const rows = [
    event(31, 11, 3600, "Direct Play"), event(31, 0, 60, "Transcoding", 1),
    {...event(25, 0, 25, null), episode: "S01E02"}, event(24, 23, 50, "Direct Play"),
    event(2, 3, 120, "Direct Stream"), event(1, 23, 300, "Direct Play"),
    event(31, 15, 500, "Direct Play"), {date: "not a date"}, event(31, 12, null, null),
  ];
  const today = playbackReport(rows, 1, null, now);
  assert.deepEqual(today.buckets.map(b => b.seconds), [60, 0, 3600, 0, 0, 0]);
  assert.equal(today.plays.length, 3);
  assert.equal(today.undated, 1);
  assert.equal(today.untimed, 1);
  assert.equal(today.direct, 50);
  const week = playbackReport(rows, 7, null, now);
  assert.equal(week.titles.length, 1);
  assert.equal(week.titles[0].count, 4);
  assert.deepEqual(week.viewers.map(v => v.seconds), [3625, 60]);
  assert.deepEqual(week.buckets.map(b => b.plays), [1, 0, 0, 0, 0, 0, 3]);
  const viewer = playbackReport(rows, 7, 0, now);
  assert.equal(viewer.direct, 100);
  assert.equal(viewer.seconds, 3625);
  assert.equal(viewer.devices[0].count, 3);
  assert.equal(viewer.plays.at(-1).episode, "S01E02");
  const month = playbackReport(rows, 30, null, now);
  assert.equal(month.plays.length, 6);
  assert.equal(month.buckets.length, 6);
  assert.equal(month.seconds, 3855);
  assert.equal(month.buckets[0].seconds, 120);
});

test("Playback stats escape service values, explain partial coverage and keep an empty filter reversible", () => {
  const row = {viewer: 0, user: "<name>", title: "<title>", device: "<tv>", episode: "<episode>",
    date: new Date().toISOString()};
  const state = {days: 7, limit: 10, truncated: true, rows: [row, {...row, viewer: 1, method: "<stream>"}]};
  const html = renderPlaybackStats(state);
  assert.match(html, /latest 2 plays/);
  assert.match(html, /Watch time excludes 2 plays/);
  assert.match(html, /known method/);
  for (const value of ["name", "title", "tv", "episode", "stream"]) {
    assert.ok(html.includes("&lt;" + value + "&gt;"));
    assert.ok(!html.includes("<" + value + ">"));
  }
  const empty = renderPlaybackStats({...state, rows: [{...row, date: "2001-01-01"}], viewer: 0});
  assert.match(empty, /No plays in this period/);
  assert.match(empty, /data-viewer="all"/);
  assert.doesNotMatch(empty, /watch-totals/);
});

test("Playback stats load on demand, filter by viewer, expand history and clear when access changes", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  let requests = 0;
  const send = card._hass.callWS;
  card._hass.callWS = msg => { if (msg.kind === "playback_stats") requests++; return send(msg); };
  try {
    card._nav("jellystat");
    assert.equal(requests, 0);
    assert.match(card.shadowRoot.innerHTML, /2:01:00 left/);
    await click("playback-stats");
    assert.match(card.shadowRoot.innerHTML, /By viewer[\s\S]*Most watched[\s\S]*Devices[\s\S]*Playback methods/);
    await click("stats-days", {days: "30"});
    assert.equal(card._playbackStats.rows.length, 20);
    assert.match(card.shadowRoot.innerHTML, /Show 10 more/);
    await click("stats-more");
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="stats-more"/);
    await click("stats-viewer", {viewer: "0"});
    assert.equal(card._playbackStats.viewer, 0);
    assert.equal(card._playbackStats.limit, 10);
    const list = card.shadowRoot.innerHTML.split("What was watched")[1];
    assert.match(list, /Alex · Bedroom TV/);
    assert.doesNotMatch(list, /Erin|Living room TV/);
    await click("stats-viewer", {viewer: "all"});
    assert.equal(card._playbackStats.viewer, null);
    await click("stats-days", {days: "1"});
    assert.equal(requests, 1);
    card._hass.setRole("viewer");
    assert.equal(card._playbackStats, null);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /watch-report" data-live-key|What was watched/);
  } finally { card.disconnectedCallback(); }
});

test("Playback stats retry safely and ignore responses after returning to Activity", async () => {
  const card = await connectedCard();
  const response = Promise.withResolvers();
  try {
    card._nav("jellystat");
    const send = card._hass.callWS;
    card._hass.callWS = msg => {
      if (msg.kind === "playback_stats") throw new Error("Private server error");
      return send(msg);
    };
    await card._openPlaybackStats();
    assert.match(card.shadowRoot.innerHTML, /Try again/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Private server error/);
    card._hass.callWS = msg => msg.kind === "playback_stats" ? response.promise : send(msg);
    const retry = card._click({target: {closest: () => ({dataset: {action: "stats-retry"}})}});
    assert.match(card.shadowRoot.innerHTML, /Loading watch statistics/);
    await card._click({target: {closest: () => ({dataset: {action: "playback-activity"}})}});
    response.resolve({rows: [{viewer: 0, user: "Old account", date: new Date().toISOString()}]});
    await retry;
    assert.equal(card._playbackStats, null);
    assert.match(card.shadowRoot.innerHTML, /Recent watch history/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Old account|What was watched/);
  } finally { card.disconnectedCallback(); }
});

test("Playback statistics fit long names and titles at phone and desktop widths", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const rows = [0, 1].map(viewer => ({viewer, user: "Alex".repeat(12), title: "Film".repeat(30),
    device: "Bedroom".repeat(10), method: "Direct Stream", date: new Date().toISOString(), duration: 12345}));
  const html = renderPlaybackStats({rows, days: 7, viewer: 0, limit: 10});
  const page = `<!doctype html><meta charset="utf-8"><div id="host"></div><script>
    const host = document.getElementById("host");
    const root = host.attachShadow({mode: "open"});
    root.innerHTML = ${JSON.stringify(`<style>${styles}</style><main class="main">${html}</main>`)};
    const results = [280, 320, 360, 390, 480, 760, 1100].map(width => {
      host.style.width = width + "px";
      return root.querySelectorAll(".watch-person").length === 2 &&
        [host, ...root.querySelectorAll(".watch-report, .watch-line, .watch-person, .watch-bars")]
          .every(el => el.scrollWidth <= el.clientWidth + 1) &&
        [...root.querySelectorAll("button")].every(el => el.offsetHeight >= 44);
    });
    document.body.textContent = JSON.stringify(results);
  </script>`;
  const output = renderInChrome(chrome, page);
  assert.deepEqual(JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null"), Array(7).fill(true));
});

test("Playback shows live sessions and watch history for an allowed account", async () => {
  const card = await connectedCard();
  try {
    card._nav("jellystat");
    assert.match(card.shadowRoot.innerHTML, /Now playing/);
    assert.match(card.shadowRoot.innerHTML, /Living room TV/);
    assert.match(card.shadowRoot.innerHTML, /Direct Play/);
    assert.match(card.shadowRoot.innerHTML, /Transcoding/);
    assert.match(card.shadowRoot.innerHTML, /45:00 \/ 2:46:00/);
    assert.match(card.shadowRoot.innerHTML, /aria-valuenow="27"/);
    assert.match(card.shadowRoot.innerHTML, /Recent watch history[\s\S]*Interstellar/);

    card._hass.setRole("viewer");
    assert.equal(card._page, "overview");
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-page="jellystat"|Living room TV/);
    card._nav("jellystat");
    assert.equal(card._page, "overview");
  } finally {
    card.disconnectedCallback();
  }
});

test("Playback shows track conversions, reported speeds and one cover per title", async () => {
  const card = await connectedCard();
  try {
    const data = card._serviceData("jellystat");
    const item = "a".repeat(32);
    data.sessions[1].poster_id = item;
    data.history[0].poster_id = item;
    const ws = card._ws.bind(card);
    const posterRequests = [];
    card._ws = (group, args) => {
      if (args?.kind !== "playback_posters") return ws(group, args);
      posterRequests.push(args.poster_ids);
      return Promise.resolve({[item]: "data:image/jpeg;base64,/9j/AA=="});
    };
    card._nav("jellystat");
    await new Promise(resolve => setImmediate(resolve));
    const html = card.shadowRoot.innerHTML;
    assert.match(html, /HEVC · 1920×1080 → H264 · 1280×720/);
    assert.match(html, /<strong>Audio<\/strong><span class="tag good">Direct/);
    assert.match(html, /Stream bitrate<\/dt><dd>3[.,]6 Mbps/);
    assert.match(html, /Processing speed<\/dt><dd>124 fps/);
    assert.match(html, /Video Codec Not Supported/);
    assert.equal(html.split('src="data:image/jpeg;base64,/9j/AA=="').length - 1, 2);
    assert.deepEqual(posterRequests, [[item]]);
  } finally {
    card.disconnectedCallback();
  }
});

test("the fast refresh updates only Now Playing and pauses when Playback is hidden", async t => {
  const card = await connectedCard();
  t.mock.timers.enable({apis: ["setTimeout"]});
  const requests = [];
  let patched = "", pending;
  const doc = {
    visibilityState: "visible",
    scrollingElement: null,
    createElement() {
      const content = {childNodes: []};
      return {content, set innerHTML(markup) {
        content.childNodes = [{nodeType: 3, nodeName: "#text", nodeValue: markup}];
      }};
    },
  };
  const panel = {
    ownerDocument: doc, children: [], getRootNode: () => ({}),
    firstChild: {nodeType: 3, nodeName: "#text", nextSibling: null, isEqualNode: () => false,
      set nodeValue(markup) { patched = markup; }},
  };
  try {
    card.ownerDocument = doc;
    card.shadowRoot.querySelector = selector => selector === '[data-live-key="now-playing"]' ? panel : null;
    card._ws = (group, data) => {
      requests.push(data.kind);
      return pending?.promise ?? Promise.resolve([{title: "Fast session", position: requests.length,
        duration: 60, paused: requests.length > 1, encoding_fps: 898}]);
    };
    card.isConnected = true;
    card._nav("jellystat");
    const entireCard = card.shadowRoot.innerHTML;
    await Promise.resolve();
    assert.match(patched, /Fast session/);
    assert.match(patched, /0:01 \/ 1:00/);
    assert.doesNotMatch(patched, /Recent watch history/);
    assert.equal(card.shadowRoot.innerHTML, entireCard);

    t.mock.timers.tick(1000);
    await Promise.resolve();
    assert.match(patched, /0:02 \/ 1:00/);
    assert.match(patched, /Last reported speed<\/dt><dd>898 fps/);
    assert.equal(card.shadowRoot.innerHTML, entireCard);

    doc.visibilityState = "hidden";
    card._onPlaybackVisibility();
    t.mock.timers.tick(10000);
    assert.equal(requests.length, 2);

    pending = Promise.withResolvers();
    doc.visibilityState = "visible";
    card._onPlaybackVisibility();
    assert.equal(requests.length, 3);
    card._nav("qbittorrent");
    pending.resolve([{title: "Late session"}]);
    await Promise.resolve();
    t.mock.timers.tick(10000);
    assert.doesNotMatch(patched, /Late session/);
    assert.equal(requests.length, 3);
    assert.deepEqual(requests, ["playback_sessions", "playback_sessions", "playback_sessions"]);
  } finally {
    card.disconnectedCallback();
  }
});

test("movie and TV filters combine with the title search and keep separate selections", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const filter = (key, value) => card._change({target: {dataset: {change: "library-filter", filter: key}, value}});
  const titles = () => card._visibleLibrary.map(row => row.title);
  try {
    await Promise.all([card._loadLibrary("radarr"), card._loadLibrary("sonarr")]);
    Object.assign(card._managerTabs, {radarr: "library", sonarr: "library"});
    card._nav("radarr");
    assert.match(card.shadowRoot.innerHTML, /data-action="toggle-library-filters" aria-expanded="false"/);
    click("toggle-library-filters");
    assert.match(card.shadowRoot.innerHTML, /id="library-filters"/);
    assert.match(card.shadowRoot.innerHTML, /value="Science Fiction"/);
    filter("genre", "Science Fiction");
    filter("sort", "year-asc");
    assert.deepEqual(titles(), ["Interstellar", "The Martian", "Dune: Part Two"]);
    click("library-item", {index: "0"});
    assert.equal(card._dialog.row.title, "Interstellar");
    card._closeDialog();

    filter("monitoring", "monitored");
    filter("download", "no-files");
    filter("year", "2024");
    card._input({target: {dataset: {input: "library-query"}, value: "Dune"}});
    assert.deepEqual(titles(), ["Dune: Part Two"]);
    assert.match(card.shadowRoot.innerHTML, /1 of 8 movies/);
    click("manager-tab", {tab: "missing"});
    assert.deepEqual(titles(), ["Dune: Part Two"]);

    card._nav("sonarr");
    assert.equal(titles().length, 6);
    click("toggle-library-filters");
    assert.match(card.shadowRoot.innerHTML, /Missing monitored episodes/);
    filter("download", "missing-episodes");
    filter("genre", "Comedy");
    filter("year", "2009");
    assert.deepEqual(titles(), ["Modern Family"]);
    click("reset-library-filters");
    assert.equal(titles().length, 6);

    card._nav("radarr");
    assert.deepEqual(titles(), ["Dune: Part Two"]);
    click("reset-library-filters");
    click("manager-tab", {tab: "library"});
    assert.equal(titles().length, 8);
  } finally {
    card.disconnectedCallback();
  }
});

test("Radarr and Sonarr keep the selected folder separate from the Filters panel", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const filter = (key, value) => card._change({target: {dataset: {change: "library-filter", filter: key}, value}});
  const titles = () => card._visibleLibrary.map(row => row.title);
  try {
    for (const [service, title] of [["radarr", "The Wild Robot"], ["sonarr", "The Simpsons"]]) {
      await card._loadLibrary(service);
      card._nav(service);
      await click("manager-category", {category: "1"});
      click("toggle-library-filters");
      const markup = card.shadowRoot.innerHTML;
      assert.deepEqual([...markup.matchAll(/data-change="library-filter" data-filter="([^"]+)"/g)].map(m => m[1]),
        ["download", "monitoring", "year", "genre", "sort"]);
      assert.doesNotMatch(markup, /All folders|>Folder<select|Filters<span class="count-badge"/);
      assert.match(markup, /data-action="reset-library-filters" disabled/);
      assert.deepEqual(titles(), [title]);
      filter("genre", "Drama");
      assert.deepEqual(titles(), []);
      assert.match(card.shadowRoot.innerHTML, /data-category="1" aria-pressed="true"/);
      assert.match(card.shadowRoot.innerHTML, /Filters<span class="count-badge">1<\/span>/);
      click("reset-library-filters");
      assert.deepEqual(titles(), [title]);
      assert.match(card.shadowRoot.innerHTML, /data-category="1" aria-pressed="true"/);
      await click("manager-category", {category: "all"});
      assert.equal(titles().length, card._libraries[service].length);
      assert.match(card.shadowRoot.innerHTML, /data-category="all" aria-pressed="true"/);
    }
  } finally { card.disconnectedCallback(); }
});

test("manager category shortcuts open the library and filter the current view", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const titles = () => card._visibleLibrary.map(row => row.title);
  try {
    await Promise.all([card._loadLibrary("radarr"), card._loadLibrary("sonarr")]);
    card._nav("radarr");
    assert.match(card.shadowRoot.innerHTML, /Library view[\s\S]*Movie categories[\s\S]*Lithuanian movies[\s\S]*Download queue/);
    await click("manager-category", {category: "1"});
    assert.equal(card._managerTabs.radarr, "library");
    assert.deepEqual(titles(), ["The Wild Robot"]);
    assert.match(card.shadowRoot.innerHTML, /data-category="1" aria-pressed="true"/);

    click("manager-tab", {tab: "missing"});
    assert.deepEqual(titles(), ["The Wild Robot"]);
    card._input({target: {dataset: {input: "library-query"}, value: "Dune"}});
    assert.deepEqual(titles(), []);
    await click("manager-category", {category: "all"});
    assert.equal(card._managerTabs.radarr, "missing");
    assert.deepEqual(titles(), ["Dune: Part Two"]);

    card.setConfig({...card._config, radarr_categories: [
      {name: "Lithuanian adventure", root_folder: "/data/media/lithuanian_movies", genre: "Adventure"},
      {name: "Lithuanian drama", root_folder: "/data/media/lithuanian_movies", genre: "Drama"},
    ]});
    card._input({target: {dataset: {input: "library-query"}, value: ""}});
    await click("manager-category", {category: "1"});
    assert.deepEqual(titles(), []);
    await click("manager-category", {category: "0"});
    assert.deepEqual(titles(), ["The Wild Robot"]);

    card._nav("sonarr");
    assert.match(card.shadowRoot.innerHTML, /TV show categories[\s\S]*Animation/);
    await click("manager-category", {category: "1"});
    assert.deepEqual(titles(), ["The Simpsons"]);
    card._nav("radarr");
    assert.deepEqual(titles(), ["The Wild Robot"]);
  } finally { card.disconnectedCallback(); }
});

test("Radarr and Sonarr refresh renamed folder tabs and clear the old selection", async () => {
  const card = await connectedCard();
  const callWS = card._hass.callWS;
  try {
    for (const [service, name] of [["radarr", "Movies"], ["sonarr", "TV"]]) {
      const old = "/media/" + name, current = old + " English";
      const root_folders = [old, current];
      let moved = false, reads = 0;
      card._hass.callWS = async msg => {
        if (msg.kind !== "library_details" || msg.service !== service) return callWS(msg);
        reads++;
        return {root_folders, active_root_folders: moved ? [current] : root_folders, rows: [
          {id: 1, title: "First", root_folder: moved ? current : old},
          {id: 2, title: "Second", root_folder: current},
          {id: 3, title: "Unassigned", root_folder: "/media/retired"},
        ]};
      };
      card._nav(service);
      await card._loadLibrary(service);
      await card._selectManagerCategory("0");
      assert.deepEqual(card._managerCategories(service).map(c => c.name), [name, name + " English"]);
      assert.deepEqual(card._visibleLibrary.map(row => row.id), [1]);
      moved = true;
      await card._loadLibrary(service);
      assert.equal(reads, 1);
      card._libraryRefreshAt[service] = Date.now() - 1;
      await card._loadLibrary(service);
      assert.equal(reads, 2);
      assert.deepEqual(card._managerCategories(service).map(c => c.name), [name + " English"]);
      assert.equal(card._selectedManagerCategories[service], undefined);
      assert.match(card.shadowRoot.innerHTML, /data-category="all" aria-pressed="true"/);
      assert.deepEqual(card._visibleLibrary.map(row => row.id), [1, 2, 3]);
      await card._selectManagerCategory("0");
      assert.deepEqual(card._visibleLibrary.map(row => row.id), [1, 2]);
      card._hass.callWS = async msg => {
        if (msg.kind === "library_details") throw new Error("Temporarily offline");
        return callWS(msg);
      };
      await card._loadLibrary(service, true);
      assert.match(card.shadowRoot.innerHTML, /Temporarily offline/);
      assert.deepEqual(card._visibleLibrary.map(row => row.id), [1, 2]);
    }
  } finally { card.disconnectedCallback(); }
});

test("unavailable or duplicate saved folder tabs stay editable without hiding genre shortcuts", async () => {
  const card = await connectedCard();
  const saved = [
    {name: "Previous", root_folder: "/media/old"},
    {name: "Movies", root_folder: "/data/media/movies"},
    {name: "Duplicate", root_folder: "/data/media/movies", genre: ""},
    {name: "Drama", root_folder: "/data/media/movies", genre: "Drama"},
    {name: "All comedy", genre: "Comedy"},
  ];
  try {
    card.setConfig({radarr_categories: saved});
    await card._loadLibrary("radarr");
    assert.deepEqual(card._managerCategories("radarr").map(c => c.name), ["Movies", "Drama", "All comedy"]);
    assert.equal(card._config.radarr_categories.length, 5);
    const editor = AkurrCard.getConfigElement();
    editor.setConfig(card._config);
    editor.hass = card._hass;
    await editor._load();
    assert.match(editor.shadowRoot.innerHTML, /select its new location/);
    assert.match(editor.shadowRoot.innerHTML, /\/media\/old \(saved\)/);
    let updated;
    editor.dispatchEvent = event => { updated = event.detail.config; };
    editor._editCategories("reset", undefined, "radarr_categories");
    editor._managerOptions.radarr.root_folders.push("/media/unused");
    editor._editCategories("customize", undefined, "radarr_categories");
    assert.deepEqual(updated.radarr_categories.map(c => c.name), ["Movies", "Lithuanian movies"]);
    assert.match(editor.shadowRoot.innerHTML, /value="\/media\/unused"/);
  } finally { card.disconnectedCallback(); }
});

test("the editor stores independent Radarr and Sonarr shortcuts", async () => {
  const editor = AkurrCard.getConfigElement();
  editor.setConfig({title: "Akurr"});
  editor.hass = createDemoHass();
  await editor._load();
  let saved;
  editor.dispatchEvent = event => { saved = event.detail.config; };
  const change = (categoryConfig, categoryIndex, categoryField, value) =>
    editor._change({target: {dataset: {categoryConfig, categoryIndex, categoryField}, value}});

  assert.match(editor.shadowRoot.innerHTML, /Radarr library categories[\s\S]*Sonarr library categories/);
  editor._editCategories("customize", undefined, "radarr_categories");
  assert.deepEqual(saved.radarr_categories.map(category => category.root_folder),
    ["/data/media/movies", "/data/media/lithuanian_movies"]);
  change("radarr_categories", "1", "name", "LT Movies");
  editor._editCategories("up", 1, "radarr_categories");

  editor._editCategories("add", undefined, "sonarr_categories");
  change("sonarr_categories", "2", "name", "Comedies");
  change("sonarr_categories", "2", "genre", "Comedy");
  editor._editCategories("remove", 0, "sonarr_categories");
  assert.deepEqual(saved.sonarr_categories.map(category => category.name), ["Animation", "Comedies"]);
  assert.equal(saved.sonarr_categories[1].genre, "Comedy");
  assert.equal(saved.radarr_categories[0].name, "LT Movies");

  editor._editCategories("reset", undefined, "sonarr_categories");
  assert.equal(saved.sonarr_categories, undefined);
  assert.equal(saved.jellyfin_categories, undefined);
  assert.equal(saved.radarr_categories[0].name, "LT Movies");
});

test("year and added-date sorting handles older library data without reordering cached rows", () => {
  const rows = [
    {title: "A title without dates"},
    {title: "Newest release", year: 2026, added: "2026-01-03T00:00:00Z"},
    {title: "Older release", year: "2009", added: "2026-10-12T00:00:00Z"},
  ];
  assert.deepEqual(filterLibraryRows(rows, "", {sort: "year-asc"}), [rows[2], rows[1], rows[0]]);
  assert.deepEqual(filterLibraryRows(rows, "", {sort: "year-desc"}), [rows[1], rows[2], rows[0]]);
  assert.deepEqual(filterLibraryRows(rows, "", {sort: "recently-added"}), [rows[2], rows[1], rows[0]]);
  assert.equal(rows[0].title, "A title without dates");
});

test("Recently added applies to Radarr and Sonarr and restores the chosen sort", async () => {
  const card = await connectedCard();
  const click = action => card._click({target: {closest: () => ({dataset: {action}})}});
  const titles = () => card._visibleLibrary.map(row => row.title);
  try {
    for (const service of ["radarr", "sonarr"]) {
      card._libraries[service] = [
        {id: 1, title: "Older addition", year: 2020, added: "2026-01-03T00:00:00Z"},
        {id: 2, title: "Newer addition", year: 2026, added: "2026-12-03T00:00:00Z"},
      ];
      card._managerTabs[service] = "library";
      card._nav(service);
      card._change({target: {dataset: {change: "library-filter", filter: "sort"}, value: "year-asc"}});
      assert.deepEqual(titles(), ["Older addition", "Newer addition"]);
      click("manager-recent");
      assert.match(card.shadowRoot.innerHTML, /data-action="manager-recent" aria-pressed="true"/);
      assert.deepEqual(titles(), ["Newer addition", "Older addition"]);
      click("manager-recent");
      assert.match(card.shadowRoot.innerHTML, /data-action="manager-recent" aria-pressed="false"/);
      assert.deepEqual(titles(), ["Older addition", "Newer addition"]);
      assert.equal(card._libraryFilters[service].sort, "year-asc");
    }
  } finally { card.disconnectedCallback(); }
});

test("Downloads shows matched covers, readable names and useful timing without losing the original torrent", async () => {
  const card = await connectedCard();
  try {
    const [movie, episode, , seed, paused] = card._serviceData("qbittorrent").torrents;
    assert.ok(card._downloadRow(movie).includes(movie.media.poster));
    assert.doesNotMatch(card._downloadRow(movie), /review-torrent-delete/);
    card._nav("qbittorrent");
    const markup = card._downloadRow(movie, true);
    assert.match(markup, /<strong>Dune: Part Two<\/strong>/);
    assert.match(markup, /2024 · 2160p/);
    assert.match(markup, /loading="lazy" referrerpolicy="no-referrer"/);
    assert.match(markup, /class="transfer-time">.* left/);
    assert.match(markup, /data-control="pause"/);
    assert.match(markup, /<details class="transfer" data-preserve-open>/);
    assert.ok(markup.includes(`<strong>${movie.name}</strong>`));
    assert.ok(markup.indexOf("review-torrent-delete") > markup.indexOf("</summary>"));
    const series = card._downloadRow(episode, true);
    assert.match(series, /The Last of Us/);
    assert.match(series, /S02E03 · 1080p/);
    assert.ok(series.includes(episode.media.poster));
    const completed = card._downloadRow({...seed, state: "stalledUP", eta: 431000}, true);
    assert.match(completed, /Seeding/);
    assert.match(completed, /100%/);
    assert.doesNotMatch(completed, /transfer-time|4d 23h| left/);
    assert.match(card._downloadRow(paused, true), /data-control="resume"/);
    for (const search of ["dune: part two", "DDP5.1.HEVC"]) {
      card._torrentQuery = search;
      assert.deepEqual(card._matchingTorrents(), [movie]);
    }
    card.setConfig({tab_visibility: {radarr: {mode: "hidden"}}});
    assert.doesNotMatch(card._downloadRow(movie, true), /<img|Dune: Part Two/);
    assert.ok(card._downloadRow(episode, true).includes(episode.media.poster));
  } finally { card.disconnectedCallback(); }
});

test("Downloads handles missing or unsafe artwork, offline actions and arbitrary filenames", async () => {
  const card = await connectedCard();
  try {
    const row = {hash: "a".repeat(40), name: "Hope.2026.1080p.WEBRip.Korean.10Bit.mkv",
      group: "downloading", state: "stalledDL", progress: .9999, eta: 8640000};
    const plain = card._downloadRow(row, true);
    assert.match(plain, /<strong>Hope<\/strong>/);
    assert.match(plain, /2026 · 1080p/);
    assert.match(plain, /Stalled/);
    assert.match(plain, />99%/);
    assert.doesNotMatch(plain, /<img| left|NaN|undefined/);
    const raw = card._downloadRow({...row, name: "Archive & <download>.zip"}, true);
    assert.match(raw, /Archive &amp; &lt;download&gt;\.zip/);
    assert.doesNotMatch(raw, /<download>/);
    card._data.services.qbittorrent.connected = false;
    const offline = card._downloadRow({...row, media: {service: "radarr", title: "Movie & <title>",
      poster: "https://images.test/poster?apikey=private"}}, true);
    assert.match(offline, /Movie &amp; &lt;title&gt;/);
    assert.doesNotMatch(offline, /<img|private/);
    assert.match(offline, /data-control="pause"[^>]+disabled/);
    assert.match(offline, /data-action="review-torrent-delete"[^>]+disabled/);
  } finally { card.disconnectedCallback(); }
});

test("Downloads layout keeps covers, progress, filters and controls aligned on phones and desktops", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const card = new AkurrCard();
  const torrent = {name: "Release".repeat(20) + ".1080p.mkv", hash: "a".repeat(40), group: "downloading",
    category: "Series".repeat(15), size: 2 ** 32, downloaded: 2 ** 31, state: "downloading", progress: .5,
    dlspeed: 102400000, upspeed: 250000, eta: 7500,
    media: {service: "radarr", title: "The 12 Dates of Christmas", year: 2026}};
  card._data = {permissions: {manage: true}, services: {qbittorrent: {connected: true, data: {torrents: [torrent],
    counts: {all: 123, downloading: 3, seeding: 120}, stats: {dl_info_speed: 102400000, up_info_speed: 978548}}}}};
  const downloads = card._downloads([{id: "radarr", label: "Radarr"}]);
  card._torrentSelection = new Set([torrent.hash]);
  const selection = card._torrentSelectionToolbar([torrent]) + card._downloadRow(torrent, true);
  const markup = `<style>${styles}</style>${downloads}<section class="downloads" id="selection">${selection}</section>`;
  const page = `<!doctype html><div id="host"></div><script>
    const host = document.getElementById("host");
    const root = host.attachShadow({mode: "open"});
    root.innerHTML = ${JSON.stringify(markup)};
    const get = selector => root.querySelector(selector);
    const rect = selector => get(selector).getBoundingClientRect();
    const results = [248, 280, 310, 340, 390, 520, 600, 720, 880, 1200].map(width => {
      host.style.width = width + "px";
      const cover = rect(".transfer-cover"), title = rect(".transfer-heading"), pause = rect(".transfer-toggle");
      const rates = rect(".transfer-live"), bar = rect(".transfer-progress");
      const summary = get("summary"), info = get("details"), trash = get(".torrent-delete");
      const aligned = cover.width >= 40 && cover.height >= cover.width * 1.45 && cover.right < title.left &&
        title.right <= pause.left && (title.right <= rates.left || title.bottom <= rates.top) &&
        (rates.right <= pause.left || pause.bottom <= rates.top) && bar.top >= rates.bottom &&
        bar.top >= title.bottom && rect(".track").width > 30;
      const collapsed = !info.open && !trash.checkVisibility() && info.clientHeight === summary.offsetHeight;
      summary.click();
      const expanded = info.open && trash.checkVisibility() && rect(".torrent-delete").top >= rect("summary").bottom;
      const buttons = [...root.querySelectorAll("button,.torrent-check")].filter(el => el.checkVisibility());
      const fits = buttons.every(el => el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth + 1) &&
        [...root.querySelectorAll(".downloads,.transfer-row,.transfer-head,.transfer-search,.transfer-details,.stat")]
          .every(el => el.scrollWidth <= el.clientWidth + 1);
      const controls = rect(".filter-input").right < rect(".torrent-select").left &&
        rect(".filter-input").top === rect(".torrent-select").top && pause.width >= 44 &&
        rect("#selection .transfer-heading").right <= rect(".torrent-check").left;
      info.open = false;
      return {width, aligned, collapsed, expanded, fits, controls};
    });
    document.body.textContent = JSON.stringify(results);
  </script>`;
  const output = renderInChrome(chrome, page);
  const sizes = JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null");
  assert.equal(sizes?.length, 10);
  assert.deepEqual(sizes.filter(s => !s.aligned || !s.collapsed || !s.expanded || !s.fits || !s.controls), []);
});

test("the production card hides write controls for viewers",async()=>{
  const card=await connectedCard();
  try{
    card._hass.setRole("viewer");card._nav("qbittorrent");
    assert.equal(card.shadowRoot.innerHTML.includes('data-action="torrent"'),false);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="review-torrent-delete"/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="toggle-torrent-selection"/);
    card._nav("radarr");assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="find-queue-releases"/);
    card._nav("prowlarr");assert.equal(card.shadowRoot.innerHTML.includes('data-action="feed-grab"'),false);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="feed-seerr"|data-change="feed-mode"/);
    assert.match(card.shadowRoot.innerHTML, /data-action="feed-copy-title" data-title="Dune: Part Two"/);
  }finally{card.disconnectedCallback();}
});

test("Downloads confirms deletion of a single torrent and keeps its files unless selected", async () => {
  const card = await connectedCard();
  const writes = [];
  const callWS = card._hass.callWS.bind(card._hass);
  const click = (action, hash) => card._click({target: {closest: () => ({dataset: {action, hash}})}});
  card._hass.callWS = async message => {
    if (message.action === "delete_torrent") writes.push(message);
    return callWS(message);
  };
  try {
    card._nav("qbittorrent");
    const {torrents} = card._serviceData("qbittorrent");
    const [first, second] = torrents;
    assert.match(card.shadowRoot.innerHTML, /data-action="review-torrent-delete"/);
    click("review-torrent-delete", first.hash);
    assert.match(card.shadowRoot.innerHTML, /Downloaded files will stay on disk/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-change="torrent-delete-files" checked/);
    click("close-dialog");
    assert.equal(writes.length, 0);
    assert.equal(card._serviceData("qbittorrent").counts.all, torrents.length);

    click("review-torrent-delete", first.hash);
    await click("confirm-torrent-delete");
    assert.equal(card._dialog, null);
    assert.match(card.shadowRoot.innerHTML, /Downloaded files kept/);
    assert.equal(card._serviceData("qbittorrent").counts.all, torrents.length - 1);
    assert.equal(card._serviceData("qbittorrent").torrents[0].hash, second.hash);

    click("review-torrent-delete", second.hash);
    card._change({target: {dataset: {change: "torrent-delete-files"}, checked: true}});
    assert.match(card.shadowRoot.innerHTML, /Delete torrent and files/);
    await click("confirm-torrent-delete");
    assert.deepEqual(writes.map(({torrent_hash, delete_files}) => [torrent_hash, delete_files]),
      [[first.hash, false], [second.hash, true]]);
    assert.equal(card._serviceData("qbittorrent").counts.all, torrents.length - 2);
  } finally { card.disconnectedCallback(); }
});

test("Downloads reviews every selected torrent across filters and deletes the batch once", async () => {
  const card = await connectedCard();
  const writes = [];
  const callWS = card._hass.callWS.bind(card._hass);
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  card._hass.callWS = async message => {
    if (message.action === "delete_torrent") writes.push(message);
    return callWS(message);
  };
  try {
    card._nav("qbittorrent");
    const {torrents} = card._serviceData("qbittorrent");
    const first = torrents.find(torrent => torrent.group === "downloading");
    const seeding = torrents.filter(torrent => torrent.group === "seeding");
    click("toggle-torrent-selection");
    card._change({target: {dataset: {change: "select-torrent", hash: first.hash}, checked: true}});
    click("torrent-filter", {filter: "seeding"});
    assert.match(card.shadowRoot.innerHTML, /1 selected · 1 hidden by filters/);
    click("toggle-shown-torrents");
    assert.equal(card._torrentSelection.size, 1 + seeding.length);
    click("toggle-shown-torrents");
    assert.deepEqual([...card._torrentSelection], [first.hash]);
    click("toggle-shown-torrents");
    click("review-selected-torrent-delete");
    assert.match(card.shadowRoot.innerHTML, /aria-label="Torrents to delete"/);
    const selected = [first, ...seeding];
    assert.deepEqual(card._dialog.rows, selected);
    click("close-dialog");
    assert.deepEqual(writes, []);
    assert.equal(card._torrentSelection.size, selected.length);
    click("review-selected-torrent-delete");
    await click("confirm-torrent-delete");
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].torrent_hashes, selected.map(torrent => torrent.hash));
    assert.equal(writes[0].delete_files, false);
    assert.equal(card._torrentSelection, null);
    assert.deepEqual(card._serviceData("qbittorrent").torrents,
      torrents.filter(torrent => !selected.includes(torrent)));
  } finally { card.disconnectedCallback(); }
});

test("Downloads pauses and resumes the same checked torrents in one request per action", async () => {
  const card = await connectedCard();
  const writes = [];
  const pauseRequest = Promise.withResolvers();
  const callWS = card._hass.callWS.bind(card._hass);
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  card._hass.callWS = async message => {
    if (message.action === "torrent") {
      writes.push(message);
      if (message.torrent_action === "pause") await pauseRequest.promise;
    }
    return callWS(message);
  };
  try {
    card._nav("qbittorrent");
    const {torrents} = card._serviceData("qbittorrent");
    const selected = [torrents.find(torrent => torrent.group === "downloading"),
      torrents.find(torrent => torrent.group === "seeding")];
    const hashes = selected.map(torrent => torrent.hash);
    const groups = () => card._serviceData("qbittorrent").torrents.filter(torrent => hashes.includes(torrent.hash))
      .map(torrent => torrent.group);
    click("toggle-torrent-selection");
    assert.match(card.shadowRoot.innerHTML, /data-control="pause" disabled/);
    await click("control-selected-torrents", {control: "pause"});
    assert.deepEqual(writes, []);
    for (const hash of hashes) {
      card._change({target: {dataset: {change: "select-torrent", hash}, checked: true}});
    }
    click("torrent-filter", {filter: "seeding"});
    const paused = click("control-selected-torrents", {control: "pause"});
    assert.match(card.shadowRoot.innerHTML, /data-control="resume" disabled/);
    await click("control-selected-torrents", {control: "resume"});
    assert.equal(writes.length, 1);
    pauseRequest.resolve();
    await paused;
    assert.deepEqual(groups(), ["paused", "paused"]);
    assert.deepEqual([...card._torrentSelection], hashes);
    await click("control-selected-torrents", {control: "resume"});
    assert.deepEqual(groups(), ["downloading", "seeding"]);
    assert.deepEqual([...card._torrentSelection], hashes);
    assert.deepEqual(writes.map(({torrent_action, torrent_hashes}) => [torrent_action, torrent_hashes]),
      [["pause", hashes], ["resume", hashes]]);
    assert.deepEqual(card._serviceData("qbittorrent").torrents.filter(torrent => !hashes.includes(torrent.hash)),
      torrents.filter(torrent => !hashes.includes(torrent.hash)));
  } finally { card.disconnectedCallback(); }
});

test("Copy title writes the release's clean name and confirms success", async () => {
  const card = await connectedCard();
  const copied = [];
  card.shadowRoot.ownerDocument = {defaultView: {navigator: {clipboard: {writeText: async text => copied.push(text)}}}};
  try {
    card._nav("prowlarr");
    const text = card.shadowRoot.innerHTML.match(/data-action="feed-copy-title" data-title="([^"]+)"/)[1];
    await card._click({target: {closest: () => ({dataset: {action: "feed-copy-title", title: text}})}});
    assert.deepEqual(copied, ["Dune: Part Two"]);
    assert.match(card.shadowRoot.innerHTML, /Title copied\./);
  } finally { card.disconnectedCallback(); }
});

test("Releases editor adds Prowlarr indexers and saves separate categories per source", async () => {
  const editor=AkurrCard.getConfigElement();
  editor.setConfig({title:"Akurr"});
  editor.hass=createDemoHass();
  const updates=[];
  editor.dispatchEvent=event=>updates.push(event.detail.config);
  await editor._load();
  const html=()=>editor.shadowRoot.innerHTML;
  assert.match(html(),/data-settings-section="releases"/);
  assert.match(html(),/Show Torrent.ai/);
  assert.doesNotMatch(html(),/Show Kino RU/);
  const edit=(sourceAction,source)=>editor._editReleases({dataset:{sourceAction,source}});
  const tick=(release,source,value,checked)=>editor._change({target:{dataset:{release,source},value,checked}});
  edit("picker");
  assert.match(html(),/Add Kino RU/);
  edit("add","12");
  edit("expand","7");
  assert.match(html(),/Filmai HD/);
  edit("all","7");
  tick("group","7","2",true);
  tick("tab","","tv",false);
  const saved=updates.at(-1);
  assert.deepEqual(saved.releases.tabs,["movies","animation"]);
  assert.deepEqual(saved.releases.sources.map(s=>s.groups),[["2"],["1","2","3","4","5","6"]]);
  const card=await connectedCard();
  try {
    card.setConfig(saved);
    card._nav("prowlarr");
    assert.doesNotMatch(card._feed(),/data-category="tv"/);
    assert.deepEqual(new Set(card._visibleFeed.map(r=>r.indexer_id)),new Set(["7","12"]));
    assert.ok(card._visibleFeed.every(r=>r.indexer_id!=="7" || r.group_ids[0]==="2"));
    const filter=(change,value)=>card._change({target:{dataset:{change},value,checked:true}});
    filter("tracker","12/2");
    assert.ok(card._visibleFeed.length && card._visibleFeed.every(r=>r.indexer_id==="12" && r.group_ids[0]==="2"));
    filter("feed-indexer","7");
    assert.ok(card._visibleFeed.every(r=>r.indexer_id==="7"));
    await feedClick(card,"clear-feed");
    filter("feed-language","RU");
    assert.ok(card._visibleFeed.length && card._visibleFeed.every(r=>r.indexer_id==="12"));
    tick("enable","12","",false);
    card.setConfig(updates.at(-1));
    assert.doesNotMatch(card._feed(),/Kino RU|data-category="animation"/);
    edit("remove","7");
    card.setConfig(updates.at(-1));
    assert.match(card._feed(),/No categories selected/);
    assert.equal(card._visibleFeed.length,0);
    card.setConfig(saved);
    assert.match(card._feed(),/Kino RU/);
  } finally { card.disconnectedCallback(); }
  editor._hass.setRole("viewer");
  await editor._load();
  assert.doesNotMatch(html(),/data-settings-section="releases"/);
});

test("Releases settings fit a narrow editor with the picker and an indexer expanded", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const editor=AkurrCard.getConfigElement();
  editor.setConfig({});
  editor.hass=createDemoHass();
  await editor._load();
  editor._indexers[0].name="LongIndexer".repeat(7);
  editor._indexers[1].name="Available".repeat(8);
  editor._openSections.add("releases");
  editor._releaseUI={picker:true,expanded:"7"};
  const markup=editor.shadowRoot.innerHTML.match(/<style>[\s\S]*?<\/style>/)[0]+editor._releaseSection();
  const page=`<!doctype html><meta charset="utf-8"><div id="host"></div><script>
    const host=document.getElementById("host"), root=host.attachShadow({mode:"open"});
    root.innerHTML=${JSON.stringify(markup)};
    const results=[280,320,390,600,800].map(width=>{
      host.style.width=width+"px";
      const items=[...root.querySelectorAll(".source-choice,.release-editor,.source-subset,.source-entry,.release-choices")];
      return items.length>8 && items.every(el=>el.offsetWidth>0 && el.scrollWidth<=el.clientWidth+1)
        && [...root.querySelectorAll("[data-source-action],.release-editor label")].every(el=>el.offsetHeight>=44);
    });
    document.body.textContent=JSON.stringify(results);
  </script>`;
  assert.match(renderInChrome(chrome,page),/<body>\[true,true,true,true,true\]<\/body>/);
});

test("Releases only loads an open tab and ignores stale results after card or tab changes", async () => {
  const card=await connectedCard();
  const data=card._serviceData("prowlarr");
  card._service("prowlarr").data={on_demand:true};
  const pending=[];
  card._hass.callWS=msg=>{
    const next=Promise.withResolvers();
    pending.push({msg,...next});
    return next.promise;
  };
  try {
    await card._loadFeed();
    assert.equal(pending.length,0);
    card._nav("prowlarr");
    await card._loadFeed();
    assert.equal(pending.length,1);
    assert.deepEqual(pending[0].msg,{type:"akurr/data",entry_id:"akurr-demo",kind:"release_feed",category:"movies"});
    pending[0].resolve({...data,category:"movies"});
    await Promise.resolve();
    assert.match(card._feed(),/Torrent.ai/);
    feedClick(card,"feed-category",{category:"tv"});
    assert.equal(pending[1].msg.category,"tv");
    card.setConfig({releases:{tabs:["movies"],sources:[{id:"12",groups:["1"],enabled:true},{id:"7",groups:["1"],enabled:false}]}});
    const result=card._loadFeed();
    assert.deepEqual(pending[2].msg.release_sources,[{id:"12",groups:["1"]}]);
    assert.deepEqual(pending[2].msg.release_tabs,["movies"]);
    pending[2].resolve({...data,category:"movies",warnings:["& <bad>"]});
    await result;
    pending[1].resolve({...data,category:"tv"});
    await Promise.resolve();
    assert.equal(card._feedCategory,"movies");
    assert.match(card._feed(),/Kino RU/);
    assert.match(card._feed(),/&amp; &lt;bad&gt;/);
    assert.doesNotMatch(card._feed(),/Torrent\.ai/);
    assert.ok(card._visibleFeed.every(row=>row.indexer_id==="12" && row.group_ids[0]==="1"));
    const failed=card._loadFeed(true);
    pending[3].reject(Error("Temporary failure"));
    await failed;
    assert.match(card._feed(),/Temporary failure/);
    assert.match(card._feed(),/Kino RU/);
  } finally { card.disconnectedCallback(); }
});

function feedSample(row, group="1", languages=["EN"]) {
  return {...row,indexer_id:"7",group_ids:[group],languages};
}

function feedClick(card, action, data = {}) {
  return card._click({target: {closest: () => ({dataset: {action, ...data}})}});
}

test("Torrent.ai opens the right Seerr movie and sends only the reviewed request", async () => {
  const card = await connectedCard();
  const calls = [];
  const callWS = card._hass.callWS;
  const movie = {id: 42, title: "The Dog Stars", year: "2026", media_type: "movie"};
  card._hass.callWS = async msg => {
    calls.push(msg);
    if (msg.kind === "search") return {results: [
      {...movie, id: 21, year: "1987"}, {...movie, id: 99, media_type: "tv"}, movie,
    ]};
    if (msg.action) return {ok: true};
    return callWS(msg);
  };
  try {
    card._hass.setRole("requester");
    card._serviceData("prowlarr").movies = [
      feedSample({title: "Other 1080p EN"}),
      feedSample({id: "a".repeat(64), title: "The Dog Stars (2026) BD-Remux 1080p LT/RU/EN - LTSubs"}, "2", ["LT","RU","EN"]),
    ];
    card._nav("prowlarr");
    card._change({target: {dataset: {change: "feed-language"}, value: "LT"}});
    card._change({target: {dataset: {change: "tracker"}, value: "7/2", checked: true}});
    assert.match(card._feed(), /Open in Seerr/);
    assert.doesNotMatch(card._feed(), /feed-grab|feed-mode|Other 1080p/);
    assert.equal(calls.length, 0);
    await feedClick(card, "feed-seerr", {index: "0"});
    assert.deepEqual(calls[0], {type: "akurr/data", entry_id: "akurr-demo", kind: "search", query: "The Dog Stars", page: 1});
    assert.equal(card._dialog.kind, "media");
    assert.equal(card._dialog.row.id, 42);
    assert.match(card._renderDialog(), /Radarr chooses the release/);
    assert.match(card._renderDialog(), /Quality profile/);
    card._change({target: {dataset: {change: "profile"}, value: "2"}});
    card._change({target: {dataset: {change: "folder"}, value: "/data/media/movies"}});
    assert.equal(calls.some(msg => msg.action), false);
    await feedClick(card, "send-request");
    await feedClick(card, "send-request");
    assert.deepEqual(calls.filter(msg => msg.action), [{type: "akurr/action", entry_id: "akurr-demo", action: "request",
      media_type: "movie", media_id: 42, is_4k: false, profile_id: 2, root_folder: "/data/media/movies", server_id: 0}]);
    card._closeDialog();
    assert.equal(card._page, "prowlarr");
    assert.ok(card._feedFilters.language==="LT" && card._feedFilters.groups.includes("7/2"));
  } finally { card.disconnectedCallback(); }
});

test("Torrent.ai TV and animation preselect only an available season, including after a 4K switch", async () => {
  const card = await connectedCard();
  const writes = [];
  const callWS = card._hass.callWS;
  card._hass.callWS = async message => {
    if (message.action) { writes.push(message); return {ok: true}; }
    return callWS(message);
  };
  try {
    const data = card._serviceData("prowlarr");
    data.tv = [feedSample({title: "Modern.Family.S02E03.WEB-DL.1080p.LT"}, "3", ["LT"])];
    data.animation = [feedSample({title: "The Simpsons 2x03 BDRip"},"5"), feedSample({title: "The Simpsons S09E03 1080p"},"5"), ...data.animation];
    card._nav("prowlarr");
    feedClick(card, "feed-category", {category: "tv"});
    await feedClick(card, "feed-seerr", {index: 0});
    assert.equal(card._dialog.row.id, 1421);
    assert.deepEqual([...card._dialog.seasons], [2]);
    assert.match(card._renderDialog(), /full seasons/);
    await card._loadOptions4k(true);
    assert.deepEqual([...card._dialog.seasons], [2]);
    await card._sendRequest();
    assert.deepEqual(writes.map(m => [m.action, m.media_type, m.media_id, m.seasons, m.is_4k]),
      [["request", "tv", 1421, [2], true]]);
    card._closeDialog();
    feedClick(card, "feed-category", {category: "animation"});
    await feedClick(card, "feed-seerr", {index: 0});
    assert.equal(card._dialog.row.media_type, "tv");
    assert.deepEqual([...card._dialog.seasons], [2]);
    card._closeDialog();
    await feedClick(card, "feed-seerr", {index: 1});
    assert.equal(card._dialog.seasons.size, 0);
    await card._sendRequest();
    assert.equal(writes.length, 1);
    card._closeDialog();
    await feedClick(card, "feed-seerr", {index: 2});
    assert.equal(card._dialog.row.media_type, "movie");
    assert.equal(card._dialog.row.title, "The Wild Robot");
  } finally { card.disconnectedCallback(); }
});

test("Torrent.ai handles duplicate titles, search errors, manual matches and blocked Seerr requests", async () => {
  const card = await connectedCard();
  const calls = [];
  const callWS = card._hass.callWS;
  const result = {media_type: "movie", title: "Film", id: 47, year: "2025"};
  card._hass.callWS = async msg => {
    calls.push(msg);
    if (msg.kind !== "search") return callWS(msg);
    if (msg.query === "Film") return {results: [result, {...result, id: 48}]};
    if (msg.query === "retry") throw Error("Try once more");
    return {results: msg.page === 1 ? [] : [{...result, title: 'Film & <script>', media_status: 5}], total_pages: 2};
  };
  try {
    card._serviceData("prowlarr").movies = [feedSample({title: "Film (2025) BDRip"})];
    card._nav("prowlarr");
    await feedClick(card, "feed-seerr", {index: 0});
    assert.equal(card._dialog.kind, "feed-search");
    assert.equal(card._dialog.rows.length, 2);
    const changeQuery = value => card._input({target: {dataset: {input: "feed-query"}, value}});
    changeQuery("retry");
    await card._searchFeed();
    assert.match(card._renderDialog(), /Try once more/);
    changeQuery('Other "name"');
    await card._searchFeed();
    assert.match(card._renderDialog(), /No matches/);
    assert.match(card._renderDialog(), /Other &quot;name&quot;/);
    await feedClick(card, "feed-page", {page: "2"});
    assert.match(card._renderDialog(), /Film &amp; &lt;script&gt;/);
    await feedClick(card, "feed-match", {index: "0"});
    assert.equal(card._dialog.row.id, 47);
    assert.match(card._renderDialog(), /data-action="send-request" disabled>Downloaded/);
    await card._sendRequest();
    feedClick(card, "feed-back");
    assert.equal(card._dialog.kind, "feed-search");
    assert.equal(card._dialog.page, 2);
    assert.equal(card._query, "");
    assert.equal(calls.some(msg => msg.action), false);
  } finally { card.disconnectedCallback(); }
});

test("Torrent.ai ignores late Seerr results and does not fall back to a grab when offline or hidden", async () => {
  const card = await connectedCard();
  const calls = [];
  const pending = Promise.withResolvers();
  card._hass.callWS = msg => { calls.push(msg); return pending.promise; };
  try {
    card._nav("prowlarr");
    const lookup = feedClick(card, "feed-seerr", {index: 0});
    card._closeDialog();
    pending.resolve({results: [{media_type: "movie", title: "Dune: Part Two", year: "2024", id: 693134}]});
    await lookup;
    assert.equal(card._dialog, null);
    card._service("seerr").connected = false;
    assert.match(card._feed(), /Seerr is offline/);
    assert.doesNotMatch(card._feed(), /data-action="feed-grab"/);
    await feedClick(card, "feed-seerr", {index: 0});
    await feedClick(card, "feed-grab", {index: 0});
    card._service("seerr").connected = true;
    card.setConfig({tab_visibility: {seerr: {mode: "hidden"}}});
    assert.doesNotMatch(card._feed(), /data-action="feed-seerr"/);
    await feedClick(card, "feed-seerr", {index: 0});
    card._hass.setRole("viewer");
    await feedClick(card, "feed-grab", {index: 0});
    assert.equal(calls.length, 1);
  } finally { card.disconnectedCallback(); }
});

test("Torrent.ai keeps exact grabs separate for admins and resets to Seerr on return", async () => {
  const card = await connectedCard();
  const calls = [];
  card._hass.callWS = async msg => { calls.push(msg); };
  try {
    card._nav("prowlarr");
    assert.match(card._feed(), /data-action="feed-seerr"/);
    assert.doesNotMatch(card._feed(), /data-action="feed-grab"/);
    card._change({target: {dataset: {change: "feed-mode"}, value: "direct"}});
    assert.match(card._feed(), /data-action="feed-grab"/);
    await feedClick(card, "feed-grab", {index: 0});
    assert.equal(calls.length, 1);
    assert.equal(calls[0].action, "feed_grab");
    assert.equal(calls[0].service, "radarr");
    assert.equal(calls[0].release_id, card._visibleFeed[0].id);
    assert.equal(calls[0].indexer_id, "7");
    card._nav("overview");
    card._nav("prowlarr");
    assert.match(card._feed(), /data-action="feed-seerr"/);
    delete card._data.services.seerr;
    assert.match(card._feed(), /data-action="feed-grab"/);
    assert.doesNotMatch(card._feed(), /data-action="feed-seerr"/);
  } finally { card.disconnectedCallback(); }
});

test("Torrent.ai layout keeps Open in Seerr, Copy title and the picker usable at phone and desktop widths", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const card = await connectedCard();
  try {
    const title = "Spider-Man: Brand New Day (2026) BD-Remux 1080p LT/RU/EN - LTSubs";
    card._serviceData("prowlarr").movies = [feedSample({title, seeders: 100, size: 2 ** 34})];
    card._hass.callWS = async () => ({results: [{id: 42, media_type: "movie", title: "LongTitle".repeat(12), year: "2020"}], total_pages: 2});
    card._nav("prowlarr");
    const feed = card._feed();
    await card._openFeedTitle(0);
    const html = `<style>${styles}</style><main class="main">${feed}</main>${card._renderDialog()}`;
    const page = `<!doctype html><meta charset="utf-8"><div id="host"></div><script>
      const host = document.getElementById("host");
      const root = host.attachShadow({mode: "open"});
      root.innerHTML = ${JSON.stringify(html)};
      const dialog = root.querySelector("dialog");
      dialog.style.width = "95%";
      dialog.showModal();
      const results = [280, 320, 360, 390, 540, 760, 1100].map(width => {
        host.style.width = width + "px";
        dialog.style.width = Math.min(780, width - 18) + "px";
        const buttons = [...root.querySelectorAll(".feed-actions button,.feed-match,.feed-search button,.feed-pages button")];
        const layout = [...root.querySelectorAll(".feed-release,.feed-actions,.feed-search,.feed-match,.feed-pages,.dialog-body")];
        const release = root.querySelector(".release-content").getBoundingClientRect();
        const action = root.querySelector('[data-action="feed-seerr"]').getBoundingClientRect();
        return {width, fits: layout.length === 6 && layout.every(el => el.scrollWidth <= el.clientWidth + 1),
          touches: buttons.length === 6 && buttons.every(el => el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth + 1),
          aligned: width <= 760 ? action.top > release.bottom : action.left > release.right};
      });
      dialog.close();
      document.body.textContent = JSON.stringify(results);
    </script>`;
    const output = renderInChrome(chrome, page);
    const results = JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null");
    assert.equal(results?.length, 7);
    assert.deepEqual(results.filter(item => !item.fits || !item.touches || !item.aligned), []);
  } finally { card.disconnectedCallback(); }
});

test("Overview editor keeps a custom layout across switches, presets and visibility rules", async () => {
  const editor = AkurrCard.getConfigElement();
  const scope = {mode: "users", users: ["admin"]};
  editor.setConfig({show_popular: false, tab_visibility: {overview: scope}});
  editor.hass = createDemoHass();
  await editor._load();
  let saved;
  editor.dispatchEvent = event => { saved = event.detail.config; };
  const preset = overviewPreset => editor._editOverview({dataset: {overviewPreset}});
  const toggle = checked => editor._change({target: {dataset: {key: "show_overview"}, checked, type: "checkbox"}});
  const section = overviewSection => editor._change({target: {dataset: {overviewSection}, checked: true, type: "checkbox"}});
  const card = await connectedCard();
  const body = () => card.shadowRoot.innerHTML.split("</style>").pop();
  try {
    assert.match(editor.shadowRoot.innerHTML, /data-settings-section="overview"/);
    assert.equal(editor.shadowRoot.innerHTML.match(/data-overview-section=/g).length, 12);
    card.setConfig(editor._config);
    assert.doesNotMatch(body(), /Popular movies|Popular TV shows|Fresh releases|Now playing/);
    preset("none");
    card.setConfig(saved);
    assert.match(body(), /Nothing to show yet/);
    assert.doesNotMatch(body(), /Download speed|Media queue|Recent activity|Downloading now/);
    section("popular_tv");
    section("free_space");
    toggle(false);
    assert.equal(saved.show_overview, false);
    assert.deepEqual(saved.tab_visibility.overview, scope);
    assert.match(editor.shadowRoot.innerHTML, /First available tab/);
    card.setConfig(saved);
    assert.equal(card._page, "qbittorrent");
    assert.doesNotMatch(body(), /data-page="overview"/);
    card._nav("overview");
    assert.equal(card._page, "qbittorrent");
    toggle(true);
    card.setConfig(saved);
    assert.equal(card._page, "overview");
    assert.match(body(), /Popular TV shows/);
    assert.match(body(), /Free space/);
    assert.doesNotMatch(body(), /Popular movies|Download speed|Media queue|Recent activity/);
    preset("all");
    card.setConfig(saved);
    assert.match(body(), /Now playing/);
    assert.match(body(), /Fresh releases/);
    assert.match(body(), /Popular movies/);
    preset("reset");
    assert.equal(saved.overview_sections, undefined);
    assert.equal(saved.show_popular, true);
    assert.deepEqual(saved.tab_visibility.overview, scope);
    card.setConfig(saved);
    assert.doesNotMatch(body(), /Now playing|Fresh releases|Popular TV shows/);
    card._hass.setRole("requester");
    assert.doesNotMatch(body(), /data-page="overview"/);
    editor.setConfig({tab_visibility: {overview: {...scope, mode: "hidden"}}});
    toggle(true);
    assert.deepEqual(saved.tab_visibility.overview, scope);
  } finally { card.disconnectedCallback(); }
});

test("Overview falls back to an available tab on initial connection, including a hidden default", async () => {
  const card = new AkurrCard();
  const hass = createDemoHass();
  const subscribe = hass.connection.subscribeMessage;
  hass.connection.subscribeMessage = (notify, request) => subscribe(data => {
    delete data.services.qbittorrent;
    notify(data);
  }, request);
  const config = {show_overview: false, tab_visibility: {radarr: {mode: "hidden"}}};
  card.setConfig(config);
  card.hass = hass;
  try {
    await card._connect();
    assert.equal(card._page, "sonarr");
    card.setConfig({...config, default_page: "seerr"});
    assert.equal(card._page, "seerr");
    card.setConfig({...config, default_page: "radarr"});
    assert.equal(card._page, "sonarr");
    card.setConfig({show_overview: false, tab_visibility: Object.fromEntries(PAGES.slice(1).map(p => [p.id, {mode: "hidden"}]))});
    assert.match(card.shadowRoot.innerHTML, /No Akurr tabs are visible/);
  } finally { card.disconnectedCallback(); }
});

test("Overview previews respect personal access, on-demand requests and disabled sections", async () => {
  const card = await connectedCard();
  const profile = "c".repeat(32);
  const data = card._serviceData("prowlarr");
  card._service("prowlarr").data = {on_demand: true};
  const calls = [];
  const send = card._hass.callWS;
  card._hass.callWS = async msg => {
    calls.push(msg);
    if (msg.kind === "release_feed") return data;
    if (msg.kind === "jellyfin_resume") return [{title: "Personal film", id: "1", progress: 35, played_seconds: 300}];
    return send(msg);
  };
  const body = () => card.shadowRoot.innerHTML.split("</style>").pop();
  const enabled = {jellyfin_resume_profile: profile, overview_sections: {
    popular_tv: true, now_playing: true, releases: true, movie_activity: false,
  }};
  try {
    card.setConfig({jellyfin_resume_profile: profile, overview_sections: {continue_watching: false}});
    await card._loadFeed();
    assert.deepEqual(calls, []);
    card.setConfig(enabled);
    await card._loadFeed();
    assert.match(body(), /Personal film/);
    assert.match(body(), /aria-valuenow="35"/);
    assert.match(body(), /class="overview-stream"/);
    assert.match(body(), /data-live-key="release-/);
    assert.match(body(), /<span class="tag">SONARR<\/span>/);
    assert.doesNotMatch(body(), /data-live-key="radarr-/);
    assert.equal(calls.find(msg => msg.kind === "jellyfin_resume").jellyfin_profile, profile);
    await card._loadFeed();
    assert.equal(calls.filter(msg => msg.kind === "release_feed").length, 1);
    const restricted = {tab_visibility: Object.fromEntries(["jellyfin", "jellystat", "prowlarr", "seerr", "qbittorrent"]
      .map(id => [id, {mode: "admins"}]))};
    card.setConfig({...enabled, ...restricted});
    card._hass.setRole("requester");
    await card._loadFeed(true);
    assert.doesNotMatch(body(), /Personal film|Continue Watching|Now playing|Fresh releases|Popular TV shows|Free space/);
    assert.equal(calls.filter(msg => msg.kind === "release_feed").length, 1);
    card._hass.setRole("admin");
    card.setConfig({jellyfin_resume_profile: profile, overview_sections: {continue_watching: false}});
    assert.doesNotMatch(body(), /Personal film/);
    card._nav("jellyfin");
    await card._loadJellyfinResume(true);
    assert.match(body(), /Personal film/);
  } finally { card.disconnectedCallback(); }
});

test("Overview activity opens the right manager, labels events and collapses idle services", async () => {
  const card = await connectedCard();
  try {
    card._serviceData("qbittorrent").torrents = [];
    card._serviceData("jellystat").sessions = [];
    card._serviceData("radarr").history.rows[0].state = "movieFileDeleted";
    card.setConfig({overview_sections: {now_playing: true, tv_activity: false}});
    const html = card.shadowRoot.innerHTML;
    assert.match(html, /All caught up/);
    assert.match(html, /No active streams/);
    assert.match(html, /File removed/);
    assert.doesNotMatch(html, /movieFileDeleted|data-live-key="overview-downloads"|data-live-key="overview-streams"/);
    card._managerTabs.radarr = "library";
    card._click({target: {closest: () => ({dataset: {action: "overview-activity", page: "radarr"}})}});
    assert.equal(card._page, "radarr");
    assert.equal(card._managerTabs.radarr, "activity");
  } finally { card.disconnectedCallback(); }
});

test("Overview shelves, panels and settings fit phone and desktop widths", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Chrome is unavailable");
  const card = await connectedCard();
  try {
    const config = {title: "A long household dashboard title", jellyfin_resume_profile: "c".repeat(32),
      overview_sections: {now_playing: true, releases: true, popular_tv: true}};
    card.setConfig(config);
    card._jellyfinResume.items = Array.from({length: 6}, (_, i) =>
      ({id: String(i), title: "Long title ".repeat(9), progress: 92, played_seconds: 6500}));
    card._render();
    const editor = AkurrCard.getConfigElement();
    editor._openSections.add("overview");
    editor.setConfig(config);
    const markup = card.shadowRoot.innerHTML.replace(/ src="[^"]*"/g, "");
    const page = `<!doctype html><meta charset="utf-8"><div id="host"></div><script>
      const host = document.getElementById("host"), root = host.attachShadow({mode:"open"});
      const failures = [];
      function fit(width, selector) {
        host.style.width = width + "px";
        for (const el of root.querySelectorAll(selector)) {
          if (el.scrollWidth > el.clientWidth + 1) failures.push([width, el.className]);
        }
      }
      root.innerHTML = ${JSON.stringify(markup)};
      const rail = root.querySelector('[data-scroll="continue-watching"]');
      const items = width => {
        fit(width, ".main,.overview-header,.overview,.overview-rail>*,.overview-metric,.overview-stats,.overview-heading,.overview-panel,.overview-resume-info,.overview-stream,.overview-list,.overview-event,.transfer-row,.activity-row");
        return Math.round(rail.clientWidth / (rail.children[1].offsetLeft - rail.children[0].offsetLeft));
      };
      for (const width of [280,320,390,480,740,761,800,1024,1440,1900]) items(width);
      if (items(390) !== 1 || items(1440) !== 3) failures.push("shelf size");
      if (root.querySelector(".overview-arrows").offsetWidth === 0) failures.push("no controls");
      rail.replaceChildren(rail.firstElementChild);
      if (root.querySelector(".overview-arrows").offsetWidth) failures.push("extra controls");
      root.innerHTML = ${JSON.stringify(editor.shadowRoot.innerHTML)};
      for (const width of [280,320,390,470]) fit(width, '[data-settings-section="overview"],.overview-presets,.overview-choices,.overview-switch');
      document.body.textContent = JSON.stringify(failures);
    </script>`;
    assert.match(renderInChrome(chrome, page), /<body>\[\]<\/body>/);
  } finally { card.disconnectedCallback(); }
});

test("tab visibility applies to signed-in users, navigation and Overview shortcuts", async () => {
  const card = await connectedCard();
  try {
    const config = {
      default_page: "radarr",
      tab_visibility: {
        qbittorrent: {mode: "admins"},
        radarr: {mode: "admins"},
        sonarr: {mode: "users", users: ["requester"]},
        seerr: {mode: "users", users: ["requester", "admin"]},
        prowlarr: {mode: "hidden"},
      },
    };
    const tabs = () => [...card.shadowRoot.innerHTML.matchAll(/class="nav-item[^"]*" data-action="nav" data-page="([^"]+)"/g)].map(match => match[1]);
    card.setConfig(config);
    assert.equal(card._page, "radarr");
    assert.deepEqual(tabs(), ["overview", "qbittorrent", "radarr", "seerr", "jellyfin", "jellystat"]);
    await card._loadLibrary("radarr");
    await card._openLibrary(card._libraries.radarr[0], "radarr");
    assert.match(card.shadowRoot.innerHTML, /In your library/);

    card._hass.setRole("requester");
    assert.equal(card._page, "overview");
    assert.equal(card._dialog, null);
    assert.deepEqual(tabs(), ["overview", "sonarr", "seerr"]);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Downloading now|Download speed|RADARR \+ SONARR|data-page="qbittorrent"/);
    assert.match(card.shadowRoot.innerHTML, /<span class="tag">SONARR<\/span>/);
    card._nav("radarr");
    assert.equal(card._page, "overview");
    card._nav("seerr");
    assert.equal(card._page, "seerr");

    card._hass.setRole("viewer");
    assert.equal(card._page, "overview");
    assert.deepEqual(tabs(), ["overview"]);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /id="global-query"|Popular movies|Recent activity/);
    await card._runSearch();
    assert.equal(card._page, "overview");

    card.setConfig({...config, tab_visibility: {...config.tab_visibility, overview: {mode: "hidden"}}});
    assert.deepEqual(tabs(), []);
    assert.match(card.shadowRoot.innerHTML, /No Akurr tabs are visible for this account/);
  } finally {
    card.disconnectedCallback();
  }
});

test("media details load choices and send selected seasons through the card API",async()=>{
  const card=await connectedCard();
  try{
    const row=card._serviceData("seerr").tv.find(r=>r.media_status===1);
    await card._openMedia(row);assert.deepEqual([...card._dialog.seasons],[1,2,3]);
    card._dialog.seasons=new Set([2]);await card._sendRequest();
    assert.equal(card._dialog.sent,true);assert.equal(card._dialog.row.media_status,2);
  }finally{card.disconnectedCallback();}
});

test("My requests shows transfer progress and plays only the verified movie on the configured TV", async () => {
  const card = await connectedCard();
  card.setConfig({title: "Akurr", jellyfin_device_id: "demo-tv", webos_tv_entity: "media_player.demo_tv",
    jellyfin_resume_profile: "c".repeat(32)});
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const html = () => card.shadowRoot.innerHTML;
  const send = card._hass.callWS, calls = [];
  card._hass.callWS = message => { calls.push(message); return send(message); };
  try {
    card._nav("seerr");
    await click("my-requests");
    assert.equal(card._requests.personal, true);
    assert.deepEqual(card._requests.rows.map(row => row.title), ["Home Alone 3"]);
    assert.equal(calls.find(msg => msg.personal)?.jellyfin_profile, "c".repeat(32));
    assert.match(html(), /aria-valuenow="78"/);
    assert.match(html(), /data-request-id="4" disabled/);
    await click("request-play", {requestId: "4"});
    assert.equal(calls.some(msg => msg.action === "play_on_tv"), false);
    for (const stage of ["importing", "waiting", "ready"]) {
      await click("requests-refresh");
      assert.equal(card._requests.rows[0].progress.stage, stage);
    }
    assert.match(html(), /Ready in Jellyfin/);
    assert.match(html(), /Play on my TV/);
    assert.doesNotMatch(html(), /data-request-id="4" disabled/);
    await click("request-play", {requestId: "4"});
    const plays = calls.filter(msg => msg.action === "play_on_tv");
    assert.deepEqual(plays.map(msg => [msg.device_id, msg.jellyfin_item]), [["demo-tv", "9".repeat(32)]]);
  } finally { card.disconnectedCallback(); }
});

test("My requests opens the requested season, blocks stale playback and ignores late replies", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const send = card._hass.callWS;
  const show = {request_id: 2, id: 1396, media_type: "tv", seasons: [2], title: "Breaking Bad", request_status: 2,
    progress: {stage: "ready", item_id: (100).toString(16).padStart(32, "0"), season: 2, partial: true}};
  const page = {results: [show], total_pages: 1};
  let reply = async () => page;
  card._hass.callWS = message => message.kind === "seerr_requests" ? reply() : send(message);
  try {
    card._nav("seerr");
    await click("my-requests");
    assert.match(card.shadowRoot.innerHTML, /Episodes ready in Jellyfin/);
    await click("request-play", {requestId: "2"});
    assert.equal(card._dialog.seasonId, card._dialog.details.seasons.find(s => s.number === 2).id);
    card._closeDialog();
    reply = async () => { throw new Error("Seerr offline"); };
    await click("requests-refresh");
    assert.match(card.shadowRoot.innerHTML, /Refresh to check this request/);
    await click("request-play", {requestId: "2"});
    assert.equal(card._dialog, null);
    let resolve;
    reply = () => new Promise(done => { resolve = done; });
    const waiting = click("requests-refresh");
    await click("seerr-discover");
    resolve(page);
    await waiting;
    assert.equal(card._requests, null);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Episodes ready in Jellyfin/);
  } finally { card.disconnectedCallback(); }
});

test("My requests separates shared history, tracks a new season and clears personal data on role changes", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const html = () => card.shadowRoot.innerHTML;
  try {
    card._nav("seerr");
    await click("seerr-requests");
    assert.equal(card._requests.personal, false);
    assert.match(html(), /Home Alone 3/);
    card._hass.setRole("requester");
    assert.equal(card._requests, null);
    await click("seerr-requests");
    assert.equal(card._requests.personal, true);
    assert.doesNotMatch(html(), /Home Alone 3|>All requests</);
    await click("request-more", {index: 0});
    await click("send-request");
    assert.match(html(), /Track in My requests/);
    await click("track-request");
    assert.equal(card._dialog, null);
    assert.deepEqual(card._requests.rows[0].seasons, [2]);
    assert.match(html(), /Season 2</);
    assert.doesNotMatch(html(), /Home Alone 3/);
    card._hass.setRole("admin");
    await click("my-requests");
    assert.deepEqual(card._requests.rows.map(row => row.title), ["Home Alone 3"]);
  } finally { card.disconnectedCallback(); }
});

test("Seerr Requests reopens a show without searching and refreshes after sending only Season 2", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const filter = (filter, value) => card._change({target: {dataset: {change: "requests-filter", filter}, value}});
  const html = () => card.shadowRoot.innerHTML;
  const callWS = card._hass.callWS, calls = [];
  let latestPage;
  card._hass.callWS = message => {
    calls.push(message);
    const result = callWS(message);
    if (message.kind === "seerr_requests") latestPage = result;
    return result;
  };
  try {
    card._hass.setRole("requester");
    card._nav("seerr");
    assert.match(html(), /data-action="seerr-requests"/);
    assert.equal(calls.length, 0);
    await click("seerr-requests");
    assert.match(html(), /The Simpsons/);
    assert.match(html(), /Season 1</);
    assert.match(html(), /HD-1080p/);
    assert.match(html(), /Interstellar/);
    await click("request-details", {index: 1});
    assert.equal(card._dialog.row.title, "Interstellar");
    assert.match(html(), /A closer look/);
    card._closeDialog();
    await filter("type", "tv");
    assert.doesNotMatch(html(), /Interstellar/);
    await click("request-more", {index: 0});
    assert.equal(card._dialog.row.id, 456);
    assert.deepEqual([...card._dialog.seasons], [2]);
    assert.match(html(), /Season 2 selected/);
    assert.doesNotMatch(html(), /class="discover-details"/);
    assert.equal(calls.filter(m => m.action === "request").length, 0);
    await click("send-request");
    await latestPage;
    card._closeDialog();
    assert.equal(calls.some(m => m.kind === "search"), false);
    assert.deepEqual(calls.filter(m => m.action === "request").map(m => [m.media_id, m.seasons]), [[456, [2]]]);
    assert.equal(card._requests.type, "tv");
    assert.deepEqual(card._requests.rows.map(row => row.seasons), [[2], [1]]);
    assert.match(html(), /Season 2</);
    await click("request-more", {index: 1});
    assert.deepEqual([...card._dialog.seasons], [3]);
    card._closeDialog();
    await filter("status", "completed");
    assert.match(html(), /No matching requests/);
    click("seerr-discover");
    assert.match(html(), /Popular TV shows/);
  } finally { card.disconnectedCallback(); }
});

test("Seerr Requests finds an earlier season after reconnecting and lets global search return to Discover", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  try {
    card._nav("seerr");
    const show = card._serviceData("seerr").tv.find(row => row.title === "Modern Family");
    await card._openMedia(show);
    card._dialog.seasons = new Set([1]);
    await click("send-request");
    card._closeDialog();
    await card._connect();
    await click("seerr-requests");
    assert.equal(card._requests.rows[0].title, "Modern Family");
    await click("request-more", {index: 0});
    assert.deepEqual([...card._dialog.seasons], [2]);
    card._closeDialog();
    card._setQuery("Dune");
    await card._runSearch();
    assert.equal(card._requests, null);
    assert.match(card.shadowRoot.innerHTML, /data-source="search"/);
    await click("seerr-requests");
    assert.equal(card._query, "");
    assert.match(card.shadowRoot.innerHTML, /Modern Family/);
  } finally { card.disconnectedCallback(); }
});

test("Seerr Requests keeps pending versions separate, filters the entire list and ignores late replies", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const filter = (filter, value) => card._change({target: {dataset: {change: "requests-filter", filter}, value}});
  const row = {request_id: 3, media_type: "tv", id: 42, title: "American Housewife", request_status: 2,
    is_4k: true, seasons: [1], profile: "<img onerror=bad>", media_status_4k: 3};
  const stale = Promise.withResolvers(), messages = [];
  let fail = true;
  card._hass.callWS = async message => {
    messages.push(message);
    if (message.kind === "request_options") return {seasons: [1, 2, 3]};
    if (message.kind !== "seerr_requests") throw new Error("Unexpected request");
    if (fail) throw new Error("Seerr unavailable");
    if (message.media_type === "movie") return stale.promise;
    return {results: [row, {...row, request_id: 2, is_4k: false, seasons: [2]}], total_pages: 5};
  };
  try {
    card._nav("seerr");
    await click("seerr-requests");
    assert.match(card.shadowRoot.innerHTML, /Seerr unavailable[^]*?Retry/);
    fail = false;
    await click("requests-refresh");
    await click("requests-page", {page: "2"});
    assert.equal(messages.at(-1).page, 2);
    const first = filter("type", "movie");
    await filter("type", "tv");
    await filter("sort", "oldest");
    await filter("status", "approved");
    assert.deepEqual(messages.at(-1), {type: "akurr/data", entry_id: "akurr-demo", kind: "seerr_requests",
      page: 1, media_type: "tv", request_sort: "oldest", request_status: "approved"});
    stale.resolve({results: [], total_pages: 1});
    await first;
    assert.match(card.shadowRoot.innerHTML, /American Housewife/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /<img onerror/);
    await click("request-more", {index: 0});
    assert.equal(messages.at(-1).is_4k, true);
    assert.deepEqual(card._dialog.options.seasons, [2, 3]);
    assert.deepEqual([...card._dialog.seasons], [2]);
    await card._loadOptions4k(false);
    assert.deepEqual(card._dialog.options.seasons, [1, 3]);
    assert.deepEqual([...card._dialog.seasons], [1]);
    card._hass.setRole("viewer");
    assert.equal(card._dialog, null);
    assert.equal(card._requests, null);
    const count = messages.length;
    await click("seerr-requests");
    assert.equal(messages.length, count);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /American Housewife|data-action="seerr-requests"/);
  } finally { card.disconnectedCallback(); }
});

test("Seerr Requests and the season picker use the cached trailer without a request or title lookup", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const html = () => card.shadowRoot.innerHTML;
  const calls = [];
  const show = {request_id: 1, media_type: "tv", id: 1396, title: "Breaking Bad", youtube_trailer_id: "XZ8daibM3AE"};
  card._hass.callWS = async message => {
    calls.push(message.kind || message.action);
    if (message.kind === "request_options") return {seasons: [2]};
    return {results: [show, {id: 42, request_id: 2, media_type: "movie", title: "New Film", year: 2026,
      youtube_trailer_id: "Way9Dexny3w&token=private"}, {id: 8, request_id: 3, media_type: "movie", title: "Movie #8"}]};
  };
  try {
    card._nav("seerr");
    await click("seerr-requests");
    assert.match(html(), /watch[?]v=XZ8daibM3AE/);
    assert.match(html(), /Find trailer for New Film on YouTube/);
    assert.doesNotMatch(html(), /trailer for Movie #8|token=private/);
    await click("request-more", {index: 0});
    assert.match(html(), /Watch trailer for Breaking Bad on YouTube/);
    assert.match(html(), /Season 2 selected/);
    assert.deepEqual(calls, ["seerr_requests", "request_options"]);
  } finally { card.disconnectedCallback(); }
});

test("Seerr Requests layout keeps filters and season actions accessible at phone and desktop widths", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const {renderSeerrBrowse} = await import("../custom_components/akurr/frontend/discover-view.js");
  const view = renderSeerrBrowse({type: "all", status: "all", sort: "newest", page: 1, pages: 9, rows: [
    {id: 42, request_id: 100, title: "American Housewife", year: "2016", request_status: 2, media_type: "tv",
      seasons: [1, 3, 5], profile: "HD".repeat(36), requested_at: "2026-03-01T10:00:00Z"},
    {id: 43, request_id: 99, title: "Movie".repeat(18), media_type: "movie", request_status: 5, profile: "Any"},
  ]});
  const page = `<!doctype html><div id="host"></div><script>
    const host = document.getElementById("host");
    const root = host.attachShadow({mode: "open"});
    root.innerHTML = ${JSON.stringify(`<style>${styles}</style><main class="main">${view}</main>`)};
    const results = [280, 320, 360, 390, 480, 760, 1100].map(width => {
      host.style.width = width + "px";
      const card = root.querySelector(".request-card");
      const action = card.querySelector(".request-more");
      const controls = [...root.querySelectorAll("button,select,a.discover-trailer")];
      return root.querySelectorAll("a.discover-trailer").length === 2 &&
        controls.every(el => el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth + 1) &&
        [...root.querySelectorAll("main,.request-card,.request-info,.request-history")].every(el => el.scrollWidth <= el.clientWidth + 1) &&
        root.querySelectorAll(".request-more").length === 1 &&
        (width > 400 || action.offsetWidth >= card.clientWidth - 26);
    });
    document.body.textContent = JSON.stringify(results);
  </script>`;
  const output = renderInChrome(chrome, page);
  assert.deepEqual(JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null"), Array(7).fill(true));
});

test("Seerr Request more sends only Season 2 while Season 1 is processing", async () => {
  const card = await connectedCard();
  const row = {id: 42, title: "American Housewife", media_type: "tv", media_status: 3};
  const callWS = card._hass.callWS, requests = [];
  const response = Promise.withResolvers();
  card._hass.callWS = message => {
    if (message.kind === "request_options") return {seasons: [2, 3, 4, 5], server_id: 0,
      profiles: [{id: 3, name: "TV Lithuanian"}], folders: ["/data/tv lietuviski"]};
    if (message.action === "request") {
      requests.push(message);
      return response.promise;
    }
    return callWS(message);
  };
  const send = () => card._click({target: {closest: () => ({dataset: {action: "send-request"}})}});
  const change = (n, checked) => card._change({target: {dataset: {change: "season"}, value: String(n), checked}});
  const html = () => card.shadowRoot.innerHTML;
  try {
    card._hass.setRole("requester");
    card.setConfig({tv_quality_profile: "TV Lithuanian", tv_root_folder: "/data/tv lietuviski"});
    await card._openMedia(row);
    assert.match(html(), />Processing<\/span>/);
    assert.match(html(), /Season 2 selected/);
    assert.match(html(), /data-action="send-request" >[^]*?Request more<\/button>/);
    assert.deepEqual([...card._dialog.seasons], [2]);
    change(2, false);
    change(1, true);
    assert.match(html(), /data-action="send-request" disabled/);
    await send();
    assert.equal(requests.length, 0);
    change(2, true);
    const pending = send();
    await send();
    assert.match(html(), /data-action="send-request" disabled>Sending/);
    assert.deepEqual(requests, [{type: "akurr/action", entry_id: "akurr-demo", action: "request",
      media_type: "tv", media_id: 42, is_4k: false, seasons: [2],
      server_id: 0, profile_id: 3, root_folder: "/data/tv lietuviski"}]);
    response.resolve({id: 123});
    await pending;
    assert.deepEqual(card._dialog.options.seasons, [3, 4, 5]);
    assert.equal(card._dialog.seasons.size, 0);
    assert.equal(row.media_status, 3);
    await send();
    assert.equal(requests.length, 1);
    change(5, true);
    change(3, true);
    assert.match(html(), /2 seasons selected/);
    await send();
    assert.deepEqual(requests[1].seasons, [3, 5]);
    assert.deepEqual(card._dialog.options.seasons, [4]);
  } finally { card.disconnectedCallback(); }
});

test("Seerr follow-ups keep standard and 4K requests separate and discard stale choices", async () => {
  const card = await connectedCard();
  const callWS = card._hass.callWS, requests = [];
  let fail = false;
  card._hass.callWS = message => {
    if (message.kind === "request_options") {
      if (fail) throw new Error("Seerr offline");
      return {seasons: message.is_4k ? [1, 2] : [2, 3]};
    }
    if (message.action === "request") { requests.push(message); return {id: 123}; }
    return callWS(message);
  };
  try {
    await card._openMedia({id: 42, media_type: "tv", title: "Show", media_status: 2, media_status_4k: 4});
    await card._sendRequest();
    assert.deepEqual(requests[0].seasons, [2]);
    fail = true;
    await card._loadOptions4k(true);
    assert.match(card.shadowRoot.innerHTML, /retry-request-options/);
    await card._sendRequest();
    assert.equal(requests.length, 1);
    fail = false;
    await card._loadOptions4k(true);
    assert.deepEqual([...card._dialog.seasons], [1]);
    await card._sendRequest();
    assert.equal(requests[1].is_4k, true);
    assert.deepEqual(requests[1].seasons, [1]);
    await card._loadOptions4k(false);
    assert.deepEqual(card._dialog.options.seasons, [3]);
    await card._sendRequest();
    assert.deepEqual(requests[2].seasons, [3]);
    assert.match(card.shadowRoot.innerHTML, /No unrequested seasons/);
    assert.match(card.shadowRoot.innerHTML, /data-action="send-request" disabled/);
    await card._sendRequest();
    assert.equal(requests.length, 3);
  } finally { card.disconnectedCallback(); }
});

test("Seerr leaves blocked movies, empty seasons and users without request permission protected", async () => {
  const card = await connectedCard();
  const callWS = card._hass.callWS, requests = [];
  card._hass.callWS = message => {
    if (message.action === "request") requests.push(message);
    if (message.kind === "request_options") return {seasons: []};
    return callWS(message);
  };
  try {
    for (const media_type of ["tv", "movie"]) {
      await card._openMedia({id: 42, title: "Example", media_type, media_status: 3});
      assert.match(card.shadowRoot.innerHTML, /data-action="send-request" disabled/);
      await card._sendRequest();
    }
    card._hass.setRole("viewer");
    await card._openMedia({id: 42, title: "Example", media_type: "tv", media_status: 3});
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="send-request"/);
    await card._sendRequest();
    assert.deepEqual(requests, []);
  } finally { card.disconnectedCallback(); }
});

test("Seerr season choices and Request more fit phones and desktops", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const {renderSeerrRequest} = await import("../custom_components/akurr/frontend/discover-view.js");
  const card = new AkurrCard();
  card.setConfig({title: "Akurr"});
  const d = {row: {media_type: "tv", media_status: 3}, seasons: new Set(), is4k: false};
  card._setRequestOptions(d, {seasons: [2, 3, 4, 5], profiles: [{id: 1, name: "Any 1080p/720p - Lietuviska"}],
    folders: ["/data/tv lietuviski/" + "Series".repeat(15)]});
  const form = renderSeerrRequest(d, card._discoverStatus(d.row));
  const page = `<!doctype html><div id="host"></div><script>
    const host = document.getElementById("host");
    const root = host.attachShadow({mode: "open"});
    root.innerHTML = ${JSON.stringify(`<style>${styles}</style><div class="dialog-body">${form}</div>`)};
    const get = selector => root.querySelector(selector);
    const results = [280, 320, 360, 390, 480, 760].map(width => {
      host.style.width = width + "px";
      const choices = [...root.querySelectorAll(".season-choice")];
      const button = get('[data-action="send-request"]');
      const checked = [...root.querySelectorAll(".season-choice input:checked")];
      const body = get(".dialog-body");
      return !button.disabled && button.textContent.trim() === "Request more" && button.offsetHeight >= 44 &&
        choices.length === 4 && checked.length === 1 && checked[0].value === "2" &&
        choices.every(el => el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth) &&
        button.getBoundingClientRect().top > choices.at(-1).getBoundingClientRect().bottom &&
        body.scrollWidth <= body.clientWidth;
    });
    document.body.textContent = JSON.stringify(results);
  </script>`;
  const output = renderInChrome(chrome, page);
  assert.deepEqual(JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null"), Array(6).fill(true));
});

test("Discover loads movie and TV metadata independently of request options", async () => {
  const card = await connectedCard();
  const movie = card._serviceData("seerr").movies[0];
  const show = card._serviceData("seerr").tv[0];
  const details = Promise.withResolvers();
  const requests = [];
  const callWS = card._hass.callWS;
  const html = () => card.shadowRoot.innerHTML;
  card._hass.callWS = message => {
    requests.push(message);
    if (message.kind === "seerr_details" && message.media_id === movie.id) return details.promise;
    return callWS(message);
  };
  try {
    const opening = card._openMedia(movie);
    assert.match(html(), /Loading title details/);
    assert.doesNotMatch(html(), /Watch trailer|Find trailer/);
    await card._loadOptions4k(true);
    assert.equal(card._dialog.loading, false);
    assert.match(html(), /Ultra HD/);
    details.resolve({
      genres: ["Adventure", "Science fiction"], runtime_minutes: 166, directors: ["Denis Villeneuve"],
      certification: "15A (IE)", imdb_id: "tt15239678", youtube_trailer_id: "Way9Dexny3w",
      cast: [{name: "Actor & Actor", character: "Character <one>", portrait: "https://image.tmdb.org/t/p/w185/actor.jpg"}],
    });
    await opening;
    assert.equal(card._dialog.is4k, true);
    assert.match(html(), /2h 46m/);
    assert.match(html(), /href="https:\/\/www\.youtube\.com\/watch\?v=Way9Dexny3w" target="_blank" rel="noopener noreferrer"/);
    assert.match(html(), /Watch trailer for Dune: Part Two on YouTube/);
    assert.doesNotMatch(html(), /Find trailer|<iframe/);
    assert.match(html(), /Adventure, Science fiction/);
    assert.match(html(), /Denis Villeneuve/);
    assert.match(html(), /15A \(IE\)/);
    assert.match(html(), /Actor &amp; Actor/);
    assert.match(html(), /Character &lt;one&gt;/);
    assert.match(html(), /width="44" height="60"/);
    assert.match(html(), /aria-label="TMDB 8\.2\/10, opens in a new tab"/);
    assert.match(html(), /aria-label="IMDb 8\.5\/10, opens in a new tab"/);
    assert.match(html(), /aria-label="Rotten Tomatoes audience 94%, opens in a new tab"/);
    assert.match(html(), /href="https:\/\/www\.imdb\.com\/title\/tt15239678\/ratings\/" target="_blank" rel="noopener noreferrer"/);
    assert.match(html(), /href="https:\/\/www\.rottentomatoes\.com\/m\/dune_part_two"/);
    assert.match(html(), /discover-rating-icon--imdb/);
    card._closeDialog();

    card._data.permissions.request = false;
    requests.length = 0;
    await card._openMedia(show);
    assert.deepEqual(requests.map(message => message.kind), ["seerr_details", "ratings"]);
    assert.match(html(), /45–50 min per episode/);
    assert.match(html(), /5 seasons · 62 episodes/);
    assert.match(html(), /href="https:\/\/www\.youtube\.com\/watch\?v=XZ8daibM3AE"/);
    assert.match(html(), /Watch trailer for Breaking Bad on YouTube/);
    assert.doesNotMatch(html(), /Way9Dexny3w/);
    assert.match(html(), /Bryan Cranston/);
    assert.doesNotMatch(html(), /data-change="request-4k"/);
  } finally {
    card.disconnectedCallback();
  }
});

test("Discover offers a labelled YouTube search when it has no usable trailer", () => {
  const row = {id: 42, media_type: "movie", title: 'Bad Day & "More"', year: "2026"};
  for (const details of [undefined, {}, {youtube_trailer_id: 'Way9Dexny3w&token=private'}]) {
    const html = renderDiscoverDetails({row, details}, {label: "Available", tone: "good"});
    assert.match(html, /Find trailer/);
    assert.doesNotMatch(html, /Watch trailer|token=private|<iframe/);
    const href = html.match(/class="button discover-trailer" href="([^"]+)"/)[1];
    const url = new URL(href);
    assert.equal(url.origin + url.pathname, "https://www.youtube.com/results");
    assert.equal(url.searchParams.get("search_query"), 'Bad Day & "More" 2026 movie official trailer');
  }
});

test("Discover displays Radarr movie ratings independently and prefers Seerr for overlapping scores", async () => {
  const card = await connectedCard();
  const movie = card._serviceData("seerr").movies[0];
  const seerr = Promise.withResolvers();
  const callWS = card._hass.callWS;
  const html = () => card.shadowRoot.innerHTML;
  card._hass.callWS = message => {
    if (message.kind === "ratings" && message.media_id === movie.id) return seerr.promise;
    if (message.kind === "radarr_ratings" && message.media_id === movie.id) {
      return Promise.resolve({imdbScore: 7.6, tmdbScore: 7.4, audienceScore: 86, metacriticScore: 79, traktScore: 8.3});
    }
    if (message.kind === "ratings" || message.kind === "radarr_ratings") return Promise.reject(new Error("Service unavailable"));
    return callWS(message);
  };
  try {
    const opening = card._openMedia(movie);
    await new Promise(resolve => setImmediate(resolve));
    assert.match(html(), /Checking ratings/);
    assert.match(html(), /aria-label="IMDb 7\.6\/10, opens in a new tab"/);
    assert.match(html(), /aria-label="Metacritic 79\/100, opens in a new tab"/);
    assert.match(html(), /aria-label="Trakt 8\.3\/10, opens in a new tab"/);
    assert.match(html(), /aria-label="TMDB 8\.2\/10, opens in a new tab"/);
    seerr.resolve({imdbScore: 8.2, criticsScore: 90});
    await opening;
    assert.match(html(), /aria-label="IMDb 8\.2\/10, opens in a new tab"/);
    assert.match(html(), /aria-label="Rotten Tomatoes audience 86%, opens in a new tab"/);
    assert.match(html(), /aria-label="Rotten Tomatoes critics 90%, opens in a new tab"/);
    assert.doesNotMatch(html(), /Checking ratings/);
    await card._openMedia(card._serviceData("seerr").movies[1]);
    assert.match(html(), /aria-label="TMDB 8\.5\/10, opens in a new tab"/);
    assert.match(html(), /IMDb and Rotten Tomatoes scores unavailable for this title/);
    assert.doesNotMatch(html(), /aria-label="Metacritic /);
  } finally {
    card.disconnectedCallback();
  }
});

test("Explore opens a filterable mixed grid and returns to both Discover shelves", async () => {
  const card = await connectedCard();
  card.setConfig({explore_page_size: 24});
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const filter = (key, value) => card._change({target: {dataset: {change: "explore-filter", filter: key}, value}});
  const html = () => card.shadowRoot.innerHTML;
  const titles = () => [...html().matchAll(/data-source="explore-(movie|tv)" data-index="(\d+)"/g)].map(([, type, index]) =>
    card._explore.catalogues[type].rows[Number(index)].title);

  try {
    await click("discover-type", {kind: "movie"});
    assert.equal(card._page, "seerr");
    assert.match(html(), /Back to Discover/);
    assert.match(html(), /class="library-grid"/);
    assert.doesNotMatch(html(), /data-scroll="popular-/);
    assert.equal(titles().length, 8);
    assert.match(html(), /data-action="toggle-explore-filters" aria-expanded="false"/);

    await click("explore-type", {kind: "all"});
    assert.deepEqual(titles().slice(0, 4), ["Dune: Part Two", "Breaking Bad", "Interstellar", "The Last of Us"]);
    assert.equal(titles().length, 14);
    assert.match(html(), /2024 · Movie/);
    click("toggle-explore-filters");
    assert.match(html(), /id="explore-filters"/);
    filter("status", "available");
    assert.ok(titles().includes("Interstellar"));
    assert.ok(titles().includes("Breaking Bad"));
    assert.ok(!titles().includes("Dune: Part Two"));
    filter("year", "2014");
    assert.deepEqual(titles(), ["Interstellar"]);
    click("reset-explore-filters");
    filter("sort", "rating");
    assert.equal(titles()[0], "Breaking Bad");
    const [, source, index] = html().match(/data-source="(explore-tv)" data-index="(\d+)"/);
    click("media", {source, index});
    assert.equal(card._dialog.row.title, "Breaking Bad");
    card._closeDialog();

    card._query = "Dune";
    await card._runSearch();
    assert.match(html(), /data-source="search"/);
    assert.match(html(), /Back to Discover/);
    click("search-type", {kind: "tv"});
    click("discover-back");
    assert.equal(card._query, "");
    assert.equal(card._searchData, null);
    assert.match(html(), /Popular movies/);
    assert.match(html(), /Popular TV shows/);

    await click("discover-type", {kind: "tv"});
    assert.equal(titles().length, 6);
    assert.equal(titles()[0], "Breaking Bad");
    assert.doesNotMatch(html(), /id="explore-filters"/);
    click("nav", {page: "seerr"});
    assert.match(html(), /Popular movies/);
    assert.match(html(), /Popular TV shows/);
  } finally {
    card.disconnectedCallback();
  }
});

test("Explore settings save numeric values and older cards get the default pagination", () => {
  const editor = AkurrCard.getConfigElement();
  let saved;
  editor.dispatchEvent = event => saved = event.detail.config;
  editor.setConfig({});
  assert.match(editor.shadowRoot.innerHTML, /data-key="explore_page_size"\s+value="12"/);
  assert.match(editor.shadowRoot.innerHTML, /data-key="explore_max_pages"\s+value="5"/);
  editor._change({target: {dataset: {key: "explore_page_size"}, type: "number", value: "24"}});
  editor._change({target: {dataset: {key: "explore_max_pages"}, type: "number", value: "8"}});
  assert.equal(saved.explore_page_size, 24);
  assert.equal(saved.explore_max_pages, 8);
});

test("Explore brings in additional titles and filters and sorts them before paginating", async () => {
  const card = await connectedCard();
  const callWS = card._hass.callWS;
  const requests = [];
  const movies = Array.from({length: 16}, (_, index) => ({
    id: 10000 + index, title: `Popular movie ${index + 1}`, media_type: "movie",
    year: index === 8 ? "1999" : "2025", rating: (index + 1) / 2,
  }));
  card._hass.callWS = async message => {
    if (message.kind !== "seerr_explore") return callWS(message);
    requests.push(message);
    return movies.slice(0, message.explore_limit);
  };
  card.setConfig({explore_page_size: 3, explore_max_pages: 3});
  const html = () => card.shadowRoot.innerHTML;
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const filter = (key, value) => card._change({target: {dataset: {change: "explore-filter", filter: key}, value}});
  const titles = () => [...html().matchAll(/data-source="explore-movie" data-index="(\d+)"/g)].map(([, index]) => movies[Number(index)].title);
  try {
    await click("discover-type", {kind: "movie"});
    assert.equal(requests[0].explore_limit, 9);
    assert.deepEqual(titles(), movies.slice(0, 3).map(row => row.title));
    assert.match(html(), /Page 1 of 3/);
    click("explore-page", {page: "3"});
    assert.deepEqual(titles(), movies.slice(6, 9).map(row => row.title));
    assert.match(html(), /Page 3 of 3/);
    assert.match(html(), /data-page="4" disabled>Next/);
    assert.equal(requests.length, 1);
    click("toggle-explore-filters");
    filter("sort", "rating");
    assert.deepEqual(titles(), ["Popular movie 9", "Popular movie 8", "Popular movie 7"]);
    assert.match(html(), /Page 1 of 3/);
    filter("year", "1999");
    assert.deepEqual(titles(), ["Popular movie 9"]);
    assert.match(html(), /1–1 of 1 popular title/);
    assert.doesNotMatch(html(), /aria-label="Explore pages"/);

    click("reset-explore-filters");
    card.setConfig({explore_page_size: 4, explore_max_pages: 2});
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(requests[1].explore_limit, 8);
    assert.deepEqual(titles(), movies.slice(0, 4).map(row => row.title));
    assert.match(html(), /Page 1 of 2/);
    click("explore-page", {page: "2"});
    click("media", {source: "explore-movie", index: "5"});
    assert.equal(card._dialog.row.title, "Popular movie 6");
  } finally {
    card.disconnectedCallback();
  }
});

test("movie posters and details show Radarr download status without affecting 4K requests", async () => {
  const card = await connectedCard();
  try {
    card._query = "Interstellar";
    await card._runSearch();
    const [downloaded] = card._searchData.results;
    assert.equal(downloaded.media_status, 3);
    assert.match(card.shadowRoot.innerHTML, /poster-status good">Downloaded/);
    await card._openMedia(downloaded);
    assert.match(card.shadowRoot.innerHTML, /class="tag good">Downloaded/);
    await card._loadOptions4k(true);
    assert.match(card.shadowRoot.innerHTML, /class="tag ">Not requested/);
    assert.match(card.shadowRoot.innerHTML, /data-action="send-request" >/);
    card._closeDialog();

    card._data.services.radarr.connected = false;
    card._render({live: true});
    assert.match(card.shadowRoot.innerHTML, /poster-status warn">In progress</);
    card._data.services.radarr.connected = true;

    card._query = "Dune";
    await card._runSearch();
    const [downloading] = card._searchData.results;
    assert.match(card.shadowRoot.innerHTML, /poster-status warn">In progress · 68%/);
    await card._openMedia(downloading);
    assert.match(card.shadowRoot.innerHTML, /class="tag warn">In progress · 68%/);

    const radarr = card._serviceData("radarr");
    delete radarr.queue.movie_progress[downloading.id];
    radarr.downloaded_movie_ids.push(downloading.id);
    card._render({live: true});
    assert.match(card.shadowRoot.innerHTML, /poster-status good">Downloaded/);
    assert.match(card.shadowRoot.innerHTML, /class="tag good">Downloaded/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /In progress · 68%/);
  } finally {
    card.disconnectedCallback();
  }
});

test("the preview bundle exposes the same escaped title rendering as the real card",async()=>{
  const card=await connectedCard();
  try{
    card._data.services.seerr.data.movies[0].title='<img src=x onerror="bad()">';card._nav("seerr");
    assert.ok(card.shadowRoot.innerHTML.includes('&lt;img src=x onerror=&quot;bad()&quot;&gt;'));
    assert.equal(card.shadowRoot.innerHTML.includes('<img src=x onerror="bad()">'),false);
  }finally{card.disconnectedCallback();}
});

test("a live snapshot keeps the current card and the dashboard's scroll position", async () => {
  const hass = createDemoHass();
  const card = new AkurrCard();
  card.setConfig({title: "Akurr"});
  card.hass = hass;
  await card._connect();
  try {
    const root = card.shadowRoot;
    const viewport = {scrollTop: 140, scrollLeft: 0, scrollTo({top}) { this.scrollTop = top; }};
    const scroller = {
      scrollTop: 620, scrollLeft: 180, parentElement: viewport,
      scrollTo({top, left}) { this.scrollTop = top; this.scrollLeft = left; },
    };
    const slot = {parentElement: scroller};
    const currentText = {
      nodeType: 3, nodeName: "#text", nextSibling: null, text: "Admin view",
      isEqualNode(other) { return this.text === other.nodeValue; },
      set nodeValue(value) {
        this.text = value;
        // Model scroll anchoring adjusting the viewport when content changes.
        viewport.scrollTop = scroller.scrollTop = scroller.scrollLeft = 0;
      },
    };
    const nextText = {nodeType: 3, nodeName: "#text", nodeValue: "Viewer"};
    const document = {
      scrollingElement: viewport,
      createElement(tag) {
        assert.equal(tag, "template");
        return {content: {childNodes: [nextText]}, set innerHTML(markup) {
          assert.ok(!markup.includes('data-action="refresh"'));
        }};
      },
    };
    viewport.getRootNode = () => document;
    Object.assign(card, {ownerDocument: document, assignedSlot: slot});
    Object.assign(root, {host: card, ownerDocument: document, firstChild: currentText, children: []});
    Object.defineProperty(root, "innerHTML", {
      set() { assert.fail("A live refresh replaced the entire view"); },
    });

    hass.setRole("viewer");

    assert.equal(root.firstChild, currentText);
    assert.equal(currentText.text, "Viewer");
    assert.equal(viewport.scrollTop, 140);
    assert.equal(scroller.scrollTop, 620);
    assert.equal(scroller.scrollLeft, 180);
  } finally {
    card.disconnectedCallback();
  }
});

test("Seerr searches and library filters update without removing the focused search field", async () => {
  const card = await connectedCard();
  try {
    await Promise.all([card._loadLibrary("radarr"), card._loadLibrary("sonarr")]);
    const root = card.shadowRoot;
    const views = [];
    const text = {nodeType: 3, nodeName: "#text", nextSibling: null, isEqualNode: () => true};
    const document = {
      createElement() {
        return {content: {childNodes: [text]}, set innerHTML(markup) { views.push(markup); }};
      },
    };
    Object.assign(card, {ownerDocument: document, getRootNode: () => document});
    Object.assign(root, {host: card, ownerDocument: document, firstChild: text, children: []});
    Object.defineProperty(root, "innerHTML", {
      set() { assert.fail("Replacing the card removes the focused input and closes the mobile keyboard"); },
    });

    card._page = "seerr";
    const search = Object.assign(new HTMLInputElement(), {dataset: {focus: "discover-query", input: "query"}, value: "Dune"});
    root.activeElement = search;
    card._input({target: search});
    await card._runSearch(1, true);
    assert.match(views.at(-2), /Searching Seerr/);
    assert.match(views.at(-1), /Dune: Part Two/);
    assert.equal(root.activeElement, search);

    for (const [service, query, result] of [["radarr", "Inter", /Interstellar/], ["sonarr", "Breaking", /Breaking Bad/]]) {
      card._page = service;
      card._managerTabs[service] = "library";
      const filter = Object.assign(new HTMLInputElement(), {dataset: {focus: "library-query", input: "library-query"}, value: query});
      root.activeElement = filter;
      card._input({target: filter});
      assert.match(views.at(-1), result);
      assert.equal(card._visibleLibrary.length, 1);
      assert.equal(root.activeElement, filter);
    }
  } finally {
    card.disconnectedCallback();
  }
});

test("clearing either search keeps focus, clears both fields and discards an in-flight result", async () => {
  const card = await connectedCard();
  try {
    card._nav("seerr");
    const root = card.shadowRoot;
    const makeInput = kind => Object.assign(new HTMLInputElement(), {
      dataset: {input: kind}, value: "", focus() { root.activeElement = this; },
    });
    const global = makeInput("query");
    const discover = makeInput("query");
    root.querySelectorAll = selector => selector === 'input[data-input="query"]' ? [global, discover] : [];
    const clear = input => card._click({target: {closest: () => ({dataset: {action: "clear-input"}, previousElementSibling: input})}});
    assert.equal([...root.innerHTML.matchAll(/data-action="clear-input" aria-label="Clear search"/g)].length, 2);

    const ws = card._hass.callWS;
    const response = Promise.withResolvers();
    card._hass.callWS = message => message.kind === "search" ? response.promise : ws(message);
    discover.value = "Dune";
    card._input({target: discover});
    assert.equal(global.value, "Dune");
    const pending = card._runSearch(1, true);
    assert.match(root.innerHTML, /Searching Seerr/);
    clear(global);
    assert.deepEqual([global.value, discover.value, card._query], ["", "", ""]);
    assert.equal(root.activeElement, global);
    assert.match(root.innerHTML, /Popular movies/);
    response.resolve({page: 1, total_pages: 1, results: [{title: "Old search result", media_type: "movie"}]});
    await pending;
    assert.equal(card._searchData, null);
    assert.doesNotMatch(root.innerHTML, /Old search result/);

    global.value = "The Martian";
    card._input({target: global});
    assert.equal(discover.value, "The Martian");
    clear(discover);
    assert.equal(global.value, "");
    assert.equal(root.activeElement, discover);

    await card._loadLibrary("radarr");
    card._managerTabs.radarr = "library";
    card._nav("radarr");
    const filter = makeInput("library-query");
    filter.value = "Dune";
    card._input({target: filter});
    assert.equal(card._visibleLibrary.length, 1);
    assert.match(root.innerHTML, /aria-label="Clear library filter"/);
    clear(filter);
    assert.equal(card._visibleLibrary.length, card._libraries.radarr.length);
    assert.equal(root.activeElement, filter);
  } finally {
    card.disconnectedCallback();
  }
});

test("settings sections stay open or closed when the editor redraws", async () => {
  const editor = AkurrCard.getConfigElement();
  editor.setConfig({title: "Akurr"});
  editor.hass = createDemoHass();
  await editor._load();

  const openSections = () => [...editor.shadowRoot.innerHTML.matchAll(/data-settings-section="([^"]+)" open>/g)]
    .map(match => match[1]);
  assert.deepEqual(openSections(), ["general"]);
  const toggled = {
    general: false,
    seerr: true,
    jellyfin: true,
    "tv-playback": true,
    "library-categories": false,
  };
  editor.shadowRoot.querySelectorAll = selector => selector === "details[data-settings-section]"
    ? Object.entries(toggled).map(([id, open]) => ({dataset: {settingsSection: id}, open}))
    : [];
  await editor._loadTvPlayers();
  assert.deepEqual(openSections(), ["seerr", "jellyfin", "tv-playback"]);

  toggled.seerr = false;
  toggled["tv-playback"] = false;
  toggled["library-categories"] = true;
  editor.setConfig({title: "My media"});
  assert.deepEqual(openSections(), ["jellyfin", "library-categories"]);
});

test("admins save Seerr, library and Playback permissions separately from card settings", async () => {
  const editor = AkurrCard.getConfigElement();
  const hass = createDemoHass();
  const send = hass.callWS;
  const writes = [];
  let fail = true;
  hass.callWS = async msg => {
    if (msg.type === "akurr/permissions" && msg.changes) {
      writes.push(msg);
      if (fail) throw new Error("Save failed <retry>");
    }
    return send(msg);
  };
  editor.setConfig({title: "Home"});
  editor.hass = hass;
  await editor._load();
  const change = (service, value, checked) => editor._change({target: {dataset: {accessService: service}, value, checked}});
  const markup = () => editor.shadowRoot.innerHTML;
  const original = structuredClone(editor._config);
  assert.match(markup(), /data-settings-section="permissions"[\s\S]*Seerr requests[\s\S]*Jellyfin library[\s\S]*Playback/);
  assert.match(markup(), /data-access-service="seerr" value="requester"\s+checked/);
  assert.doesNotMatch(markup(), /data-access-service="\w+" value="admin"/);
  assert.match(markup(), /data-permissions="save" disabled/);
  change("seerr", "requester", false);
  change("seerr", "viewer", true);
  change("jellyfin", "viewer", true);
  change("jellystat", "requester", true);
  change("jellystat", "requester", false);
  assert.equal(writes.length, 0);
  assert.match(markup(), /Unsaved changes/);
  await editor._loadPermissions(true);
  assert.match(markup(), /Save failed &lt;retry&gt;/);
  assert.match(markup(), /data-access-service="seerr" value="viewer"\s+checked/);
  fail = false;
  await Promise.all([editor._loadPermissions(true), editor._loadPermissions(true)]);
  assert.equal(writes.length, 2);
  assert.deepEqual(writes.at(-1), {type: "akurr/permissions", entry_id: "akurr-demo", changes: [
    {service: "seerr", user_id: "requester", allowed: false},
    {service: "seerr", user_id: "viewer", allowed: true},
    {service: "jellyfin", user_id: "viewer", allowed: true},
  ]});
  assert.deepEqual(editor._config, original);
  assert.match(markup(), /Permissions saved/);
  await editor._loadPermissions();
  assert.deepEqual(editor._permissions.access, {seerr: ["viewer"], jellyfin: ["viewer"], jellystat: []});
  let snapshot;
  const stop = await hass.connection.subscribeMessage(state => { snapshot = state; });
  hass.setRole("viewer");
  assert.equal(snapshot.permissions.request, true);
  assert.equal(snapshot.permissions.manage, false);
  assert.ok(snapshot.services.jellyfin);
  assert.equal(snapshot.services.jellystat, undefined);
  hass.setRole("requester");
  assert.equal(snapshot.permissions.request, false);
  stop();
});

test("Phone skips and silent volume controls belong to the correct account and paired TV", async () => {
  const hass = createDemoHass();
  const editor = AkurrCard.getConfigElement();
  editor.setConfig({jellyfin_device_id: "demo-tv", jellyfin_resume_profile: "c".repeat(32), webos_tv_entity: "media_player.demo_tv"});
  editor.hass = hass;
  await editor._load();
  const choose = (householdTv, value) => editor._change({target: {dataset: {householdTv}, value}});
  const markup = () => editor._renderPermissions();
  choose("member", "admin");
  assert.doesNotMatch(markup(), /data-household-tv="(phone_buttons|volume_phone)"/);
  choose("phone_player", "details");
  assert.match(markup(), /value="skip" selected>−10 s \/ \+10 s/);
  assert.match(markup(), /silent Vol − \/ Vol \+ notification/);
  assert.match(markup(), /Erin Phone/);
  assert.doesNotMatch(markup(), /Alex Phone/);
  choose("volume_phone", "mobile_app_alex_phone");
  assert.equal(editor._permissions.ownDraft.volume_phone, undefined);
  choose("volume_phone", "mobile_app_erin_phone");
  choose("phone_buttons", "episodes");
  await editor._loadPermissions(true);
  await editor._loadPermissions();
  choose("member", "admin");
  assert.match(markup(), /value="episodes" selected>Previous \/ next episode/);
  assert.match(markup(), /value="mobile_app_erin_phone" selected>Erin Phone/);
  choose("tv_entity", "");
  assert.doesNotMatch(markup(), /data-household-tv="volume_phone"/);
  assert.equal(editor._permissions.ownDraft.volume_phone, undefined);
  choose("phone_player", "");
  assert.equal(editor._permissions.ownDraft.phone_buttons, undefined);
  await editor._loadPermissions(true);
  assert.deepEqual(editor._permissions.ownPlayer, {});
  editor._change({target: {dataset: {accessService: "jellyfin"}, value: "viewer", checked: true}});
  choose("jellyfin_profile", "c".repeat(32));
  choose("device_id", "bedroom");
  choose("tv_entity", "media_player.demo_tv");
  choose("phone_player", "controls");
  choose("volume_phone", "mobile_app_guest_phone");
  choose("phone_buttons", "episodes");
  await editor._loadPermissions(true);
  assert.equal(editor._permissions.tvs.viewer.volume_phone, "mobile_app_guest_phone");
  assert.equal(editor._permissions.tvs.viewer.notify_phone, undefined);
  choose("jellyfin_profile", "d".repeat(32));
  await editor._loadPermissions(true);
  assert.equal(editor._permissions.tvs.viewer.volume_phone, undefined);
  assert.equal(editor._permissions.tvs.viewer.phone_buttons, undefined);
  assert.doesNotMatch(JSON.stringify(editor._config), /volume_phone|phone_buttons|mobile_app_/);
});

test("Android players use the admin card defaults and keep member controls separate from alerts", async () => {
  const hass = createDemoHass();
  const editor = AkurrCard.getConfigElement();
  editor.setConfig({jellyfin_device_id: "demo-tv", jellyfin_resume_profile: "c".repeat(32), webos_tv_entity: "media_player.demo_tv"});
  editor.hass = hass;
  await editor._load();
  const original = structuredClone(editor._config);
  const choose = (householdTv, value) => editor._change({target: {dataset: {householdTv}, value}});
  const markup = () => editor._renderPermissions();
  choose("member", "admin");
  assert.match(markup(), /Your phone player starts with this card/);
  assert.match(markup(), /Android media controls/);
  assert.doesNotMatch(markup(), /data-household-tv="notify_phone"/);
  choose("phone_player", "details");
  assert.match(markup(), /They can also see the title and artwork/);
  assert.match(markup(), /Companion app → Media controls → Add media player/);
  assert.match(markup(), /Akurr – Admin TV/);
  await editor._loadPermissions(true);
  assert.deepEqual(editor._permissions.ownPlayer, {
    device_id: "demo-tv", jellyfin_profile: "c".repeat(32), phone_player: "details", tv_entity: "media_player.demo_tv",
  });
  assert.equal(editor._permissions.tvs.admin, undefined);
  editor._change({target: {dataset: {accessService: "jellyfin"}, value: "viewer", checked: true}});
  choose("jellyfin_profile", "c".repeat(32));
  choose("notify_phone", "mobile_app_guest_phone");
  assert.doesNotMatch(markup(), /data-household-tv="phone_player"/);
  choose("device_id", "bedroom");
  choose("phone_player", "controls");
  assert.match(markup(), /Akurr – Viewer TV/);
  await editor._loadPermissions(true);
  await editor._loadPermissions();
  choose("member", "viewer");
  assert.match(markup(), /value="controls" selected>Controls only/);
  assert.equal(editor._permissions.tvs.viewer.notify_phone, "mobile_app_guest_phone");
  choose("device_id", "");
  await editor._loadPermissions(true);
  assert.equal(editor._permissions.tvs.viewer.phone_player, undefined);
  assert.equal(editor._permissions.tvs.viewer.notify_phone, "mobile_app_guest_phone");
  choose("member", "admin");
  assert.match(markup(), /value="details" selected>Title and poster/);
  choose("phone_player", "");
  await editor._loadPermissions(true);
  assert.deepEqual(editor._permissions.ownPlayer, {});
  assert.deepEqual(editor._config, original);
});

test("An admin without other household members can select a phone player independently", async () => {
  const hass = createDemoHass(), ws = hass.callWS.bind(hass);
  hass.callWS = async msg => {
    const data = await ws(msg);
    if (msg.type === "akurr/permissions") data.accounts = [];
    return data;
  };
  const editor = AkurrCard.getConfigElement();
  editor.setConfig({});
  editor.hass = hass;
  await editor._load();
  const choose = (field, value) => editor._changeHouseholdTv(field, value);
  choose("member", "admin");
  assert.match(editor._renderPermissions(), /Choose your profile and device/);
  choose("device_id", "demo-tv");
  choose("jellyfin_profile", "c".repeat(32));
  choose("tv_entity", "media_player.demo_tv");
  choose("phone_player", "controls");
  await editor._loadPermissions(true);
  assert.equal(editor._permissions.ownPlayer.phone_player, "controls");
  assert.equal(editor._permissions.ownPlayer.app_source, undefined);
  assert.equal(editor._config.jellyfin_device_id, undefined);
});

test("Personal phone notifications follow the linked profile and stay outside card YAML", async () => {
  const hass = createDemoHass();
  const editor = AkurrCard.getConfigElement();
  editor.setConfig({title: "Family"});
  editor.hass = hass;
  await editor._load();
  const original = structuredClone(editor._config);
  const grant = (value, checked) => editor._change({target: {dataset: {accessService: "jellyfin"}, value, checked}});
  const choose = (householdTv, value) => editor._change({target: {dataset: {householdTv}, value}});
  const markup = () => editor._renderPermissions();
  grant("viewer", true);
  assert.doesNotMatch(markup(), /data-household-tv="notify_phone"/);
  choose("jellyfin_profile", "c".repeat(32));
  assert.match(markup(), /Phone notifications[\s\S]*Send to[\s\S]*Off[\s\S]*Alex Phone/);
  choose("notify_phone", "mobile_app_shared_tablet");
  assert.match(markup(), /Saving will turn off shared Radarr and Sonarr alerts/);
  assert.match(markup(), /value="both" selected>Movies and TV episodes/);
  choose("notify_for", "episodes");
  await editor._loadPermissions(true);
  assert.deepEqual(editor._permissions.tvs.viewer, {
    jellyfin_profile: "c".repeat(32), notify_phone: "mobile_app_shared_tablet", notify_for: "episodes",
  });
  assert.doesNotMatch(markup(), /turn off shared/);
  choose("device_id", "demo-tv");
  choose("device_id", "");
  assert.match(markup(), /value="episodes" selected>TV episodes only/);
  grant("requester", true);
  choose("jellyfin_profile", "c".repeat(32));
  assert.doesNotMatch(markup(), /mobile_app_shared_tablet/);
  choose("notify_phone", "mobile_app_alex_phone");
  choose("notify_for", "movies");
  await editor._loadPermissions(true);
  assert.equal(editor._permissions.tvs.requester.notify_for, "movies");
  assert.equal(editor._permissions.tvs.viewer.notify_for, "episodes");
  choose("member", "viewer");
  choose("notify_phone", "");
  await editor._loadPermissions(true);
  assert.deepEqual(editor._permissions.tvs.viewer, {jellyfin_profile: "c".repeat(32)});
  assert.deepEqual(editor._permissions.sharedPhones, []);
  choose("member", "requester");
  choose("jellyfin_profile", "d".repeat(32));
  assert.doesNotMatch(markup(), /data-household-tv="notify_for"/);
  grant("requester", false);
  await editor._loadPermissions(true);
  assert.equal(editor._permissions.tvs.requester, undefined);
  assert.deepEqual(editor._config, original);
});

test("Household TVs keeps per-person settings outside YAML and supports Samsung sources or an automation", async () => {
  const hass = createDemoHass();
  const editor = AkurrCard.getConfigElement();
  const config = {jellyfin_device_id: "admin-tv", webos_tv_entity: "media_player.admin_tv"};
  const automation = "automation.open_bedroom";
  hass.states[automation] = {entity_id: automation, state: "on", attributes: {friendly_name: "Open Jellyfin"}};
  editor.setConfig(config);
  editor.hass = hass;
  await editor._load();
  const original = structuredClone(editor._config);
  const choose = (householdTv, value) => editor._change({target: {dataset: {householdTv}, value}});
  const grant = (value, checked) => editor._change({target: {dataset: {accessService: "jellyfin"}, value, checked}});
  const markup = () => editor._renderPermissions();
  assert.match(markup(), /Household TVs/);
  choose("member", "viewer");
  assert.match(markup(), /Enable Jellyfin library above/);
  assert.doesNotMatch(markup(), /data-household-tv="device_id"/);
  grant("viewer", true);
  assert.match(markup(), /Jellyfin profile<select data-household-tv="jellyfin_profile"[\s\S]*Erin[\s\S]*No TV access/);
  choose("jellyfin_profile", "c".repeat(32));
  assert.match(markup(), /Profile ID <code>c{32}<\/code>/);
  await editor._loadPermissions(true);
  assert.deepEqual(editor._permissions.tvs.viewer, {jellyfin_profile: "c".repeat(32)});
  choose("jellyfin_profile", "");
  choose("device_id", "demo-tv");
  assert.match(markup(), /Choose a Jellyfin profile for Viewer/);
  assert.match(markup(), /data-permissions="save" disabled/);
  choose("jellyfin_profile", "c".repeat(32));
  choose("tv_entity", "media_player.demo_tv");
  assert.match(markup(), /Living room Samsung TV/);
  assert.match(markup(), /value="source:Jellyfin" selected/);
  choose("member", "requester");
  assert.doesNotMatch(markup(), /source:Jellyfin/);
  choose("member", "viewer");
  await editor._loadPermissions(true);
  assert.deepEqual(editor._permissions.tvs.viewer, {
    device_id: "demo-tv", jellyfin_profile: "c".repeat(32), tv_entity: "media_player.demo_tv", app_source: "Jellyfin",
  });
  assert.match(markup(), /Viewer · TV assigned/);
  choose("launch", automation);
  await editor._loadPermissions(true);
  assert.equal(editor._permissions.tvs.viewer.wake_automation, automation);
  assert.equal(editor._permissions.tvs.viewer.app_source, undefined);
  choose("device_id", "");
  await editor._loadPermissions(true);
  assert.deepEqual(editor._permissions.tvs.viewer, {jellyfin_profile: "c".repeat(32)});
  assert.match(markup(), /Viewer · Profile linked/);
  choose("jellyfin_profile", "");
  await editor._loadPermissions(true);
  assert.deepEqual(editor._permissions.tvs, {});
  assert.deepEqual(editor._permissions.access.jellyfin, ["viewer"]);
  assert.deepEqual(editor._config, original);
});

test("a profile without a TV uses only its own movie and TV categories, progress and Playback", async () => {
  const card = await connectedCard();
  const hass = card._hass;
  const send = hass.callWS;
  const allowed = "d".repeat(32);
  const profile = "c".repeat(32);
  const seen = [];
  card.setConfig({jellyfin_device_id: "admin-tv", jellyfin_resume_profile: "a".repeat(32),
    jellyfin_categories: [{name: "Movies English", library_id: "a".repeat(32)}]});
  const grant = {type: "akurr/permissions", entry_id: "akurr-demo",
    changes: ["jellyfin", "jellystat"].map(service => ({service, user_id: "viewer", allowed: true}))};
  await send({...grant, tv_changes: [{user_id: "viewer", jellyfin_profile: profile}]});
  hass.callWS = async msg => {
    seen.push(msg);
    if (msg.kind === "jellyfin_options") return {genres: [], libraries: [
      {id: allowed, name: msg.media_type === "tv" ? "Serialai Lietuviskai" : "Filmai Lietuviski"},
    ]};
    if (msg.kind === "playback_history") return [{title: "Personal film", user: "Erin"}];
    return send(msg);
  };
  try {
    hass.setRole("viewer");
    card._nav("jellyfin");
    await card._loadJellyfinPage();
    assert.equal(card._canPlayOnTv(), false);
    assert.equal(card._canContinueWatching(), true);
    assert.match(card.shadowRoot.innerHTML, /Continue Watching/);
    assert.match(card.shadowRoot.innerHTML, /Filmai Lietuviski/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Movies English/);
    assert.equal(seen.find(msg => msg.kind === "jellyfin_resume").jellyfin_profile, profile);
    await card._selectJellyfinCategory(0);
    assert.equal(seen.filter(msg => msg.kind === "jellyfin_movies").at(-1).library_id, allowed);
    card._click({target: {closest: () => ({dataset: {action: "jellyfin-view", mediaType: "tv"}})}});
    await card._loadJellyfinPage();
    assert.match(card.shadowRoot.innerHTML, /Serialai Lietuviskai/);
    await card._openJellyfinResume(card._jellyfinResume.items.find(row => row.media_type === "tv"));
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="play-on-tv"/);
    card._closeDialog();
    card.isConnected = true;
    card._nav("jellystat");
    await Promise.resolve();
    assert.match(card.shadowRoot.innerHTML, /Personal film/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Bedroom TV|Breaking Bad/);
    assert.ok(seen.some(msg => msg.kind === "playback_history" && !msg.jellyfin_profile));
    await card._openPlaybackStats();
    assert.ok(seen.some(msg => msg.kind === "playback_stats" && !msg.jellyfin_profile));
    assert.match(card.shadowRoot.innerHTML, /What was watched/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Bedroom TV|Breaking Bad|By viewer/);
    assert.ok(card._playbackStats.rows.every(row => row.user === "Erin"));
    hass.setRole("admin");
    assert.equal(card._playbackStats, null);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Personal film/);
    assert.match(card.shadowRoot.innerHTML, /Bedroom TV/);
    await send({...grant, tv_changes: [{user_id: "viewer"}]});
    hass.setRole("viewer");
    assert.equal(card._service("jellystat"), undefined);
  } finally { card.disconnectedCallback(); }
});

test("the shared card plays and resumes on the assigned TV without inheriting the admin TV or history", async () => {
  const card = await connectedCard();
  const hass = card._hass;
  const send = hass.callWS;
  const requests = [];
  hass.callWS = message => { requests.push(message); return send(message); };
  const profile = "c".repeat(32);
  const config = {jellyfin_device_id: "admin-tv", webos_tv_entity: "media_player.owner",
    webos_app_source: "Jellyfin", tv_wake_automation: "automation.owner", jellyfin_resume_profile: "b".repeat(32)};
  const grant = {type: "akurr/permissions", entry_id: "akurr-demo",
    changes: [{service: "jellyfin", user_id: "viewer", allowed: true}],
    tv_changes: [{user_id: "viewer", device_id: "demo-tv", jellyfin_profile: profile, tv_entity: "media_player.demo_tv"}]};
  try {
    card.setConfig(config);
    await send(grant);
    assert.equal(card._tvSettings().jellyfin_device_id, "admin-tv");
    requests.length = 0;
    hass.setRole("viewer");
    assert.equal(card._manage(), false);
    assert.equal(card._canPlayOnTv(), true);
    assert.equal(card._tvVolumeEntity(), "media_player.demo_tv");
    assert.equal(card._service("jellystat"), undefined);
    card._nav("jellyfin");
    await card._loadJellyfinPage();
    assert.match(card.shadowRoot.innerHTML, /Continue Watching/);
    await card._openJellyfinMovie(card._jellyfinLibrary.page.movies[0]);
    assert.match(card.shadowRoot.innerHTML, /data-action="play-on-tv"/);
    await card._playOnTv();
    const sent = requests.find(m => m.action === "play_on_tv");
    assert.deepEqual(sent, {type: "akurr/action", entry_id: "akurr-demo", action: "play_on_tv",
      device_id: "demo-tv", jellyfin_item: card._dialog.row.id});
    card._closeDialog();
    const episode = card._jellyfinResume.items.find(row => row.media_type === "tv");
    await card._openJellyfinResume(episode);
    await card._playOnTv();
    assert.equal(requests.filter(m => m.action === "play_on_tv").at(-1).jellyfin_profile, profile);
    assert.ok(requests.some(m => m.kind === "jellyfin_resume" && m.jellyfin_profile === profile));
    assert.doesNotMatch(JSON.stringify(requests), /admin-tv|automation\.owner|media_player\.owner|bbbbbbbb/);
    hass.setRole("requester");
    assert.equal(card._canPlayOnTv(), false);
    assert.equal(card._tvVolumeEntity(), null);
    assert.equal(card._dialog, null);
    assert.equal(card._jellyfinResume.items, undefined);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Continue Watching|Resume on TV|Play on TV/);
    hass.setRole("admin");
    assert.equal(card._tvVolumeEntity(), "media_player.owner");
    await send({...grant, tv_changes: [{user_id: "viewer"}]});
    hass.setRole("viewer");
    assert.ok(card._service("jellyfin"));
    assert.equal(card._canPlayOnTv(), false);
    assert.equal(card._canContinueWatching(), false);
  } finally { card.disconnectedCallback(); }
});

test("a viewer cannot grant access through card YAML, visibility or the editor", async () => {
  const hass = createDemoHass();
  hass.setRole("viewer");
  const send = hass.callWS, messages = [];
  hass.callWS = msg => { messages.push(msg); return send(msg); };
  const config = {allowed_requesters: ["viewer"], permissions: {request: true}, tab_visibility: {seerr: {mode: "everyone"}},
    assigned_tv: {jellyfin_device_id: "demo-tv"}, jellyfin_device_id: "demo-tv", jellyfin_resume_profile: "c".repeat(32)};
  const editor = AkurrCard.getConfigElement();
  editor.setConfig(config);
  editor.hass = hass;
  await editor._load();
  assert.doesNotMatch(editor.shadowRoot.innerHTML, /data-settings-section="permissions"|data-access-service|data-household-tv/);
  assert.ok(!messages.some(m => m.type === "akurr/permissions" || m.type === "config/auth/list"));
  const card = new AkurrCard();
  card.setConfig(config);
  card.hass = hass;
  await card._connect();
  try {
    await card._openMedia({id: 42, title: "Test", media_type: "movie"});
    assert.match(card.shadowRoot.innerHTML, /Edit card → Permissions → Seerr requests/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="send-request"/);
    assert.equal(card._canRequest(), false);
    assert.equal(card._canPlayOnTv(), false);
    assert.equal(card._canContinueWatching(), false);
    await assert.rejects(send({type: "akurr/permissions", entry_id: "akurr-demo"}), /Administrator/);
  } finally { card.disconnectedCallback(); }
});

test("a permission change updates an open Seerr dialog and revocation cancels stale choices", async () => {
  const card = await connectedCard();
  const send = card._hass.callWS;
  const sent = [], late = Promise.withResolvers();
  card._hass.callWS = message => {
    if (message.kind === "request_options") return message.is_4k ? late.promise : {profiles: [], seasons: [2]};
    if (message.action === "request") sent.push(message);
    return send(message);
  };
  try {
    card._hass.setRole("viewer");
    await card._openMedia({id: 42, title: "Test", media_type: "tv"});
    card._hass.setRole("requester");
    await Promise.resolve();
    assert.match(card.shadowRoot.innerHTML, /data-action="send-request"/);
    assert.deepEqual([...card._dialog.seasons], [2]);
    const loading = card._loadOptions4k(true);
    card._hass.setRole("viewer");
    late.resolve({seasons: [3]});
    await loading;
    assert.equal(card._dialog.options, null);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="send-request"/);
    await card._sendRequest();
    assert.deepEqual(sent, []);
  } finally { card.disconnectedCallback(); }
});

test("permissions follow the selected Akurr connection and ignore stale replies", async () => {
  const editor = AkurrCard.getConfigElement();
  const hass = createDemoHass();
  const slow = Promise.withResolvers();
  const send = hass.callWS;
  hass.callWS = msg => {
    if (msg.type === "akurr/entries") return ["first", "second"].map(entry_id => ({entry_id, title: entry_id, services: ["seerr"]}));
    if (msg.type === "akurr/permissions") return msg.entry_id === "first" ? slow.promise :
      {access: {seerr: []}, accounts: [{id: "other", name: "Other <home>"}]};
    return send(msg);
  };
  editor.setConfig({});
  editor.hass = hass;
  await editor._load();
  assert.doesNotMatch(editor.shadowRoot.innerHTML, /data-access-service/);
  editor.setConfig({entry_id: "first"});
  editor.setConfig({entry_id: "second"});
  slow.resolve({access: {seerr: ["old"]}, accounts: [{id: "old", name: "Previous house"}]});
  await Promise.resolve();
  assert.equal(editor._permissions.entryId, "second");
  assert.match(editor.shadowRoot.innerHTML, /Other &lt;home&gt;/);
  assert.doesNotMatch(editor.shadowRoot.innerHTML, /Previous house|data-access-service="jellyfin"/);
});

test("permission controls fit phones and desktops with long account names", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const editor = AkurrCard.getConfigElement();
  editor.setConfig({});
  editor.hass = createDemoHass();
  await editor._load();
  editor._entries[0].title = "Home".repeat(22);
  editor._permissions.accounts[0].name = "Account".repeat(15);
  editor._openSections.add("permissions");
  editor._change({target: {dataset: {accessService: "seerr"}, value: "viewer", checked: true}});
  editor._change({target: {dataset: {accessService: "jellyfin"}, value: "viewer", checked: true}});
  editor._change({target: {dataset: {householdTv: "device_id"}, value: "demo-tv"}});
  editor._change({target: {dataset: {householdTv: "jellyfin_profile"}, value: "c".repeat(32)}});
  editor._change({target: {dataset: {householdTv: "tv_entity"}, value: "media_player.demo_tv"}});
  editor._change({target: {dataset: {householdTv: "notify_phone"}, value: "mobile_app_shared_tablet"}});
  editor._change({target: {dataset: {householdTv: "phone_player"}, value: "details"}});
  const markup = editor.shadowRoot.innerHTML.match(/<style>[\s\S]*?<\/style>/)[0] + editor._renderPermissions();
  const page = `<!doctype html><meta charset="utf-8"><div id="host"></div><script>
    const host = document.getElementById("host"), root = host.attachShadow({mode: "open"});
    root.innerHTML = ${JSON.stringify(markup)};
    const results = [280, 320, 390, 600, 800].map(width => {
      host.style.width = width + "px";
      const inputs = [...root.querySelectorAll("input")];
      const selects = [...root.querySelectorAll("select[data-household-tv]")];
      return selects.length === 10 && selects.every(el => el.offsetHeight >= 44) &&
        root.querySelector('[data-household-tv="volume_phone"]').value === "" &&
        root.querySelector('[data-household-tv="phone_buttons"]').value === "skip" &&
        root.querySelector('[data-household-tv="notify_phone"]').value === "mobile_app_shared_tablet" &&
        root.querySelector('[data-household-tv="notify_for"]').value === "both" &&
        root.querySelector('[data-household-tv="phone_player"]').value === "details" &&
        inputs.length === 6 && inputs.every(el => el.closest("label").offsetHeight >= 44) &&
        !root.querySelector('[data-permissions="save"]').disabled &&
        [...root.querySelectorAll("details,fieldset,.visibility-users,.category-controls,label")].every(el =>
          el.offsetWidth > 0 && el.scrollWidth <= el.clientWidth + 1);
    });
    document.body.textContent = JSON.stringify(results);
  </script>`;
  const output = renderInChrome(chrome, page);
  assert.match(output, /<body>\[true,true,true,true,true\]<\/body>/);
});

test("the editor lists Home Assistant accounts and saves per-tab visibility choices", async () => {
  const editor = AkurrCard.getConfigElement();
  editor.setConfig({title: "Akurr"});
  editor.hass = createDemoHass();
  await editor._load();
  let saved;
  editor.dispatchEvent = event => { saved = event.detail.config; };
  const mode = (tab, value) => editor._change({target: {dataset: {visibilityTab: tab}, value}});
  const user = (value, checked) => editor._change({target: {dataset: {visibilityTab: "seerr"}, type: "checkbox", value, checked}});

  assert.match(editor.shadowRoot.innerHTML, /data-settings-section="tab-visibility">/);
  mode("qbittorrent", "admins");
  mode("seerr", "users");
  assert.match(editor.shadowRoot.innerHTML, /Seerr users[\s\S]*Household requester/);
  user("requester", true);
  user("viewer", true);
  user("viewer", false);
  assert.deepEqual(saved.tab_visibility, {qbittorrent: {mode: "admins"}, seerr: {mode: "users", users: ["requester"]}});
  mode("qbittorrent", "everyone");
  assert.deepEqual(saved.tab_visibility, {seerr: {mode: "users", users: ["requester"]}});
});

test("the editor lists and saves separate profiles and folders for movies and TV", async () => {
  const editor = AkurrCard.getConfigElement();
  editor.setConfig({title: "Akurr"});
  editor.hass = createDemoHass();
  await editor._load();
  assert.match(editor.shadowRoot.innerHTML, /data-settings-section="seerr">[\s\S]*Movie defaults \(Radarr\)/);
  assert.match(editor.shadowRoot.innerHTML, /TV defaults \(Sonarr\)/);
  assert.match(editor.shadowRoot.innerHTML, /data-key="movie_quality_profile"[\s\S]*English \+ Lithuanian/);
  assert.match(editor.shadowRoot.innerHTML, /data-key="tv_root_folder"[\s\S]*\/data\/media\/tv/);

  let saved;
  editor.dispatchEvent = event => { saved = event.detail.config; };
  editor._change({target: {dataset: {key: "movie_quality_profile"}, value: "English + Lithuanian"}});
  editor._change({target: {dataset: {key: "tv_root_folder"}, value: "/data/media/tv"}});
  assert.equal(saved.movie_quality_profile, "English + Lithuanian");
  assert.equal(saved.tv_root_folder, "/data/media/tv");
  editor._change({target: {dataset: {key: "movie_quality_profile"}, value: ""}});
  assert.equal(saved.movie_quality_profile, undefined);
  assert.equal(saved.tv_root_folder, "/data/media/tv");
});

test("each Seerr request starts with its card defaults and accepts a per-request override", async () => {
  const card = await connectedCard();
  try {
    card.setConfig({
      movie_quality_profile: "English + Lithuanian", movie_root_folder: "/data/media/movies",
      tv_quality_profile: "TV Lithuanian", tv_root_folder: "/data/media/tv",
    });
    await card._openMedia(card._serviceData("seerr").movies[0]);
    assert.equal(card._dialog.profile, "2");
    assert.equal(card._dialog.folder, "/data/media/movies");
    await card._loadOptions4k(true);
    assert.equal(card._dialog.profile, "");
    assert.equal(card._dialog.folder, "");

    await card._openMedia(card._serviceData("seerr").tv.find(row => row.media_status === 1));
    assert.equal(card._dialog.profile, "3");
    assert.equal(card._dialog.folder, "/data/media/tv");
    card._change({target: {dataset: {change: "profile"}, value: "1"}});
    let payload;
    const callWS = card._hass.callWS;
    card._hass.callWS = message => {
      if (message.action === "request") payload = message;
      return callWS(message);
    };
    await card._sendRequest();
    assert.equal(payload.media_type, "tv");
    assert.equal(payload.server_id, 0);
    assert.equal(payload.profile_id, 1);
    assert.equal(payload.root_folder, "/data/media/tv");
  } finally {
    card.disconnectedCallback();
  }
});

test("Radarr and Sonarr editors require a file choice and refresh the saved title", async () => {
  for (const service of ["radarr", "sonarr"]) {
    const card = await connectedCard();
    const html = () => card.shadowRoot.innerHTML;
    const click = action => card._click({target: {closest: () => ({dataset: {action}})}});
    const change = (change, value) => card._change({target: {dataset: {change}, value: String(value)}});
    const calls = [];
    const callWS = card._hass.callWS;
    card._hass.callWS = message => {
      if (message.action === "update_title") calls.push(message);
      return callWS(message);
    };
    try {
      card._nav(service);
      await card._loadLibrary(service);
      const row = card._libraries[service].find(item => item.has_file);
      await card._openLibrary(row, service);
      assert.match(html(), service === "radarr" ? /Edit movie/ : /Edit series/);
      assert.match(html(), /<dt>Quality profile<\/dt><dd>HD-1080p<\/dd>/);
      await click("edit-title");
      const {options} = card._dialog;
      assert.equal(options.folders[0].path, row.root_folder);
      assert.match(html(), /data-action="save-title" disabled/);
      assert.match(html(), /<option value="1" selected>HD-1080p/);
      change("title-profile", 2);
      change("title-root", 2);
      assert.ok(html().includes(esc(options.folders[1].destination)));
      assert.match(html(), /Choose what to do with files/);
      await click("save-title");
      assert.equal(calls.length, 0);
      change("title-files", "path");
      assert.match(html(), /may appear missing/);
      change("title-root", 1);
      change("title-root", 2);
      assert.equal(card._dialog.fileChoice, "");
      const move = service === "radarr";
      change("title-files", move ? "move" : "path");
      assert.match(html(), move ? /Save and move files/ : /Save without moving/);
      const saving = click("save-title");
      await click("save-title");
      card._closeDialog();
      assert.equal(card._dialog.saving, true);
      await saving;
      assert.deepEqual(calls, [{type: "akurr/action", entry_id: "akurr-demo", action: "update_title",
        service, media_id: row.id, edit_revision: options.revision, root_id: 2, profile_id: 2, move_files: move}]);
      assert.equal(card._dialog.kind, "library");
      assert.equal(card._dialog.row.root_folder, options.folders[1].path);
      assert.match(html(), /<dt>Quality profile<\/dt><dd>Ultra HD<\/dd>/);
      assert.match(html(), service === "radarr" ? /<dt>Folder:<\/dt><dd>Lithuanian movies<\/dd>/ : /<dt>Folder:<\/dt><dd>Animation<\/dd>/);
      if (move) assert.ok(card._dialog.files[0].path.startsWith(options.folders[1].destination + "/"));
      await click("edit-title");
      assert.equal(card._dialog.profileId, 2);
      assert.equal(card._dialog.rootId, 2);
      change("title-profile", 3);
      assert.doesNotMatch(html(), /data-change="title-files"/);
      await click("save-title");
      assert.equal(calls[1].move_files, false);
      assert.equal(calls[1].profile_id, 3);
      assert.equal(calls[1].root_id, 2);
      assert.match(html(), /<dt>Quality profile<\/dt><dd>Any<\/dd>/);
      await click("edit-title");
      change("title-profile", 1);
      await click("back-library");
      assert.equal(calls.length, 2);
      card._hass.setRole("requester");
      assert.doesNotMatch(html(), /data-action="edit-title"/);
      assert.match(html(), /<dt>Quality profile<\/dt><dd>Any<\/dd>/);
      await click("edit-title");
      assert.equal(card._dialog.kind, "library");
    } finally { card.disconnectedCallback(); }
  }
});

test("library info shows the assigned quality profile separately from the movie file quality", async () => {
  const card = await connectedCard();
  try {
    await card._loadLibrary("radarr");
    const movie = card._libraries.radarr.find(item => item.has_file);
    await card._openLibrary({...movie, quality_profile: "Any & <LT>"}, "radarr");
    const html = card.shadowRoot.innerHTML;
    assert.match(html, /<dt>Quality profile<\/dt><dd>Any &amp; &lt;LT&gt;<\/dd>/);
    assert.match(html, /<dt>Folder:<\/dt><dd>Movies<\/dd>/);
    assert.ok(html.indexOf("<dt>Quality profile") < html.indexOf('data-action="edit-title"'));
    assert.ok(html.includes(card._dialog.files[0].quality));
    await card._openLibrary({...movie, quality_profile: null, root_folder: ""}, "radarr");
    assert.match(card.shadowRoot.innerHTML, /<dt>Quality profile<\/dt><dd>Unavailable<\/dd>/);
    assert.match(card.shadowRoot.innerHTML, /<dt>Folder:<\/dt><dd>Unavailable<\/dd>/);
  } finally { card.disconnectedCallback(); }
});

test("Sonarr shows the downloaded episode with its file facts and folder without enabling movie actions", async () => {
  const card = await connectedCard();
  const calls = [], original = card._hass.callWS;
  const change = (change, value) => card._change({target: {dataset: {change}, value: String(value)}});
  const html = () => card._renderDialog();
  try {
    await card._loadLibrary("sonarr");
    const show = card._libraries.sonarr[0];
    card._hass.callWS = message => {
      calls.push(message);
      return original(message);
    };
    const opening = card._openLibrary(show, "sonarr");
    assert.match(html(), /Loading episode files/);
    await opening;
    assert.match(html(), /Quality profile[^]*<dt>Folder:<\/dt><dd>TV<\/dd>[^]*Downloaded files/);
    assert.match(html(), /62 files · 40 GiB/);
    assert.match(html(), /Season 1[^]*S01E01 · Pilot/);
    for (const field of ["Quality", "Size", "Video", "Audio", "Languages", "Added"]) assert.ok(html().includes(`<dt>${field}</dt>`));
    assert.match(html(), /WEBDL-1080p[^]*1920x1080 · H\.264[^]*eng\/lit · EAC3 · 5\.1 ch[^]*English, Lithuanian/);
    assert.match(html(), /File details[^]*Subtitles[^]*Sonarr path[^]*S01E01\.mkv/);
    assert.doesNotMatch(html(), /Radarr path|select-file-delete|Import replacement|S01E02\.mkv/);
    card._reviewFileDeletion(101);
    assert.equal(card._dialog.confirmFile, null);
    change("file-episode", 102);
    assert.match(html(), /S01E02\.mkv/);
    change("file-season", 2);
    assert.match(html(), /Bluray-1080p[^]*HEVC[^]*S02E01\.mkv/);
    change("file-episode", 102); // Stale selection from a different season.
    change("file-season", 99);
    assert.doesNotMatch(html(), /S01E02\.mkv/);
    assert.match(html(), /S02E01\.mkv/);
    card._hass.setRole("viewer");
    assert.match(html(), /Sonarr path/);
    assert.doesNotMatch(html(), /Edit series|Delete file|Import replacement/);
    assert.deepEqual(calls, [{type: "akurr/data", entry_id: "akurr-demo", kind: "episode_files", series_id: show.id}]);
  } finally { card.disconnectedCallback(); }
});

test("Sonarr orders episodes, counts shared files once and keeps specials accessible", async () => {
  const card = await connectedCard();
  const html = () => card._renderDialog();
  const files = [
    {id: 5, name: "extra.mkv", episodes: [{season: 0, episode: 3, title: "Extra"}], size: 1024},
    {id: 7, name: "late.mkv", episodes: [{season: 4, episode: 13, title: "Later"}], size: 2048},
    {id: 6, name: "A & B.mkv", quality: "HD", subtitles: "<LT>", size: 1024, episodes: [
      {season: 4, episode: 3, title: "A & B"}, {season: 4, episode: 4, title: "<Final>"},
    ]},
  ];
  try {
    const row = {id: 7, title: "Series", root_folder: "D:\\Media\\Kids_&_<TV>\\", has_file: true};
    card._hass.callWS = async () => files;
    await card._openLibrary(row, "sonarr");
    assert.match(html(), /<dt>Folder:<\/dt><dd>Kids &amp; &lt;TV&gt;<\/dd>/);
    assert.match(html(), /3 files · 4 KiB/);
    assert.match(html(), /Specials[^]*selected>Season 4/);
    assert.match(html(), /S04E03 \+ S04E04 · A &amp; B \/ &lt;Final&gt;[^]*S04E13/);
    assert.match(html(), /A &amp; B\.mkv[^]*&lt;LT&gt;/);
    assert.equal(html().match(/<article class="movie-file"/g).length, 1);
    card._change({target: {dataset: {change: "file-season"}, value: "0"}});
    assert.match(html(), /S00E03 · Extra[^]*extra\.mkv/);
    assert.doesNotMatch(html(), /S04E|undefined|NaN/);
    card._hass.callWS = async () => files.slice(0, 1);
    await card._openLibrary(row, "sonarr");
    assert.match(html(), /selected>Specials[^]*1 KiB[^]*extra\.mkv/);
  } finally { card.disconnectedCallback(); }
});

test("Sonarr files recover from errors and ignore a previous show's late response", async () => {
  const card = await connectedCard();
  const late = Promise.withResolvers();
  const html = () => card._renderDialog();
  try {
    card._hass.callWS = () => late.promise;
    const loading = card._openLibrary({id: 1, title: "First"}, "sonarr");
    card._hass.callWS = async () => { throw new Error("Offline & retry"); };
    await card._openLibrary({id: 2, title: "Second", has_file: false}, "sonarr");
    assert.match(html(), /Find releases[^]*Offline &amp; retry[^]*episode-files-retry/);
    assert.doesNotMatch(html(), /No downloaded episodes/);
    card._hass.callWS = async msg => {
      assert.equal(msg.series_id, 2);
      assert.equal(msg.kind, "episode_files");
      return [];
    };
    await card._click({target: {closest: () => ({dataset: {action: "episode-files-retry"}})}});
    late.resolve([{id: 123, name: "late.mkv", episodes: [{season: 1, episode: 1}]}]);
    await loading;
    assert.match(html(), /Second[^]*No downloaded episodes in Sonarr/);
    assert.doesNotMatch(html(), /Offline|late\.mkv|episode-files-retry|file-season/);
  } finally { card.disconnectedCallback(); }
});

test("library dialog groups only available actions and keeps replacement and deletion with the file", async () => {
  const card = await connectedCard();
  try {
    card.setConfig({jellyfin_device_id: "demo-tv"});
    card._data.services.jellyfin = {connected: true};
    const row = {title: "Film", has_file: true, tmdb_id: 123, quality_profile: "Any"};
    const files = [1, 2].map(id => ({id, name: `Movie & ${id}.mkv`, path: `/Film/${id}.mkv`, quality: "HD", subtitles: "LT <EN>"}));
    const movie = {kind: "library", row, files, service: "radarr"};
    const actions = html => [...html.matchAll(/data-action="([^"]+)"/g)].map(match => match[1]);
    const html = card._libraryDialog(movie);
    const [main, downloads] = html.split('<section class="movie-files"');
    assert.deepEqual(actions(main), ["play-on-tv", "edit-title", "find-library-releases"]);
    assert.doesNotMatch(html, /Jellyfin playback|Downloads are handled by/);
    assert.deepEqual(actions(downloads), ["open-replacement-imports", "select-file-delete", "select-file-delete"]);
    const articles = [...downloads.matchAll(/<article[^>]*>([\s\S]*?)<\/article>/g)];
    assert.equal(articles.length, 2);
    for (const [index, [, article]] of articles.entries()) {
      const [visible, details] = article.split('<details class="file-more"');
      assert.ok(visible.includes(esc(files[index].name)));
      assert.match(visible, /<dt>Quality<\/dt><dd>HD/);
      assert.doesNotMatch(visible, /Delete file|Radarr path|Subtitles/);
      assert.match(details, /data-preserve-open>/);
      assert.match(details, /LT &lt;EN&gt;/);
      assert.ok(details.includes(files[index].path));
      assert.ok(details.includes(`data-file-id="${files[index].id}"`));
    }
    const failed = card._libraryDialog({...movie, fileError: "Refresh & try again"});
    assert.match(failed, /Refresh &amp; try again/);
    assert.match(failed, /movie-files-retry/);
    assert.doesNotMatch(failed, /select-file-delete/);
    const series = card._libraryDialog({...movie, service: "sonarr", row: {...row, moving: true}});
    assert.deepEqual(actions(series), ["edit-title", "find-library-releases"]);
    assert.match(series, /data-action="edit-title" disabled/);
    assert.match(series, /Sonarr is moving this series/);
    const missing = card._libraryDialog({...movie, row: {...row, has_file: false}, files: []});
    assert.deepEqual(actions(missing), ["edit-title", "find-library-releases"]);
    card._hass.setRole("requester");
    assert.deepEqual(actions(card._libraryDialog(movie)), ["find-library-releases"]);
  } finally { card.disconnectedCallback(); }
});

test("series editing reports stale changes and drops the editor on lost permission", async () => {
  const card = await connectedCard();
  try {
    await card._loadLibrary("sonarr");
    await card._openLibrary(card._libraries.sonarr[0], "sonarr");
    await card._editTitle();
    card._dialog.profileId = 2;
    const callWS = card._hass.callWS;
    card._hass.callWS = message => {
      if (message.action === "update_title") throw new Error("Settings changed & must be reviewed.");
      return callWS(message);
    };
    await card._saveTitle();
    assert.match(card.shadowRoot.innerHTML, /Settings changed &amp; must be reviewed/);
    assert.match(card.shadowRoot.innerHTML, /Reload settings/);
    await card._editTitle();
    assert.equal(card._dialog.profileId, 1);
    card._hass.setRole("viewer");
    assert.equal(card._dialog, null);
  } finally { card.disconnectedCallback(); }
});

test("library info and title editor wrap long profile names and paths on phones and desktops", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const {renderTitleEditor} = await import("../custom_components/akurr/frontend/library-dialogs.js");
  const path = "/data/" + "Lietuviski".repeat(12);
  const editor = renderTitleEditor({
    row: {title: "Show & <title>"}, service: "sonarr", rootId: 2, profileId: 1, fileChoice: "path",
    options: {root_id: 1, profile_id: 1, path: path + "/Show",
      profiles: [{id: 1, name: "Very long profile ".repeat(10)}],
      folders: [{id: 1, path}, {id: 2, path: path + "2", destination: path + "2/Show <new>"}]},
  });
  assert.match(editor, /Show &amp; &lt;title&gt;/);
  assert.match(editor, /Show &lt;new&gt;/);
  const card = new AkurrCard();
  const info = card._libraryDialog({kind: "library", service: "radarr",
    row: {title: "Movie", quality_profile: "Profile".repeat(18)}});
  const markup = `<style>${styles}</style><dialog class="title-edit-dialog" open><div class="dialog-body">${editor}</div></dialog>
    <div class="dialog-body" id="info">${info}</div>`;
  const page = `<!doctype html><div id="host"></div><script>
    const host = document.getElementById("host");
    const root = host.attachShadow({mode: "open"});
    root.innerHTML = ${JSON.stringify(markup)};
    const modal = root.querySelector("dialog");
    const result = [280, 320, 390, 610].map(width => {
      modal.style.width = host.style.width = width + "px";
      const fields = [...modal.querySelectorAll("select")].map(s => s.getBoundingClientRect());
      const profile = root.querySelector("#info .title-profile dd");
      const copy = root.querySelector("#info .detail-copy");
      return profile.clientWidth > 0 && profile.scrollWidth <= profile.clientWidth &&
        profile.getBoundingClientRect().right <= copy.getBoundingClientRect().right + 1 &&
        modal.scrollWidth <= modal.clientWidth && fields.length === 3 &&
        fields.every(f => f.width > 100 && f.height >= 44) &&
        (width < 400 ? fields[1].top > fields[0].bottom : fields[0].top === fields[1].top);
    });
    document.body.textContent = JSON.stringify(result);
  </script>`;
  const output = renderInChrome(chrome, page);
  assert.deepEqual(JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null"), [true, true, true, true]);
});

test("library dialog keeps phone controls aligned and file details accessible at every width", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const card = new AkurrCard();
  card.setConfig({jellyfin_device_id: "demo-tv"});
  card._data = {permissions: {manage: true}, services: {radarr: {connected: true}, jellyfin: {connected: true}}};
  const name = "LongFilename".repeat(12) + ".mkv";
  card._dialog = {kind: "library", service: "radarr",
    row: {title: "Before We Go", year: 2014, has_file: true, tmdb_id: 1, quality_profile: "Any",
      overview: "A chance encounter in New York. ".repeat(5)},
    files: [{id: 1, name, path: "/data/movies/" + name, size: 1717986918, quality: "Bluray-1080p",
      resolution: "1920x1024", video_codec: "x264", audio: [{language: "lit/eng", codec: "AC3", channels: 2}],
      languages: ["Lithuanian", "English"], subtitles: "eng/lit/".repeat(20), date_added: "2025-01-01"}]};
  const markup = `<style>${styles}</style>${card._renderDialog()}`;
  const page = `<!doctype html><div id="host"></div><script>
    const host = document.getElementById("host");
    const root = host.attachShadow({mode: "open"});
    root.innerHTML = ${JSON.stringify(markup)};
    const get = selector => root.querySelector(selector);
    const rect = selector => get(selector).getBoundingClientRect();
    const modal = get("dialog");
    modal.showModal();
    const results = [280, 320, 360, 390, 430, 610, 760].map(width => {
      host.style.width = modal.style.width = width + "px";
      const [play, edit, find] = [...get(".library-actions").children].map(el => el.getBoundingClientRect());
      const file = get(".file-more");
      const remove = get('[data-action="select-file-delete"]');
      // Chrome can calculate geometry for hidden descendants of a closed details element.
      const closed = !file.open && !remove.checkVisibility() &&
        file.clientHeight === get("summary").offsetHeight && rect("summary").height >= 44;
      const aligned = edit.top === find.top && edit.right < find.left && Math.abs(edit.width - find.width) < 1 &&
        (width < 500 ? play.bottom < edit.top && play.left === edit.left && play.right === find.right &&
          rect(".library-overview").left === rect(".poster").left : play.top === edit.top && play.right < edit.left);
      const size = rect(".movie-file-info div:nth-child(2)");
      const stats = size.top === rect(".movie-file-info div").top && size.bottom < rect("summary").top;
      get("summary").click();
      const expanded = file.open && remove.checkVisibility() && remove.getBoundingClientRect().height >= 44 &&
        rect("code").height > 0 && file.clientHeight > get("summary").offsetHeight;
      const fits = modal.scrollWidth <= modal.clientWidth && [...modal.querySelectorAll("button")].every(el =>
        el.getBoundingClientRect().height >= 44 && el.scrollWidth <= el.clientWidth + 1);
      file.open = false;
      return {width, aligned, closed, stats, expanded, fits};
    });
    document.body.textContent = JSON.stringify(results);
  </script>`;
  const output = renderInChrome(chrome, page);
  const sizes = JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null");
  assert.equal(sizes?.length, 7);
  assert.deepEqual(sizes.filter(s => !s.aligned || !s.closed || !s.stats || !s.expanded || !s.fits), []);
});

test("Sonarr file selectors, facts and long folder names fit phone and desktop dialogs", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const card = await connectedCard();
  try {
    const name = "LongFilename".repeat(12) + ".mkv";
    card._hass.callWS = async () => [{
      id: 21, episodes: [{season: 12, episode: 3, title: "Long title ".repeat(20)}], name,
      path: "/data/tv/" + name, size: 2 ** 30, quality: "WEBDL-1080p", video_codec: "HEVC",
      languages: ["English", "Lithuanian"], audio: [{language: "eng/lit", codec: "AC3", channels: 5.1}],
      subtitles: "eng/lit/".repeat(20), date_added: "2025-01-01",
    }];
    await card._openLibrary({id: 1, title: "American Housewife", quality_profile: "Any 1080p/720p",
      root_folder: "/media/" + "Series".repeat(14), has_file: true, episodes: 46, total_episodes: 70, missing_episodes: 24}, "sonarr");
    const markup = `<style>${styles}</style>${card._renderDialog()}`;
    const page = `<!doctype html><meta charset="utf-8"><div id="host"></div><script>
      const host = document.getElementById("host");
      const root = host.attachShadow({mode: "open"});
      root.innerHTML = ${JSON.stringify(markup)};
      const modal = root.querySelector("dialog");
      modal.showModal();
      const details = modal.querySelector(".file-more");
      details.open = true;
      const results = [280, 320, 360, 390, 430, 610, 760].map(width => {
        host.style.width = modal.style.width = width + "px";
        const [season, episode] = [...modal.querySelectorAll(".episode-file-picker select")].map(el => el.getBoundingClientRect());
        const fields = [...modal.querySelectorAll(".title-profile dd,.episode-file-picker,.movie-file-info,.file-more,code")];
        const fits = fields.length === 6 && [modal, ...fields].every(el => el.clientWidth > 0 && el.scrollWidth <= el.clientWidth + 1);
        const aligned = width < 500 ? season.bottom < episode.top : season.top === episode.top && season.right < episode.left;
        const touches = Math.min(season.height, episode.height, details.querySelector("summary").offsetHeight) >= 44;
        return {width, fits, aligned, touches};
      });
      document.body.textContent = JSON.stringify(results);
    </script>`;
    const output = renderInChrome(chrome, page);
    const results = JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null");
    assert.equal(results?.length, 7);
    assert.deepEqual(results.filter(item => !item.fits || !item.aligned || !item.touches), []);
  } finally { card.disconnectedCallback(); }
});

test("Radarr shows the downloaded file and removes it only after confirming", async () => {
  const card = await connectedCard();
  try {
    await card._loadLibrary("radarr");
    const row = card._libraries.radarr.find(movie => movie.has_file);
    await card._openLibrary(row, "radarr");
    const [file] = card._dialog.files;
    assert.match(card.shadowRoot.innerHTML, /Downloaded files/);
    assert.ok(card.shadowRoot.innerHTML.includes(file.path));
    assert.match(card.shadowRoot.innerHTML, /HEVC/);
    await card._deleteMovieFile();
    assert.equal(card._dialog.files.length, 1);
    card._reviewFileDeletion(file.id);
    assert.match(card.shadowRoot.innerHTML, /data-action="confirm-file-delete"/);
    assert.match(card.shadowRoot.innerHTML, /<details class="file-more"[^>]*data-preserve-open open>/);
    card._click({target: {closest: () => ({dataset: {action: "cancel-file-delete"}})}});
    assert.equal(card._dialog.confirmFile, null);
    assert.equal(card._dialog.files.length, 1);
    card._reviewFileDeletion(file.id);
    await card._deleteMovieFile();
    assert.deepEqual(card._dialog.files, []);
    assert.equal(card._dialog.row.has_file, false);
    assert.ok(card._libraries.radarr.some(movie => movie.id === row.id));
  } finally {
    card.disconnectedCallback();
  }
});

test("sorting and filtering releases keeps each download tied to its original result", () => {
  const rows = [
    {title: "First", indexer: "First indexer", seeders: 8, token: "one"},
    {title: "Second", indexer: "Second indexer", seeders: null, token: "two"},
    {title: "Third", indexer: "First indexer", seeders: 25, token: "three"},
    {title: "Fourth", indexer: "Second indexer", seeders: 0, token: "four"},
  ];
  assert.deepEqual(releaseIndexers(rows), ["First indexer", "Second indexer"]);
  assert.deepEqual(visibleReleases(rows, null, "seeders_desc").map(({index}) => index), [2, 0, 3, 1]);
  assert.deepEqual(visibleReleases(rows, null, "seeders_asc").map(({index}) => index), [3, 0, 2, 1]);
  const markup = renderReleases({rows, service: "radarr", releaseIndexers: new Set(["Second indexer"])}, true, new Set(), new Set());
  assert.match(markup, /2 of 4 releases/);
  assert.deepEqual([...markup.matchAll(/data-action="grab-release" data-index="(\d+)"/g)].map(match => Number(match[1])), [3, 1]);
});

test("warned Sonarr seasons, episodes and Radarr movies require a review of the selected result", async () => {
  const card = await connectedCard();
  const click = (action, index = 1) => card._click({target: {closest: () => ({dataset: {action, index}})}});
  const html = () => card.shadowRoot.innerHTML;
  const messages = [], callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.action === "grab") {
      messages.push(message);
      return {ok: true};
    }
    return callWS(message);
  };
  try {
    for (const [service, scope, label] of [
      ["sonarr", {seasonNumber: 1}, "Season 1"],
      ["sonarr", {episode: {season: 1, episode: 3}}, "S01E03"],
      ["radarr", {queueId: 20}, "Test movie"],
    ]) {
      card._nav(service);
      const token = "selected-token-" + label;
      const reason = service === "sonarr" ? "Unknown Series" : "Unknown Movie";
      card._dialog = {kind: "releases", row: {id: 42, title: "Test movie"}, service, ...scope, rows: [
        {title: "Other release", token: "other-token", seeders: 1, rejected: true},
        {title: "Chosen release", token, seeders: 27, full_season: Boolean(scope.seasonNumber),
          rejections: [reason, "Too large <sample>"]},
      ]};
      card._render();
      assert.match(html(), /class="release-warning"[^>]*>\s*<svg/);
      assert.ok(html().includes(reason));
      assert.match(html(), /Too large &lt;sample&gt;/);
      assert.doesNotMatch(html(), /Profile rejection|Accepted by profile|<sample>/);
      const before = messages.length;
      await click("confirm-release-grab");
      await click("grab-release");
      assert.match(html(), /Download anyway/);
      assert.ok(html().includes(label));
      if (scope.queueId) assert.match(html(), /original download will stay in the queue/);
      await click("confirm-release-grab", 0);
      await click("cancel-release-grab");
      await click("confirm-release-grab");
      assert.doesNotMatch(html(), /Download anyway/);
      await click("grab-release");
      card._change({target: {dataset: {change: "release-sort"}, value: "seeders_asc"}});
      await click("confirm-release-grab");
      await click("grab-release");
      card._service(service).connected = false;
      await click("confirm-release-grab");
      card._service(service).connected = true;
      assert.equal(messages.length, before);
      const sending = click("confirm-release-grab");
      await click("confirm-release-grab");
      await sending;
      await click("grab-release");
      assert.deepEqual(messages.slice(before), [{type: "akurr/action", entry_id: "akurr-demo", service,
        action: "grab", token, confirm_warning: true}]);
      assert.match(html(), />Sent<\/button>/);
      assert.doesNotMatch(html(), /Download anyway/);
    }
  } finally { card.disconnectedCallback(); }
});

test("a failed warning confirmation stays on that release and cannot resubmit the consumed selection", async () => {
  const card = await connectedCard();
  const callWS = card._hass.callWS;
  let attempts = 0;
  card._hass.callWS = message => {
    if (message.action !== "grab") return callWS(message);
    attempts++;
    throw new Error("Sonarr couldn't match <release>. Search again.");
  };
  try {
    card._nav("sonarr");
    const rows = [
      {title: "Unknown show", token: "warned", rejections: ["Unknown Series"]},
      {title: "Other", token: "other"},
    ];
    card._dialog = {kind: "releases", row: {id: 42, title: "Series"}, service: "sonarr", rows};
    card._grabRelease(0, false);
    await card._grabRelease(0, true);
    card._grabRelease(0, false);
    await card._grabRelease(0, true);
    const html = card.shadowRoot.innerHTML;
    assert.match(html, /role="alert">Sonarr couldn&#39;t match &lt;release&gt;. Search again/);
    assert.doesNotMatch(html, />Sent<|Download anyway|data-action="grab-release" data-index="0"/);
    assert.match(html, /data-action="grab-release" data-index="1"/);
    assert.equal(attempts, 1);
  } finally { card.disconnectedCallback(); }
});

test("blocked results and household users see the reason without a manual download control", async () => {
  const rows = [{title: "Movie", rejected: true, rejections: ["Unknown Movie"], token: "manual-token"}];
  const readOnly = renderReleases({rows, service: "radarr"}, false, new Set(), new Set());
  assert.match(readOnly, /Unknown Movie/);
  assert.doesNotMatch(readOnly, /data-action="grab-release"/);
  rows[0].unavailable = "Radarr matched a different movie.";
  const blocked = renderReleases({rows, service: "radarr"}, true, new Set(), new Set());
  assert.match(blocked, /Download unavailable[^]*different movie/);
  assert.doesNotMatch(blocked, /data-action="grab-release"|data-action="review-release-replace"/);
});

test("Radarr reviews the selected queue item and reports an incomplete replacement inline", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const actions = [];
  const callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.kind === "releases") return [{
      title: "Replacement release", token: "replacement-test-token", replace_options: [
        {id: 80, title: "Earlier queued release"}, {id: 83, title: "Second queued release"},
      ],
    }];
    if (message.action === "grab") {
      actions.push(message);
      return {ok: true, warning: "Radarr accepted the release. Check Activity to confirm the replacement."};
    }
    return callWS(message);
  };
  try {
    await card._loadLibrary("radarr");
    await card._openLibrary(card._libraries.radarr.find(movie => movie.id === 1), "radarr");
    await click("find-library-releases");
    assert.match(card.shadowRoot.innerHTML, /data-action="review-release-replace"/);
    await click("confirm-release-replace");
    assert.deepEqual(actions, []);
    await click("review-release-replace", {index: "0"});
    assert.match(card.shadowRoot.innerHTML, /Download to replace/);
    await click("cancel-release-replace");
    assert.deepEqual(actions, []);
    await click("review-release-replace", {index: "0"});
    card._change({target: {dataset: {change: "replace-queue-item"}, value: "83"}});
    await click("confirm-release-replace");
    assert.equal(actions[0].service, "radarr");
    assert.equal(actions[0].token, "replacement-test-token");
    assert.equal(actions[0].replace_queue_id, 83);
    assert.match(card.shadowRoot.innerHTML, /Check Activity to confirm the replacement/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="confirm-release-replace"/);
  } finally { card.disconnectedCallback(); }
});

test("Radarr shows a live download while waiting for the real queue row and its controls", async () => {
  const card = await connectedCard();
  const html = () => card.shadowRoot.innerHTML;
  try {
    card._nav("radarr");
    const queue = card._serviceData("radarr").queue;
    const [confirmed] = queue.rows;
    queue.total = 1;
    queue.rows = [{...confirmed, id: null, percent: 45, state: "waitingForRadarr", eta: "0:00:25"}];
    card._render({live: true});
    assert.match(html(), /Download queue · 1/);
    assert.match(html(), /Downloading · Waiting for Radarr · 0:00:25/);
    assert.match(html(), /width:45%/);
    assert.doesNotMatch(html(), /open-queue-import|find-queue-releases|waitingForRadarr/);
    queue.rows = [{...confirmed, percent: 65}];
    card._render({live: true});
    assert.doesNotMatch(html(), /Waiting for Radarr/);
    assert.match(html(), /width:65%/);
    assert.equal(html().match(/data-action="find-queue-releases"/g)?.length, 1);
  } finally { card.disconnectedCallback(); }
});

test("Activity shows individual indexers and release languages under movies, episodes and history only", async () => {
  const card = await connectedCard();
  try {
    assert.doesNotMatch(card.shadowRoot.innerHTML, /<details class="activity-release"/);
    for (const [service, title] of [["radarr", "Dune: Part Two"], ["sonarr", "The Last of Us S02E03"]]) {
      card._nav(service);
      const html = card.shadowRoot.innerHTML;
      assert.ok(html.includes(`aria-label="Release details for ${title}"`));
      assert.ok(html.includes(`Reported by ${service === "radarr" ? "Radarr" : "Sonarr"}`));
      const [queue, history] = html.split("Recent history");
      assert.equal(queue.match(/<details class="activity-release"[^>]+data-preserve-open>/g)?.length, 3);
      assert.equal(history.match(/<details class="activity-release"/g)?.length, 2);
      assert.match(queue, /<dt>Indexer<\/dt><dd>Torrent\.ai/);
      assert.match(queue, /<dt>Languages<\/dt><dd>Lithuanian, English/);
      assert.match(history, /<dt>Indexer<\/dt><dd>/);
      const row = {...card._serviceData(service).queue.rows[0], indexer: "<b>source</b>", languages: ["<script>"]};
      const markup = card._managerActivity(service, {queue: {rows: [row, {...row, id: 25, indexer: null, languages: []}]}});
      assert.match(markup, /&lt;b&gt;source&lt;\/b&gt;/);
      assert.match(markup, /&lt;script&gt;/);
      assert.equal(markup.match(/<dd>Not reported<\/dd>/g)?.length, 2);
    }
  } finally { card.disconnectedCallback(); }
});

test("Radarr Activity opens a replacement search for the selected queue item", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const messages = [];
  const callWS = card._hass.callWS;
  card._hass.callWS = async message => {
    if (message.kind === "releases" || message.action === "grab") messages.push(message);
    const result = await callWS(message);
    return message.kind === "releases" ? result.map((row, index) => ({
      ...row, indexer: index === 0 ? "First indexer" : "Second indexer",
    })) : result;
  };
  try {
    card._nav("radarr");
    const [queued] = card._serviceData("radarr").queue.rows;
    assert.match(card.shadowRoot.innerHTML, /data-action="find-queue-releases"/);
    assert.match(card.shadowRoot.innerHTML, /0 connected seeders/);
    assert.match(card.shadowRoot.innerHTML, /5 connected seeders/);
    await click("find-queue-releases", {queueId: String(queued.id)});
    assert.deepEqual(messages[0], {
      type: "akurr/data", entry_id: "akurr-demo", kind: "releases", service: "radarr",
      media_id: queued.media_id, replace_queue_id: queued.id,
    });
    assert.match(card.shadowRoot.innerHTML, /Back to download queue/);
    assert.match(card.shadowRoot.innerHTML, /Current download · WEB-2160p · 68%/);
    assert.match(card.shadowRoot.innerHTML, /All qualities/);
    assert.match(card.shadowRoot.innerHTML, /Replace…<\/button>/);
    assert.match(card.shadowRoot.innerHTML, /Download separately<\/button>/);
    assert.match(card.shadowRoot.innerHTML, /data-indexer="First indexer"\s+aria-pressed="false"/);
    click("release-indexer", {indexer: "First indexer"});
    assert.match(card.shadowRoot.innerHTML, /data-indexer="First indexer"\s+aria-pressed="true"/);
    assert.match(card.shadowRoot.innerHTML, /1 of 3 releases/);
    click("release-indexer", {indexer: "Second indexer"});
    assert.match(card.shadowRoot.innerHTML, /data-indexer="Second indexer"\s+aria-pressed="true"/);
    click("all-release-indexers");
    assert.equal(card._dialog.releaseIndexers, null);
    click("review-release-replace", {index: "0"});
    assert.match(card.shadowRoot.innerHTML, /Replace queued download/);
    assert.match(card.shadowRoot.innerHTML, /Radarr will remove the old download and its partial files only after confirming the new release/);
    assert.match(card.shadowRoot.innerHTML, /Grab &amp; replace/);
    click("cancel-release-replace");
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="confirm-release-replace"/);
    click("review-release-replace", {index: "0"});
    assert.equal(messages.length, 1);
    const pending = click("confirm-release-replace");
    await click("confirm-release-replace");
    await pending;
    assert.equal(messages.length, 2);
    assert.equal(messages[1].replace_queue_id, queued.id);
    assert.equal(messages[1].replace_file_id, undefined);
    assert.match(card.shadowRoot.innerHTML, /Replacement sent to Radarr/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="review-release-replace"|data-action="grab-release"/);
    assert.equal(card._serviceData("radarr").queue.total, 3);
    assert.equal(card._serviceData("radarr").queue.rows[0].quality, "WEB-1080p");
    click("close-dialog");
    assert.equal(card._managerTabs.radarr, "activity");
  } finally { card.disconnectedCallback(); }
});

test("Radarr Activity filters by quality and downloads separately without touching the old movie", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const messages = [], callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.action === "grab") messages.push(message);
    return callWS(message);
  };
  try {
    card._nav("radarr");
    const [queued] = card._serviceData("radarr").queue.rows;
    await click("find-queue-releases", {queueId: queued.id});
    const html = () => card.shadowRoot.innerHTML;
    assert.match(html(), /85 seeders[^]*42 seeders[^]*12 seeders/);
    card._change({target: {dataset: {change: "release-quality"}, value: "Bluray-1080p"}});
    assert.match(html(), /1 of 3 releases/);
    assert.match(html(), /42 seeders/);
    assert.doesNotMatch(html(), /85 seeders/);
    const token = card._dialog.rows[1].token;
    const pending = click("grab-release", {index: 1});
    await click("grab-release", {index: 1});
    await pending;
    assert.deepEqual(messages, [{type: "akurr/action", entry_id: "akurr-demo", service: "radarr", action: "grab", token}]);
    click("close-dialog");
    const queue = card._serviceData("radarr").queue;
    assert.equal(queue.total, 4);
    assert.deepEqual(queue.rows.find(row => row.id === queued.id), queued);
    const second = queue.rows.at(-1);
    assert.equal(second.media_id, queued.media_id);
    assert.equal(second.quality, "Bluray-1080p");
    assert.notEqual(second.id, queued.id);
    assert.equal(second.percent, 0);
  } finally { card.disconnectedCallback(); }
});

test("Radarr Activity keeps replacement scoped to the selected movie and blocks stale controls", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const messages = [], callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.kind === "releases" || message.action === "grab") messages.push(message);
    return callWS(message);
  };
  try {
    card._nav("radarr");
    const [queued, other] = card._serviceData("radarr").queue.rows;
    card._service("radarr").connected = false;
    await click("find-queue-releases", {queueId: queued.id});
    assert.equal(messages.length, 0);
    card._service("radarr").connected = true;
    await click("find-queue-releases", {queueId: queued.id});
    card._dialog.rows[0].replace_options = [{id: other.id, title: other.title}];
    click("review-release-replace", {index: 0});
    assert.equal(card._dialog.replacement, undefined);
    click("review-release-replace", {index: 1});
    await click("grab-release", {index: 1});
    assert.equal(messages.length, 1);
    card._service("radarr").connected = false;
    await click("confirm-release-replace");
    await click("grab-release", {index: 0});
    assert.equal(messages.length, 1);
    card._hass.setRole("requester");
    assert.equal(card._dialog, null);
    await click("find-queue-releases", {queueId: queued.id});
    assert.equal(messages.length, 1);
  } finally { card.disconnectedCallback(); }
});

test("Radarr queue controls and movie replacement fit phone and desktop layouts", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const card = await connectedCard();
  try {
    card._nav("radarr");
    const rows = card._serviceData("radarr").queue.rows.map(row => ({...row, poster: null, title: "Movie".repeat(30)}));
    rows[0].indexer = "AnExtremelyLongIndexerName".repeat(5);
    rows[0].languages = ["Lithuanian", "English", "Language".repeat(9)];
    const queue = card._managerActivity("radarr", {queue: {total: rows.length, rows}, history: {rows: [rows[0]]}});
    await card._findLibraryReleases({queued: rows[0]});
    card._dialog.rows[1].title = "Long.Movie.Release.".repeat(15);
    card._dialog.rows[1].replace_options[0].title = "Old.Release.".repeat(15);
    card._reviewReleaseReplacement(1);
    const confirm = card._releasesDialog(card._dialog);
    const page = `<!doctype html><div id="host"></div><script>
      const host = document.getElementById("host");
      const root = host.attachShadow({mode: "open"});
      root.innerHTML = ${JSON.stringify(`<style>${styles}</style><main class="main">${queue}</main><div class="dialog-body">${confirm}</div>`)};
      const results = [280, 320, 360, 390, 540, 760, 1100].map(width => {
        host.style.width = width + "px";
        root.querySelectorAll(".activity-release").forEach(details => details.open = true);
        const controls = [...root.querySelectorAll(".queue-row-head button,.release-search-row button,.release-filters button,select")];
        const layout = [...root.querySelectorAll(".queue-row-head,.manager-event,.activity-release,dd,.dialog-body,.file-confirm,.release-search-row,.release-grab-actions")];
        return controls.length >= 12 && controls.every(el => el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth + 1) &&
          layout.every(el => el.scrollWidth <= el.clientWidth + 1) &&
          root.querySelector(".file-confirm").textContent.includes("partial files") &&
          root.querySelector(".queue-search").textContent.includes("0 connected seeders");
      });
      document.body.textContent = JSON.stringify(results);
    </script>`;
    const output = renderInChrome(chrome, page);
    assert.deepEqual(JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null"), Array(7).fill(true));
  } finally { card.disconnectedCallback(); }
});

test("Radarr Activity reviews a waiting download before replacing an existing movie file", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const requests = [];
  const callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.kind === "radarr_queue_imports" || message.action === "import_replacement") requests.push(message);
    return callWS(message);
  };
  try {
    card._nav("radarr");
    const queue = card._serviceData("radarr").queue.rows;
    const waiting = queue.find(row => row.can_import);
    const downloading = queue.find(row => !row.can_import);
    assert.match(card.shadowRoot.innerHTML, /Waiting to import/);
    const imports = () => [...card.shadowRoot.innerHTML.matchAll(/data-action="open-queue-import" data-queue-id="(\d+)"/g)];
    assert.deepEqual(imports().map(match => Number(match[1])), [waiting.id]);
    await click("open-queue-import", {queueId: String(downloading.id)});
    assert.equal(requests.length, 0);

    await click("open-queue-import", {queueId: String(waiting.id)});
    assert.deepEqual(requests[0], {
      type: "akurr/data", entry_id: "akurr-demo", kind: "radarr_queue_imports",
      media_id: waiting.media_id, queue_id: waiting.id,
    });
    assert.match(card.shadowRoot.innerHTML, /Not an upgrade for existing movie file/);
    assert.match(card.shadowRoot.innerHTML, /Lithuanian · English/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-action="confirm-import-replacement"/);
    await click("review-import-replacement", {index: "0"});
    assert.match(card.shadowRoot.innerHTML, /Replace Parasite \(2019\)\.mkv \(Remux-2160p\)\?/);
    await click("cancel-import-replacement");
    assert.equal(requests.length, 1);
    await click("review-import-replacement", {index: "0"});
    await click("confirm-import-replacement");
    assert.deepEqual(requests[1], {
      type: "akurr/action", entry_id: "akurr-demo", action: "import_replacement", token: `demo-queue-import-${waiting.id}`,
    });
    assert.match(card.shadowRoot.innerHTML, /Import sent to Radarr/);
    assert.equal(imports().length, 0);
  } finally { card.disconnectedCallback(); }
});

test("Radarr offers replacement for a library file even when nothing is queued", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const actions = [];
  const callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.type === "akurr/action") actions.push(message);
    return callWS(message);
  };
  try {
    await card._loadLibrary("radarr");
    const movie = card._libraries.radarr.find(row => row.id === 2);
    await card._openLibrary(movie, "radarr");
    const originalName = card._dialog.files[0].name;
    await click("find-library-releases");
    assert.match(card.shadowRoot.innerHTML, /data-action="review-release-replace"/);
    assert.equal(card._dialog.rows[0].replace_options, undefined);
    await click("review-release-replace", {index: "0"});
    assert.match(card.shadowRoot.innerHTML, /Replace library file/);
    await click("confirm-release-replace");
    assert.equal(actions[0].replace_file_id, 102);
    assert.equal(actions[0].replace_queue_id, undefined);
    assert.match(card.shadowRoot.innerHTML, /Replacement queued in Radarr/);

    await card._openLibrary(movie, "radarr");
    assert.equal(card._dialog.files[0].name, originalName);
    await click("open-replacement-imports");
    assert.match(card.shadowRoot.innerHTML, /Review replacement/);
    await click("review-import-replacement", {index: "0"});
    assert.match(card.shadowRoot.innerHTML, /Import and replace/);
    await click("confirm-import-replacement");
    assert.equal(actions[1].action, "import_replacement");
    assert.match(card.shadowRoot.innerHTML, /Import sent to Radarr/);
  } finally { card.disconnectedCallback(); }
});

test("Sonarr Activity searches the exact episode and confirms a replacement after quality filtering", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const html = () => card.shadowRoot.innerHTML;
  const messages = [], callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.kind === "releases" || message.action === "grab") messages.push(message);
    return callWS(message);
  };
  try {
    card._nav("sonarr");
    const [queued] = card._serviceData("sonarr").queue.rows;
    assert.match(html(), /0 connected seeders/);
    assert.match(html(), /Find another release for The Last of Us S02E03/);
    await click("find-queue-releases", {queueId: queued.id});
    assert.deepEqual(messages[0], {type: "akurr/data", entry_id: "akurr-demo", kind: "releases",
      service: "sonarr", media_id: 202, series_id: 2, replace_queue_id: 501});
    assert.match(html(), /S02E03 · HDTV-720p/);
    assert.match(html(), /85 seeders[^]*12 seeders/);
    assert.match(html(), /All qualities/);
    card._change({target: {dataset: {change: "release-quality"}, value: "WEB-720p"}});
    assert.doesNotMatch(html(), /85 seeders/);
    assert.match(html(), /1 of 2 releases/);
    click("review-release-replace", {index: 1});
    assert.match(html(), /Sonarr will remove the old download and its partial files/);
    assert.doesNotMatch(html(), /Radarr will remove/);
    click("cancel-release-replace");
    assert.equal(messages.length, 1);
    click("review-release-replace", {index: 1});
    const pending = click("confirm-release-replace");
    await click("confirm-release-replace");
    await pending;
    assert.equal(messages.length, 2);
    assert.deepEqual(messages[1], {type: "akurr/action", entry_id: "akurr-demo", service: "sonarr", action: "grab",
      token: "demo-sonarr-episode-S02E03-720p", replace_queue_id: 501});
    assert.match(html(), /Replacement sent to Sonarr/);
    click("close-dialog");
    assert.equal(card._serviceData("sonarr").queue.rows[0].quality, "WEB-720p");
    assert.equal(card._managerTabs.sonarr, "activity");
  } finally { card.disconnectedCallback(); }
});

test("Sonarr Activity separates single episodes from shared packs and protects offline and view-only queues", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const html = () => card.shadowRoot.innerHTML;
  const messages = [], callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.kind === "releases" || message.action === "grab") messages.push(message);
    return callWS(message);
  };
  try {
    card._nav("sonarr");
    assert.match(html(), /Shared download/);
    card._service("sonarr").connected = false;
    card._render();
    await click("find-queue-releases", {queueId: 503});
    assert.equal(messages.length, 0);
    card._service("sonarr").connected = true;
    await click("find-queue-releases", {queueId: 503});
    assert.deepEqual(messages[0], {type: "akurr/data", entry_id: "akurr-demo", service: "sonarr", kind: "releases",
      replace_queue_id: 503, series_id: 4, season_number: 1});
    assert.match(html(), /S01\.COMPLETE/);
    assert.match(html(), /multiple episodes/);
    await click("queue-episode");
    assert.equal(messages[1].media_id, 101);
    assert.equal(messages[1].season_number, undefined);
    assert.match(html(), /S01E02\.1080p/);
    assert.match(html(), /Download separately/);
    assert.doesNotMatch(html(), /data-action="review-release-replace"/);
    click("review-release-replace", {index: 0});
    assert.equal(card._dialog.replacement, undefined);
    await click("queue-season");
    click("review-release-replace", {index: 0});
    assert.match(html(), /both episodes/);
    assert.equal(messages.length, 3);
    await click("confirm-release-replace");
    assert.equal(messages[3].replace_queue_id, 503);
    assert.deepEqual(card._serviceData("sonarr").queue.rows.map(r => r.percent), [42, 0, 0]);
    card._hass.setRole("requester");
    assert.equal(card._dialog, null);
    assert.doesNotMatch(html(), /data-action="find-queue-releases"/);
    await click("find-queue-releases", {queueId: 503});
    assert.equal(messages.length, 4);
  } finally { card.disconnectedCallback(); }
});

test("Sonarr Library reviews a downloaded episode at cutoff and keeps the file until import", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const messages = [], callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.action === "grab") messages.push(message);
    return callWS(message);
  };
  const html = () => card.shadowRoot.innerHTML;
  try {
    card._nav("sonarr");
    await card._loadLibrary("sonarr");
    const [show] = card._libraries.sonarr;
    await card._openLibrary(show, "sonarr");
    await click("find-library-releases");
    await click("episode-releases", {episodeId: "100"});
    assert.match(html(), /Existing file meets cutoff: SDTV/);
    assert.match(html(), /aria-label="Sonarr warning"/);
    assert.match(html(), /Grab &amp; replace/);
    assert.doesNotMatch(html(), /data-action="grab-release"/);
    await click("grab-release", {index: 0});
    click("review-release-replace", {index: 0});
    assert.match(html(), /Replace S01E01\?/);
    assert.match(html(), /SDTV · 1 file/);
    assert.match(html(), /New release[^]*WEB-1080p/);
    assert.doesNotMatch(html(), /remove the old download|Replace queued download/);
    click("cancel-release-replace");
    assert.equal(messages.length, 0);
    click("review-release-replace", {index: 0});
    card._service("sonarr").connected = false;
    await click("confirm-release-replace");
    assert.equal(messages.length, 0);
    card._service("sonarr").connected = true;
    const pending = click("confirm-release-replace");
    await click("confirm-release-replace");
    await pending;
    assert.deepEqual(messages, [{type: "akurr/action", entry_id: "akurr-demo", action: "grab", service: "sonarr",
      token: "demo-sonarr-episode-S01E01-library-1", replace_library: true}]);
    assert.match(html(), /Replacement requested in Sonarr/);
    assert.doesNotMatch(html(), /data-action="review-release-replace"/);
    assert.equal(card._dialog.episode.has_file, true);
    click("back-sonarr-picker");
    await click("episode-releases", {episodeId: "104"});
    assert.match(html(), /data-action="grab-release"/);
    assert.doesNotMatch(html(), /Grab &amp; replace/);
    click("review-release-replace", {index: 0});
    assert.equal(card._dialog.replacement, undefined);
    await click("grab-release", {index: 0});
    assert.equal(messages[1].token, "demo-sonarr-episode-S01E05");
    assert.equal(messages[1].replace_library, undefined);
  } finally { card.disconnectedCallback(); }
});

test("Sonarr Library reviews a season pack and a held download before sending a separate manual import", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const html = () => card.shadowRoot.innerHTML;
  const messages = [], callWS = card._hass.callWS;
  card._hass.callWS = message => {
    if (message.action || message.kind === "sonarr_queue_imports") messages.push(message);
    return callWS(message);
  };
  try {
    card._nav("sonarr");
    await card._loadLibrary("sonarr");
    await card._openSonarrPicker(card._libraries.sonarr[0]);
    await card._findLibraryReleases({seasonNumber: 2});
    click("review-release-replace", {index: 1});
    assert.match(html(), /Replace Season 2\?/);
    assert.match(html(), /Replace 3 episodes and add 2 missing episodes/);
    assert.match(html(), /Bluray-2160p · 3 files/);
    assert.doesNotMatch(html(), /Replace S02E01/);
    await click("confirm-release-replace");
    assert.equal(messages[0].token, "demo-sonarr-season-pack-S02-library-1");
    assert.equal(messages[0].replace_library, true);
    assert.equal(messages[0].replace_queue_id, undefined);
    click("close-dialog");
    const waiting = card._serviceData("sonarr").queue.rows.find(row => row.can_import);
    assert.match(html(), /Import replacement/);
    await click("open-queue-import", {queueId: waiting.id});
    assert.deepEqual(messages[1], {type: "akurr/data", entry_id: "akurr-demo", kind: "sonarr_queue_imports",
      media_id: 1, queue_id: waiting.id});
    assert.match(html(), /S02E05\.WEB-DL\.mkv/);
    assert.match(html(), /possible downgrade/);
    click("review-import-replacement", {index: 0});
    assert.match(html(), /Replace S02E01, S02E02, S02E03 \(Bluray-2160p\)\?/);
    assert.match(html(), /This can lower the quality/);
    click("cancel-import-replacement");
    assert.equal(messages.length, 2);
    click("review-import-replacement", {index: 0});
    await click("confirm-import-replacement");
    assert.deepEqual(messages[2], {type: "akurr/action", entry_id: "akurr-demo", action: "import_replacement",
      service: "sonarr", token: `demo-sonarr-import-${waiting.id}`});
    assert.match(html(), /Import sent to Sonarr/);
    assert.equal(card._serviceData("sonarr").queue.total, 3);
  } finally { card.disconnectedCallback(); }
});

test("Sonarr Library shows a stale file warning and drops the review on losing administrator access", async () => {
  const card = await connectedCard();
  const callWS = card._hass.callWS;
  let grabs = 0;
  card._hass.callWS = message => {
    if (message.action === "grab") {
      grabs++;
      throw new Error("The episodes or files in Sonarr changed. Search again to review them.");
    }
    return callWS(message);
  };
  try {
    card._nav("sonarr");
    await card._openSonarrPicker({id: 1, title: "Series"});
    await card._findLibraryReleases({seasonNumber: 1});
    card._reviewReleaseReplacement(1);
    await card._replaceRelease();
    assert.match(card.shadowRoot.innerHTML, /files in Sonarr changed/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Replacement requested/);
    card._hass.setRole("requester");
    assert.equal(card._dialog, null);
    await card._openSonarrPicker({id: 1, title: "Series"});
    await card._findLibraryReleases({seasonNumber: 1});
    assert.doesNotMatch(card.shadowRoot.innerHTML, /Grab &amp; replace|data-action="grab-release"/);
    card._reviewReleaseReplacement(1);
    await card._replaceRelease();
    assert.equal(grabs, 1);
  } finally { card.disconnectedCallback(); }
});

test("Sonarr queue controls and pack confirmation fit phone and desktop layouts", async t => {
  const {existsSync} = await import("node:fs");
  const chrome = ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(path => existsSync(path));
  if (!chrome) return t.skip("Requires Chrome or Chromium on Linux");
  const {styles} = await import("../custom_components/akurr/frontend/styles.js");
  const card = await connectedCard();
  try {
    card._nav("sonarr");
    const row = {...card._serviceData("sonarr").queue.rows[1], title: "Series".repeat(18), poster: null};
    const queue = card._managerActivity("sonarr", {queue: {total: 1, rows: [row]}});
    await card._findLibraryReleases({queued: row});
    card._dialog.rows[0].replace_options[0].title = "Long.Release.".repeat(15);
    card._reviewReleaseReplacement(0);
    const confirm = card._releasesDialog(card._dialog);
    await card._openSonarrPicker({id: 1, title: "Series"});
    await card._findLibraryReleases({seasonNumber: 1});
    card._dialog.rows[1].title = "Long.Release.".repeat(15);
    card._dialog.rows[1].replace_library.qualities = ["Quality".repeat(12), "SDTV"];
    card._reviewReleaseReplacement(1);
    const library = card._releasesDialog(card._dialog);
    const warning = renderReleases({service: "sonarr", row, seasonNumber: 2, grabReview: "selected",
      rows: [{title: "Show.S02", token: "selected", rejections: ["Unknown Series", "LongReason".repeat(12)]}]},
      true, new Set(), new Set());
    const page = `<!doctype html><div id="host"></div><script>
      const host = document.getElementById("host");
      const root = host.attachShadow({mode: "open"});
      root.innerHTML = ${JSON.stringify(`<style>${styles}</style><main class="main">${queue}</main><div class="dialog-body">${confirm}</div><div class="dialog-body">${library}</div><div class="dialog-body">${warning}</div>`)};
      const results = [280, 320, 360, 390, 540, 760, 1100].map(width => {
        host.style.width = width + "px";
        root.querySelectorAll(".activity-release").forEach(details => details.open = true);
        const controls = [...root.querySelectorAll(".queue-row-head button,.queue-search button,.release-grab-actions button,.file-confirm button,select")];
        const layout = [...root.querySelectorAll(".queue-row-head,.dialog-body,.file-confirm,.release-search-row,.replacement-qualities,.release-warning")];
        return root.querySelector(".grab-review")?.textContent.includes("Download anyway") &&
          controls.length >= 12 && controls.every(el => el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth + 1) &&
          layout.every(el => el.scrollWidth <= el.clientWidth + 1) &&
          root.querySelector(".replacement-qualities")?.textContent.includes("SDTV") &&
          root.querySelector(".file-confirm").textContent.includes("both episodes");
      });
      document.body.textContent = JSON.stringify(results);
    </script>`;
    const output = renderInChrome(chrome, page);
    assert.deepEqual(JSON.parse(output.match(/<body>(\[.*?\])<\/body>/)?.[1] ?? "null"), Array(7).fill(true));
  } finally { card.disconnectedCallback(); }
});

test("Sonarr opens either a season-pack search or a single-episode search from the selected season", async () => {
  const card = await connectedCard();
  const click = (action, data = {}) => card._click({target: {closest: () => ({dataset: {action, ...data}})}});
  const change = (field, value) => card._change({target: {dataset: {change: field}, value}});
  try {
    await card._loadLibrary("sonarr");
    const [show] = card._libraries.sonarr;
    const searches = [];
    const callWS = card._hass.callWS;
    card._hass.callWS = message => {
      if (message.kind === "releases") searches.push(message);
      return callWS(message);
    };

    await card._openLibrary(show, "sonarr");
    assert.match(card.shadowRoot.innerHTML, /Find releases/);
    await click("find-library-releases");
    assert.match(card.shadowRoot.innerHTML, /Choose a season or episode/);
    assert.match(card.shadowRoot.innerHTML, /data-episode-id="100"/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-episode-id="200"/);
    change("sonarr-season", "2");
    assert.match(card.shadowRoot.innerHTML, /Search full season/);
    assert.match(card.shadowRoot.innerHTML, /data-episode-id="201"/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /data-episode-id="100"/);

    await click("season-releases");
    assert.deepEqual(searches[0], {
      type: "akurr/data", entry_id: "akurr-demo", kind: "releases", service: "sonarr",
      series_id: show.id, season_number: 2,
    });
    assert.match(card.shadowRoot.innerHTML, /Season 2 · 2 of 3 releases/);
    assert.match(card.shadowRoot.innerHTML, /Unknown Series/);
    assert.match(card.shadowRoot.innerHTML, /data-action="grab-release" data-index="2"/);
    assert.match(card.shadowRoot.innerHTML, /S02\.COMPLETE/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /S02E01\.1080p/);
    change("release-type", "all");
    assert.match(card.shadowRoot.innerHTML, /S02E01\.1080p/);
    assert.match(card.shadowRoot.innerHTML, /Sort releases/);
    assert.match(card.shadowRoot.innerHTML, /Indexers/);

    click("back-sonarr-picker");
    assert.equal(card._dialog.seasonNumber, 2);
    await click("episode-releases", {episodeId: "201"});
    assert.deepEqual(searches[1], {
      type: "akurr/data", entry_id: "akurr-demo", kind: "releases", service: "sonarr",
      series_id: show.id, media_id: 201,
    });
    assert.match(card.shadowRoot.innerHTML, /S02E02\.1080p/);
    assert.doesNotMatch(card.shadowRoot.innerHTML, /S02\.COMPLETE/);

    click("back-sonarr-picker");
    change("sonarr-season", "0");
    assert.match(card.shadowRoot.innerHTML, /Search specials/);
    await click("season-releases");
    assert.equal(searches[2].season_number, 0);
    assert.match(card.shadowRoot.innerHTML, /Specials · 1 release ·/);
  } finally {
    card.disconnectedCallback();
  }
});
