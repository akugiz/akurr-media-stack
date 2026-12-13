export const TV_SKIP_SETTINGS = {jellyfin_skip_back_seconds: 10, jellyfin_skip_forward_seconds: 30};

export function tvSkipSetting(config, key) {
  const value = config?.[key];
  const seconds = typeof value === "string" ? Number(value) : value;
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : TV_SKIP_SETTINGS[key];
}

export const PAGES = [
  {id:"overview", label:"Overview", short:"Home", icon:"grid", sub:"Your server at a glance"},
  {id:"qbittorrent", label:"qBittorrent", short:"Downloads", icon:"download", sub:"Downloads & transfers"},
  {id:"radarr", label:"Radarr", short:"Movies", icon:"film", sub:"Your movie library"},
  {id:"sonarr", label:"Sonarr", short:"TV", icon:"tv", sub:"Series & episodes"},
  {id:"seerr", label:"Seerr", short:"Discover", icon:"search", sub:"Find your next watch"},
  {id:"jellyfin", label:"Jellyfin", short:"Library", icon:"film", sub:"Jellyfin"},
  {id:"prowlarr", label:"Torrent.ai", short:"Releases", icon:"spark", sub:"Fresh from your indexer"},
  {id:"jellystat", label:"Playback", short:"Playback", icon:"play", sub:"Jellystat"},
];

export const TRACKER_GROUPS = {
  movies:{"Filmai":{33:"LT",34:"EN",32:"RU",43:"LT subs",72:"3D",31:"DVD"},"Filmai HD":{74:"LT",54:"EN",78:"RU"}},
  tv:{"Serialai":{58:"LT",42:"EN",59:"RU"},"Serialai HD":{79:"LT",56:"EN",84:"RU"}},
  animation:{"Animacija":{76:"LT",27:"EN",81:"RU",86:"3D",35:"Anime"},"Animacija HD":{80:"LT",52:"EN",85:"RU"}},
};

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

export const JELLYFIN_POSTER_PATH = /^\/api\/akurr\/[a-z0-9_-]+\/jellyfin\/posters\/[a-f0-9]{32}\?authSig=[a-z0-9._%-]+$/i;

export function safeUrl(value) {
  try {
    const url = new URL(value);
    if (!["http:","https:"].includes(url.protocol) || url.username || url.password) return "";
    if ([...url.searchParams.keys()].some(k=>/^(apikey|api_key|passkey|token|auth|sid)$/i.test(k))) return "";
    return url.href;
  } catch { return ""; }
}

export function bytes(value, speed=false) {
  if (!Number.isFinite(value)) return "—";
  const units = ["B","KiB","MiB","GiB","TiB"];
  let unit=0, size=Math.max(0,value);
  while(size>=1024 && unit<4) {size/=1024;unit++;}
  return `${size.toLocaleString(undefined,{maximumFractionDigits:unit?1:0})} ${units[unit]}${speed?"/s":""}`;
}

export function eta(value) {
  if (!Number.isFinite(value) || value<0 || value>=8640000) return "—";
  if (value<60) return "< 1 min";
  if (value<3600) return `${Math.ceil(value/60)} min`;
  if (value<86400) return `${Math.floor(value/3600)}h ${Math.floor(value%3600/60)}m`;
  return `${Math.floor(value/86400)}d ${Math.floor(value%86400/3600)}h`;
}

export function age(value) {
  const date = typeof value==="number" ? value*1000 : Date.parse(value);
  if (!Number.isFinite(date)) return "";
  const mins=Math.max(0,Math.floor((Date.now()-date)/60000));
  if (mins<1) return "Just now";
  if (mins<60) return `${mins} min ago`;
  if (mins<1440) return `${Math.floor(mins/60)} h ago`;
  return `${Math.floor(mins/1440)} d ago`;
}

export function mediaStatus(status) {
  return ({2:"Requested",3:"Processing",4:"Partly available",5:"Available"})[status] || "Not requested";
}

export function percent(value) { return Math.max(0,Math.min(100,Number(value)||0)); }
export function isLithuanian(title) { return /(?:^|[^a-z0-9])(?:\d+x)?(?:lt|ltu|lithuanian|lietuvių)(?=$|[^a-z0-9])/i.test(title); }

const FEED_FORMAT = /[-\s._[(]+(?:\d{3,4}[pi]|4k|uhd|blu[- .]?ray|b[dr][- .]?(?:remux|rip)|bdr|dvd(?:rip)?|hdrip|hdtv|web[- .]?(?:rip|dl)|remux|[hx][. ]?26[45]|hevc|av1)(?=$|[-\s._([\])])/i;
const FEED_EPISODE = /[-\s._[(]+(?:s(\d{1,2})(?:e\d{1,3})*|(\d{1,2})x\d{2,3}|(?:season|sezonas)[ ._-]*(\d{1,2})|(\d{1,2})[ ._-]*sezonas|(?:episode|ep)[ ._-]*\d{1,3})(?=$|[-\s._([\])])/i;
const FEED_LANGUAGE = /[-\s._[(]+(?:ltu?|ltsubs|eng?|rus?|pol|pl)(?:[-\s./+_]+(?:ltu?|ltsubs|eng?|rus?|pol|pl))*[\s\])]*$/i;
const FEED_BRACKETED_YEAR = /[-\s._]*[([]((?:18|19|20)\d{2})[)\]]$/;
const FEED_PLAIN_YEAR = /[-\s._]+((?:18|19|20)\d{2})$/;

export function feedMediaInfo(release, episodic = false) {
  const title = release.trim();
  const episode = episodic && title.match(FEED_EPISODE);
  const markers = [title.search(FEED_FORMAT), episode ? episode.index : -1];
  const end = Math.min(title.length, ...markers.filter(index => index > 0));
  const prefix = title.slice(0, end).trimEnd().replace(FEED_LANGUAGE, "");
  let year = prefix.match(FEED_BRACKETED_YEAR);
  if (!year && (prefix.length < title.length || !/\s/.test(prefix))) {
    const plain = prefix.match(FEED_PLAIN_YEAR);
    if (plain && Number(plain[1]) <= new Date().getFullYear() + 1) year = plain;
  }
  let name = year?.index ? prefix.slice(0, year.index) : prefix;
  if (!/\s/.test(name)) name = name.replaceAll(".", " ");
  const season = episode && Number(episode.slice(1).find(Boolean));
  return {
    title: name.replace(/_+/g, " ").replace(/\s+/g, " ").trim() || title,
    year: year?.index ? year[1] : null, season: season || null,
  };
}

export function feedMediaTitle(release, episodic = false) {
  return feedMediaInfo(release, episodic).title;
}

export async function copyText(root, text) {
  const doc = root.ownerDocument;
  const clipboard = doc.defaultView?.navigator.clipboard;
  if (clipboard?.writeText) {
    try { await clipboard.writeText(text); return true; }
    catch { /* Try the selection-based copy on local dashboards. */ }
  }
  if (!doc.execCommand) return false;
  const active = root.activeElement || doc.activeElement;
  const field = doc.createElement("textarea");
  field.value = text;
  field.readOnly = true;
  field.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;pointer-events:none";
  try {
    root.append(field);
    field.focus({preventScroll: true});
    field.select();
    return doc.execCommand("copy");
  } catch { return false; }
  finally {
    field.remove();
    active?.focus({preventScroll: true});
  }
}

const paths={
  users:'<circle cx="9" cy="7" r="3.5"/><path d="M2 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2M16 4a3.5 3.5 0 0 1 0 6.5m2 3a5.5 5.5 0 0 1 4 5.5v2"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  upload:'<path d="M12 18V4m-5 5 5-5 5 5M4 17v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  film:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 3v18M17 3v18M3 8h4m-4 8h4m10-8h4m-4 8h4"/>',
  tv:'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="m7 2 5 5 5-5"/>',
  power:'<path d="M12 2v10M6.3 5.3a9 9 0 1 0 11.4 0"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  spark:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
  refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6.1 7a7 7 0 0 1 11.6-2L20 8M4 16l2.3 3A7 7 0 0 0 18 17"/>',
  arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
  edit:'<path d="m15 5 4 4M4 20l4.5-1 12-12a2.83 2.83 0 0 0-4-4l-12 12L4 20Z"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  select:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m7 12 3 3 7-7"/>',
  stop:'<rect x="4" y="4" width="16" height="16" rx="2.5" fill="currentColor" stroke="none"/>',
  pause:'<path d="M8 5v14M16 5v14"/>',
  play:'<path d="m8 4 12 8-12 8Z"/>',
  equalizer:'<path stroke-width="2.8" d="M3 9v6M9 4v16M15 7v10M21 10v4"/>',
  previous:'<path d="M5 5v14"/><path fill="currentColor" d="M19 5 9 12l10 7Z"/>',
  next:'<path d="M19 5v14"/><path fill="currentColor" d="m5 5 10 7-10 7Z"/>',
  replay:'<path d="M4.6 8a9 9 0 1 1-1 7M4.6 3.5V8h4.5"/>',
  speaker:'<path d="M3 9h4l5-4v14l-5-4H3Z"/><path d="M15.5 9a4 4 0 0 1 0 6M18.5 6a8 8 0 0 1 0 12"/>',
  muted:'<path d="M3 9h4l5-4v14l-5-4H3Z"/><path d="m16 10 5 5m0-5-5 5"/>',
  chevronDown:'<path d="m6 9 6 6 6-6"/>',
  captions:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M6 12h3m3 0h6M6 16h6m3 0h3"/>',
  close:'<path d="m6 6 12 12M6 18 18 6"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3m4 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6m5 4v7m4-7v7"/>',
  server:'<rect x="3" y="3" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/><path d="M7 6.5h.01M7 17.5h.01M12 6.5h5m-5 11h5"/>',
  queue:'<path d="M5 5h14M5 11h14M5 17h8m4-2 4 3-4 3"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert:'<path d="m10.5 4-8 14a1.5 1.5 0 0 0 1.3 2h16.4a1.5 1.5 0 0 0 1.3-2l-8-14a1.7 1.7 0 0 0-3 0ZM12 9v4m0 3h.01"/>',
};
export function icon(name, cls="") { return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.film}</svg>`; }

export function poster(row, cls="") {
  const url=safeUrl(row.poster);
  return `<div class="poster ${cls}">${icon(row.media_type==="tv"?"tv":"film")}${url?`<img src="${esc(url)}" alt="${esc(row.title)} poster" loading="lazy" referrerpolicy="no-referrer">`:""}</div>`;
}

export function empty(title, detail="", name="check") {
  return `<div class="empty">${icon(name)}<strong>${esc(title)}</strong>${detail?`<span>${esc(detail)}</span>`:""}</div>`;
}
