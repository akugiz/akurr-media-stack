import {resetConnectionState, searchMedia, requestRefreshInterval, lastUpdateText} from "./card-state.js?v=0.2.0-beta.1";
import {newHomeLibrary, loadHomeLibrary} from "./home-library.js?v=0.2.0-beta.1";
import {cinemaAction, cinemaHeading, cinemaSidebar, connectCinemaGestures, featureImage, renderFeatured, renderLatest} from "./cinema.js?v=0.2.0-beta.1";
import {isCinemaLayout, overviewEnabled, overviewSections} from "./overview-options.js?v=0.2.0-beta.1";
import {renderOverview, scrollOverviewShelf} from "./overview-view.js?v=0.2.0-beta.1";
import {styles} from "./styles.js?v=0.2.0-beta.1";
import {applyCardAppearance, isCardColor} from "./appearance.js?v=0.2.0-beta.1";
import {PAGES,esc,bytes,age,mediaStatus,percent,feedMediaInfo,copyText,icon,poster,empty,tvSkipSetting} from "./helpers.js?v=0.2.0-beta.1";
import {releaseFeed, releaseSettings, releaseQuery, feedKey} from "./release-options.js?v=0.2.0-beta.1";
import {feedManager, matchFeedTitle, renderFeed, renderFeedSearch} from "./feed-view.js?v=0.2.0-beta.1";
import {renderTransfer, transferTitle} from "./downloads.js?v=0.2.0-beta.1";
import {updateLiveView} from "./live-view.js?v=0.2.0-beta.1";
import {DISCOVER_TYPES, exploreMediaTypes, explorePagination, renderDiscoverDetails, renderDiscoverTypeTabs, renderExplore, renderSeerrBrowse, renderSeerrRequest, seerrRequestState} from "./discover-view.js?v=0.2.0-beta.1";
import {canSaveTitle, groupEpisodeFiles, hasReleaseWarning, renderTitleEditor, releaseIndexers, renderLibraryDialog, renderPlayOnTv, renderReleases, renderReplacementImports, renderSonarrPicker, sonarrSeasonNumbers} from "./library-dialogs.js?v=0.2.0-beta.1";
import {filterLibraryRows, managerShortcuts, renderLibraryFilters, renderManagerCategories} from "./library-filters.js?v=0.2.0-beta.1";
import {playbackPosterIds, playbackTime, renderNowPlaying, renderPlayback, renderTvPlayback} from "./playback-view.js?v=0.2.0-beta.1";
import {PLAYBACK_PERIODS} from "./playback-stats.js?v=0.2.0-beta.1";
import {jellyfinShortcuts, newJellyfinLibrary, renderContinueWatching, renderJellyfinLibrary, renderJellyfinMovie, renderJellyfinShow} from "./jellyfin-library.js?v=0.2.0-beta.1";
import "./editor.js?v=0.2.0-beta.1";

const TITLES={qbittorrent:"Downloads",radarr:"Movies",sonarr:"TV shows",seerr:"Find your next watch.",jellyfin:"Jellyfin library",prowlarr:"Fresh releases",jellystat:"Playback"};
const SUBTITLES={qbittorrent:"Every transfer, from first byte to finished.",radarr:"Your Radarr library, queue and recent activity.",sonarr:"Your Sonarr series, episodes and recent activity.",seerr:"Search, explore and request through Seerr.",jellyfin:"Browse movies and TV shows to play on your TV.",prowlarr:"Browse the latest movies and shows from your selected indexers.",jellystat:"Live streams, watch history and statistics."};
const PLAYBACK_REFRESH_MS = 1000;
const PLAYBACK_RETRY_MS = 5000;
const TV_PLAYBACK_REFRESH_MS = 2000;
const TV_PLAYBACK_START_MS = 20000;
const TV_STOP_TIMEOUT_MS = 10000;
const TV_CONFIRM_MS = 30000;
const TV_TURN_OFF = 256;
const TV_TRACK_TIMEOUT_MS = 15000;
const TV_EPISODE_REFRESH_MS = 60000;
const TV_POSTER_REFRESH_MS = 55 * 60000;
const RESUME_REFRESH_MS = 60000;
const LIBRARY_REFRESH_MS = 120000;
const TV_VOLUME_SET = 4;
const TV_VOLUME_MUTE = 8;
const TV_VOLUME_STEP = 1024;

function clearInputButton(label = "Clear search") {
  return `<button type="button" class="clear-input" data-action="clear-input" aria-label="${esc(label)}" title="${esc(label)}">${icon("close")}</button>`;
}

function canSearchQueue(service, row) {
  if (!Number.isInteger(row?.id) || row.id < 1 || !Number.isInteger(row.media_id) || row.media_id < 1) return false;
  return service === "radarr" || (service === "sonarr" && Number.isInteger(row.episode_id) && row.episode_id > 0 &&
    Number.isInteger(row.season_number) && row.season_number >= 0);
}

function activityRelease(row, service) {
  const title = [row.title, row.episode].filter(Boolean).join(" ");
  const languages = Array.isArray(row.languages) ? row.languages.filter(Boolean).join(", ") : "";
  const manager = service === "sonarr" ? "Sonarr" : "Radarr";
  const key = [service, row.id ?? row.media_id, row.episode].join(":");
  return `<details class="activity-release" data-live-key="release:${esc(key)}" data-preserve-open>
    <summary aria-label="Release details for ${esc(title)}">Release details ${icon("chevronDown")}</summary>
    <dl>
      <div><dt>Indexer</dt><dd>${esc(row.indexer || "Not reported")}</dd></div>
      <div><dt>Languages</dt><dd>${esc(languages || "Not reported")}</dd></div>
    </dl>
    ${languages ? `<small>Reported by ${manager}. Audio tracks may differ.</small>` : ""}
  </details>`;
}

function queueSeeders(row) {
  const count = row.connected_seeders;
  if (!Number.isInteger(count) || count < 0) return "";
  return `<span class="queue-seeders ${count ? "" : "no-seeders"}">${count} connected seeder${count === 1 ? "" : "s"}</span>`;
}

export class AkurrCard extends HTMLElement {
  static getConfigElement(){return document.createElement("akurr-editor");}
  static getStubConfig(){return {title:"Akurr",card_layout:"cinema",default_page:"overview",show_popular:true,show_service_status:true};}
  constructor(){
    super();this.attachShadow({mode:"open"});
    this._page="overview";this._data=null;this._libraries={};this._loadingLibraries=new Map();this._libraryErrors={};
    this._managerTabs={radarr:"activity",sonarr:"activity"};this._torrentFilter="all";this._torrentQuery="";this._libraryQuery="";
    this._torrentSelection = null;
    this._libraryFilters = {radarr: {}, sonarr: {}};
    this._selectedManagerCategories = {};
    this._libraryRootFolders = {};
    this._libraryRefreshAt = {};
    this._homeLibrary = newHomeLibrary();
    this._featuredIndex = 0;
    this._jellyfinView = "movie";
    this._jellyfinLibraries = {movie: newJellyfinLibrary(), tv: newJellyfinLibrary("tv")};
    this._jellyfinResume = {};
    this._expandedLibraryFilters = new Set();
    this._query="";this._searchType="all";this._searchData=null;this._searching=false;this._searchSeq=0;
    this._explore = null;
    this._requests = null;
    this._feedCategory="movies";
    this._feedFilters={indexer:"",language:"",groups:[]};
    this._animationManager="radarr";
    this._directFeed = false;
    this._pending=new Set();this._sent=new Set();this._generation=0;this._dialogSeq=0;
    this._playbackPosters = new Map();
    this._posterRetryAt = new Map();
    this._loadingPlaybackPosters = new Set();
    this._playbackRefresh = null;
    this._playbackStats = null;
    this._livePlayback = null;
    this._tvPlaybackRefresh = null;
    this._dialog = null;
    this._onPlaybackVisibility = () => this._render({live: true});
    connectCinemaGestures(this);
    this.shadowRoot.addEventListener("click",e=>this._click(e));
    this.shadowRoot.addEventListener("input",e=>this._input(e));
    this.shadowRoot.addEventListener("change",e=>this._change(e));
    this.shadowRoot.addEventListener("keydown", event => {
      if(event.key==="Escape")this.shadowRoot.querySelector(".cine-more[open]")?.removeAttribute("open");
      if (event.key === "Escape" && this._currentTvPlayback()?.powerPrompt) {
        event.preventDefault();
        event.stopPropagation();
        this._showTvPowerPrompt(false);
      }
    });
    this.shadowRoot.addEventListener("pointerdown", event => this._previewTvRange(event.target));
    for (const type of ["pointerup", "pointercancel", "focusout"]) {
      this.shadowRoot.addEventListener(type, event => this._clearTvRange(event.target));
    }
    this.shadowRoot.addEventListener("submit", event => {
      event.preventDefault();
      if (event.target.hasAttribute("data-feed-search")) return this._searchFeed();
      this._runSearch();
    });
    this.shadowRoot.addEventListener("error",e=>{if(e.target instanceof HTMLImageElement)e.target.style.display="none";},true);
    this.shadowRoot.addEventListener("cancel",e=>{e.preventDefault();this._closeDialog();},true);
  }
  setConfig(config){
    if(config.accent&&!isCardColor(config.accent))throw new Error("Use a six-digit hex accent colour, for example #b2edc6.");
    if(config.default_page&&!PAGES.some(p=>p.id===config.default_page))throw new Error("Choose a valid default page.");
    const old=this._config;
    if (this._tvPlaybackRefresh) this._tvPlaybackRefresh.powerPrompt = null;
    this._config={title:"Akurr",default_page:"overview",show_popular:true,show_service_status:true,...config};
    if (old?.entry_id!==config.entry_id || JSON.stringify(old?.releases)!==JSON.stringify(config.releases)) {
      this._feedState=null;
      this._feedFilters={indexer:"",language:"",groups:[]};
    }
    const previousExplore = explorePagination(old);
    const nextExplore = explorePagination(this._config);
    const paginationChanged = previousExplore.pageSize !== nextExplore.pageSize || previousExplore.maxPages !== nextExplore.maxPages;
    if (this._explore && paginationChanged) this._explore.page = 1;
    if (old?.jellyfin_resume_profile !== config.jellyfin_resume_profile) {
      this._jellyfinResume = {};
      if (this._requests?.personal) this._requests = null;
    }
    this._overviewSections = overviewSections(this._config);
    if (isCinemaLayout(old) !== isCinemaLayout(this._config) ||
        old?.jellyfin_resume_profile !== config.jellyfin_resume_profile ||
        old?.overview_sections?.recently_added !== config.overview_sections?.recently_added ||
        JSON.stringify(old?.tab_visibility?.jellyfin) !== JSON.stringify(config.tab_visibility?.jellyfin)) {
      this._homeLibrary = newHomeLibrary();
      this._featuredIndex = 0;
    }
    if (!old || old.default_page !== this._config.default_page ||
        (this._config.default_page === "overview" && overviewEnabled(old) !== overviewEnabled(this._config))) {
      this._page = this._config.default_page;
    }
    applyCardAppearance(this, this._config);
    if(old?.entry_id!==this._config.entry_id&&this._hass&&this.isConnected)this._connect();
    else {
      this._render();
      if (paginationChanged && this._explore) this._loadExplore();
      if (this.isConnected) this._loadFeed();
    }
  }
  set hass(value){
    const changed=this._hass?.connection!==value.connection;
    const previousUser = this._hass?.user;
    const volumeEntity = this._tvVolumeEntity();
    const volumeChanged = this._hass?.states?.[volumeEntity] !== value.states?.[volumeEntity];
    const tvEntity = this._tvPowerEntity();
    const tvChanged = this._hass?.states?.[tvEntity] !== value.states?.[tvEntity];
    const userChanged = previousUser?.id !== value.user?.id || previousUser?.is_admin !== value.user?.is_admin;
    this._hass=value;
    if (userChanged) {
      this._jellyfinResume = {};
      this._requests = null;
    }
    if (!previousUser && value.user && this._config) this._page = this._config.default_page;
    if(this.isConnected&&this._config&&(changed||userChanged||(!this._unsubscribe&&!this._connecting&&!this._error)))this._connect();
    else if (userChanged) this._render({live: true});
    else if ((volumeChanged || tvChanged) && this._currentTvPlayback()?.session) this._updateTvPlaybackPanels();
  }
  connectedCallback(){
    this.ownerDocument?.addEventListener("visibilitychange", this._onPlaybackVisibility);
    if(this._hass&&this._config)this._connect();
  }
  disconnectedCallback(){
    this._feedState=null;
    this._generation++;this._subscription=null;this._unsubscribe?.();this._unsubscribe=null;this._connecting=false;
    clearTimeout(this._searchTimer);clearTimeout(this._toastTimer);
    for (const state of Object.values(this._jellyfinLibraries)) clearTimeout(state.searchTimer);
    this.ownerDocument?.removeEventListener?.("visibilitychange", this._onPlaybackVisibility);
    this._playbackStats = null;
    this._requests = null;
    clearTimeout(this._requestTimer);
    this._stopPlaybackRefresh();
    this._stopTvPlaybackRefresh();
  }
  getCardSize(){return 12;}
  getGridOptions(){return {columns:"full",rows:"auto",min_columns:6,min_rows:6};}
  _resetJellyfin() {
    this._homeLibrary = newHomeLibrary();
    this._featuredIndex = 0;
    this._playbackStats = null;
    this._stopTvPlaybackRefresh();
    this._stopPlaybackRefresh();
    this._playbackPosters = new Map();
    this._posterRetryAt.clear();
    this._loadingPlaybackPosters = new Set();
    for (const state of Object.values(this._jellyfinLibraries)) clearTimeout(state.searchTimer);
    this._jellyfinLibraries = {movie: newJellyfinLibrary(), tv: newJellyfinLibrary("tv")};
    this._jellyfinResume = {};
    if (this._dialog?.service === "jellyfin" || this._dialog?.tvLaunch || this._dialog?.tvMovies) {
      ++this._dialogSeq;
      this._dialog = null;
    }
  }
  async _connect(){
    if(!this._hass?.connection||!this._config)return;
    const subscription = this._subscription = {};
    this._unsubscribe?.();this._unsubscribe=null;this._connecting=true;this._error=null;
    resetConnectionState(this);
    this._entries=null;this._render();
    try{
      const entries=await this._hass.callWS({type:"akurr/entries"});
      if(subscription!==this._subscription)return;
      this._entries=entries;
      if(!entries.length)throw new Error("Add Akurr under Settings → Devices & services first.");
      const entryId = this._config.entry_id || this._chosenEntry || (entries.length === 1 ? entries[0].entry_id : null);
      if (this._entryId !== entryId) this._selectedManagerCategories = {};
      this._entryId = entryId;
      if(!this._entryId){this._connecting=false;this._render();return;}
      const unsub=await this._hass.connection.subscribeMessage(data=>{
        if(subscription!==this._subscription)return;
        if (data.reloading) {
          resetConnectionState(this);
          this._connecting = false;
          this._error = "Akurr is reloading or unavailable. Waiting for the connection to return.";
          this._render();
          return;
        }
        const renderOptions = {live: Boolean(this._data)};
        const couldRequest = this._canRequest();
        const oldTV = this._data?.assigned_tv || {};
        const hadLibrary = Boolean(this._service("jellyfin"));
        const wasAdmin = this._manage();
        this._data = data;
        // The configured services are now known, including any per-account restrictions.
        if (!renderOptions.live && !this._canSeeTab(this._config.default_page)) this._page = this._config.default_page;
        const newTV = data.assigned_tv || {};
        if (renderOptions.live && (hadLibrary !== Boolean(this._service("jellyfin")) ||
            wasAdmin !== this._manage() || oldTV.jellyfin_device_id !== newTV.jellyfin_device_id ||
            oldTV.jellyfin_resume_profile !== newTV.jellyfin_resume_profile || oldTV.tv_volume_entity !== newTV.tv_volume_entity ||
            oldTV.tv_power_entity !== newTV.tv_power_entity)) {
          this._requests = null;
          this._resetJellyfin();
        }
        this._error = null;
        if (couldRequest && !this._canRequest() && this._dialog?.kind === "media") {
          ++this._dialogSeq;
          if (!this._dialog.sending) this._dialog.options = null;
        }
        if (this._torrentSelection?.size && this._service("qbittorrent")?.connected) {
          const current = new Set((this._serviceData("qbittorrent").torrents || []).map(torrent => torrent.hash));
          for (const hash of this._torrentSelection) if (!current.has(hash)) this._torrentSelection.delete(hash);
        }
        this._syncExploreShelfStatus();
        this._render(renderOptions);
        this._loadFeed();
        if (!couldRequest && this._canRequest() && this._dialog?.kind === "media") {
          this._loadOptions4k(this._dialog.is4k);
        }
        if (Object.hasOwn(this._managerTabs, this._page)) {
          this._loadLibrary(this._page, false, renderOptions);
        }
      },{type:"akurr/subscribe",entry_id:this._entryId});
      if(subscription!==this._subscription)unsub();else {this._unsubscribe=unsub;this._connecting=false;this._render();}
    }catch(error){if(subscription===this._subscription){this._connecting=false;this._error=error.message||"Could not connect to Akurr.";this._render();}}
  }
  _ws(group,args={}){return this._hass.callWS({type:`akurr/${group}`,entry_id:this._entryId,...args});}
  _service(name){return this._data?.services?.[name];}
  _serviceData(name){return this._service(name)?.data||{};}
  _manage(){return this._data?.permissions?.manage;}
  _canRequest(){return this._data?.permissions?.request;}
  _canSeeTab(tab) {
    if (tab === "overview" && !overviewEnabled(this._config || {})) return false;
    if (tab !== "overview" && this._data && !this._service(tab)) return false;
    const rule = this._config?.tab_visibility?.[tab];
    const user = this._hass?.user;
    switch (rule?.mode ?? "everyone") {
      case "everyone": return true;
      case "admins": return user?.is_admin === true;
      case "users": return Boolean(user?.id) && Array.isArray(rule.users) && rule.users.includes(user.id);
      default: return false;
    }
  }
  _nav(page){
    if (!this._canSeeTab(page)) return;
    if (this._tvPlaybackRefresh) this._tvPlaybackRefresh.powerPrompt = null;
    this._page=page;this._libraryQuery="";this._render();
    this._loadFeed();
    if (Object.hasOwn(this._managerTabs, page)) this._loadLibrary(page);
  }
  _render({live = false} = {}){
    if(!this._config)return;
    const active=this.shadowRoot.activeElement;
    const focus=active?.dataset?.focus;
    const editingSearch = active instanceof HTMLInputElement && Boolean(active.dataset.input);
    const selection=active instanceof HTMLInputElement?[active.selectionStart,active.selectionEnd]:null;
    const scrolls=[...this.shadowRoot.querySelectorAll("[data-scroll]")].map(el=>[el.dataset.scroll,el.scrollLeft,el.scrollTop]);
    const previousDialog = this.shadowRoot.querySelector("dialog");
    const switchingLibrary = Boolean(previousDialog?.classList?.contains("library-dialog")) !== (this._dialog?.kind === "library");
    const switchingFeed = Boolean(previousDialog?.classList?.contains("feed-search-dialog")) !== (this._dialog?.kind === "feed-search");
    const dialogScroll = switchingLibrary || switchingFeed ? 0 : previousDialog?.scrollTop || 0;
    const pages = PAGES.filter(item => this._canSeeTab(item.id));
    const page = pages.find(item => item.id === this._page)
      || pages.find(item => item.id === this._config.default_page)
      || pages.find(item => item.id === "overview" || this._service(item.id))
      || pages[0];
    if (page?.id !== this._page) {
      this._page = page?.id;
      this._libraryQuery = "";
    }
    if (this._page !== "qbittorrent" || !this._manage()) this._torrentSelection = null;
    if (!this._canSeeStats()) this._playbackStats = null;
    if (!this._manage() || !this._canRequestFeed()) this._directFeed = false;
    const discover = pages.some(item => item.id === "seerr");
    const canSearch = discover || (this._page !== "jellyfin" && pages.some(item => item.id === "jellyfin"));
    if ((!canSearch || (!discover && (this._searchData || this._searching))) &&
        (this._query || this._searching || this._searchData || this._searchError)) this._resetSearch();
    if (!discover) this._explore = null;
    if (this._page !== "seerr" || !this._canRequest() || !this._service("seerr")) this._requests = null;
    if (this._dialog && (!this._canSeeTab(this._dialog.kind === "media" ? "seerr" : this._dialog.service) ||
        ((this._dialog.kind === "feed-search" || this._dialog.feedSearch) && !this._canRequestFeed()) ||
        (this._dialog.kind === "media" && this._dialog.row.request_id && !this._requests) ||
        ((this._dialog.queueId || this._dialog.replacement || this._dialog.grabReview) && !this._manage()) ||
        (["torrent-delete", "replacement-import", "library-edit"].includes(this._dialog.kind) && !this._manage()) ||
        (this._dialog.resumeProfile && (!this._canContinueWatching() || this._dialog.resumeProfile !== this._tvSettings().jellyfin_resume_profile)))) {
      this._dialogSeq++;
      this._dialog = null;
    }
    const services = pages.filter(item => this._service(item.id));
    const total = services.length;
    const connected = services.filter(item => this._service(item.id).connected).length;
    const side = page && isCinemaLayout(this._config) ? cinemaSidebar(this,pages,page,connected,total) : page ? `<aside class="sidebar">
        <div class="brand"><div class="brand-mark" aria-hidden="true">A</div><div><div class="brand-name">Akurr</div><div class="eyebrow">MEDIA STACK</div></div></div>
        <div class="nav-wrap"><div class="eyebrow nav-label">YOUR WORKSPACE</div><nav class="navigation" aria-label="Media services">${pages.map(p=>`<button class="nav-item ${page.id===p.id?"active":""}" data-action="nav" data-page="${p.id}" ${page.id===p.id?'aria-current="page"':""} title="${esc(p.label)}">${icon(p.icon)}<span class="full-label">${esc(p.label)}</span><span class="short-label">${esc(p.short)}</span>${p.id!=="overview"?`<span class="dot ${this._service(p.id)?this._service(p.id).connected?"online":"offline":""}"></span>`:""}</button>`).join("")}</nav></div>
        <div class="side-bottom"><div class="side-status">${icon("server")}<strong>${total?`${connected} of ${total} services online`:"Your media workspace"}</strong><small>${this._data?"One place for your whole stack.":"Connect once. Watch together."}</small></div><div class="version"><span>AKURR</span><span>v0.2.0-beta.1</span></div></div>
      </aside>` : "";
    const layout = page ? `<div class="shell">${side}<main class="main" data-page-view="${esc(page.id)}">
      ${this._pageHeader(page, canSearch, connected, total)}
      ${this._data?this._renderPage(pages):this._setup()}
      ${total&&this._config.show_service_status?`<div class="service-strip">${services.map(p=>`<span title="${esc(this._service(p.id).error||"Connected")}"><i class="dot ${this._service(p.id).connected?"online":"offline"}"></i>${esc(p.label)}${this._service(p.id).connected?"":" · offline"}</span>`).join("")}</div>`:""}
      </main></div>` : `<div class="setup">${empty("No Akurr tabs are visible for this account", "", "grid")}</div>`;
    const markup=`<style>${styles}</style><ha-card class="${this._config.compact?"compact":""}${isCinemaLayout(this._config)?" cinema":""}">${layout}</ha-card>${page&&this._dialog?this._renderDialog():""}${page&&this._toast?`<div role="status" class="toast ${this._toast.error?"error":""}">${esc(this._toast.text)}</div>`:""}`;
    // Removing a focused input can close the on-screen keyboard.
    // Keep an expanded release in place through manual refreshes and library reloads, too.
    const readingRelease = this._managerTabs[this._page] === "activity" && this.shadowRoot.querySelector(".activity-release[open]");
    if ((live || editingSearch || readingRelease) && this.shadowRoot.firstChild) updateLiveView(this.shadowRoot, markup);
    else this.shadowRoot.innerHTML = markup;
    const scrollers = new Map([...this.shadowRoot.querySelectorAll("[data-scroll]")].map(el => [el.dataset.scroll, el]));
    for (const [name, left, top] of scrolls) {
      const el = scrollers.get(name);
      if (el && el.scrollLeft !== left) el.scrollLeft = left;
      if (el && el.scrollTop !== top) el.scrollTop = top;
    }
    const dialog = this.shadowRoot.querySelector("dialog");
    if (dialog && !dialog.open) dialog.showModal();
    if (dialog && dialog.scrollTop !== dialogScroll) dialog.scrollTop = dialogScroll;
    if (focus && this.shadowRoot.activeElement !== active) {
      const el = [...this.shadowRoot.querySelectorAll("[data-focus]")].find(x => x.dataset.focus === focus);
      if (el) {
        el.focus({preventScroll: true});
        if (selection && el.setSelectionRange) {
          try { el.setSelectionRange(...selection); } catch { /* The input may not support selection. */ }
        }
      }
    }
    if (this._service("jellystat")?.data && !this._playbackStats &&
        (this._page === "jellystat" || this._showOverviewSection("now_playing", "jellystat"))) this._loadPlaybackPosters();
    if (this._data && !this._service("jellystat")) this._playbackPosters.clear();
    this._syncPlaybackRefresh();
    this._syncRequestRefresh();
    this._syncTvPlaybackRefresh();
    this._ensureJellyfinLibrary();
    this._loadJellyfinResume();
    if(this._homeLibraryEnabled()) loadHomeLibrary(this);
  }
  _featureImage(row) { return featureImage(row); }
  _homeLibraryEnabled() {
    return isCinemaLayout(this._config) && this._showOverviewSection("recently_added", "jellyfin");
  }
  _pageHeader(page, canSearch, connected, total) {
    const searchLabel = this._canSeeTab("seerr") ? "Search movies & TV" :
      (this._jellyfinView === "tv" ? "Search Jellyfin TV shows" : "Search Jellyfin movies");
    const search = canSearch?`<form class="global-search" role="search">${icon("search")}<input id="global-query" data-focus="global-query" data-input="query" maxlength="200" aria-label="${esc(searchLabel)}" placeholder="${esc(searchLabel)}…" value="${esc(this._query)}">${clearInputButton()}</form>`:"";
    const actions = `<div class="head-actions">${total?`<span class="status-pill ${connected<total?"warning":""}" title="${connected} of ${total} services online"><span class="dot ${connected===total?"online":"offline"}"></span>${connected} services online</span>`:""}
        ${this._requests ? `<button type="button" class="icon-button" data-action="requests-refresh"
          title="Refresh requests" aria-label="Refresh requests" ${this._requests.loading ? "disabled" : ""}>${icon("refresh", this._requests.loading ? "spin" : "")}</button>` :
          this._manage() ?`<button class="icon-button" data-action="refresh" title="Refresh all services" aria-label="Refresh all services" ${this._pending.has("refresh")?"disabled":""}>${icon("refresh",this._pending.has("refresh")?"spin":"")}</button>`:""}</div>`;
    if (page.id === "overview") {
      if(isCinemaLayout(this._config))return cinemaHeading(this,search);
      return `<header class="overview-header">
        <div class="overview-title">${icon("grid")}
          <div><span>${esc(this._config.title)}</span><h1>Overview</h1></div>
        </div>${search}${actions}
      </header>`;
    }
    return `<div class="topbar"><div class="breadcrumb">${icon("grid")}<span>${esc(this._config.title)}</span><span>/</span><strong>${esc(page.label)}</strong></div>${search}</div>
      <header class="page-head">
        <div><div class="eyebrow">${esc(page.sub)}</div><h1>${this._requests?.personal ? "My requests" : this._requests ? "All requests" : esc(TITLES[page.id])}</h1><p>${this._requests?.personal ? "Track your movies and TV seasons." : this._requests ? "Review Seerr requests and choose more seasons." : esc(SUBTITLES[page.id])}</p></div>
        ${actions}
      </header>`;
  }
  _playbackData() {
    return {...this._serviceData("jellystat"), ...this._livePlayback, ...this._playbackRefresh?.personal};
  }
  _tvLaunch(dialog) {
    const launch = dialog?.tvLaunch;
    return launch?.deviceId === this._tvSettings().jellyfin_device_id && launch?.entryId === this._entryId ? launch : null;
  }
  _tvPlaybackItem(dialog) {
    if (!dialog) return null;
    return this._tvLaunch(dialog)?.itemId ||
      (["jellyfin-movie", "jellyfin-resume"].includes(dialog.kind) ? dialog.row.id : null);
  }
  _currentTvPlayback() {
    const playback = this._tvPlaybackRefresh;
    return playback && this._canPlayOnTv() &&
      playback.deviceId === this._tvSettings().jellyfin_device_id && playback.entryId === this._entryId ? playback : null;
  }
  _tvSession(dialog, session = this._currentTvPlayback()?.session) {
    if (!session || !dialog) return session || null;
    const seriesId = dialog.kind === "jellyfin-show" ? dialog.row.id : dialog.row?.series_id;
    if (seriesId && session.series_id === seriesId && !this._tvLaunch(dialog)?.until) return session;
    return session.item_id === this._tvPlaybackItem(dialog) ? session : null;
  }
  _tvRemoteVisible(dialog) {
    return this._canPlayOnTv() && this.isConnected &&
      Boolean(this._tvSession(dialog) || this._tvLaunch(dialog)?.until);
  }
  _tvPlaybackMarkup(dialog) {
    if (!this._tvRemoteVisible(dialog)) return "";
    const playback = this._currentTvPlayback();
    const launch = this._tvLaunch(dialog);
    const preview = playback?.range;
    const volume = this._tvVolume();
    const power = this._tvPowerTarget();
    const confirmOff = Boolean(playback?.powerPrompt && this._validTvPowerPrompt(playback, power, dialog));
    return renderTvPlayback(this._tvSession(dialog), {
      power, confirmOff, turningOff: Boolean(playback?.powerOffUntil),
      showCover: !dialog,
      skipBack: tvSkipSetting(this._config, "jellyfin_skip_back_seconds"),
      skipForward: tvSkipSetting(this._config, "jellyfin_skip_forward_seconds"),
      waiting: launch?.until ? `Waiting for ${launch.name || "the TV"} to start playing…` : "",
      readError: playback?.readError,
      controlError: playback?.controlError,
      pending: playback?.pending || Boolean(playback?.episodeSwitch) || this._pending.has("play-on-tv"),
      episodeChoices: playback?.episodeNavigation?.choices,
      episodeError: playback?.episodeNavigation?.error,
      switchingEpisode: Boolean(playback?.episodeSwitch),
      audioSwitch: playback?.audioSwitch,
      subtitleSwitch: playback?.subtitleSwitch,
      stopping: Boolean(playback?.stopUntil),
      seekPosition: preview?.kind === "tv-seek" ? preview.value : playback?.seekPosition,
      volume: volume && {...volume,
        level: preview?.kind === "tv-volume" ? preview.value : playback?.volumeLevel ?? volume.level,
        pending: playback?.volumePending || confirmOff || playback?.powerOffUntil, error: playback?.volumeError,
      },
    });
  }
  _updateTvPlaybackPanels() {
    const library = this.shadowRoot.querySelector('[data-live-key="tv-library-playback"]');
    const details = this.shadowRoot.querySelector('[data-live-key="tv-playback"]');
    if (library) updateLiveView(library, this._tvPlaybackMarkup(null));
    if (details) updateLiveView(details, this._tvPlaybackMarkup(this._dialog));
    if (!library && !details) this._render({live: true});
  }
  _stopTvPlaybackRefresh() {
    clearTimeout(this._tvPlaybackRefresh?.timer);
    this._tvPlaybackRefresh = null;
  }
  _syncTvPlaybackRefresh() {
    const showingPlayback = this._page === "jellyfin" || this._tvPlaybackItem(this._dialog);
    if (!showingPlayback || !this.isConnected || !this._canPlayOnTv() || this.ownerDocument?.visibilityState === "hidden") {
      this._stopTvPlaybackRefresh();
      return;
    }
    if (this._currentTvPlayback()) return;
    this._stopTvPlaybackRefresh();
    const playback = {deviceId: this._tvSettings().jellyfin_device_id, entryId: this._entryId};
    this._tvPlaybackRefresh = playback;
    this._refreshTvPlayback(playback);
  }
  async _refreshTvPlayback(playback) {
    const previous = playback.session;
    const cachedPoster = previous?.poster && previous.poster_id && Date.now() < playback.posterRefreshAt ? previous : null;
    let session, readError;
    try {
      session = await this._ws("data", {kind: "tv_playback_status", device_id: playback.deviceId,
        ...(cachedPoster ? {cached_poster_id: cachedPoster.poster_id} : {}),
      });
      if (session?.poster) playback.posterRefreshAt = Date.now() + TV_POSTER_REFRESH_MS;
      else if (cachedPoster && session?.poster_id === cachedPoster.poster_id) session = {...session, poster: cachedPoster.poster};
    } catch (error) {
      session = previous;
      readError = error.message || "Could not read TV playback.";
    }
    if (this._currentTvPlayback() !== playback) return;
    const dialog = this._dialog;
    const wasVisible = Boolean(dialog && this._tvRemoteVisible(dialog));
    const launch = this._tvLaunch(dialog);
    if (dialog && session && !readError && this._tvSession(dialog, session)) {
      if (launch) launch.until = 0;
      dialog.tvMessage = null;
    } else if (launch?.until && Date.now() >= launch.until) {
      launch.until = 0;
      dialog.tvMessage = "Playback is taking longer than expected. Try Play on TV again.";
    }
    const stopped = (playback.stopUntil || playback.powerOffUntil) && !session && !readError;
    if (playback.powerPrompt && (readError || !this._validTvPowerPrompt(playback, this._tvPowerTarget(), dialog, session))) {
      playback.powerPrompt = null;
    }
    if (previous?.id !== session?.id || previous?.item_id !== session?.item_id) {
      playback.stopUntil = null;
      playback.powerOffUntil = null;
      playback.range = null;
      playback.seekPosition = null;
      playback.controlError = null;
      playback.episodeNavigation = null;
    } else if (playback.powerOffUntil && !playback.pending && !readError && Date.now() >= playback.powerOffUntil) {
      playback.powerOffUntil = null;
      if (this._tvPowerTarget()) playback.controlError = "Home Assistant still shows the TV on. Check your TV.";
    } else if (playback.stopUntil && !playback.pending && !readError && Date.now() >= playback.stopUntil) {
      playback.stopUntil = null;
      playback.controlError = "The TV is still playing this title. Try Stop again.";
    }
    const switchRequest = playback.episodeSwitch;
    for (const kind of ["audio", "subtitle"]) {
      const request = playback[`${kind}Switch`];
      if (!request || readError) continue;
      if (session?.[`${kind}_revision`] !== request.revision || session[`${kind}_index`] === request.index) {
        playback[`${kind}Switch`] = null;
      } else if (Date.now() >= request.until) {
        playback[`${kind}Switch`] = null;
        playback.controlError = `Jellyfin did not confirm the change. Check the ${kind} track on your TV.`;
      }
    }
    if (switchRequest && !readError) {
      if (session && session.item_id !== switchRequest.from) playback.episodeSwitch = null;
      else if (Date.now() >= switchRequest.until) {
        playback.episodeSwitch = null;
        playback.controlError = "The TV has not started the selected episode yet.";
      }
    }
    if (!playback.pending && !readError) playback.seekPosition = null;
    Object.assign(playback, {session, readError});
    const visible = Boolean(dialog && this._tvRemoteVisible(dialog));
    const delay = (session || launch?.until) && !readError ? TV_PLAYBACK_REFRESH_MS : PLAYBACK_RETRY_MS;
    playback.timer = setTimeout(() => this._refreshTvPlayback(playback), delay);
    if (wasVisible !== visible) this._render({live: true});
    else this._updateTvPlaybackPanels();
    if (stopped) this._loadJellyfinResume(true);
    if (session?.series_id && !readError) return this._loadTvEpisodeNeighbors(playback, session);
  }
  async _loadTvEpisodeNeighbors(playback, session) {
    const previous = playback.episodeNavigation;
    if (previous && Date.now() < previous.refreshAt) return;
    const navigation = {choices: previous?.choices, refreshAt: Infinity};
    playback.episodeNavigation = navigation;
    try {
      navigation.choices = await this._ws("data", {
        kind: "tv_episode_neighbors", device_id: playback.deviceId,
        jellyfin_item: session.item_id, playback_session: session.id,
      });
    } catch (error) {
      navigation.choices = null;
      navigation.error = error.message || "Could not load neighboring episodes.";
    } finally {
      navigation.refreshAt = Date.now() + (navigation.error ? PLAYBACK_RETRY_MS : TV_EPISODE_REFRESH_MS);
      if (this._currentTvPlayback() === playback && playback.episodeNavigation === navigation) {
        this._updateTvPlaybackPanels();
      }
    }
  }
  async _controlTvPlayback(control, value, revision) {
    const playback = this._currentTvPlayback();
    const session = this._tvSession(this._dialog);
    if (!session || playback.pending || playback.readError || playback.episodeSwitch || playback.stopUntil ||
        playback.powerOffUntil || this._pending.has("play-on-tv")) return;
    const direction = {previous_episode: "previous", next_episode: "next"}[control];
    const args = {};
    const kind = {set_audio: "audio", set_subtitle: "subtitle"}[control];
    if (control === "turn_off") {
      const target = this._tvPowerTarget();
      const confirmed = this._validTvPowerPrompt(playback, target, this._dialog);
      playback.powerPrompt = null;
      if (!confirmed) return this._updateTvPlaybackPanels();
      args.confirmed_tv = target.entity;
      playback.powerOffUntil = Date.now() + TV_STOP_TIMEOUT_MS;
    } else if (playback.powerPrompt) return;
    else if (kind) {
      const off = kind === "subtitle" && value === -1;
      if (playback[`${kind}Switch`] || !revision || session[`${kind}_revision`] !== revision ||
          !Number.isInteger(value) || value === session[`${kind}_index`] ||
          (!off && !session[`${kind}_tracks`]?.some(track => track.index === value))) return;
      args[`${kind}_index`] = value;
      args[`${kind}_revision`] = revision;
      playback[`${kind}Switch`] = {index: value, revision, until: Date.now() + TV_TRACK_TIMEOUT_MS};
    } else if (direction) {
      if (!session.series_id || !playback.episodeNavigation?.choices?.[direction]) return;
    } else if (!session.can_seek && !["pause", "resume", "stop"].includes(control)) return;
    if (control === "seek") {
      if (!Number.isInteger(value) || value < 0 || value > session.duration) return;
      playback.seekPosition = value;
      args.position_seconds = value;
    } else if (control === "skip_back" || control === "skip_forward") {
      args.skip_seconds = tvSkipSetting(this._config, `jellyfin_${control}_seconds`);
    }
    playback.pending = true;
    playback.controlError = null;
    if (control === "stop") playback.stopUntil = Date.now() + TV_STOP_TIMEOUT_MS;
    this._updateTvPlaybackPanels();
    try {
      const result = await this._ws("action", {
        action: "tv_playback_control", device_id: playback.deviceId, jellyfin_item: session.item_id,
        playback_session: session.id, playback_control: control,
        ...args,
      });
      if (direction && result?.item_id && playback.session?.item_id === session.item_id) {
        playback.episodeSwitch = {from: session.item_id, until: Date.now() + TV_PLAYBACK_START_MS};
      }
    } catch (error) {
      if (kind) {
        playback[`${kind}Switch`] = null;
        if (playback.session?.[`${kind}_revision`] !== revision) return;
      }
      if (control === "turn_off") {
        if (!playback.powerOffUntil) return;
        playback.powerOffUntil = null;
      }
      if (control === "stop" && !playback.stopUntil) return;
      playback.stopUntil = null;
      playback.seekPosition = null;
      playback.controlError = error.message || "Could not control playback on the TV.";
    } finally {
      playback.pending = false;
      if (this._currentTvPlayback() === playback) this._updateTvPlaybackPanels();
    }
  }
  _tvSettings() {
    // The card's configured TV and profile belong to administrators only.
    if (this._manage() && this._hass?.user?.is_admin !== false) return this._config || {};
    return this._data?.assigned_tv || {};
  }
  _tvPowerEntity() {
    // A separate volume device may be a soundbar. Only the paired TV can be powered off.
    const settings = this._tvSettings();
    return settings === this._config ? settings.webos_tv_entity : settings.tv_power_entity;
  }
  _tvPowerTarget() {
    const entity = this._tvPowerEntity();
    if (!/^media_player\.[a-z0-9_]+$/.test(entity || "")) return null;
    const state = this._hass?.states?.[entity];
    if (!state || ["unavailable", "unknown", "off", "standby"].includes(state.state) ||
        !(state.attributes?.supported_features & TV_TURN_OFF)) return null;
    return {entity, name: state.attributes.friendly_name || entity};
  }
  _validTvPowerPrompt(playback, target, dialog, session = playback.session) {
    const prompt = playback.powerPrompt;
    return prompt && target && session && prompt.dialog === dialog && prompt.dialog === this._dialog &&
      prompt.entity === target.entity && prompt.name === target.name && Date.now() < prompt.expires &&
      prompt.sessionId === session.id && prompt.itemId === session.item_id;
  }
  _showTvPowerPrompt(show) {
    const playback = this._currentTvPlayback();
    if (!playback) return;
    if (show) {
      const session = this._tvSession(this._dialog);
      const target = this._tvPowerTarget();
      if (!target || !session || playback.pending || playback.readError || playback.stopUntil ||
          playback.powerOffUntil || playback.episodeSwitch || this._pending.has("play-on-tv")) return;
      playback.powerPrompt = {...target, dialog: this._dialog, sessionId: session.id, itemId: session.item_id,
        expires: Date.now() + TV_CONFIRM_MS};
      playback.controlError = null;
    } else {
      playback.powerPrompt = null;
    }
    this._updateTvPlaybackPanels();
    const panel = this._dialog ? "tv-playback" : "tv-library-playback";
    const action = show ? "tv-power-cancel" : "tv-power";
    this.shadowRoot.querySelector(`[data-live-key="${panel}"] [data-action="${action}"]`)?.focus();
  }
  _tvVolumeEntity() {
    const config = this._tvSettings();
    const entity = config.tv_volume_entity || config.webos_tv_entity;
    return /^media_player\.[a-z0-9_]+$/.test(entity || "") ? entity : null;
  }
  _tvVolume() {
    const entity = this._tvVolumeEntity();
    const state = this._hass?.states?.[entity];
    if (!state || ["unavailable", "unknown", "off", "standby"].includes(state.state)) return null;
    const attributes = state.attributes || {};
    const features = attributes.supported_features;
    const level = Number.isFinite(attributes.volume_level) ? Math.round(percent(attributes.volume_level * 100)) : null;
    const set = level !== null && Boolean(features & TV_VOLUME_SET);
    const step = Boolean(features & TV_VOLUME_STEP);
    const muted = (features & TV_VOLUME_MUTE) && typeof attributes.is_volume_muted === "boolean" ? attributes.is_volume_muted : null;
    return set || step || muted !== null ? {entity, level, set, step, muted} : null;
  }
  async _controlTvVolume(action, value) {
    const playback = this._currentTvPlayback();
    const volume = this._tvVolume();
    if (!this._tvSession(this._dialog) || !volume || playback.volumePending) return;
    const step = action === "volume_up" ? 1 : action === "volume_down" ? -1 : 0;
    if (step && !volume.step && volume.set) {
      action = "volume_set";
      value = percent(volume.level + step);
      if (value === volume.level) return;
    }
    const data = {entity_id: volume.entity};
    if (action === "volume_set" && volume.set && Number.isInteger(value) && 0 <= value && value <= 100) {
      data.volume_level = value / 100;
      playback.volumeLevel = value;
    } else if (action === "volume_mute" && volume.muted !== null) {
      data.is_volume_muted = !volume.muted;
    } else if (!step || !volume.step) {
      return;
    }
    playback.volumePending = true;
    playback.volumeError = null;
    this._updateTvPlaybackPanels();
    try { await this._hass.callService("media_player", action, data); }
    catch (error) { playback.volumeError = error.message || "Could not change the TV volume."; }
    finally {
      playback.volumeLevel = null;
      playback.volumePending = false;
      if (this._currentTvPlayback() === playback) this._updateTvPlaybackPanels();
    }
  }
  _previewTvRange(input) {
    const kind = input.dataset?.change;
    if (kind !== "tv-seek" && kind !== "tv-volume") return false;
    const playback = this._currentTvPlayback();
    const value = input.valueAsNumber;
    if (playback?.session && !input.disabled && Number.isFinite(value)) {
      playback.range = {input, kind, value};
      const label = kind === "tv-seek" ? playbackTime(value) : `${value}%`;
      input.setAttribute("aria-valuetext", kind === "tv-seek" ? `${label} of ${playbackTime(Number(input.max))}` : label);
      input.style.setProperty("--tv-fill", `${percent(100 * value / Number(input.max))}%`);
      const readout = input.closest(".tv-range")?.querySelector("[data-tv-range-value]");
      if (readout) readout.textContent = label;
    }
    return true;
  }
  _clearTvRange(input) {
    const playback = this._tvPlaybackRefresh;
    if (playback?.range?.input === input) playback.range = null;
  }
  _canSeeStats() {
    return this._page === "jellystat" && this._service("jellystat") &&
      (this._manage() || Boolean(this._data?.assigned_tv?.jellyfin_resume_profile));
  }
  async _openPlaybackStats() {
    if (!this._canSeeStats() || this._playbackStats?.loading) return;
    const state = {days: this._playbackStats?.days || 7, viewer: null, limit: 10, loading: true};
    this._playbackStats = state;
    this._render({live: true});
    try {
      const {rows, truncated} = await this._ws("data", {kind: "playback_stats"});
      if (!Array.isArray(rows)) throw new Error();
      Object.assign(state, {rows, truncated});
    } catch {
      state.error = "Could not load watch statistics. Check Jellystat and your Playback access.";
    }
    state.loading = false;
    if (state === this._playbackStats) this._render({live: true});
  }
  _stopPlaybackRefresh() {
    clearTimeout(this._playbackRefresh?.timer);
    this._playbackRefresh = null;
    this._livePlayback = null;
  }
  _syncPlaybackRefresh() {
    if (!this.isConnected || this._page !== "jellystat" || this._playbackStats ||
        !this._service("jellystat") || this.ownerDocument?.visibilityState === "hidden") {
      this._stopPlaybackRefresh();
      return;
    }
    if (this._playbackRefresh) return;
    const refresh = {timer: null};
    this._playbackRefresh = refresh;
    this._refreshPlayback(refresh);
  }
  async _refreshPlayback(refresh) {
    if (this._data?.assigned_tv?.jellyfin_resume_profile && !refresh.loadingHistory &&
        Date.now() >= (refresh.nextHistory || 0)) this._refreshProfileHistory(refresh);
    let update, delay = PLAYBACK_REFRESH_MS;
    try {
      const sessions = await this._ws("data", {kind: "playback_sessions"});
      update = {sessions, sessions_live: true, sessions_error: null};
    } catch (error) {
      update = {sessions: this._playbackData().sessions, sessions_live: false, sessions_error: error.message || "Could not refresh playback."};
      delay = PLAYBACK_RETRY_MS;
    }
    if (this._playbackRefresh !== refresh) return;
    this._livePlayback = update;
    refresh.timer = setTimeout(() => this._refreshPlayback(refresh), delay);
    const panel = this.shadowRoot.querySelector('[data-live-key="now-playing"]');
    if (panel) updateLiveView(panel, renderNowPlaying(this._playbackData(), this._service("jellystat").connected, this._playbackPosters));
    this._loadPlaybackPosters();
  }
  async _refreshProfileHistory(refresh) {
    refresh.loadingHistory = true;
    try {
      const history = await this._ws("data", {kind: "playback_history"});
      refresh.personal = {history, history_error: null};
    } catch {
      refresh.personal = {...refresh.personal, history_error: "Could not refresh your Jellystat history."};
    } finally {
      refresh.loadingHistory = false;
      refresh.nextHistory = Date.now() + 120000;
    }
    if (this._playbackRefresh === refresh) this._render({live: true});
  }
  _visiblePlaybackCovers() {
    if (this._page === "jellystat") return playbackPosterIds(this._playbackData());
    if (!this._showOverviewSection("now_playing", "jellystat")) return [];
    return playbackPosterIds({sessions: this._serviceData("jellystat").sessions?.slice(0, 3)});
  }
  async _loadPlaybackPosters() {
    const ids = new Set(this._visiblePlaybackCovers());
    const posters = this._playbackPosters;
    const loading = this._loadingPlaybackPosters;
    for (const id of posters.keys()) if (!ids.has(id)) posters.delete(id);
    for (const id of this._posterRetryAt.keys()) if (!ids.has(id)) this._posterRetryAt.delete(id);
    const now = Date.now();
    const missing = [...ids].filter(id => !posters.has(id) && !loading.has(id) &&
      now >= (this._posterRetryAt.get(id) || 0)).slice(0, 20);
    if (!missing.length) return;
    const generation = this._generation;
    for (const id of missing) loading.add(id);
    let response;
    try { response = await this._ws("data", {kind: "playback_posters", poster_ids: missing}); }
    catch { response = {}; }
    for (const id of missing) loading.delete(id);
    if (generation !== this._generation || posters !== this._playbackPosters || !this._service("jellystat")) return;
    const current = new Set(this._visiblePlaybackCovers());
    for (const id of missing) {
      if (!current.has(id)) continue;
      if (response?.[id]) {
        posters.set(id, response[id]);
        this._posterRetryAt.delete(id);
      } else {
        this._posterRetryAt.set(id, Date.now() + 60000);
      }
    }
    if (current.size) this._render({live: true});
  }
  _setup(){
    if(this._connecting)return `<div class="setup">${empty("Connecting to your media server…","", "refresh")}</div>`;
    if(this._entries?.length>1&&!this._entryId)return `<div class="setup"><div class="setup-inner">${icon("server")}<h2>Choose your media server</h2><p>Select which Akurr connection to display.</p><select data-change="entry" aria-label="Media server"><option value="">Select a connection</option>${this._entries.map(e=>`<option value="${esc(e.entry_id)}">${esc(e.title)}</option>`).join("")}</select></div></div>`;
    return `<div class="setup"><div class="setup-inner">${icon("grid")}<h2>Let's bring it together.</h2><p>${esc(this._error||"Connect Akurr in Settings → Devices & services, then reload this card.")}</p><button class="button primary" data-action="retry">Try again</button></div></div>`;
  }
  _renderPage(pages){
    if(this._page!=="overview"&&!this._service(this._page))return empty(`Connect ${PAGES.find(p=>p.id===this._page).label}`,"Open Settings → Devices & services → Akurr → Reconfigure to add this service.","server");
    const warning=this._service(this._page)?.error;
    const lastUpdate = lastUpdateText(this._service(this._page));
    let html=warning?`<div class="service-warning" data-live-key="service-warning">${icon("alert")} ${esc(warning)}${lastUpdate ? `<small>${esc(lastUpdate)}</small>` : ""}</div>`:"";
    const managers = pages.filter(page => ["radarr", "sonarr"].includes(page.id));
    if(this._page==="overview")html+=this._overview(pages);
    else if(this._page==="qbittorrent")html+=this._downloads(managers);
    else if(["radarr","sonarr"].includes(this._page))html+=this._manager(this._page);
    else if(this._page==="seerr")html+=this._discover();
    else if(this._page==="jellyfin")html+=renderJellyfinLibrary(this._jellyfinLibrary, this._jellyfinCategories(), clearInputButton(), {
      nowPlaying: this._tvPlaybackMarkup(null), continueWatching: this._continueWatching(),
    });
    else if (this._page === "jellystat") html += renderPlayback(this._playbackData(),
      this._service("jellystat").connected, this._playbackPosters, this._canSeeStats(), this._playbackStats);
    else html+=this._feed();
    return html;
  }
  _stat(label,value,note,name,accent=false){return `<div class="stat"><div class="stat-label">${icon(name)}${esc(label)}</div><div class="stat-value ${accent?"accent":""}">${esc(value)}</div><div class="stat-note">${esc(note)}</div></div>`;}
  _stats(managers){
    const queued = managers.reduce((total, page) => total + (this._serviceData(page.id).queue?.total || 0), 0);
    const mediaQueue = managers.length ? this._stat("Media queue", queued, managers.map(page => page.label).join(" + "), "queue") : "";
    const qb=this._serviceData("qbittorrent"),stats=qb.stats||{},counts=qb.counts||{};
    return `<div class="stats">${this._stat("Download speed",bytes(stats.dl_info_speed,true),`${counts.downloading??0} downloading`,"download",true)}${this._stat("Upload speed",bytes(stats.up_info_speed,true),`${counts.seeding??0} seeding`,"upload")}${mediaQueue}${this._stat("Free space",bytes(stats.free_space_on_disk),"qBittorrent download drive","server")}</div>`;
  }
  _showOverviewSection(section, service) {
    return this._page === "overview" && this._overviewSections?.[section] &&
      this._canSeeTab(service) && Boolean(this._service(service));
  }
  _overview(pages) {
    const services = {};
    for (const {id, label} of pages) {
      const service = this._service(id);
      if (service) services[id] = {id, label, connected: service.connected, data: service.data, lastUpdate: lastUpdateText(service)};
    }
    let feed = null;
    if (this._showOverviewSection("releases", "prowlarr")) {
      const source = this._serviceData("prowlarr");
      const state = source.on_demand ? this._feedState : {data: source};
      feed = {data: state?.data, error: state?.error, category: this._feedCategory,
        filters: this._feedFilters, saved: this._config.releases};
    }
    return renderOverview({
      cinema: isCinemaLayout(this._config) ? renderFeatured(this) + renderLatest(this) : null,
      services, sections: this._overviewSections, admin: this._manage(), feed,
      resume: this._overviewSections.continue_watching && this._canContinueWatching() ? this._jellyfinResume : null,
      playbackPosters: this._playbackPosters,
      renderDownload: torrent => this._downloadRow(torrent),
      renderEvent: row => this._activityRow(row),
      renderTile: (row, source, index) => this._mediaTile(row, source, index),
    });
  }
  _torrentMedia(t) {
    return t.media && this._canSeeTab(t.media.service) ? t.media : null;
  }
  _downloadRow(t, full = false) {
    return renderTransfer(t, {
      media: this._torrentMedia(t),
      manage: this._manage(),
      connected: this._service("qbittorrent")?.connected,
      pending: this._pending.has(`torrent:${t.hash}`),
      selection: full ? this._torrentSelection : null,
      full,
    });
  }
  _activityRow(r, service){
    const imported=["downloadFolderImported","episodeFileImported","downloadImported"].includes(r.state);
    const identity = r.id != null ? ` data-live-key="${esc(`history:${r.service || this._page}:${r.id}`)}"` : "";
    return `<div class="activity-row${service ? " manager-event" : ""}"${identity}>
      ${poster(r,"mini")}
      <div class="activity-title"><strong title="${esc(r.title)}">${esc(r.title)}</strong>
        <small>${esc([r.episode,r.service||r.quality,age(r.date)].filter(Boolean).join(" · "))}</small>
      </div>
      <span class="tag ${imported?"good":""}">${imported?icon("check"):""}${esc(imported?"Imported":r.state||"Queued")}</span>
      ${service ? activityRelease(r, service) : ""}
    </div>`;
  }
  _posterSection(title,sub,rows,kind){
    if(!rows.length)return "";
    return `<div class="section-head"><div><h2>${esc(title)}</h2><p>${esc(sub)}</p></div><button type="button" class="text-button" data-action="discover-type" data-kind="${kind}" aria-label="Explore ${esc(title.toLowerCase())}">Explore ${icon("arrow")}</button></div><div class="posters" data-scroll="popular-${kind}">${rows.map((r,i)=>this._mediaTile(r,`popular-${kind}`,i)).join("")}</div>`;
  }
  _discoverStatus(row, is4k = false) {
    const seerrStatus = Number(is4k ? row.media_status_4k : row.media_status);
    const blocked = [2, 3, 5].includes(seerrStatus);
    const movie = row.media_type === "movie";
    const radarr = movie && !is4k && this._canSeeTab("radarr") ? this._service("radarr") : null;
    const data = radarr?.connected ? radarr.data : null;
    if (seerrStatus === 5 || data?.downloaded_movie_ids?.includes(Number(row.id))) {
      return {label: movie ? "Downloaded" : "Available", tone: "good", blocked: true, availability: "available", managerOnly: !blocked};
    }
    const queue = data?.queue?.movie_progress;
    if (queue && Object.hasOwn(queue, row.id)) {
      const progress = queue[row.id];
      const amount = Number.isFinite(progress) ? ` · ${Math.floor(progress)}%` : "";
      return {label: `In progress${amount}`, tone: "warn", blocked: true, availability: "in-progress", managerOnly: !blocked};
    }
    if (movie && seerrStatus === 3) return {label: "In progress", tone: "warn", blocked, availability: "in-progress"};
    const availability = {2: "requested", 3: "in-progress", 4: "partial"}[seerrStatus] || "not-requested";
    return {label: mediaStatus(seerrStatus), tone: "", blocked, availability};
  }
  _mediaTile(row,source,index,showMovieLabel=false){
    const {label, tone} = this._discoverStatus(row);
    const subtitle = [row.year, row.media_type === "tv" ? "TV series" : showMovieLabel ? "Movie" : ""].filter(Boolean).join(" · ");
    return `<button class="media-tile" data-action="media" data-source="${source}" data-index="${index}" title="${esc(row.title)}"><div class="tile-art" style="position:relative">${poster(row)}${Number(row.rating)>0?`<span class="rating">★ ${Math.round(row.rating*10)}%</span>`:""}${label!=="Not requested"?`<span class="tag poster-status ${tone}">${esc(label)}</span>`:""}</div><strong>${esc(row.title)}</strong><small>${esc(subtitle)}</small></button>`;
  }
  _matchingTorrents() {
    const query = this._torrentQuery.trim().toLowerCase();
    return (this._serviceData("qbittorrent").torrents || []).filter(torrent =>
      (this._torrentFilter === "all" || torrent.group === this._torrentFilter) &&
      (!query || String(torrent.name).toLowerCase().includes(query) ||
        transferTitle(torrent, this._torrentMedia(torrent)).title.toLowerCase().includes(query)));
  }
  _torrentSelectButton(rows) {
    if (!this._manage()) return "";
    const selecting = Boolean(this._torrentSelection);
    return `<button type="button" class="button torrent-select" data-action="toggle-torrent-selection" aria-pressed="${selecting}"
      aria-label="${selecting ? "Done selecting torrents" : "Select torrents"}"
      ${!selecting && !rows.some(t => t.hash) ? "disabled" : ""}>
      ${icon(selecting ? "check" : "select")} ${selecting ? "Done" : '<span>Select<span> torrents</span></span>'}</button>`;
  }
  _torrentSelectionToolbar(rows) {
    const selection = this._torrentSelection;
    if (!selection || !this._manage()) return "";
    const visible = rows.filter(torrent => torrent.hash);
    const shownSelected = visible.filter(torrent => selection.has(torrent.hash)).length;
    const hidden = selection.size - shownSelected;
    const toggleShownLabel = shownSelected === visible.length && shownSelected ? "Deselect shown" : "Select all shown";
    const disabled = !selection.size || !this._service("qbittorrent")?.connected || this._pending.has("torrent-selection")
      ? "disabled" : "";
    return `<div class="torrent-selection-toolbar" data-live-key="torrent-selection">
      <button type="button" class="button" data-action="toggle-shown-torrents" ${visible.length ? "" : "disabled"}>${toggleShownLabel}</button>
      <span class="torrent-selection-count" role="status">${selection.size} selected${hidden > 0 ? ` · ${hidden} hidden by filters` : ""}</span>
      <div class="torrent-selection-actions" role="group" aria-label="Actions for selected torrents">
        <button type="button" class="button" data-action="control-selected-torrents" aria-label="Pause selected" data-control="pause" ${disabled}>${icon("pause")} Pause</button>
        <button type="button" class="button" data-action="control-selected-torrents" aria-label="Resume selected" data-control="resume" ${disabled}>${icon("play")} Resume</button>
        <button type="button" class="button danger-outline" data-action="review-selected-torrent-delete" aria-label="Delete selected" ${disabled}>${icon("trash")} Delete</button>
      </div>
    </div>`;
  }
  _toggleShownTorrents() {
    const selection = this._torrentSelection;
    if (!selection || !this._manage()) return;
    const shown = this._matchingTorrents().map(torrent => torrent.hash).filter(Boolean);
    if (shown.every(hash => selection.has(hash))) {
      for (const hash of shown) selection.delete(hash);
    } else {
      for (const hash of shown) selection.add(hash);
    }
    this._render({live: true});
  }
  _controlSelectedTorrents(control) {
    const selection = this._torrentSelection;
    if (!selection?.size || !this._manage() || !this._service("qbittorrent")?.connected) return;
    const hashes = [...selection];
    const count = hashes.length === 1 ? "Torrent" : `${hashes.length} torrents`;
    return this._action("torrent-selection", {action: "torrent", torrent_action: control, torrent_hashes: hashes},
      `${count} ${control === "pause" ? "paused" : "resumed"}.`);
  }
  _downloads(managers) {
    const qb = this._serviceData("qbittorrent"), counts = qb.counts || {};
    const rows = this._matchingTorrents();
    const filters = ["all", "downloading", "seeding", "paused", "errors"];
    return `<section class="downloads" aria-label="Transfers">
      ${this._stats(managers)}
      <div class="transfer-toolbar">
        <div class="tabs transfer-tabs" role="group" aria-label="Torrent filters" data-scroll="transfer-filters">
          ${filters.map(f => `<button class="tab ${this._torrentFilter === f ? "active" : ""}" data-action="torrent-filter"
            data-filter="${f}" aria-pressed="${this._torrentFilter === f}">${f[0].toUpperCase()+f.slice(1)}
            <span class="num">${esc(counts[f] || 0)}</span></button>`).join("")}
        </div>
        <div class="transfer-search">
          <div class="filter-input">${icon("search")}<input data-focus="torrent-query" data-input="torrent-query"
            value="${esc(this._torrentQuery)}" placeholder="Filter torrents…" aria-label="Filter torrents">${clearInputButton("Clear torrent filter")}</div>
          ${this._torrentSelectButton(rows)}
        </div>
      </div>
      ${this._torrentSelectionToolbar(rows)}
      <div class="panel transfer-list" data-live-key="transfer-list">
        ${rows.length ? rows.map(t => this._downloadRow(t, true)).join("") :
          empty("No matching transfers", "Try a different filter or start a download.", "download")}
      </div>
      <div class="transfer-totals">Lifetime <span>↓ ${esc(bytes(qb.stats?.alltime_dl))}</span><span>↑ ${esc(bytes(qb.stats?.alltime_ul))}</span></div>
    </section>`;
  }
  _managerCategories(service) {
    return managerShortcuts(this._config[`${service}_categories`], this._libraryRootFolders[service]);
  }
  _selectManagerCategory(index) {
    const service = this._page;
    if (!Object.hasOwn(this._managerTabs, service)) return;
    if (index === "all") delete this._selectedManagerCategories[service];
    else {
      const category = this._managerCategories(service)[Number(index)];
      if (!category) return;
      this._selectedManagerCategories[service] = category;
    }
    if (this._managerTabs[service] === "activity") this._managerTabs[service] = "library";
    this._render({live: true});
    return this._loadLibrary(service, false, {live: true});
  }
  _manager(service){
    const data=this._serviceData(service),tab=this._managerTabs[service];
    const tabs={activity:"Activity",library:"Library",missing:"Missing",optional:"Unmonitored",unreleased:"Upcoming"};
    const filters = this._libraryFilters[service];
    const categories = this._managerCategories(service);
    const selection = this._selectedManagerCategories[service];
    const selected = selection && categories.find(category =>
      category.root_folder === selection.root_folder && category.genre === selection.genre);
    if (selection && !selected && this._libraries[service]) delete this._selectedManagerCategories[service];
    const filtersOpen = this._expandedLibraryFilters.has(service);
    const filterCount = Object.keys(filters).length;
    const search = tab !== "activity" ? `<div class="library-search manager-search"><div class="filter-input">${icon("search")}<input data-focus="library-query" data-input="library-query" value="${esc(this._libraryQuery)}" placeholder="Filter your library…" aria-label="Filter library">${clearInputButton("Clear library filter")}</div>
      <button type="button" class="button library-filter-button" data-action="toggle-library-filters" aria-expanded="${filtersOpen}"${filtersOpen ? ' aria-controls="library-filters"' : ""}>Filters${filterCount ? `<span class="count-badge">${filterCount}</span>` : ""}</button></div>` : "";
    let html=`<div class="toolbar manager-switcher"><div class="tabs" role="group" aria-label="Library view">${Object.entries(tabs).map(([id,label])=>`<button class="tab ${tab===id?"active":""}" data-action="manager-tab" data-tab="${id}" aria-pressed="${tab===id}">${label}</button>`).join("")}</div></div>`;
    html += renderManagerCategories(service, tab, categories, selected);
    if (tab === "activity") return html + this._managerActivity(service, data);
    html += search;
    const library = this._libraries[service] || [];
    if (filtersOpen) html += renderLibraryFilters(library, service, filters);
    if(this._loadingLibraries.has(service)&&!this._libraries[service])return html+empty("Loading your library…","", "refresh");
    if (this._libraryErrors[service]) {
      html += `<div class="inline-error">${esc(this._libraryErrors[service])}</div><button class="button" data-action="reload-library">Try again</button>`;
      if (!this._libraries[service]) return html;
    }
    const viewRows = tab === "library" ? library : library.filter(row => tab === "optional" ? ["optional", "unmonitored"].includes(row.category) : row.category === tab);
    const rows = filterLibraryRows(viewRows, this._libraryQuery, filters, selected);
    this._visibleLibrary=rows;
    const count = rows.length === viewRows.length ? rows.length : `${rows.length} of ${viewRows.length}`;
    return html+`<div class="library-results-toolbar">
      <span class="discover-label" role="status">${count} ${service === "radarr" ? "movies" : "series"}${service === "sonarr" && tab === "missing" ? " · series with missing monitored episodes" : ""}</span>
      <button type="button" class="button library-recent" data-action="manager-recent" aria-pressed="${Boolean(filters.recentlyAdded)}">${icon("clock")}Recently added</button>
    </div>${rows.length?`<div class="library-grid">${rows.map((r,i)=>`<button class="media-tile" data-action="library-item" data-index="${i}">${poster(r)}<strong>${esc(r.title)}</strong><small>${esc(r.year||"")}${service==="sonarr"?` · ${r.episodes??0}/${r.total_episodes??0} episodes`:r.has_file?" · Downloaded":""}</small></button>`).join("")}</div>`:empty("Nothing in this view","Try another filter or add a title through Seerr.","film")}`;
  }
  _managerActivity(service, {queue, history}) {
    const tv = service === "sonarr";
    const disabled = this._service(service)?.connected ? "" : "disabled";
    const rows = (queue?.rows || []).map(row => {
      const progress = row.percent == null ? null : percent(row.percent);
      const canSearch = canSearchQueue(service, row);
      const canAct = this._manage() && (canSearch || row.can_import);
      const status = row.state === "waitingForRadarr" ? "Downloading · Waiting for Radarr"
        : row.can_import ? (row.state === "importBlocked" ? "Import blocked" : "Waiting to import") : row.state;
      const key = row.id == null ? "" : ` data-live-key="${esc(`queue:${service}:${row.id}`)}"`;
      return `<div class="download-row"${key}>
        <div class="activity-row queue-row-head">
          ${poster(row, "mini")}
          <div class="activity-title"><strong>${esc(row.title)}</strong><small>${esc([row.episode, row.quality, status, row.can_import ? null : row.eta].filter(Boolean).join(" · "))}</small>
            <div class="queue-info">${queueSeeders(row)}${tv && row.shared_download ? "<span>Shared download</span>" : ""}</div>
          </div>
          <span class="tag">${progress == null ? "Queued" : progress.toFixed(0) + "%"}</span>
          ${activityRelease(row, service)}
          ${canAct ? `<div class="queue-row-actions">
            ${row.can_import ? `<button type="button" class="button primary" data-action="open-queue-import" data-queue-id="${row.id}"
              aria-label="Import ${esc([row.title, row.episode].filter(Boolean).join(" "))}" ${disabled}>${icon("download")} ${tv ? "Import replacement" : "Import"}</button>` : ""}
            ${canSearch ? `<button type="button" class="button" data-action="find-queue-releases" data-queue-id="${row.id}"
              aria-label="Find another release for ${esc([row.title, row.episode].filter(Boolean).join(" "))}" ${disabled}>${icon("search")} Find another release</button>` : ""}
          </div>` : ""}
        </div>
        ${progress == null ? "" : `<div class="download-progress"><div class="track"><span style="width:${progress}%"></span></div></div>`}
      </div>`;
    });
    return `<div class="subhead">Download queue · ${queue?.total || 0}</div>
      <div class="panel" data-live-key="manager-queue-${service}">${rows.length ? rows.join("") : empty("Queue is clear", "New downloads will appear here.")}</div>
      <div class="subhead">Recent history <span class="tag">Latest 20</span></div>
      <div class="panel" data-live-key="manager-history-${service}">${history?.rows?.length ? history.rows.map(row => this._activityRow(row, service)).join("") : empty("No history yet", "", "clock")}</div>`;
  }
  async _loadLibrary(service,force=false,renderOptions){
    const loading = this._loadingLibraries;
    if (!this._service(service) || !this._canSeeTab(service)) return;
    if (loading.has(service)) return loading.get(service);
    const refreshDue = (this._libraryRefreshAt[service] ?? 0) <= Date.now();
    if (this._libraries[service] && !force && !refreshDue && !this._libraries[service].some(row => row.moving)) return;

    const generation = this._generation;
    const current = () => generation === this._generation && loading === this._loadingLibraries;
    const read = async () => {
      try {
        const library = await this._ws("data", {kind: "library_details", service});
        if (current()) {
          this._libraries[service] = library.rows;
          this._libraryRootFolders[service] = library.active_root_folders ?? library.root_folders;
          const d = this._dialog;
          if (d?.kind === "library" && d.service === service) {
            d.row = library.rows.find(row => row.id === d.row.id) || d.row;
          }
        }
      } catch (error) {
        if (current()) this._libraryErrors[service] = error.message || "Could not load the library.";
      } finally {
        loading.delete(service);
        if (current()) {
          this._libraryRefreshAt[service] = Date.now() + LIBRARY_REFRESH_MS;
          this._render(renderOptions);
        }
      }
    };
    const request = Promise.resolve().then(read);
    loading.set(service, request);
    delete this._libraryErrors[service];
    this._render(renderOptions);
    return request;
  }
  get _jellyfinLibrary() {
    return this._jellyfinLibraries[this._jellyfinView];
  }
  _jellyfinCategories() {
    // Linked accounts use the server's own per-profile libraries, including
    // when an admin has saved shortcuts pointing to other folders on this card.
    if (this._data?.assigned_tv?.jellyfin_resume_profile || this._jellyfinView === "tv") return undefined;
    return this._config.jellyfin_categories;
  }
  _ensureJellyfinLibrary() {
    if (this._page !== "jellyfin" || !this._service("jellyfin")) return;
    const state = this._jellyfinLibrary;
    if (!state.options && !state.optionsError && !state.optionsLoading) this._loadJellyfinOptions();
    if (state.loading || state.error || this.ownerDocument?.visibilityState === "hidden") return;
    // Renew signed poster links before they expire, preserving page and filters.
    if (!state.page || Date.now() - state.loadedAt >= TV_POSTER_REFRESH_MS) {
      this._loadJellyfinPage(state.page?.offset || 0, state, Boolean(state.page));
    }
  }
  async _loadJellyfinOptions() {
    const state = this._jellyfinLibrary;
    if (state.optionsLoading) return;
    state.optionsLoading = true;
    state.optionsError = null;
    try {
      state.options = await this._ws("data", {kind: "jellyfin_options", media_type: state.mediaType});
    } catch (error) {
      state.optionsError = error.message || "Could not load libraries and genres.";
    } finally {
      state.optionsLoading = false;
      if (state === this._jellyfinLibrary && this._page === "jellyfin") this._render({live: true});
    }
  }
  async _loadJellyfinPage(offset = 0, state = this._jellyfinLibrary, background = false) {
    if (!this._service("jellyfin") || !this._canSeeTab("jellyfin")) return;
    clearTimeout(state.searchTimer);
    const request = ++state.request, generation = this._generation;
    const current = () => state === this._jellyfinLibraries[state.mediaType] && request === state.request && generation === this._generation;
    const visible = () => state === this._jellyfinLibrary && this._page === "jellyfin";
    state.loading = true;
    state.error = null;
    if (visible() && !background) this._render({live: true});
    const kind = state.mediaType === "tv" ? "jellyfin_shows" : "jellyfin_movies";
    const params = {kind, offset, movie_query: state.query, movie_sort: state.recentlyAdded ? "added" : state.sort};
    if (state.libraryId) params.library_id = state.libraryId;
    if (state.genreId) params.genre_id = state.genreId;
    try {
      const page = await this._ws("data", params);
      if (!current()) return;
      if (offset > 0 && offset >= page.total) {
        return this._loadJellyfinPage(Math.max(0, Math.floor((page.total - 1) / page.page_size) * page.page_size), state);
      }
      state.page = page;
      state.loadedAt = Date.now();
    } catch (error) {
      if (current()) state.error = error.message || "Could not load this Jellyfin library.";
    } finally {
      if (current()) {
        state.loading = false;
        if (visible()) this._render({live: true});
      }
    }
  }
  _selectJellyfinCategory(index) {
    const state = this._jellyfinLibrary;
    if (index === "all") {
      Object.assign(state, {query: "", libraryId: "", genreId: ""});
    } else {
      const category = jellyfinShortcuts(this._jellyfinCategories(), state.options?.libraries)[Number(index)];
      if (!category) return;
      state.libraryId = category.library_id || "";
      state.genreId = category.genre_id || "";
    }
    return this._loadJellyfinPage();
  }
  _openJellyfinMovie(row) {
    if (!row || !this._canSeeTab("jellyfin")) return;
    ++this._dialogSeq;
    this._dialog = {kind: "jellyfin-movie", service: "jellyfin", row};
    return this._loadJellyfinMovie(this._dialog);
  }
  async _loadJellyfinMovie(dialog) {
    if (dialog.loading) return;
    const generation = this._generation;
    const current = () => this._dialog === dialog && this._generation === generation;
    const {row} = dialog;
    dialog.loading = true;
    dialog.detailsError = null;
    this._render({live: true});
    try {
      const movie = await this._ws("data", {kind: "jellyfin_movie", jellyfin_item: row.id});
      if (current()) dialog.details = {...movie, poster: movie.poster || row.poster};
    } catch (error) {
      dialog.detailsError = error.message || "Could not load this movie.";
    } finally {
      dialog.loading = false;
    }
    if (current()) return this._loadJellyfinTitleMetadata(dialog, "movie");
  }
  async _loadJellyfinTitleMetadata(dialog, mediaType) {
    const id = dialog.details?.tmdb_id;
    const hasId = Number.isSafeInteger(id) && id > 0;
    const seerr = hasId && Boolean(this._service("seerr")?.connected);
    const radarr = hasId && mediaType === "movie" && Boolean(this._service("radarr")?.connected);
    dialog.creditsLoading = seerr;
    dialog.ratingsLoading = seerr || radarr;
    this._render({live: true});
    if (!seerr && !radarr) return;

    const title = {id, media_type: mediaType};
    await Promise.all([
      seerr ? this._loadTitleData(dialog, "seerr_details", "credits", title) : null,
      this._loadTitleRatings(dialog, title, {seerr, radarr}),
    ]);
  }
  async _openJellyfinShow(row, requestedSeason) {
    if (!row || !this._canSeeTab("jellyfin")) return;
    ++this._dialogSeq;
    const dialog = {kind: "jellyfin-show", service: "jellyfin", row, loading: true, showPanel: "episodes"};
    const generation = this._generation;
    const current = () => this._dialog === dialog && this._generation === generation;
    this._dialog = dialog;
    this._render({live: true});
    this._loadJellyfinNextEpisode(dialog);
    try {
      const show = await this._ws("data", {kind: "jellyfin_show", jellyfin_item: row.id});
      if (!current()) return;
      dialog.details = {...show, poster: show.poster || row.poster};
      const season = requestedSeason != null ? show.seasons.find(item => item.number === requestedSeason) :
        show.seasons.find(item => item.number > 0) || show.seasons[0];
      if (season) this._loadJellyfinEpisodes(dialog, season.id);
    } catch (error) {
      dialog.detailsError = error.message || "Could not load this series.";
    } finally {
      dialog.loading = false;
    }
    if (current()) return this._loadJellyfinTitleMetadata(dialog, "tv");
  }
  async _loadJellyfinEpisodes(dialog, seasonId) {
    if (!dialog.details?.seasons.some(season => season.id === seasonId)) return;
    const request = (dialog.episodeRequest || 0) + 1;
    const current = () => this._dialog === dialog && dialog.episodeRequest === request;
    Object.assign(dialog, {episodeRequest: request, seasonId, episodes: [], episodesLoading: true, episodeError: null});
    this._render({live: true});
    try {
      const episodes = await this._ws("data", {kind: "jellyfin_episodes", jellyfin_item: dialog.row.id, jellyfin_season: seasonId});
      if (current()) dialog.episodes = episodes;
    } catch (error) {
      if (current()) dialog.episodeError = error.message || "Could not load this season.";
    } finally {
      if (current()) {
        dialog.episodesLoading = false;
        this._render({live: true});
      }
    }
  }
  async _loadJellyfinNextEpisode(dialog) {
    if (!this._canContinueWatching() || !this._canPlayOnTv()) return;
    const profile = this._tvSettings().jellyfin_resume_profile;
    try {
      const nextEpisode = await this._ws("data", {kind: "jellyfin_next_episode", jellyfin_item: dialog.row.id, jellyfin_profile: profile});
      if (this._dialog !== dialog || profile !== this._tvSettings().jellyfin_resume_profile || !this._canContinueWatching()) return;
      dialog.nextEpisode = nextEpisode;
      dialog.nextEpisodeProfile = profile;
      this._render({live: true});
    } catch {
      // The seasons remain available when Jellyfin cannot determine the next episode.
    }
  }
  _canContinueWatching() {
    return Boolean(this._tvSettings().jellyfin_resume_profile && this._service("jellyfin") && this._canSeeTab("jellyfin"));
  }
  _continueWatching() {
    return this._canContinueWatching() ? renderContinueWatching(this._jellyfinResume) : "";
  }
  _showResume() {
    return this._canContinueWatching() && (this._page === "jellyfin" ||
      this._showOverviewSection("continue_watching", "jellyfin"));
  }
  async _loadJellyfinResume(force = false) {
    if (!this._showResume()) return;
    const state = this._jellyfinResume;
    if (state.loading || (!force && Date.now() - (state.loadedAt || 0) < RESUME_REFRESH_MS)) return;
    const generation = this._generation;
    const profile = this._tvSettings().jellyfin_resume_profile;
    const current = () => state === this._jellyfinResume && generation === this._generation && this._canContinueWatching();
    state.loading = true;
    try {
      const items = await this._ws("data", {kind: "jellyfin_resume", jellyfin_profile: profile});
      if (current()) Object.assign(state, {items, error: null});
    } catch (error) {
      if (current()) state.error = error.message || "Could not load Continue Watching.";
    } finally {
      state.loading = false;
      state.loadedAt = Date.now();
      if (current() && this._showResume()) this._render({live: true});
    }
  }
  _openJellyfinResume(row) {
    if (!row || !this._canContinueWatching()) return;
    ++this._dialogSeq;
    this._dialog = {kind: "jellyfin-resume", service: "jellyfin", row, resumeProfile: this._tvSettings().jellyfin_resume_profile};
    if (row.media_type === "movie") return this._loadJellyfinMovie(this._dialog);
    this._render({live: true});
  }
  _discover(){
    const explore = this._explore;
    let html = explore ? `<button type="button" class="button explore-back" data-action="discover-back">${icon("arrow")} Back to Discover</button>` :
      this._canRequest() ? renderSeerrBrowse(this._requests, {
        admin: this._manage(), library: this._canSeeTab("jellyfin") && Boolean(this._service("jellyfin")),
        canPlay: this._canPlayOnTv(), busy: this._pending.has("play-on-tv"),
        device: this._canPlayOnTv() ? this._hass?.states?.[this._tvPowerEntity()]?.attributes?.friendly_name : null,
      }) : "";
    if (this._requests) return html;
    html += `<form class="search-hero" role="search">${icon("search")}<input data-focus="discover-query" data-input="query" aria-label="Find a movie or TV show" placeholder="What would you like to watch?" value="${esc(this._query)}">${clearInputButton()}<button class="button primary" type="submit">Search</button></form>`;
    if(this._searching)html+=empty("Searching Seerr…","", "search");
    else if(this._searchError)html+=`<div class="inline-error">${esc(this._searchError)}</div>`;
    else if(this._searchData){
      const rows=this._searchData.results.filter(r=>this._searchType==="all"||r.media_type===this._searchType);
      html+=`<div class="toolbar">${renderDiscoverTypeTabs("search-type", this._searchType)}<span class="discover-label">${rows.length} results on this page</span></div>${rows.length?`<div class="library-grid">${rows.map(r=>this._mediaTile(r,"search",this._searchData.results.indexOf(r))).join("")}</div>`:empty("No titles found","Try another name or a different media filter.","search")}<div class="pagination"><button class="button" data-action="search-page" data-page="${this._searchData.page-1}" ${this._searchData.page<=1?"disabled":""}>Previous</button><span>${this._searchData.page} / ${this._searchData.total_pages}</span><button class="button" data-action="search-page" data-page="${this._searchData.page+1}" ${this._searchData.page>=this._searchData.total_pages?"disabled":""}>Next</button></div>`;
    }else{
      const data=this._serviceData("seerr");
      if (explore) return html + renderExplore(explore, {
        ...explorePagination(this._config),
        tile: (row, source, index, showMovieLabel) => this._mediaTile(row, source, index, showMovieLabel),
        availability: row => this._discoverStatus(row).availability,
      });
      html+=this._posterSection("Popular movies","For your next movie night.",data.movies||[],"movie");
      html+=this._posterSection("Popular TV shows","Just one more episode.",data.tv||[],"tv");
      if(!data.movies?.length&&!data.tv?.length)html+=empty("Find something to watch","Search for a title above.","search");
    }
    return html;
  }
  _syncRequestRefresh() {
    clearTimeout(this._requestTimer);
    this._requestTimer = null;
    const history = this._requests;
    if (!history?.personal || !this.isConnected || history.loading || this._dialog ||
        this.ownerDocument?.visibilityState === "hidden" || this._page !== "seerr") return;
    // Regular card renders must not postpone the next update.
    const interval = requestRefreshInterval(history);
    if (!interval) return;
    this._requestTimer = setTimeout(() => {
      if (this._requests === history && this.isConnected && !this._dialog &&
          this.ownerDocument?.visibilityState !== "hidden") this._loadRequests();
    }, Math.max(0, interval - (Date.now() - history.checked)));
  }
  async _loadRequests(changes = {}) {
    if (this._page !== "seerr" || !this._canSeeTab("seerr") || !this._canRequest() || !this._service("seerr")) return;
    const previous = this._requests;
    const generation = this._generation;
    const refresh = previous && !Object.keys(changes).length;
    const history = this._requests = {
      type: previous?.type || "all", status: previous?.status || "all", sort: previous?.sort || "newest",
      personal: previous?.personal ?? !this._manage(),
      page: previous?.page || 1, pages: previous?.pages || 1, ...changes,
      loading: true, rows: refresh ? previous.rows : [],
    };
    this._render({live: true});
    try {
      const data = await this._ws("data", {
        kind: "seerr_requests", page: history.page, request_status: history.status, request_sort: history.sort,
        ...(history.personal ? {personal: true} : {}),
        ...(history.personal && this._manage() && this._tvSettings().jellyfin_resume_profile ?
          {jellyfin_profile: this._tvSettings().jellyfin_resume_profile} : {}),
        ...(history.type === "all" ? {} : {media_type: history.type}),
      });
      if (this._requests !== history || generation !== this._generation) return;
      if (!Array.isArray(data?.results)) throw new Error("Seerr returned an invalid request list.");
      history.pages = data.total_pages || 1;
      if (history.page > history.pages) return this._loadRequests({page: history.pages});
      history.rows = data.results;
      history.unavailable = data.unavailable;
    } catch (error) {
      history.error = error?.message || "Could not load requests from Seerr.";
    }
    history.checked = Date.now();
    history.loading = false;
    if (this._requests === history && generation === this._generation) this._render({live: true});
  }
  _openExplore(type) {
    if (!this._canSeeTab("seerr") || !Object.hasOwn(DISCOVER_TYPES, type)) return;
    this._requests = null;
    this._resetSearch();
    this._explore = {type, startType: type, filters: {}, filtersOpen: false, page: 1, catalogues: {}};
    this._nav("seerr");
    const back = this.shadowRoot.querySelector('[data-action="discover-back"]');
    back?.scrollIntoView({block: "start", behavior: "instant"});
    back?.focus({preventScroll: true});
    return this._loadExplore();
  }
  async _loadExplore(refresh = false) {
    const explore = this._explore;
    if (!explore || !this._service("seerr") || !this._canSeeTab("seerr")) return;
    const {pageSize, maxPages} = explorePagination(this._config);
    const limit = pageSize * maxPages;
    const generation = this._generation;
    const types = exploreMediaTypes(explore.type).filter(type => refresh || explore.catalogues[type]?.limit !== limit);
    if (!types.length) return;
    const preview = this._serviceData("seerr");
    const requests = types.map(type => {
      const rows = explore.catalogues[type]?.rows || preview[type === "movie" ? "movies" : "tv"] || [];
      const catalogue = {limit, rows, loading: true};
      explore.catalogues[type] = catalogue;
      return {type, catalogue};
    });
    if (this._page === "seerr") this._render({live: true});
    await Promise.all(requests.map(async ({type, catalogue}) => {
      try {
        const rows = await this._ws("data", {kind: "seerr_explore", media_type: type, explore_limit: limit});
        if (!Array.isArray(rows)) throw new Error("Seerr returned an invalid list of popular titles.");
        catalogue.rows = rows;
      } catch (error) {
        catalogue.error = error?.message || "Could not load popular titles from Seerr.";
      } finally {
        catalogue.loading = false;
      }
    }));
    if (explore === this._explore && generation === this._generation && this._page === "seerr") this._render({live: true});
  }
  _syncExploreShelfStatus() {
    if (!this._explore) return;
    const popular = this._serviceData("seerr");
    for (const [type, shelf] of [["movie", popular.movies], ["tv", popular.tv]]) {
      const rows = this._explore.catalogues[type]?.rows;
      if (!shelf?.length || !rows?.length) continue;
      const statuses = new Map(shelf.map(row => [row.id, row]));
      for (const row of rows) {
        const latest = statuses.get(row.id);
        if (latest) {
          row.media_status = latest.media_status;
          row.media_status_4k = latest.media_status_4k;
        }
      }
    }
  }
  _closeExplore() {
    const startType = this._explore?.startType;
    this._explore = null;
    this._resetSearch();
    this._render();
    this.shadowRoot.querySelector(`[data-action="discover-type"][data-kind="${startType}"]`)?.focus();
  }
  _setQuery(value) {
    this._query = value;
    for (const input of this.shadowRoot.querySelectorAll('input[data-input="query"]')) {
      if (input.value !== value) input.value = value;
    }
  }
  _resetSearch() {
    clearTimeout(this._searchTimer);
    this._searchSeq++;
    this._setQuery("");
    this._searchData = null;
    this._searchError = null;
    this._searching = false;
  }
  _clearInput(input) {
    if (!(input instanceof HTMLInputElement)) return;
    input.value = "";
    input.focus({preventScroll: true});
    if (input.dataset.input === "query") {
      this._resetSearch();
      this._render({live: true});
    } else {
      this._input({target: input});
    }
  }
  _runSearch(page=1,live=false){return searchMedia(this, page, live);}
  _canRequestFeed() {
    return this._page === "prowlarr" && this._canSeeTab("prowlarr") && Boolean(this._service("prowlarr")) &&
      this._canSeeTab("seerr") && Boolean(this._service("seerr")) && this._canRequest();
  }
  _canGrabFeed() {
    return this._page === "prowlarr" && this._canSeeTab("prowlarr") && this._manage() &&
      (!this._service("seerr") || (this._directFeed && this._canRequestFeed()));
  }
  _showFeed() {
    return (this._page === "prowlarr" && this._canSeeTab("prowlarr")) ||
      this._showOverviewSection("releases", "prowlarr");
  }
  async _loadFeed(force=false) {
    if (!this._showFeed() || !this._serviceData("prowlarr").on_demand) return;
    const previous=this._feedState;
    const category=this._feedCategory;
    const same=previous?.category===category;
    const retry=previous?.error || previous?.data?.warnings?.length;
    if (!force && same && (previous.loading || Date.now()-previous.stamp < (retry?60000:900000))) return;
    const state=this._feedState={category,loading:true,data:same?previous.data:null};
    if (!state.data) this._render({live:true});
    try {
      const data=await this._ws("data",releaseQuery(this._config.releases,category));
      if (state!==this._feedState) return;
      state.data=data;
      state.category=this._feedCategory=data.category || "movies";
    } catch (error) {
      if (state!==this._feedState) return;
      state.error=error.message || "Could not load releases from Prowlarr.";
    }
    state.stamp=Date.now();
    state.loading=false;
    if (this._showFeed()) this._render({live:true});
  }
  _feed() {
    const service=this._serviceData("prowlarr");
    const state=service.on_demand ? this._feedState : null;
    const data=service.on_demand ? state?.data : service;
    this._visibleFeed=[];
    const error=state?.error?`<div class="inline-error" role="alert">${esc(state.error)}
      <button type="button" class="button" data-action="retry-releases" ${state.loading?"disabled":""}>Retry</button></div>`:"";
    if (!data) return error || empty("Loading releases…","","refresh");
    const settings=releaseSettings(this._config.releases,data.indexers || []);
    const view=releaseFeed(data,settings,this._feedCategory,this._feedFilters);
    this._feedCategory=view.category || "movies";
    this._feedFilters=view.filters;
    this._visibleFeed=view.rows;
    const manager = feedManager(view.category, this._animationManager);
    const canRequest = this._canRequestFeed();
    const warnings=(data.warnings || []).map(message=>`<p class="inline-error" role="status">${esc(message)}</p>`).join("");
    return error + warnings + renderFeed(view.rows, {
      showHelp:this._feedHelp,
      ...view, manager, filterOpen: this._filterOpen, admin:this._manage(),
      canRequest, connected: this._service("seerr")?.connected, canSwitch: canRequest && this._manage(),
      direct: this._canGrabFeed(), managerConnected: this._service(manager)?.connected, pending: this._pending, sent: this._sent,
    });
  }
  _openFeedTitle(index) {
    const row = this._visibleFeed?.[index];
    if (!row || this._dialog || !this._canRequestFeed() || this._directFeed || !this._service("seerr").connected) return;
    const category = this._feedCategory;
    const {title, year, season} = feedMediaInfo(row.title, category !== "movies");
    const mediaType = category === "movies" ? "movie" : category === "tv" || season ? "tv" : null;
    this._dialog = {kind: "feed-search", service: "seerr", release: row.title, mediaType, query: title.slice(0, 200), year, season};
    return this._searchFeed(1, true);
  }
  async _searchFeed(page = 1, initial = false) {
    const d = this._dialog;
    if (d?.kind !== "feed-search" || d.loading || !this._canRequestFeed() || !this._service("seerr").connected ||
        !Number.isInteger(page) || page < 1 || page > (d.pages || 1)) return;
    const query = d.query.trim();
    const seq = ++this._dialogSeq;
    const generation = this._generation;
    Object.assign(d, {loading: query.length >= 2, rows: null, error: null, page});
    this._render({live: true});
    const modal = this.shadowRoot.querySelector("dialog");
    if (modal) modal.scrollTop = 0;
    if (!d.loading) return;
    const current = () => this._dialog === d && this._dialogSeq === seq && this._generation === generation && this._canRequestFeed();
    try {
      const data = await this._ws("data", {kind: "search", query, page});
      if (!current()) return;
      d.pages = Math.min(500, Math.max(page, Number(data.total_pages) || 1));
      d.rows = data.results.filter(row => row?.id && ["movie", "tv"].includes(row.media_type) &&
        (!d.mediaType || row.media_type === d.mediaType));
    } catch (error) {
      if (!current()) return;
      d.error = error.message || "Could not search Seerr. Please try again.";
    }
    d.loading = false;
    const match = initial && d.rows && matchFeedTitle(d);
    if (match && this._service("seerr").connected) return this._openMedia(match, false, d);
    this._render({live: true});
  }
  async _copyFeedTitle(title) {
    if (!title) return;
    const copied = await copyText(this.shadowRoot, title);
    this._notify(copied ? "Title copied." : "Could not copy the title.", !copied);
  }
  _renderDialog(){
    const d=this._dialog;
    const torrentDelete = d.kind === "torrent-delete";
    const title = torrentDelete ? (d.rows.length === 1 ? "Delete torrent" : `Delete ${d.rows.length} torrents`) :
      d.kind === "feed-search" ? "Find in Seerr" :
      d.kind === "jellyfin-movie" ? "Jellyfin movie" : d.kind === "jellyfin-show" ? "Jellyfin series" :
      d.kind === "jellyfin-resume" ? "Continue Watching" : d.seasonPicker ? "Select seasons" : d.kind === "media" ? "A closer look" :
      d.kind === "library-edit" ? (d.service === "sonarr" ? "Edit series" : "Edit movie") :
      d.kind === "episodes" ? "Choose a season or episode" : d.kind === "releases" ? "Choose a release" :
      d.kind === "replacement-import" ? (d.queueId && d.service === "radarr" ? "Import movie" : "Import replacement") : "In your library";
    let body;
    switch (d.kind) {
      case "jellyfin-movie":
      case "jellyfin-resume":
        body = renderJellyfinMovie(d, this._jellyfinMoviePlayback(d));
        break;
      case "jellyfin-show": {
        const nextEpisode = d.nextEpisodeProfile === this._tvSettings().jellyfin_resume_profile ? d.nextEpisode : null;
        const tvMessage = this._tvRemoteVisible(d) ? null : d.tvMessage;
        body = renderJellyfinShow({...d, nextEpisode, tvMessage}, this._canPlayOnTv(), this._pending.has("play-on-tv"));
        break;
      }
      case "media": body = this._mediaDialog(d); break;
      case "feed-search": body = renderFeedSearch(d, this._service("seerr")?.connected, row => this._discoverStatus(row)); break;
      case "library": body = this._libraryDialog(d); break;
      case "library-edit": body = renderTitleEditor(d); break;
      case "torrent-delete": body = this._torrentDeleteDialog(d, title); break;
      case "replacement-import": body = renderReplacementImports(d); break;
      case "episodes": body = renderSonarrPicker(d); break;
      default: body = this._releasesDialog(d);
    }
    const attributes = torrentDelete ? ' class="torrent-delete-dialog" aria-describedby="torrent-delete-note"'
      : d.kind === "library-edit" ? ' class="title-edit-dialog"'
      : d.kind === "feed-search" ? ' class="feed-search-dialog"'
      : d.kind === "library" ? ' class="library-dialog"' : "";
    return `<dialog aria-labelledby="dialog-title"${attributes}>
      <header class="dialog-head"><h2 id="dialog-title">${title}</h2><button class="icon-button" data-action="close-dialog"
        aria-label="${torrentDelete ? "Close confirmation" : "Close details"}" ${(torrentDelete && d.deleting) || d.saving ? "disabled" : ""}>${icon("close")}</button></header><div class="dialog-body">
      <div class="tv-playback" data-live-key="tv-playback">${this._tvPlaybackMarkup(d)}</div>${body}</div></dialog>`;
  }
  _torrentDeleteDialog(dialog, title) {
    const {rows, deleting, deleteFiles, error} = dialog;
    const label = deleteFiles ? `${title} and files` : title;
    const titles = rows.length === 1 ? `<strong>${esc(rows[0].name)}</strong>` :
      `<ul class="torrent-delete-list" aria-label="Torrents to delete">${rows.map(row => `<li>${esc(row.name)}</li>`).join("")}</ul>`;
    return `<div class="torrent-delete-confirmation">
      ${titles}
      <label class="toggle"><input type="checkbox" data-change="torrent-delete-files" ${deleteFiles ? "checked" : ""} ${deleting ? "disabled" : ""}> Also delete downloaded files</label>
      <p id="torrent-delete-note">${deleteFiles ? "Downloaded files will be deleted from disk." : "Downloaded files will stay on disk."}</p>
      ${error ? `<div class="inline-error" role="alert">${esc(error)}</div>` : ""}
      <div class="file-actions">
        <button type="button" class="button" data-action="close-dialog" autofocus ${deleting ? "disabled" : ""}>Cancel</button>
        <button type="button" class="button danger" data-action="confirm-torrent-delete" ${deleting || !this._service("qbittorrent")?.connected ? "disabled" : ""}>
          ${deleting ? "Deleting…" : label}</button>
      </div>
    </div>`;
  }
  _canPlayOnTv() {
    return Boolean(this._tvSettings().jellyfin_device_id && this._service("jellyfin"));
  }
  _jellyfinMoviePlayback(dialog) {
    if (this._tvRemoteVisible(dialog)) return "";
    if (this._canPlayOnTv()) return renderPlayOnTv(dialog, this._pending.has("play-on-tv"));
    return this._manage() ? `<p class="discover-label">Select a Jellyfin device under Play on TV in the card settings.</p>` : "";
  }
  _tvMovieId(dialog) {
    if (!dialog || !this._canPlayOnTv()) return null;
    const {row, kind, service} = dialog;
    if (kind === "library" && service === "radarr" && row.has_file) return Number(row.tmdb_id);
    if (kind === "media" && row.media_type === "movie" &&
        [false, true].some(is4k => this._discoverStatus(row, is4k).tone === "good")) return Number(row.id);
    return null;
  }
  _mediaDialog(d) {
    const status = this._discoverStatus(d.row, d.is4k);
    if (d.seasonPicker && this._canRequest()) return renderSeerrRequest(d, status);
    const fromFeed = d.feedSearch ? `<div class="feed-review">
      <button type="button" class="back-button" data-action="feed-back" ${d.sending ? "disabled" : ""}>← Change title</button>
      <span>${d.row.media_type === "tv" ? "Seerr requests full seasons. Sonarr chooses the release." :
        "Seerr requests the movie. Radarr chooses the release."}</span>
    </div>` : "";
    const offline = d.feedSearch && !this._service("seerr")?.connected;
    return `${fromFeed}${renderDiscoverDetails(d, status)}
      ${this._tvMovieId(d) ? this._jellyfinMoviePlayback(d) : ""}
      ${offline ? '<p class="inline-error" role="alert">Seerr is offline. Try again when it reconnects.</p>' : this._canRequest() ? renderSeerrRequest(d, status) :
        '<p class="discover-label" style="margin-top:22px">To request this title, ask a Home Assistant admin to select your account under Edit card → Permissions → Seerr requests.</p>'}`;
  }
  _libraryDialog(d) {
    return renderLibraryDialog(d, {
      canManage: this._manage(),
      connected: this._service(d.service)?.connected,
      showPlayback: this._tvMovieId(d) && !this._tvRemoteVisible(d),
      pending: this._pending.has("play-on-tv"),
    });
  }
  _releasesDialog(d){
    const tvQueue = d.queueId && d.service === "sonarr";
    let html = d.picker ? '<button class="back-button" data-action="back-sonarr-picker">← Seasons and episodes</button>'
      : d.queueId ? `<button class="back-button" data-action="close-dialog" aria-label="Back to download queue">← ${esc(d.row.title)}</button>`
      : `<button class="back-button" data-action="back-library">← ${esc(d.row.title)}</button>`;
    if (tvQueue) {
      const pack = d.seasonNumber != null;
      const locked = d.replacing || d.replacementNotice ? "disabled" : "";
      html += `<div class="queue-search">
        <div class="queue-info"><strong>${esc([d.row.episode, d.row.quality].filter(Boolean).join(" · "))}</strong>${queueSeeders(d.row)}</div>
        <div class="tabs" role="group" aria-label="Search Sonarr for">
          <button type="button" class="tab ${pack ? "" : "active"}" data-action="queue-episode" aria-pressed="${!pack}" ${locked}>This episode</button>
          <button type="button" class="tab ${pack ? "active" : ""}" data-action="queue-season" aria-pressed="${pack}" ${locked}>Season packs</button>
        </div>
        ${d.row.shared_download ? '<p class="discover-label">This download contains multiple episodes. A separate download keeps the original running.</p>' : ""}
      </div>`;
    } else if (d.queueId && !d.replacementNotice) {
      const current = this._serviceData("radarr").queue?.rows?.find(row => row.id === d.queueId && row.media_id === d.row.media_id) || d.row;
      const progress = current.percent == null ? null : `${percent(current.percent).toFixed(0)}%`;
      html += `<div class="queue-search">
        <div class="queue-info"><strong>${esc(["Current download", current.quality, progress].filter(Boolean).join(" · "))}</strong>${queueSeeders(current)}</div>
        ${d.rows?.some(row => row.replace_options?.length)
          ? '<p class="discover-label">Download separately keeps the original. Choose Replace… to review the switch.</p>' : ""}
      </div>`;
    }
    if(d.loading)return html+empty("Searching your indexers…","This can take a minute. You can close this window while it searches.","search");
    if(d.error)return html+`<div class="inline-error">${esc(d.error)}</div>`;
    const notice = d.queueId && d.rows?.length && !d.replacementNotice && !d.rows.some(row => row.replace_options?.length)
      ? tvQueue ? '<p class="discover-label" role="status">Only releases covering the same episodes can replace this download.</p>' :
        '<p class="discover-label" role="status">No replacement releases found for this queued download.</p>' : "";
    const canGrab = this._manage() && this._service(d.service)?.connected;
    return html + notice + renderReleases(d, canGrab, this._pending, this._sent);
  }
  _setRequestOptions(dialog, options) {
    const type = dialog.row.media_type;
    const name = this._config[`${type}_quality_profile`];
    const root = this._config[`${type}_root_folder`];
    const profile = options.profiles?.find(item => item.name === name);
    // A standard/4K switch can return before Seerr reflects the last submission.
    const submitted = dialog.requestedSeasons?.get(dialog.is4k);
    const seasons = [...new Set(options.seasons || [])]
      .filter(n => Number.isInteger(n) && n > 0 && !submitted?.has(n)).sort((a, b) => a - b);
    dialog.options = {...options, seasons};
    const {more} = seerrRequestState(dialog, this._discoverStatus(dialog.row, dialog.is4k));
    dialog.seasons = new Set(dialog.feedSearch ? seasons.filter(number => number === dialog.feedSearch.season)
      : more ? seasons.slice(0, 1) : seasons);
    dialog.profile = profile ? String(profile.id) : "";
    dialog.folder = options.folders?.includes(root) ? root : "";
  }
  async _openMedia(row, seasonPicker = false, feedSearch = null){
    if (!this._canSeeTab("seerr")) return;
    ++this._dialogSeq;
    const dialog = {kind: "media", row, is4k: Boolean(row.is_4k), seasonPicker, feedSearch,
      detailsLoading: !seasonPicker, ratingsLoading: !seasonPicker, seasons: new Set()};
    // A just-submitted request can be visible in the list before the series metadata catches up.
    if (row.request_id && row.media_type === "tv") {
      dialog.requestedSeasons = new Map();
      for (const item of this._requests?.rows || []) {
        if (item.media_type !== "tv" || item.id !== row.id || ![1, 2].includes(item.request_status)) continue;
        const submitted = dialog.requestedSeasons.get(item.is_4k) || new Set();
        for (const number of item.seasons) submitted.add(number);
        dialog.requestedSeasons.set(item.is_4k, submitted);
      }
    }
    this._dialog = dialog;
    const options = this._canRequest() ? this._loadOptions4k(dialog.is4k) : null;
    if (seasonPicker) return options;
    if (!options) this._render();
    await Promise.all([
      options, this._loadTitleData(dialog, "seerr_details", "details"), this._loadTitleRatings(dialog),
    ]);
  }
  async _loadTitleRatings(dialog, row = dialog.row, {
    seerr = true, radarr = row.media_type === "movie" && Boolean(this._service("radarr")),
  } = {}) {
    const generation = this._generation;
    await Promise.all([
      seerr ? this._loadTitleData(dialog, "ratings", "ratings", row) : null,
      radarr ? this._loadTitleData(dialog, "radarr_ratings", "radarrRatings", row) : null,
    ]);
    dialog.ratingsLoading = false;
    if (this._dialog === dialog && this._generation === generation) this._render({live: true});
  }
  async _loadTitleData(dialog, kind, field, row = dialog.row) {
    const generation = this._generation;
    try {
      const data = await this._ws("data", {kind, media_type: row.media_type, media_id: row.id});
      if (this._generation === generation) dialog[field] = data || {};
    } catch {
      if (field === "details") dialog.detailsError = true;
    } finally {
      if (field === "details") dialog.detailsLoading = false;
      if (field === "credits") dialog.creditsLoading = false;
      if (this._dialog === dialog && this._generation === generation) this._render({live: true});
    }
  }
  _closeDialog() {
    const torrentDelete = this._dialog?.kind === "torrent-delete";
    const fromFeed = this._dialog?.kind === "feed-search" || Boolean(this._dialog?.feedSearch);
    if ((torrentDelete && this._dialog.deleting) || this._dialog?.saving) return;
    if (this._tvPlaybackRefresh) this._tvPlaybackRefresh.powerPrompt = null;
    this._dialogSeq++;
    this._dialog = null;
    this._render({live: torrentDelete || fromFeed});
  }
  async _loadOptions4k(checked) {
    const d = this._dialog;
    if (d?.kind !== "media" || d.sending || !this._canRequest()) return;
    const seq = ++this._dialogSeq;
    Object.assign(d, {is4k: checked, loading: true, sent: false, error: null, options: null,
      profile: "", folder: "", seasons: new Set()});
    this._render({live: true});
    try {
      const options = await this._ws("data", {kind: "request_options", media_type: d.row.media_type,
        media_id: d.row.id, is_4k: checked});
      if (seq === this._dialogSeq) this._setRequestOptions(d, options);
    } catch (e) {
      if (seq === this._dialogSeq) d.error = e.message || "Could not load request options.";
    } finally {
      if (seq === this._dialogSeq) {
        d.loading = false;
        this._render({live: true});
      }
    }
  }
  async _sendRequest() {
    const d = this._dialog;
    if (d?.kind !== "media" || !d.options || !this._canRequest()) return;
    if (d.feedSearch && (!this._canRequestFeed() || !this._service("seerr").connected)) return;
    const {tv, selected, disabled} = seerrRequestState(d, this._discoverStatus(d.row, d.is4k));
    if (disabled) return;
    const payload = {action: "request", media_type: d.row.media_type, media_id: d.row.id, is_4k: d.is4k};
    if (tv) payload.seasons = selected;
    if (d.profile) payload.profile_id = Number(d.profile);
    if (d.folder) payload.root_folder = d.folder;
    if ((payload.profile_id != null || payload.root_folder) && d.options.server_id != null) payload.server_id = d.options.server_id;
    d.sending = true;
    d.error = null;
    const generation = this._generation;
    this._render({live: true});
    try {
      const result = await this._ws("action", payload);
      if (generation !== this._generation) return;
      d.sent = true;
      d.tracked = result?.tracked;
      const key = d.is4k ? "media_status_4k" : "media_status";
      if (!tv || !(d.row[key] >= 2)) d.row[key] = 2;
      if (tv) {
        d.requestedSeasons ??= new Map();
        const submitted = d.requestedSeasons.get(d.is4k) || new Set();
        for (const number of selected) submitted.add(number);
        d.requestedSeasons.set(d.is4k, submitted);
        d.options.seasons = d.options.seasons.filter(number => !submitted.has(number));
        d.seasons.clear();
      }
      const detail = tv ? ` · ${selected.length === 1 ? "Season" : "Seasons"} ${selected.join(", ")}` : "";
      this._notify(`Requested ${d.row.title}${detail}.`);
      if (this._requests) this._loadRequests();
    } catch (e) {
      d.error = e.message || "Could not send request.";
    } finally {
      d.sending = false;
      if (this._dialog === d) this._render({live: true});
    }
  }
  async _editTitle() {
    const current = this._dialog;
    if (!current || !["library", "library-edit"].includes(current.kind) || current.deleting || current.saving ||
        !this._manage() || !this._service(current.service)?.connected) return;
    const {row, service} = current;
    const d = {kind: "library-edit", service, row, loading: true, fileChoice: ""};
    this._dialog = d;
    ++this._dialogSeq;
    this._render();
    const modal = this.shadowRoot.querySelector("dialog");
    if (modal) modal.scrollTop = 0;
    try {
      const options = await this._ws("data", {kind: "edit_options", service, media_id: row.id});
      if (this._dialog !== d) return;
      d.options = options;
      d.profileId = options.profile_id;
      d.rootId = options.root_id;
    } catch (error) {
      d.error = error.message || "Could not load folders and profiles.";
    } finally {
      d.loading = false;
      if (this._dialog === d) this._render({live: true});
    }
  }
  async _saveTitle() {
    const d = this._dialog;
    if (d?.kind !== "library-edit" || !this._manage() || !canSaveTitle(d)) return;
    if (!this._service(d.service)?.connected) {
      d.error = "The service is offline. Reconnect and reload settings before saving.";
      this._render({live: true});
      return;
    }
    const generation = this._generation;
    d.saving = true;
    d.error = null;
    this._render({live: true});
    try {
      const result = await this._ws("action", {
        action: "update_title", service: d.service, media_id: d.row.id, edit_revision: d.options.revision,
        profile_id: d.profileId, root_id: d.rootId, move_files: d.fileChoice === "move",
      });
      if (generation !== this._generation) return;
      const manager = d.service === "sonarr" ? "Sonarr" : "Radarr";
      const message = result.move_requested ? `${manager} accepted the move. Files may take time to appear.`
        : `Settings saved in ${manager}.`;
      await this._loadingLibraries.get(d.service);
      if (generation !== this._generation) return;
      await this._loadLibrary(d.service, true, {live: true});
      if (this._dialog !== d || generation !== this._generation) return;
      const row = this._libraries[d.service]?.find(item => item.id === d.row.id) || d.row;
      await this._openLibrary(row, d.service, message);
    } catch (error) {
      d.error = error.message || "Could not save title settings. Check the manager before retrying.";
    } finally {
      d.saving = false;
      if (this._dialog === d) this._render({live: true});
    }
  }
  async _openLibrary(row, service, saveMessage = "") {
    if (!row || !this._canSeeTab(service)) return;
    ++this._dialogSeq;
    const dialog = {kind: "library", row, service, saveMessage};
    this._dialog = dialog;
    await this._loadLibraryFiles(dialog);
  }
  async _playOnTv(episode) {
    const dialog = this._dialog;
    if (!dialog || (dialog.resumeProfile && !this._canContinueWatching())) return;
    const tmdbId = this._tvMovieId(dialog);
    const fromJellyfin = ["jellyfin-movie", "jellyfin-resume"].includes(dialog.kind);
    const jellyfinItem = episode?.id || (fromJellyfin ? dialog.row.id : null);
    const key = "play-on-tv";
    if (!this._canPlayOnTv() || (!jellyfinItem && (!Number.isSafeInteger(tmdbId) || tmdbId < 1)) || this._pending.has(key) ||
        (dialog.tvMovies?.length && !dialog.tvMovie)) return;
    const {
      jellyfin_device_id: deviceId, webos_tv_entity: tvEntity, webos_app_source: appSource,
      wake_tv_on_play: wakeTv, tv_wake_automation: wakeAutomation,
    } = this._tvSettings();
    const entryId = this._entryId;
    const payload = {action: "play_on_tv", device_id: deviceId};
    if (jellyfinItem) payload.jellyfin_item = jellyfinItem;
    else payload.tmdb_id = tmdbId;
    if (episode || (fromJellyfin && dialog.row.media_type === "tv")) payload.media_type = "tv";
    if (dialog.resumeProfile) payload.jellyfin_profile = dialog.resumeProfile;
    if (dialog.tvMovie) payload.jellyfin_item = dialog.tvMovie;
    if (tvEntity) payload.tv_entity = tvEntity;
    if (tvEntity && appSource) payload.app_source = appSource;
    if (wakeTv === false) payload.wake_tv = false;
    else if (wakeAutomation) payload.wake_automation = wakeAutomation;
    this._pending.add(key);
    dialog.tvError = null;
    dialog.tvMessage = this._data?.assigned_tv?.open_app_manually ?
      "Open Jellyfin on your TV and select your profile while Akurr connects." : null;
    dialog.startingEpisode = episode?.id;
    this._render({live: true});
    let showRemote = false;
    try {
      const result = await this._ws("action", payload);
      if (result.movies) {
        dialog.tvMessage = null;
        dialog.tvMovies = result.movies;
        dialog.tvMovie = "";
      } else {
        dialog.tvMessage = `Play command sent to ${result.device}.`;
        const itemId = result.item_id || payload.jellyfin_item;
        if (itemId && this._dialog === dialog && this._entryId === entryId && this._tvSettings().jellyfin_device_id === deviceId) {
          dialog.tvLaunch = {itemId, deviceId, entryId, name: result.device, until: Date.now() + TV_PLAYBACK_START_MS};
          this._stopTvPlaybackRefresh();
          showRemote = true;
        }
      }
    } catch (error) {
      dialog.tvMessage = null;
      dialog.tvError = error.message || "Could not start playback on the TV.";
    } finally {
      this._pending.delete(key);
      dialog.startingEpisode = null;
      this._render({live: true});
      const modal = showRemote && this.shadowRoot.querySelector("dialog");
      if (modal) modal.scrollTop = 0;
    }
  }
  async _loadLibraryFiles(dialog) {
    if (dialog.loadingFiles || dialog.deleting) return;
    const movie = dialog.service === "radarr";
    dialog.loadingFiles = true;
    dialog.fileError = null;
    dialog.confirmFile = null;
    this._render({live: true});
    try {
      const files = await this._ws("data", movie
        ? {kind: "movie_files", media_id: dialog.row.id}
        : {kind: "episode_files", series_id: dialog.row.id});
      if (this._dialog !== dialog) return;
      dialog.files = files;
      if (movie) dialog.row.has_file = files.length > 0;
      else {
        dialog.fileSeasons = groupEpisodeFiles(files);
        const seasons = [...dialog.fileSeasons.keys()].sort((a, b) => a - b);
        dialog.fileSeason = seasons.find(number => number > 0) ?? seasons[0];
      }
    } catch (error) {
      dialog.fileError = error.message || (movie ? "Could not load movie files from Radarr." : "Could not load episode files from Sonarr.");
    } finally {
      dialog.loadingFiles = false;
      if (this._dialog === dialog) this._render({live: true});
    }
  }
  _reviewFileDeletion(fileId) {
    const dialog = this._dialog;
    if (dialog?.kind !== "library" || dialog.service !== "radarr" || dialog.deleting || !this._manage()) return;
    dialog.confirmFile = dialog.files?.find(file => file.id === fileId);
    this._render({live: true});
    if (dialog.confirmFile) {
      this.shadowRoot.querySelector(".file-confirm")?.scrollIntoView({block: "nearest"});
      this.shadowRoot.querySelector('[data-action="cancel-file-delete"]')?.focus({preventScroll: true});
    }
  }
  async _deleteMovieFile() {
    const dialog = this._dialog;
    const file = dialog?.confirmFile;
    if (dialog?.kind !== "library" || dialog.service !== "radarr" || !file || dialog.deleting || !this._manage()) return;
    const generation = this._generation;
    dialog.deleting = true;
    this._render({live: true});
    try {
      await this._ws("action", {action: "delete_movie_file", media_id: dialog.row.id, file_id: file.id, file_revision: file.revision});
      if (generation !== this._generation) return;
      dialog.files = dialog.files.filter(entry => entry.id !== file.id);
      dialog.row.has_file = dialog.files.length > 0;
      this._notify("Movie file deleted in Radarr.");
      await this._loadLibrary("radarr", true, {live: true});
    } catch (error) {
      dialog.fileError = error.message || "Could not confirm file deletion in Radarr.";
      if (this._dialog !== dialog && this._generation === generation) this._notify(dialog.fileError, true);
    } finally {
      dialog.deleting = false;
      dialog.confirmFile = null;
      if (this._dialog === dialog) this._render({live: true});
    }
  }
  _reviewTorrentDeletion(hashes) {
    const service = this._service("qbittorrent");
    if (!hashes || !this._manage() || !service?.connected || this._dialog?.deleting) return;
    const selected = new Set(hashes);
    const rows = (service.data?.torrents || []).filter(torrent => torrent.hash && selected.has(torrent.hash));
    if (!rows.length) return;
    this._dialogSeq++;
    this._dialog = {kind: "torrent-delete", service: "qbittorrent", rows, deleteFiles: false};
    this._render({live: true});
  }
  async _deleteTorrent() {
    const dialog = this._dialog;
    if (dialog?.kind !== "torrent-delete" || dialog.deleting || !this._manage() || !this._service("qbittorrent")?.connected) return;
    const generation = this._generation;
    const hashes = dialog.rows.map(torrent => torrent.hash);
    const target = hashes.length === 1 ? {torrent_hash: hashes[0]} : {torrent_hashes: hashes};
    const countLabel = hashes.length === 1 ? "Torrent" : `${hashes.length} torrents`;
    dialog.deleting = true;
    dialog.error = null;
    this._render({live: true});
    try {
      await this._ws("action", {action: "delete_torrent", ...target, delete_files: dialog.deleteFiles});
      if (generation !== this._generation) return;
      if (this._dialog === dialog) {
        this._dialogSeq++;
        this._dialog = null;
        this._torrentSelection = null;
      }
      this._notify(dialog.deleteFiles ? `${countLabel} and files deleted.` : `${countLabel} removed. Downloaded files kept.`);
    } catch (error) {
      dialog.error = error.message || "Could not delete the selected transfers.";
    } finally {
      dialog.deleting = false;
      if (this._dialog === dialog) this._render({live: true});
    }
  }
  async _openSonarrPicker(row) {
    ++this._dialogSeq;
    const picker = {kind: "episodes", row, service: "sonarr", loading: true};
    this._dialog = picker;
    this._render();
    try {
      picker.rows = await this._ws("data", {kind: "episodes", series_id: row.id});
      const seasons = sonarrSeasonNumbers(picker.rows);
      picker.seasonNumber = seasons.find(number => number > 0) ?? seasons[0];
    } catch (error) {
      picker.error = error.message || "Could not load seasons and episodes from Sonarr.";
    } finally {
      picker.loading = false;
      if (this._dialog === picker) this._render({live: true});
    }
  }
  async _findLibraryReleases({episode, seasonNumber, queued} = {}) {
    const previous = this._dialog;
    if (!previous && !queued) return;
    const row = queued ?? previous.row;
    const service = queued ? this._page : previous.service;
    if (queued && (!this._manage() || !this._service(service)?.connected || !canSearchQueue(service, queued))) return;
    if (!queued && service === "sonarr" && episode == null && seasonNumber == null) return this._openSonarrPicker(row);
    const args = {kind: "releases", service};
    if (queued) {
      args.replace_queue_id = queued.id;
      if (service === "sonarr") {
        args.series_id = queued.media_id;
        if (seasonNumber === undefined && queued.shared_download) seasonNumber = queued.season_number;
        if (seasonNumber != null) args.season_number = seasonNumber;
        else args.media_id = queued.episode_id;
      } else args.media_id = queued.media_id;
    } else if (seasonNumber != null) {
      args.series_id = row.id;
      args.season_number = seasonNumber;
    } else {
      args.media_id = episode ? episode.id : row.id;
      if (episode) args.series_id = row.id;
    }

    ++this._dialogSeq;
    const dialog = {
      kind: "releases", row, service, episode, seasonNumber, loading: true,
      picker: previous?.kind === "episodes" ? previous : null,
      queueId: queued?.id,
      releaseType: queued && service === "sonarr" ? (seasonNumber != null ? "season_packs" : "episodes") :
        seasonNumber > 0 ? "season_packs" : episode ? "episodes" : "all",
    };
    this._dialog = dialog;
    this._render();
    try {
      dialog.rows = await this._ws("data", args);
    } catch (error) {
      dialog.error = error.message || "Could not search for releases.";
    } finally {
      dialog.loading = false;
      if (this._dialog === dialog) this._render({live: true});
    }
  }
  _grabRelease(index, confirmed) {
    const dialog = this._dialog;
    const row = dialog?.rows?.[index];
    if (dialog?.kind !== "releases" || !this._manage() || !this._service(dialog.service)?.connected ||
        !row?.token || row.unavailable || row.grabError || row.replace_library || dialog.replacing ||
        this._pending.has(row.token) || this._sent.has(row.token) || dialog.replacement?.index === index ||
        ((dialog.queueId || dialog.service === "sonarr") && dialog.replacementNotice)) return;
    if (confirmed && (!hasReleaseWarning(row) || dialog.grabReview !== row.token)) return;
    if (hasReleaseWarning(row) && !confirmed) {
      dialog.replacement = null;
      dialog.grabReview = row.token;
      this._render({live: true});
      this.shadowRoot.querySelector(".grab-review")?.scrollIntoView({block: "nearest"});
      this.shadowRoot.querySelector('[data-action="cancel-release-grab"]')?.focus({preventScroll: true});
      return;
    }
    dialog.grabReview = null;
    const name = dialog.service === "radarr" ? "Radarr" : "Sonarr";
    const success = dialog.queueId ? `Sent to ${name} separately. The original download was kept.` : `Release sent to ${name}.`;
    return this._action(row.token, {action: "grab", service: dialog.service, token: row.token,
      ...(confirmed ? {confirm_warning: true} : {})}, success);
  }
  _reviewReleaseReplacement(index) {
    const dialog = this._dialog;
    const row = dialog?.rows?.[index];
    if (dialog?.kind !== "releases" || dialog.replacing || !this._manage() || !row?.token || row.grabError ||
        this._pending.has(row.token) || this._sent.has(row.token)) return;
    if (!this._service(dialog.service)?.connected) return;
    if (dialog.queueId) {
      if (dialog.replacementNotice || !row.replace_options?.some(option => option.id === dialog.queueId)) return;
      dialog.replacement = {index, queueId: dialog.queueId};
    } else if (dialog.service === "sonarr") {
      if (dialog.replacementNotice || !row.replace_library) return;
      dialog.replacement = {index, library: true};
    } else {
      if (!row.replace_options?.length && !row.replace_file) return;
      const queueId = row.replace_options?.[0]?.id ?? null;
      dialog.replacement = {index, queueId, fileId: queueId == null ? row.replace_file?.id : null};
    }
    dialog.grabReview = null;
    this._render({live: true});
    this.shadowRoot.querySelector('[data-action="cancel-release-replace"]')?.focus({preventScroll: true});
  }
  async _replaceRelease() {
    const dialog = this._dialog;
    const review = dialog?.replacement;
    const row = dialog?.rows?.[review?.index];
    if (!review || dialog.kind !== "releases" || dialog.replacing || !this._manage() || !row?.token ||
        !this._service(dialog.service)?.connected ||
        ((dialog.queueId || dialog.service === "sonarr") &&
          (dialog.replacementNotice || review.queueId !== dialog.queueId || review.fileId != null)) ||
        this._pending.has(row.token) || this._sent.has(row.token)) return;
    const {queueId, fileId, index, library} = review;
    let target;
    if (library) {
      if (dialog.service !== "sonarr" || dialog.queueId || !row.replace_library) return;
      target = {replace_library: true};
    } else if (fileId != null) {
      if (row.replace_file?.id !== fileId) return;
      target = {replace_file_id: fileId};
    } else {
      if (!row.replace_options?.some(item => item.id === queueId)) return;
      target = {replace_queue_id: queueId};
    }
    this._pending.add(row.token);
    dialog.replacing = true;
    review.error = null;
    this._render({live: true});
    try {
      const result = await this._ws("action", {action: "grab", service: dialog.service, token: row.token, ...target});
      this._sent.add(row.token);
      for (const release of dialog.rows) {
        if (queueId != null && release.replace_options) release.replace_options = release.replace_options.filter(item => item.id !== queueId);
        if (fileId != null && release.replace_file?.id === fileId) delete release.replace_file;
      }
      if (dialog.replacement === review) dialog.replacement = null;
      const message = result?.warning || (library ? "Replacement requested in Sonarr. Follow the download and import in Activity." :
        dialog.service === "sonarr" ? "Replacement sent to Sonarr." :
        fileId != null ? "Replacement queued in Radarr." : "Replacement sent to Radarr.");
      dialog.replacementNotice = {index, message, warning: Boolean(result?.warning)};
      if (this._dialog !== dialog) this._notify(message, Boolean(result?.warning));
    } catch (error) {
      review.error = error.message || "Could not request the replacement.";
      if (this._dialog !== dialog) this._notify(review.error, true);
    } finally {
      dialog.replacing = false;
      this._pending.delete(row.token);
      if (this._dialog === dialog) this._render({live: true});
    }
  }
  _openQueueImport(queueId) {
    const service = this._page;
    if (!["radarr", "sonarr"].includes(service) || !this._manage() || !this._service(service)?.connected) return;
    const queued = this._serviceData(service).queue?.rows?.find(row => row.id === queueId);
    if (!queued?.can_import || !Number.isInteger(queued.media_id) || queued.media_id < 1) return;
    ++this._dialogSeq;
    this._dialog = {kind: "replacement-import", row: {...queued, id: queued.media_id}, service, queueId};
    return this._loadReplacementImports();
  }
  _openReplacementImports() {
    const movie = this._dialog;
    if (movie?.kind !== "library" || movie.service !== "radarr" || !this._manage()) return;
    ++this._dialogSeq;
    this._dialog = {kind: "replacement-import", row: movie.row, service: "radarr"};
    return this._loadReplacementImports();
  }
  async _loadReplacementImports() {
    const dialog = this._dialog;
    if (dialog?.kind !== "replacement-import" || dialog.loading || dialog.importing || !this._manage()) return;
    dialog.loading = true;
    dialog.selection = null;
    dialog.choices = [];
    dialog.error = null;
    dialog.messages = [];
    this._render({live: true});
    try {
      const media_id = dialog.row.id;
      if (dialog.queueId) {
        const {choices, messages} = await this._ws("data", {kind: `${dialog.service}_queue_imports`, media_id, queue_id: dialog.queueId});
        dialog.choices = choices;
        dialog.messages = messages;
      } else {
        dialog.choices = await this._ws("data", {kind: "radarr_replacement_imports", media_id});
      }
    } catch (error) { dialog.error = error.message || "Could not check the completed download."; }
    finally {
      dialog.loading = false;
      if (this._dialog === dialog) this._render({live: true});
    }
  }
  async _importReplacement() {
    const dialog = this._dialog;
    const choice = dialog?.choices?.[dialog.selection];
    if (dialog?.kind !== "replacement-import" || !choice || dialog.importing || dialog.submitted || !this._manage() ||
        !this._service(dialog.service)?.connected) return;
    const tv = dialog.service === "sonarr";
    const name = tv ? "Sonarr" : "Radarr";
    const generation = this._generation;
    dialog.importing = true;
    dialog.error = null;
    this._render({live: true});
    try {
      await this._ws("action", {action: "import_replacement", token: choice.token, ...(tv ? {service: "sonarr"} : {})});
      if (generation === this._generation) delete this._libraries[dialog.service];
      dialog.submitted = `Import sent to ${name}. You can follow it in Activity.`;
      if (this._dialog !== dialog) this._notify(dialog.submitted);
    } catch (error) {
      dialog.error = error.message || `Could not send this import to ${name}.`;
      if (this._dialog !== dialog) this._notify(dialog.error, true);
    } finally {
      dialog.selection = null;
      dialog.importing = false;
      if (this._dialog === dialog) this._render({live: true});
    }
  }
  async _action(key,payload,success){
    if(this._pending.has(key)||this._sent.has(key))return;
    const generation = this._generation;
    if (payload.action === "refresh") {
      this._playbackPosters.clear();
      this._posterRetryAt.clear();
    }
    this._pending.add(key);this._render();
    try {
      await this._ws("action", payload);
      if (generation !== this._generation) return;
      if (payload.action === "grab" || payload.action === "feed_grab") this._sent.add(key);
      this._notify(success);
      if (payload.action === "refresh") {
        await this._loadFeed(true);
        if (generation !== this._generation) return;
        this._libraries = {};
        this._libraryRootFolders = {};
        this._loadingLibraries = new Map();
        if (Object.hasOwn(this._managerTabs, this._page)) this._loadLibrary(this._page, true);
        if (this._page === "jellyfin") {
          await Promise.all([this._loadJellyfinOptions(), this._loadJellyfinPage(this._jellyfinLibrary.page?.offset || 0)]);
        }
        if (this._page === "seerr" && this._explore) await this._loadExplore(true);
        if (this._playbackStats) await this._openPlaybackStats();
        await this._loadJellyfinResume(true);
        if(this._homeLibraryEnabled()) await loadHomeLibrary(this,true);
      }
    }
    catch(e){
      if (generation !== this._generation) return;
      const error = e.message || "The action failed.";
      const release = payload.action === "grab" && this._dialog?.kind === "releases" &&
        this._dialog.rows?.find(row => row.token === key);
      if (release) release.grabError = error;
      else this._notify(error, true);
    }
    finally{if(generation === this._generation){this._pending.delete(key);this._render();}}
  }
  _notify(text,error=false){this._toast={text,error};clearTimeout(this._toastTimer);this._toastTimer=setTimeout(()=>{this._toast=null;this._render({live:true});},error?10000:4500);this._render({live:true});}
  _click(event){
    const el=event.target.closest?.("[data-action]");if(!el||el.disabled)return;
    const a=el.dataset.action;
    if(a?.startsWith("home-"))return cinemaAction(this,el,a);
    if (a === "nav") {
      if (el.dataset.page === "seerr" && this._page === "seerr" && this._explore) this._closeExplore();
      else this._nav(el.dataset.page);
    }
    else if (a === "overview-scroll") scrollOverviewShelf(el);
    else if (a === "overview-activity") {
      const page = el.dataset.page;
      if (!Object.hasOwn(this._managerTabs, page) || !this._canSeeTab(page)) return;
      this._managerTabs[page] = "activity";
      this._nav(page);
    }
    else if(a==="clear-input")this._clearInput(el.previousElementSibling);
    else if(a==="retry")this._connect();
    else if(a==="refresh")this._action("refresh",{action:"refresh"},"Refreshing your services.");
    else if (a === "playback-activity") {
      this._playbackStats = null;
      this._render({live: true});
    }
    else if (a === "playback-stats" || a === "stats-retry") {
      if (!this._playbackStats || a === "stats-retry") return this._openPlaybackStats();
    }
    else if (a?.startsWith("stats-") && this._playbackStats?.rows) {
      const stats = this._playbackStats;
      if (a === "stats-days" && PLAYBACK_PERIODS.includes(Number(el.dataset.days))) {
        stats.days = Number(el.dataset.days);
        stats.limit = 10;
      } else if (a === "stats-viewer") {
        const viewer = Number(el.dataset.viewer);
        stats.viewer = viewer !== stats.viewer && stats.rows.some(row => row.viewer === viewer) ? viewer : null;
        stats.limit = 10;
      } else if (a === "stats-more") stats.limit += 10;
      this._render({live: true});
    }
    else if(a==="torrent-filter"){this._torrentFilter=el.dataset.filter;this._render();}
    else if(a==="torrent")this._action(`torrent:${el.dataset.hash}`,{action:"torrent",torrent_action:el.dataset.control,torrent_hash:el.dataset.hash},`Torrent ${el.dataset.control==="pause"?"paused":"resumed"}.`);
    else if (a === "toggle-torrent-selection" && this._page === "qbittorrent" && this._manage()) {
      this._torrentSelection = this._torrentSelection ? null : new Set();
      this._render({live: true});
    }
    else if (a === "toggle-shown-torrents") this._toggleShownTorrents();
    else if (a === "control-selected-torrents") return this._controlSelectedTorrents(el.dataset.control);
    else if (a === "review-selected-torrent-delete") this._reviewTorrentDeletion(this._torrentSelection);
    else if(a==="review-torrent-delete" && !this._pending.has(`torrent:${el.dataset.hash}`))this._reviewTorrentDeletion([el.dataset.hash]);
    else if(a==="confirm-torrent-delete")return this._deleteTorrent();
    else if(a==="manager-tab"){this._managerTabs[this._page]=el.dataset.tab;this._libraryQuery="";this._render();if(el.dataset.tab!=="activity")this._loadLibrary(this._page);}
    else if (a === "manager-category") return this._selectManagerCategory(el.dataset.category);
    else if (a === "manager-recent" && this._libraryFilters[this._page]) {
      const filters = this._libraryFilters[this._page];
      if (filters.recentlyAdded) delete filters.recentlyAdded;
      else filters.recentlyAdded = true;
      this._render({live: true});
    }
    else if (a === "open-queue-import") return this._openQueueImport(Number(el.dataset.queueId));
    else if (a === "find-queue-releases") {
      const queued = this._serviceData(this._page).queue?.rows?.find(row => row.id === Number(el.dataset.queueId));
      if (queued) return this._findLibraryReleases({queued});
    }
    else if (a === "queue-episode" || a === "queue-season") {
      const d = this._dialog;
      if (d?.kind !== "releases" || !d.queueId || d.service !== "sonarr" || this._page !== d.service ||
          d.replacing || d.replacementNotice || ((a === "queue-season") === (d.seasonNumber != null) && !d.error)) return;
      return this._findLibraryReleases({queued: d.row, seasonNumber: a === "queue-season" ? d.row.season_number : null});
    }
    else if (a === "toggle-library-filters" && this._libraryFilters[this._page]) {
      if (this._expandedLibraryFilters.has(this._page)) this._expandedLibraryFilters.delete(this._page);
      else this._expandedLibraryFilters.add(this._page);
      this._render({live: true});
    }
    else if (a === "reset-library-filters" && this._libraryFilters[this._page]) {
      this._libraryFilters[this._page] = {};
      this._render({live: true});
    }
    else if(a==="reload-library")this._loadLibrary(this._page,true);
    else if(a==="library-item")this._openLibrary(this._visibleLibrary[Number(el.dataset.index)],this._page);
    else if(a==="jellyfin-view" && Object.hasOwn(this._jellyfinLibraries, el.dataset.mediaType)){
      this._jellyfinView = el.dataset.mediaType;
      this._render({live: true});
    }
    else if(a==="jellyfin-category")return this._selectJellyfinCategory(el.dataset.category);
    else if (a === "toggle-jellyfin-filters") {
      const state = this._jellyfinLibrary;
      state.filtersOpen = !state.filtersOpen;
      this._render({live: true});
    }
    else if (a === "reset-jellyfin-filters") {
      Object.assign(this._jellyfinLibrary, {libraryId: "", genreId: "", sort: "title"});
      return this._loadJellyfinPage();
    }
    else if (a === "jellyfin-recent") {
      const state = this._jellyfinLibrary;
      state.recentlyAdded = !state.recentlyAdded;
      return this._loadJellyfinPage();
    }
    else if(a==="jellyfin-page")return this._loadJellyfinPage(Number(el.dataset.offset));
    else if(a==="jellyfin-retry") {
      this._loadJellyfinOptions();
      return this._loadJellyfinPage(this._jellyfinLibrary.page?.offset || 0);
    }
    else if(a==="jellyfin-movie")return this._openJellyfinMovie(this._jellyfinLibrary.page?.movies?.find(movie => movie.id === el.dataset.itemId));
    else if (a === "jellyfin-movie-retry" && ["jellyfin-movie", "jellyfin-resume"].includes(this._dialog?.kind)) {
      return this._loadJellyfinMovie(this._dialog);
    }
    else if(a==="jellyfin-show")return this._openJellyfinShow(this._jellyfinLibrary.page?.shows?.find(show => show.id === el.dataset.itemId));
    else if (a === "jellyfin-show-panel" && this._dialog?.kind === "jellyfin-show" && ["info", "episodes"].includes(el.dataset.panel)) {
      this._dialog.showPanel = el.dataset.panel;
      this._render({live: true});
    }
    else if(a==="jellyfin-show-retry" && this._dialog?.kind==="jellyfin-show")return this._openJellyfinShow(this._dialog.row);
    else if(a==="jellyfin-episodes-retry" && this._dialog?.kind==="jellyfin-show")return this._loadJellyfinEpisodes(this._dialog, this._dialog.seasonId);
    else if(a==="jellyfin-resume")return this._openJellyfinResume(this._jellyfinResume.items?.find(item => item.id === el.dataset.itemId));
    else if(a==="jellyfin-refresh-resume")return this._loadJellyfinResume(true);
    else if(a==="jellyfin-play-episode" && this._dialog?.kind==="jellyfin-show"){
      const {episodes, nextEpisode, nextEpisodeProfile} = this._dialog;
      const episode = episodes?.find(item => item.id === el.dataset.itemId) ||
        (nextEpisode?.id === el.dataset.itemId && nextEpisodeProfile === this._tvSettings().jellyfin_resume_profile ? nextEpisode : null);
      if (episode) return this._playOnTv(episode);
    }
    else if (["seerr-requests", "my-requests", "track-request"].includes(a) && this._canRequest()) {
      const personal = !this._manage() || a !== "seerr-requests";
      if (a === "track-request") {
        if (!this._dialog?.tracked || !this._canSeeTab("seerr")) return;
        this._closeDialog();
        this._page = "seerr";
      } else if (this._requests?.personal === personal) return;
      this._resetSearch();
      this._explore = null;
      this._requests = null;
      return this._loadRequests({personal});
    }
    else if (a === "request-play" && this._requests?.personal && this._canRequest() && !this._requests.error && !this._requests.loading) {
      const row = this._requests.rows.find(item => item.request_id === Number(el.dataset.requestId));
      if (row?.progress?.stage !== "ready" || !/^[a-f0-9]{32}$/.test(row.progress.item_id) ||
          !this._canSeeTab("jellyfin") || !this._service("jellyfin") || this._pending.has("play-on-tv")) return;
      const item = {id: row.progress.item_id, title: row.title, year: row.year, poster: row.poster, media_type: row.media_type};
      if (row.media_type === "tv") return this._openJellyfinShow(item, row.progress.season);
      if (!this._canPlayOnTv()) return;
      this._openJellyfinMovie(item);
      if (this._dialog?.row === item) return this._playOnTv();
    }
    else if (a === "seerr-discover" && this._requests) {
      this._requests = null;
      this._render({live: true});
    }
    else if (a === "requests-refresh" && this._requests && !this._requests.loading) return this._loadRequests();
    else if (a === "requests-page" && this._requests && !this._requests.loading) {
      const page = Number(el.dataset.page);
      if (!Number.isInteger(page) || page < 1 || page > this._requests.pages) return;
      const history = this.shadowRoot.querySelector(".request-history");
      history?.scrollIntoView({block: "start", behavior: "instant"});
      history?.focus({preventScroll: true});
      return this._loadRequests({page});
    }
    else if (["request-details", "request-more"].includes(a) && this._requests && this._canRequest()) {
      const row = this._requests.rows[Number(el.dataset.index)];
      if (row) return this._openMedia(row, a === "request-more" && row.media_type === "tv");
    }
    else if (a === "discover-type") return this._openExplore(el.dataset.kind);
    else if (a === "discover-back" && this._explore) this._closeExplore();
    else if (a === "explore-type" && this._explore && Object.hasOwn(DISCOVER_TYPES, el.dataset.kind)) {
      this._explore.type = el.dataset.kind;
      this._explore.page = 1;
      this._render({live: true});
      return this._loadExplore();
    }
    else if (a === "toggle-explore-filters" && this._explore) {
      this._explore.filtersOpen = !this._explore.filtersOpen;
      this._render({live: true});
    }
    else if (a === "reset-explore-filters" && this._explore) {
      this._explore.filters = {};
      this._explore.page = 1;
      this._render({live: true});
    }
    else if (a === "retry-explore" && this._explore) return this._loadExplore(true);
    else if (a === "explore-page" && this._explore) {
      const page = Number(el.dataset.page);
      if (!Number.isInteger(page) || page < 1 || page > explorePagination(this._config).maxPages) return;
      this._explore.page = page;
      this._render({live: true});
      const results = this.shadowRoot.querySelector("#explore-results");
      results?.scrollIntoView({block: "start", behavior: "instant"});
      results?.focus({preventScroll: true});
    }
    else if(a==="search-type"){this._searchType=el.dataset.kind;this._render();}
    else if(a==="search-page")this._runSearch(Number(el.dataset.page));
    else if(a==="media"){
      const popular = this._serviceData("seerr");
      const rows = {
        search: this._searchData?.results, "popular-movie": popular.movies, "popular-tv": popular.tv,
        "explore-movie": this._explore?.catalogues.movie?.rows, "explore-tv": this._explore?.catalogues.tv?.rows,
      }[el.dataset.source];
      const row=rows?.[Number(el.dataset.index)];if(row)this._openMedia(row);
    }
    else if(a==="feed-category"){
      this._feedCategory=el.dataset.category;
      this._feedFilters.groups=[];
      this._loadFeed();
      this._render({live:true});
    }
    else if(a==="retry-releases")return this._loadFeed(true);
    else if(a==="edit-releases" && this._manage()){
      this._feedHelp=!this._feedHelp;
      this._render({live:true});
    }
    else if(a==="clear-feed"){
      this._feedFilters={indexer:"",language:"",groups:[]};
      this._render({live:true});
    }
    else if(a==="filter-toggle")this._filterOpen=!this._filterOpen;
    else if(a==="feed-copy-title")return this._copyFeedTitle(el.dataset.title);
    else if (a === "feed-seerr") return this._openFeedTitle(Number(el.dataset.index));
    else if (a === "feed-page") return this._searchFeed(Number(el.dataset.page));
    else if (a === "feed-match" && this._dialog?.kind === "feed-search" && this._canRequestFeed() && this._service("seerr").connected) {
      const row = this._dialog.rows?.[Number(el.dataset.index)];
      if (row) return this._openMedia(row, false, this._dialog);
    }
    else if (a === "feed-back" && this._dialog?.feedSearch && !this._dialog.sending) {
      ++this._dialogSeq;
      this._dialog = this._dialog.feedSearch;
      this._render({live: true});
    }
    else if (a === "feed-grab" && this._canGrabFeed()) {
      const row = this._visibleFeed?.[Number(el.dataset.index)];
      const service = feedManager(this._feedCategory, this._animationManager);
      if (row?.id && this._service(service)?.connected) return this._action(feedKey(row),
        {action: "feed_grab", category: this._feedCategory, indexer_id:row.indexer_id, release_id: row.id, service}, `Release sent to ${service}.`);
    }
    else if(a==="close-dialog")this._closeDialog();
    else if (a === "send-request") return this._sendRequest();
    else if (a === "retry-request-options") return this._loadOptions4k(this._dialog?.is4k);
    else if(a==="play-on-tv")return this._playOnTv();
    else if(a==="tv-power")return this._showTvPowerPrompt(true);
    else if(a==="tv-power-cancel")return this._showTvPowerPrompt(false);
    else if(a==="tv-power-confirm")return this._controlTvPlayback("turn_off");
    else if(a==="tv-playback-control")return this._controlTvPlayback(el.dataset.control);
    else if(a==="tv-volume")return this._controlTvVolume(el.dataset.control);
    else if(a==="find-library-releases")return this._findLibraryReleases();
    else if(a==="episode-releases" && this._dialog?.kind==="episodes") {
      const episode = this._dialog.rows?.find(item => item.id === Number(el.dataset.episodeId));
      if (episode) return this._findLibraryReleases({episode});
    }
    else if(a==="season-releases" && this._dialog?.kind==="episodes" && this._dialog.seasonNumber != null) {
      return this._findLibraryReleases({seasonNumber: this._dialog.seasonNumber});
    }
    else if(a==="back-sonarr-picker" && this._dialog?.picker) {
      ++this._dialogSeq;
      this._dialog = this._dialog.picker;
      this._render();
    }
    else if (a === "edit-title" || a === "reload-title-options") return this._editTitle();
    else if (a === "save-title") return this._saveTitle();
    else if (a === "back-library" && this._dialog && !this._dialog.saving) return this._openLibrary(this._dialog.row, this._dialog.service);
    else if (["movie-files-retry", "episode-files-retry"].includes(a) && this._dialog?.kind === "library") {
      return this._loadLibraryFiles(this._dialog);
    }
    else if(a==="select-file-delete")this._reviewFileDeletion(Number(el.dataset.fileId));
    else if(a==="cancel-file-delete" && this._dialog?.confirmFile){this._dialog.confirmFile=null;this._render({live:true});}
    else if(a==="confirm-file-delete")this._deleteMovieFile();
    else if (a === "release-indexer" && this._dialog?.kind === "releases") {
      const dialog = this._dialog;
      const name = el.dataset.indexer;
      if (!releaseIndexers(dialog.rows || []).includes(name)) return;
      const selected = dialog.releaseIndexers ?? new Set();
      if (selected.has(name)) selected.delete(name);
      else selected.add(name);
      dialog.releaseIndexers = selected.size ? selected : null;
      dialog.grabReview = null;
      this._render({live: true});
    }
    else if (a === "all-release-indexers" && this._dialog?.kind === "releases") {
      this._dialog.releaseIndexers = null;
      this._dialog.grabReview = null;
      this._render({live: true});
    }
    else if(a==="review-release-replace")this._reviewReleaseReplacement(Number(el.dataset.index));
    else if(a==="cancel-release-replace" && this._dialog?.replacement && !this._dialog.replacing){this._dialog.replacement=null;this._render({live:true});}
    else if(a==="confirm-release-replace")return this._replaceRelease();
    else if(a==="open-replacement-imports")return this._openReplacementImports();
    else if(a==="reload-replacement-imports")return this._loadReplacementImports();
    else if(a==="review-import-replacement" && this._dialog?.kind==="replacement-import" && this._dialog.choices?.[Number(el.dataset.index)]){
      this._dialog.selection=Number(el.dataset.index);this._render({live:true});
    }
    else if(a==="cancel-import-replacement" && this._dialog?.kind==="replacement-import"){
      this._dialog.selection=null;this._render({live:true});
    }
    else if(a==="confirm-import-replacement")return this._importReplacement();
    else if (a === "grab-release" || a === "confirm-release-grab") {
      return this._grabRelease(Number(el.dataset.index), a === "confirm-release-grab");
    }
    else if (a === "cancel-release-grab" && this._dialog?.grabReview) {
      this._dialog.grabReview = null;
      this._render({live: true});
      this.shadowRoot.querySelector(`[data-action="grab-release"][data-index="${Number(el.dataset.index)}"]`)?.focus({preventScroll: true});
    }
  }
  _input(event){
    const el=event.target,type=el.dataset.input;
    if (this._previewTvRange(el)) return;
    if(type==="query"){
      this._searchSeq++;
      this._searching = false;
      this._setQuery(el.value);clearTimeout(this._searchTimer);
      if(this._page==="seerr")this._searchTimer=setTimeout(()=>this._runSearch(1,true),450);
    } else if (type === "feed-query" && this._dialog?.kind === "feed-search") {
      ++this._dialogSeq;
      Object.assign(this._dialog, {query: el.value, loading: false, error: null, rows: null, pages: 1});
      this._render({live: true});
    }else if(type==="jellyfin-query"){
      const state = this._jellyfinLibrary;
      state.query = el.value;
      state.request++;
      state.loading = true;
      state.error = null;
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(() => this._loadJellyfinPage(0, state), 350);
      this._render({live: true});
    }else if(type==="torrent-query"){this._torrentQuery=el.value;this._render();}
    else if(type==="library-query"){this._libraryQuery=el.value;this._render();}
  }
  _change(event){
    const el=event.target,type=el.dataset.change;
    if (type === "tv-audio" || type === "tv-subtitle") {
      if (el.disabled || el.value === "") return;
      return this._controlTvPlayback(type === "tv-audio" ? "set_audio" : "set_subtitle", Number(el.value), el.dataset.revision);
    }
    if (type === "tv-seek" || type === "tv-volume") {
      this._clearTvRange(el);
      if (el.disabled) return;
      return type === "tv-seek" ? this._controlTvPlayback("seek", el.valueAsNumber) : this._controlTvVolume("volume_set", el.valueAsNumber);
    }
    if (this._dialog?.kind === "library-edit" && ["title-root", "title-profile", "title-files"].includes(type)) {
      const d = this._dialog;
      if (d.saving || !d.options || !this._manage()) return;
      if (type === "title-root") {
        d.rootId = Number(el.value);
        d.fileChoice = "";
      } else if (type === "title-profile") d.profileId = Number(el.value);
      else d.fileChoice = el.value;
      this._render({live: true});
      return;
    }
    if(type==="entry"){this._chosenEntry=el.value;this._connect();}
    else if(type==="feed-indexer" || type==="feed-language"){
      if(type==="feed-indexer"){
        this._feedFilters.indexer=el.value;
        this._feedFilters.groups=[];
      }else this._feedFilters.language=el.value;
      this._render({live:true});
    }
    else if(type==="tracker"){
      const selected=new Set(this._feedFilters.groups);
      if(el.checked) selected.add(el.value);
      else selected.delete(el.value);
      this._feedFilters.groups=[...selected];
      this._render({live:true});
    }
    else if (type === "feed-mode" && this._manage() && this._canRequestFeed()) {
      this._directFeed = el.value === "direct";
      this._render({live: true});
    }
    else if(type==="animation-manager"){this._animationManager=el.value;this._render();}
    else if (type === "select-torrent" && this._torrentSelection && this._manage() && el.dataset.hash) {
      if (el.checked) this._torrentSelection.add(el.dataset.hash);
      else this._torrentSelection.delete(el.dataset.hash);
      this._render({live: true});
    }
    else if (type === "torrent-delete-files" && this._dialog?.kind === "torrent-delete" && !this._dialog.deleting) {
      this._dialog.deleteFiles = el.checked;
      this._render({live: true});
    }
    else if (type === "requests-filter" && this._requests && ["type", "status", "sort"].includes(el.dataset.filter)) {
      return this._loadRequests({[el.dataset.filter]: el.value, page: 1});
    }
    else if (type === "explore-filter" && this._explore) {
      const {filters} = this._explore;
      const key = el.dataset.filter;
      if (el.value) filters[key] = el.value;
      else delete filters[key];
      this._explore.page = 1;
      this._render({live: true});
    }
    else if (type === "jellyfin-library" || type === "jellyfin-genre" || type === "jellyfin-sort") {
      const field = {"jellyfin-library": "libraryId", "jellyfin-genre": "genreId", "jellyfin-sort": "sort"}[type];
      this._jellyfinLibrary[field] = el.value;
      return this._loadJellyfinPage();
    }
    else if (type === "jellyfin-season" && this._dialog?.kind === "jellyfin-show") return this._loadJellyfinEpisodes(this._dialog, el.value);
    else if (type === "library-filter" && this._libraryFilters[this._page]) {
      const filters = this._libraryFilters[this._page];
      if (el.value) filters[el.dataset.filter] = el.value;
      else delete filters[el.dataset.filter];
      this._render({live: true});
    }
    else if (type === "request-4k") return this._loadOptions4k(el.checked);
    else if (this._dialog?.kind === "library" && this._dialog.service === "sonarr" &&
        (type === "file-season" || type === "file-episode")) {
      const dialog = this._dialog;
      const value = Number(el.value);
      if (type === "file-season" && dialog.fileSeasons?.has(value)) {
        dialog.fileSeason = value;
        dialog.episodeFileId = null;
      } else if (type === "file-episode" && dialog.fileSeasons?.get(dialog.fileSeason)?.some(choice => choice.file.id === value)) {
        dialog.episodeFileId = value;
      } else return;
      this._render({live: true});
    }
    else if (this._dialog?.kind === "episodes" && type === "sonarr-season") {
      const number = Number(el.value);
      if (this._dialog.rows?.some(episode => episode.season === number)) {
        this._dialog.seasonNumber = number;
        this._render({live: true});
      }
    } else if (this._dialog?.replacement && !this._dialog.queueId && !this._dialog.replacing && type === "replace-queue-item") {
      const review = this._dialog.replacement;
      const row = this._dialog.rows[review.index];
      const queueId = Number(el.value);
      if (row.replace_file && el.value === `file-${row.replace_file.id}`) {
        review.fileId = row.replace_file.id;
        review.queueId = null;
      } else if (row.replace_options?.some(item => item.id === queueId)) {
        review.fileId = null;
        review.queueId = queueId;
      }
      this._render({live: true});
    } else if (this._dialog?.kind === "releases" && ["release-quality", "release-type", "release-sort"].includes(type)) {
      const field = {"release-quality": "releaseQuality", "release-type": "releaseType", "release-sort": "releaseSort"}[type];
      this._dialog[field] = el.value;
      this._dialog.grabReview = null;
      this._render({live: true});
    }
    else if(this._dialog){
      if(type==="tv-movie"){this._dialog.tvMovie=el.value;this._render({live:true});}
      if(type==="profile")this._dialog.profile=el.value;
      if(type==="folder")this._dialog.folder=el.value;
      if (type === "season" && this._dialog.kind === "media") {
        const d = this._dialog, number = Number(el.value);
        if (d.sending || d.loading || !d.options?.seasons.includes(number)) return;
        if (el.checked) d.seasons.add(number);
        else d.seasons.delete(number);
        d.sent = false;
        d.error = null;
        this._render({live: true});
      }
    }
  }
}

if(!customElements.get("akurr-card"))customElements.define("akurr-card",AkurrCard);
window.customCards=window.customCards||[];
if(!window.customCards.some(c=>c.type==="akurr-card"))window.customCards.push({type:"akurr-card",name:"Akurr",description:"Your whole media stack in one place. Desktop sidebar and phone navigation.",preview:true});
