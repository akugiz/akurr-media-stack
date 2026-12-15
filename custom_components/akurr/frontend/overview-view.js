import {age, bytes, empty, esc, eta, feedMediaTitle, icon, JELLYFIN_POSTER_PATH, percent, poster, safeUrl} from "./helpers.js?v=0.2.0-beta.1";
import {episodeNumber, jellyfinPoster} from "./jellyfin-library.js?v=0.2.0-beta.1";
import {renderPlaybackPreview} from "./playback-view.js?v=0.2.0-beta.1";
import {releaseFeed, releaseSettings, releaseTabs} from "./release-options.js?v=0.2.0-beta.1";

function overviewHeading(title, glyph, action = "", count = null) {
  const badge = count == null ? "" : `<span class="count-badge">${esc(count)}</span>`;
  return `<div class="overview-heading"><h2>${icon(glyph)}${esc(title)}${badge}</h2>${action}</div>`;
}

function overviewLink(page, text) {
  return `<button type="button" class="text-button" data-action="nav" data-page="${page}">
    ${text} ${icon("arrow")}</button>`;
}

function overviewShelf(key, title, glyph, items, link) {
  if (!items.length) return "";
  const controls = `<div class="overview-shelf-actions">${link}
    <div class="overview-arrows">
      <button type="button" data-action="overview-scroll" data-direction="back" aria-label="Previous ${title.toLowerCase()}">${icon("chevronDown")}</button>
      <button type="button" data-action="overview-scroll" data-direction="forward" aria-label="More ${title.toLowerCase()}">${icon("chevronDown")}</button>
    </div></div>`;
  return `<section class="overview-shelf" data-live-key="${key}">
    ${overviewHeading(title, glyph, controls)}
    <div class="overview-rail" data-scroll="${key}" role="group" aria-label="${title}">${items.join("")}</div>
  </section>`;
}

export function scrollOverviewShelf(button) {
  const rail = button.closest(".overview-shelf")?.querySelector(".overview-rail");
  if (!rail || rail.children.length < 2) return;
  const step = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
  if (step <= 0) return;
  const back = button.dataset.direction === "back";
  const distance = Math.max(1, Math.round(rail.clientWidth / step)) * step;
  const end = rail.scrollWidth - rail.clientWidth;
  let left = rail.scrollLeft + (back ? -distance : distance);
  if (back && rail.scrollLeft < 1) left = end;
  if (!back && rail.scrollLeft >= end - 1) left = 0;
  rail.scrollTo({left: Math.min(end, Math.max(left, 0))});
}

function overviewResumeCard(item) {
  const title = item.series || item.title;
  const meta = item.series ? [episodeNumber(item), item.title] : ["Movie", item.year];
  const detail = meta.filter(Boolean).join(" · ");
  const progress = percent(item.progress);
  const cover = JELLYFIN_POSTER_PATH.test(item.poster || "") ? item.poster : safeUrl(item.poster);
  const watched = Number.isFinite(item.played_seconds) ? `${eta(item.played_seconds)} watched` : "";
  return `<button type="button" class="overview-resume" data-action="jellyfin-resume"
      data-item-id="${esc(item.id)}" data-live-key="jellyfin-resume-${esc(item.id)}"
      title="${esc([title, detail].filter(Boolean).join(" · "))}">
    ${cover ? `<img class="overview-glow" loading="lazy" src="${esc(cover)}" alt="" referrerpolicy="no-referrer">` : ""}
    <span class="overview-cover">${jellyfinPoster(item)}<span class="overview-play">${icon("play")}</span></span>
    <span class="overview-resume-info">
      <strong>${esc(title)}</strong>
      <span class="overview-resume-meta">${esc(detail)}</span>
      <span class="overview-watched">${esc(watched)}${item.progress == null ? "" : `<b>${Math.round(progress)}%</b>`}</span>
      ${item.progress == null ? "" : `<span class="track" role="progressbar" aria-label="Watched"
        aria-valuenow="${progress}" aria-valuemin="0" aria-valuemax="100"><span style="width:${progress}%"></span></span>`}
    </span>
  </button>`;
}

function overviewResume(state) {
  if (!state) return "";
  const warning = state.error ? `<div class="jellyfin-warning" role="status">${esc(state.error)}
    <button class="button" data-action="jellyfin-refresh-resume">Retry</button></div>` : "";
  return warning + overviewShelf("continue-watching", "Continue Watching", "play",
    (state.items || []).map(overviewResumeCard), overviewLink("jellyfin", "Library"));
}

function overviewStats(sections, qb, managers) {
  const metrics = [];
  function metric(key, label, value, note, glyph, page) {
    if (!sections[key]) return;
    const link = page ? `button type="button" data-action="nav" data-page="${page}"` : "div";
    metrics.push(`<${link} class="overview-metric" data-live-key="${key}">
      <span class="overview-metric-icon">${icon(glyph)}</span>
      <span class="overview-metric-label">${label}</span>
      <strong>${esc(value)}</strong>
      <small>${esc(note)}</small>
    </${page ? "button" : "div"}>`);
  }
  if (qb) {
    const {counts = {}, stats = {}} = qb.data || {};
    const note = text => qb.connected ? text : qb.data ? "Last known · " + text : "Offline";
    metric("download_speed", "Download speed", qb.data ? bytes(stats.dl_info_speed, true) : "—",
      note(`${counts.downloading ?? 0} downloading`), "download", "qbittorrent");
    metric("upload_speed", "Upload speed", qb.data ? bytes(stats.up_info_speed, true) : "—",
      note(`${counts.seeding ?? 0} seeding`), "upload", "qbittorrent");
  }
  if (managers.length) {
    const complete = managers.every(manager => Number.isFinite(manager.data?.queue?.total));
    const total = complete ? managers.reduce((sum, manager) => sum + manager.data.queue.total, 0) : "—";
    const note = managers.map(manager => manager.label).join(" + ");
    const label = managers.every(manager => manager.connected) ? note : "Last known · " + note;
    metric("media_queue", "Media queue", total, complete ? label : "Queue unavailable", "queue");
  }
  if (qb) {
    metric("free_space", "Free space", qb.data ? bytes(qb.data.stats?.free_space_on_disk) : "—",
      qb.connected ? "Download drive" : qb.data ? "Last known" : "Offline", "server", "qbittorrent");
  }
  return metrics.length ? `<div class="overview-stats" data-live-key="overview-stats">${metrics.join("")}</div>` : "";
}

function overviewPanel(key, heading, content) {
  return `<section class="panel overview-panel" data-live-key="overview-${key}">${heading}${content}</section>`;
}

function overviewQuiet(page, title, message, glyph) {
  return `<button type="button" class="overview-quiet" data-action="nav" data-page="${page}">
    ${icon(glyph)}<strong>${esc(title)}</strong><span>${esc(message)}</span>${icon("arrow")}</button>`;
}

function overviewHistory(managers, renderEvent) {
  const events = managers.flatMap(manager => (manager.data?.history?.rows || [])
    .map(row => ({...row, service: manager.label, page: manager.id})))
    .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)).slice(0, 4);
  if (!events.length) return "";
  const labels = managers.map(manager => manager.label.toUpperCase()).join(" + ");
  const heading = overviewHeading("Recent activity", "clock", `<span class="tag">${labels}</span>`);
  const names = {movieFileDeleted: "File removed", episodeFileDeleted: "File removed",
    grabbed: "Grabbed", downloadFailed: "Failed", movieFileRenamed: "Renamed", episodeFileRenamed: "Renamed"};
  const rows = events.map(row => `<button class="overview-event" type="button" data-action="overview-activity"
      data-page="${row.page}" title="Open ${row.service} activity" data-live-key="${row.page}-${esc(row.id ?? row.date)}">
    ${renderEvent({...row, state: names[row.state] || row.state})}
  </button>`);
  return overviewPanel("history", heading, `<div class="overview-list">${rows.join("")}</div>`);
}

function overviewReleases({data, error, category, filters, saved}) {
  const view = data && releaseFeed(data, releaseSettings(saved, data.indexers || []), category, filters);
  const issue = error || data?.warnings?.[0];
  const rows = view?.rows.slice(0, 4) || [];
  const heading = overviewHeading("Fresh releases", "spark", overviewLink("prowlarr", "View all"));
  const listings = rows.map(row => {
    const title = feedMediaTitle(row.title, view.category !== "movies") || row.title;
    const details = [row.group.source, row.languages.join(" / "), age(row.published)].filter(Boolean);
    return `<div class="activity-row" data-live-key="release-${esc(row.indexer_id)}-${esc(row.id)}">
      ${poster({...row, title}, "mini")}
      <div class="activity-title"><strong title="${esc(row.title)}">${esc(title)}</strong>
        <small>${esc(details.join(" · "))}</small></div>
      <span class="tag">${esc(releaseTabs[view.category])}</span>
    </div>`;
  });
  const status = issue || (!data ? "Loading releases…" : "No matching releases");
  return overviewPanel("releases", heading,
    (issue || !rows.length ? `<p class="overview-note" role="status">${esc(status)}</p>` : "") +
    `<div class="overview-list">${listings.join("")}</div>`);
}

export function renderOverview({sections, services, cinema, resume, playbackPosters, feed, renderDownload, renderEvent, renderTile, admin}) {
  const panels = [];
  const quiet = [];
  const shelves = [];
  const {qbittorrent, jellystat, seerr} = services;
  const managers = [services.radarr, services.sonarr].filter(Boolean);
  const stats = overviewStats(sections, qbittorrent, managers);
  if (sections.now_playing && jellystat) {
    const sessions = jellystat.data?.sessions || [];
    const live = jellystat.connected && !jellystat.data?.sessions_error;
    if (sessions.length) {
      const heading = overviewHeading(live ? "Now playing" : "Last known streams", "equalizer",
        overviewLink("jellystat", "Playback"), sessions.length);
      panels.push(overviewPanel("streams", heading, `<div class="overview-list">${sessions.slice(0, 3)
        .map(row => renderPlaybackPreview(row, playbackPosters)).join("")}</div>`));
    } else {
      quiet.push(overviewQuiet("jellystat", "Now playing", live ? "No active streams" : "Playback unavailable", "equalizer"));
    }
  }
  if (sections.downloads && qbittorrent) {
    const active = (qbittorrent.data?.torrents || []).filter(t => t.group === "downloading");
    if (active.length) {
      const heading = overviewHeading("Downloading now", "download", overviewLink("qbittorrent", "View all"),
        qbittorrent.data.counts?.downloading ?? active.length);
      panels.push(overviewPanel("downloads", heading, active.slice(0, 3).map(renderDownload).join("")));
    } else {
      quiet.push(overviewQuiet("qbittorrent", "Downloading now", qbittorrent.connected ? "All caught up" : "Offline", "download"));
    }
  }
  const sources = managers.filter(manager => manager.id === "radarr" ? sections.movie_activity : sections.tv_activity);
  if (sources.length) {
    const history = overviewHistory(sources, renderEvent);
    if (history) panels.push(history);
    else quiet.push(overviewQuiet(sources[0].id, "Recent activity", "No recent events", "clock"));
  }
  if (feed) panels.push(overviewReleases(feed));
  function popular(kind, title, rows) {
    if (!rows?.length) return;
    const link = `<button type="button" class="text-button" data-action="discover-type" data-kind="${kind}"
      aria-label="Explore ${title.toLowerCase()}">Explore ${icon("arrow")}</button>`;
    shelves.push(overviewShelf(`popular-${kind}`, title, kind === "movie" ? "film" : "tv",
      rows.map((row, i) => renderTile(row, `popular-${kind}`, i)), link));
  }
  if (sections.popular_movies) popular("movie", "Popular movies", seerr?.data?.movies);
  if (sections.popular_tv) popular("tv", "Popular TV shows", seerr?.data?.tv);

  const selected = {
    qbittorrent: sections.downloads || sections.download_speed || sections.upload_speed || sections.free_space,
    radarr: sections.movie_activity || sections.media_queue,
    sonarr: sections.tv_activity || sections.media_queue,
    jellyfin: sections.continue_watching || (cinema != null && sections.recently_added),
    jellystat: sections.now_playing,
    prowlarr: sections.releases,
    seerr: sections.popular_movies || sections.popular_tv,
  };
  const offline = Object.values(services).filter(service => selected[service.id] && !service.connected)
    .map(service => service.label + " offline" + (service.lastUpdate ? " · " + service.lastUpdate : ""));
  const body = [
    cinema ?? overviewResume(resume), stats,
    quiet.length ? `<div class="overview-idle" data-live-key="overview-idle">${quiet.join("")}</div>` : "",
    panels.length ? `<div class="overview-panels" data-live-key="overview-panels">${panels.join("")}</div>` : "",
    ...shelves,
  ].join("");
  const message = admin ? "Choose sections in Edit card → Overview." : "";
  return `<div class="overview" data-live-key="overview">
    ${offline.length ? `<div class="service-warning" role="status">${esc(offline.join(" · "))}</div>` : ""}
    ${body || (services.jellyfin && sections.continue_watching && !resume?.loading ?
      overviewQuiet("jellyfin", "Open Library", "Browse movies and TV shows", "film") :
      empty(resume?.loading ? "Loading Continue Watching…" : "Nothing to show yet", resume?.loading ? "" : message, "grid"))}
  </div>`;
}
