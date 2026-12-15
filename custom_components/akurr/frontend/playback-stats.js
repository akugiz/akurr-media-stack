import {empty, esc, icon} from "./helpers.js?v=0.2.0-beta.1";

export const PLAYBACK_PERIODS = [1, 7, 30];
const watchDate = new Intl.DateTimeFormat(undefined, {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
const watchWeekday = new Intl.DateTimeFormat(undefined, {weekday: "short"});
const watchDay = new Intl.DateTimeFormat(undefined, {month: "short", day: "numeric"});

export function watchTimestamp(value) {
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? watchDate.format(ms) : "";
}

function watchDuration(seconds) {
  if (!Number.isFinite(seconds)) return "—";
  if (seconds < 60) return `${Math.floor(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  return [minutes >= 60 && `${Math.floor(minutes / 60)}h`, minutes % 60 && `${minutes % 60}m`].filter(Boolean).join(" ");
}

function playCount(count) {
  return `${count} ${count === 1 ? "play" : "plays"}`;
}

// Calendar days on the viewer's device, including days when the clocks change.
function dayNumber(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

function watchGroups(plays, key, label) {
  const groups = new Map();
  for (const row of plays) {
    const id = key(row);
    if (!groups.has(id)) groups.set(id, {id, label: label(row), count: 0, seconds: 0, timed: 0});
    const group = groups.get(id);
    group.count++;
    if (row.seconds != null) {
      group.seconds += row.seconds;
      group.timed++;
    }
  }
  return [...groups.values()].sort((a, b) => b.seconds - a.seconds || b.count - a.count || a.label.localeCompare(b.label));
}

export function playbackReport(rows, days, viewer = null, now = new Date()) {
  const today = dayNumber(now);
  const recent = [];
  let undated = 0;
  for (const row of rows) {
    const time = Date.parse(row.date);
    if (!Number.isFinite(time)) { undated++; continue; }
    const date = new Date(time);
    const ago = today - dayNumber(date);
    if (ago < 0 || ago >= days || time > now.getTime()) continue;
    const seconds = Number.isFinite(row.duration) && row.duration >= 0 ? row.duration : null;
    recent.push({...row, seconds, time, ago});
  }
  recent.sort((a, b) => b.time - a.time);
  const viewers = watchGroups(recent, row => row.viewer, row => row.user || "Unknown viewer");
  const plays = viewer == null ? recent : recent.filter(row => row.viewer === viewer);
  const titles = watchGroups(plays, row => (row.episode ? "tv:" : "item:") + row.title, row => row.title || "Unknown title");
  const device = row => row.device || row.client || "Unknown device";
  const method = row => row.method || "Unknown";
  const devices = watchGroups(plays, device, device);
  const methods = watchGroups(plays, method, method).sort((a, b) => b.count - a.count);
  const known = plays.filter(row => row.method);
  const direct = known.length ? Math.round(100 * known.filter(row => row.method === "Direct Play").length / known.length) : null;
  const buckets = Array.from({length: days === 7 ? 7 : 6}, (_, i) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1 + i * (days === 30 ? 5 : 1));
    const label = days === 1 ? `${i * 4}h` : days === 7 ? watchWeekday.format(date) : watchDay.format(date);
    return {label, seconds: 0, plays: 0};
  });
  let seconds = 0, untimed = 0;
  for (const play of plays) {
    const index = days === 1 ? Math.floor(new Date(play.time).getHours() / 4)
      : Math.floor((days - 1 - play.ago) / (days === 30 ? 5 : 1));
    buckets[index].plays++;
    if (play.seconds == null) untimed++;
    else {
      buckets[index].seconds += play.seconds;
      seconds += play.seconds;
    }
  }
  return {viewers, plays, titles, devices, methods, direct, seconds, buckets, undated, untimed};
}

function watchMetric(label, value, glyph) {
  return `<div><dt>${icon(glyph)}${label}</dt><dd>${esc(value)}</dd></div>`;
}

function watchChart(report, days) {
  const {buckets} = report;
  const peak = Math.max(1, ...buckets.map(bucket => bucket.seconds));
  const period = days === 1 ? "Every 4 hours" : days === 30 ? "Every 5 days" : "Daily";
  return `<section class="panel watch-chart"><div class="panel-head"><h2>Watch time</h2><span>${period}</span></div>
    <div class="watch-bars">${buckets.map(bucket => {
      const duration = watchDuration(bucket.seconds);
      const short = bucket.seconds >= 3600 ? `${+(bucket.seconds / 3600).toFixed(1)}h` : duration;
      const label = `${bucket.label} · ${duration} · ${playCount(bucket.plays)}`;
      return `<div role="img" aria-label="${esc(label)}" title="${esc(label)}">
        <b>${bucket.seconds ? short : "–"}</b>
        <div><i style="height:${bucket.seconds ? Math.max(3, 100 * bucket.seconds / peak) : 0}%"></i></div>
        <span>${esc(bucket.label)}</span></div>`;
    }).join("")}</div></section>`;
}

function watchViewers(viewers, selected) {
  const peak = Math.max(1, ...viewers.map(row => row.seconds));
  return `<section class="panel watch-viewers"><div class="panel-head"><h2>By viewer</h2>
      <span>${selected == null ? "Tap a name to filter" : "Tap again to clear"}</span></div>
    ${viewers.map(({id, label, count, seconds, timed}) => `<button type="button" class="watch-person"
      data-action="stats-viewer" data-viewer="${esc(id)}" aria-pressed="${id === selected}">
      <span class="watch-avatar" aria-hidden="true">${esc(Array.from(label)[0].toUpperCase())}</span>
      <span class="watch-person-main"><strong>${esc(label)}</strong>
        <span class="track"><span style="width:${100 * seconds / peak}%"></span></span></span>
      <span class="watch-value">${watchDuration(timed ? seconds : null)}<small>${playCount(count)}</small></span>
    </button>`).join("")}</section>`;
}

function watchRanking(title, groups, byPlays = false) {
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  return `<section class="panel watch-ranking"><div class="panel-head"><h2>${title}</h2></div>
    ${groups.slice(0, 5).map(({label, seconds, timed, count}) => `<div class="watch-line">
      <strong>${esc(label)}</strong><small>${playCount(count)}</small>
      <b>${byPlays ? `${Math.round(100 * count / total)}%` : watchDuration(timed ? seconds : null)}</b>
    </div>`).join("")}</section>`;
}

function watchList(plays, limit) {
  return `<section class="panel watch-list"><div class="panel-head"><h2>What was watched <span class="count-badge">${plays.length}</span></h2></div>
    ${plays.slice(0, limit).map(row => `<div class="watch-line">
      <div><strong>${esc(row.title)}</strong>${row.episode ? `<small>${esc(row.episode)}</small>` : ""}
        <small>${[row.user, row.device || row.client, row.method].filter(Boolean).map(esc).join(" · ")}</small></div>
      <div class="watch-value">${watchDuration(row.seconds)}<small>${esc(watchTimestamp(row.date))}</small></div>
    </div>`).join("")}
    ${limit < plays.length ? `<button type="button" class="button" data-action="stats-more">Show ${Math.min(10, plays.length - limit)} more</button>` : ""}
  </section>`;
}

export function renderPlaybackStats(state) {
  if (state.loading) return `<div role="status">${empty("Loading watch statistics…", "", "refresh")}</div>`;
  if (state.error) return `<div role="alert" class="inline-error">${esc(state.error)}</div>
    <button class="button" type="button" data-action="stats-retry">Try again</button>`;
  const {days, viewer, rows, truncated, limit} = state;
  const stats = playbackReport(rows, days, viewer);
  const {plays, titles, methods, devices, viewers, seconds, direct, undated, untimed} = stats;
  const selected = viewer != null ? rows.find(row => row.viewer === viewer) : null;
  const name = selected ? selected.user || "Unknown viewer" : viewers.length === 1 ? viewers[0].label : "All viewers";
  const notes = [
    truncated && `Based on the latest ${rows.length} plays. Earlier plays may be missing.`,
    undated && `Excluded ${playCount(undated)} without a date.`,
    untimed && `Watch time excludes ${playCount(untimed)} without a duration.`,
    direct != null && plays.some(row => !row.method) && "Direct Play percentage uses plays with a known method.",
  ].filter(Boolean);
  return `<div class="watch-report" data-live-key="watch-report">
    <div class="watch-period"><div class="tabs" role="group" aria-label="Watch period">
      ${PLAYBACK_PERIODS.map(value => `<button type="button" class="tab ${value === days ? "active" : ""}" data-action="stats-days"
        data-days="${value}" aria-pressed="${value === days}">${value === 1 ? "Today" : value + " days"}</button>`).join("")}
    </div><strong>${esc(name)}</strong>
      ${selected ? '<button type="button" class="button" data-action="stats-viewer" data-viewer="all">All viewers</button>' : ""}
    </div>
    ${notes.length ? `<p class="watch-note" role="status">${esc(notes.join(" "))}</p>` : ""}
    ${plays.length ? `<dl class="watch-totals" aria-live="polite">
      ${watchMetric("Watch time", watchDuration(plays.length === untimed ? null : seconds), "clock")}
      ${watchMetric("Plays", plays.length, "play")}
      ${watchMetric("Titles", titles.length, "film")}
      ${watchMetric("Direct Play", direct == null ? "—" : `${direct}%`, "tv")}
    </dl>
    <div class="watch-panels">
      ${viewers.length > 1 ? watchViewers(viewers, viewer) : ""}
      ${watchChart(stats, days)}
      ${watchRanking("Most watched", titles)}
      ${watchRanking("Devices", devices)}
      ${watchRanking("Playback methods", methods, true)}
    </div>
    ${watchList(plays, limit)}` : empty("No plays in this period", "Choose another period or check again after watching.", "clock")}
  </div>`;
}
