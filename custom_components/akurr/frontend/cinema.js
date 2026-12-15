import {esc, eta, icon, percent, safeUrl, JELLYFIN_POSTER_PATH} from "./helpers.js?v=0.2.0-beta.1";
import {episodeNumber, jellyfinPoster} from "./jellyfin-library.js?v=0.2.0-beta.1";
import {loadHomeLibrary} from "./home-library.js?v=0.2.0-beta.1";
import {isCinemaLayout} from "./overview-options.js?v=0.2.0-beta.1";

export function featureImage(row) {
  return JELLYFIN_POSTER_PATH.test(row.poster || "") ? row.poster : safeUrl(row.poster);
}

const homeIcons = {
  home:'<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  library:'<path d="M4 4v16M9 4v16M14 5l5 15"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5Z"/>',
  more:'<path stroke-width="3.3" d="M5 12h.1m6.9 0h.1m6.9 0h.1"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4m0-4v.15"/>',
  requests:'<rect x="4" y="5" width="16" height="16" rx="3"/><rect x="9" y="3" width="6" height="4" rx="1" fill="var(--om-bg)"/><path d="m8 14 2.5 2.5L16 11"/>',
  back:'<path d="m14 6-6 6 6 6"/>', forward:'<path d="m10 6 6 6-6 6"/>',
  watch:'<path d="M7 4v16l13-8Z" fill="currentColor" stroke="none"/>'
};
function homeIcon(kind) {
  return homeIcons[kind] ? `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${homeIcons[kind]}</svg>` : icon(kind);
}
function homeBrand() {
  return `<span class="cine-brand"><svg width="35" height="34" viewBox="0 0 40 38" aria-hidden="true"><path fill="currentColor" d="M1 34 15.6 4c1.8-3.6 6.7-3.6 8.6 0L39 34H29L19.9 14.5 10.5 34Z"/><path fill="currentColor" d="M17 24.5 26 30l-9 5.5Z"/></svg>Akurr</span>`;
}
const homeNav = [
  ["overview","Home","home"],["jellyfin","Library","library"],["seerr","Discover","compass"],["qbittorrent","Downloads","download"],
  ["radarr","Movies","film"],["sonarr","TV shows","tv"],["prowlarr","Releases","spark"],["jellystat","Playback","equalizer"],
];
export function cinemaSidebar(card,pages,page,connected,total){
  const available=homeNav.filter(([key])=>pages.some(item=>item.id===key));
  const main=available.slice(0,available.length>5?4:5), rest=available.slice(main.length);
  const item=([key,title,glyph])=>`<button type="button" class="cine-nav-item" data-action="nav" data-page="${key}" ${page.id===key?'aria-current="page"':""}>
    ${homeIcon(glyph)}<span>${title}</span>${key!=="overview" && !card._service(key)?.connected ? '<i class="dot offline" title="Offline"></i>':""}</button>`;
  const more=rest.length ? `<details class="cine-more" data-preserve-open>
    <summary class="cine-nav-item ${rest.some(([k])=>page.id===k)?"selected":""}">${homeIcon("more")}<span>More</span></summary>
    <div>${rest.map(item).join("")}</div></details>`:"";
  return `<aside class="cine-side">
    <div class="cine-desk">${homeBrand()}<nav aria-label="Media services">${available.map(item).join("")}</nav>
      <div class="cine-health"><i class="dot ${connected===total?"online":"offline"}"></i>${connected} of ${total} online</div></div>
    <nav class="cine-phone" aria-label="Media services">${main.map(item).join("")}${more}</nav>
  </aside>`;
}
export function cinemaHeading(card,search) {
  const request = card._canRequest() && card._canSeeTab("seerr") && card._service("seerr");
  return `<header class="cine-head">
    <h1>${esc(card._config.title && card._config.title!=="Akurr" ? card._config.title : "Home")}</h1>${homeBrand()}
    ${search}
    <div class="cine-head-actions">
      ${request?`<button class="cine-btn" data-action="home-requests">${homeIcon("requests")} My requests</button>`:""}
      ${card._manage()?`<button class="cine-icon-btn" data-action="refresh" title="Refresh services" aria-label="Refresh services" ${card._pending.has("refresh")?"disabled":""}>${icon("refresh",card._pending.has("refresh")?"spin":"")}</button>`:""}
    </div>
  </header>`;
}
function featuredItems(card) {
  if(card._showResume() && card._jellyfinResume.items?.length) return card._jellyfinResume.items;
  if(card._showOverviewSection("popular_movies","seerr")) return (card._serviceData("seerr").movies||[]).slice(0,2);
  return [];
}
export function renderFeatured(card) {
  if(card._showResume() && !card._jellyfinResume.loadedAt && !card._jellyfinResume.items?.length) return '<div class="cine-feature loading">Loading Continue Watching…</div>';
  const notice = card._showResume() && card._jellyfinResume.error ? `<div class="jellyfin-warning" role="status">${esc(card._jellyfinResume.error)} <button class="button" data-action="jellyfin-refresh-resume">Retry</button></div>` : "";
  const items = featuredItems(card);
  if(!items.length) return notice;
  const index = card._featuredIndex % items.length, row = items[index];
  const personal = card._showResume() && card._jellyfinResume.items?.length;
  const title = row.series || row.title;
  const art = card._featureImage(row);
  const metadata = [row.series ? episodeNumber(row) : row.year, row.series?row.title:row.minutes?eta(row.minutes*60):"", row.genres?.[0], Number.isFinite(row.rating)? "★ "+row.rating.toFixed(1):""].filter(Boolean);
  const position = percent(row.progress);
  const remain = row.minutes && Number.isFinite(row.played_seconds) ? Math.max(0,row.minutes*60-row.played_seconds) : null;
  const progress = personal && row.progress == null ? `<div class="cine-progress"><span>${esc(eta(row.played_seconds))} watched</span></div>` : personal ? `<div class="cine-progress">
    <div role="progressbar" aria-label="Watched" aria-valuenow="${position}" aria-valuemin="0" aria-valuemax="100"><span style="width:${position}%"></span></div>
    <span>${remain===null?Math.round(position)+"% watched":eta(remain)+" left"}</span></div>` : "";
  const actions = personal ? `${card._canPlayOnTv()?`<button class="cine-btn primary" data-action="home-resume" data-item-id="${esc(row.id)}" ${card._pending.has("play-on-tv") || !card._service("jellyfin")?.connected?"disabled":""}>${homeIcon("watch")} Resume</button>`:""}
    <button class="cine-btn" data-action="jellyfin-resume" data-item-id="${esc(row.id)}">${homeIcon("info")} Details</button>`:
    `<button class="cine-btn primary" data-action="media" data-source="popular-movie" data-index="${index}">${homeIcon("info")} View details</button>`;
  return notice + `<section class="cine-feature" aria-label="${personal?"Continue Watching":"Popular movies"}" data-live-key="cinema-feature">
    ${art ? `<img class="cine-landscape" src="${esc(art)}" alt="" referrerpolicy="no-referrer" draggable="false">` : ""}
    <div class="cine-copy" aria-live="polite">
      <div class="cine-kicker"><span></span>${personal?"Continue Watching":"Popular movies"}</div>
      <h2>${esc(title)}</h2>
      <div class="cine-meta">${metadata.map(esc).join("<i></i>")}</div>
      ${progress}
      <div class="cine-buttons">${actions}</div>
    </div>
    ${items.length>1 ? `<div class="cine-controls">
      <button class="cine-icon-btn" data-action="home-step" data-step="-1" aria-label="Previous featured title">${homeIcon("back")}</button>
      <span aria-label="Title ${index+1} of ${items.length}">${index+1} / ${items.length}</span>
      <button class="cine-icon-btn" data-action="home-step" data-step="1" aria-label="Next featured title">${homeIcon("forward")}</button>
    </div>`:""}
  </section>`;
}
export function renderLatest(card) {
  if(!card._homeLibraryEnabled()) return "";
  const home=card._homeLibrary, key=home.type, shelf=home[key], tv=key==="tv";
  const label=tv?"TV shows":"movies";
  let contents;
  if(!card._service("jellyfin").connected) contents='<div class="cine-loading">Jellyfin is offline.</div>';
  else if(shelf.error) contents=`<div class="cine-loading">${esc(shelf.error)} <button class="cine-btn" data-action="home-retry">Retry</button></div>`;
  else if(!shelf.items.length) contents=`<div class="cine-loading">${shelf.loadedAt?"No "+label+" found":"Loading "+label+"…"}</div>`;
  else contents=`<div class="overview-rail cine-rail" data-scroll="recent-${key}">${shelf.items.map(item=>
    `<button class="cine-tile" data-action="home-item" data-item-id="${esc(item.id)}" data-live-key="new-${esc(item.id)}">
        ${jellyfinPoster(item)}<strong>${esc(item.title)}</strong><small>${esc([item.year, item.genres?.[0]].filter(Boolean).join(" · "))}</small>
     </button>`).join("")}</div>`;
  return `<section class="overview-shelf cine-recent" data-live-key="new-shelf">
    <div class="cine-row">
      <h2>Recently added</h2>
      <div class="cine-filter" aria-label="Recently added media">
        <button data-action="home-type" data-kind="movie" aria-pressed="${!tv}">Movies</button>
        <button data-action="home-type" data-kind="tv" aria-pressed="${tv}">TV shows</button>
      </div>
      ${shelf.items.length>1?`<div class="cine-row-nav">
        <button class="cine-icon-btn" data-action="overview-scroll" data-direction="back" aria-label="Previous ${label}">${homeIcon("back")}</button>
        <button class="cine-icon-btn" data-action="overview-scroll" data-direction="forward" aria-label="More ${label}">${homeIcon("forward")}</button>
      </div>`:""}
    </div>${contents}</section>`;
}
export function cinemaAction(card,el,a) {
  if(card._page!=="overview" || !isCinemaLayout(card._config)) return;
  if(a==="home-step"){
    const items=featuredItems(card);
    if(items.length && Math.abs(Number(el.dataset.step))===1) card._featuredIndex=(card._featuredIndex+Number(el.dataset.step)+items.length)%items.length;
    return card._render({live:true});
  }
  if(a==="home-requests" && card._canRequest() && card._canSeeTab("seerr") && card._service("seerr")){
    card._resetSearch();
    card._explore=null;
    card._page="seerr";
    return card._loadRequests({personal:true});
  }
  if(a==="home-resume" && card._canPlayOnTv() && card._showResume() && card._service("jellyfin")?.connected && !card._pending.has("play-on-tv")){
    const item=card._jellyfinResume.items?.find(i=>i.id===el.dataset.itemId);
    if(!item)return;
    card._openJellyfinResume(item);
    if(card._dialog?.row===item)return card._playOnTv();
    return;
  }
  if(!card._homeLibraryEnabled())return;
  const home=card._homeLibrary;
  if(a==="home-retry")return loadHomeLibrary(card,true);
  if(a==="home-type" && ["tv","movie"].includes(el.dataset.kind)) {
    home.type=el.dataset.kind;
    card._render({live:true});
  }
  if(a==="home-item" && card._service("jellyfin")?.connected){
    const row=home[home.type].items.find(i=>i.id===el.dataset.itemId);
    if(row)return home.type==="movie"?card._openJellyfinMovie(row):card._openJellyfinShow(row);
  }
}

export function connectCinemaGestures(card) {
  let swipeOrigin;
  card.shadowRoot.addEventListener("pointerdown",event=>{
    swipeOrigin=null;
    const feature=event.target.closest(".cine-feature");
    if(!isCinemaLayout(card._config) || !feature || event.target.closest("button") || !event.isPrimary || event.button!==0)return;
    swipeOrigin={id:event.pointerId,x:event.clientX,y:event.clientY};
    feature.setPointerCapture(event.pointerId);
  });
  card.shadowRoot.addEventListener("pointercancel",()=>{swipeOrigin=null});
  card.shadowRoot.addEventListener("pointerup",event=>{
    if(!swipeOrigin || event.pointerId!==swipeOrigin.id)return;
    const dx=event.clientX-swipeOrigin.x,dy=event.clientY-swipeOrigin.y;
    swipeOrigin=null;
    if(Math.abs(dx)>=42 && Math.abs(dx)>Math.abs(dy)*1.5)cinemaAction(card,{dataset:{step:dx<0?1:-1}},"home-step");
  });
  card.shadowRoot.addEventListener("click", event => {
    if (isCinemaLayout(card._config) && !event.target.closest?.(".cine-more summary")) {
      card.shadowRoot.querySelector(".cine-more[open]")?.removeAttribute("open");
    }
  });
}
