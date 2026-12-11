import {age, empty, esc, icon, percent} from "./helpers.js?v=0.1.9";

function playbackTime(seconds) {
  if (!Number.isFinite(seconds)) return "";
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  const remainder = String(whole % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${remainder}` : `${minutes}:${remainder}`;
}

function playbackDevice(row) {
  return [...new Set([row.user, row.device, row.client].filter(Boolean))].map(esc).join(" · ");
}

function playbackMethodTag(method) {
  if (!method) return "";
  const tone = method === "Transcoding" ? "warn" : method === "Direct Play" ? "good" : "";
  return `<span class="tag ${tone}">${esc(method)}</span>`;
}

function renderSession(row) {
  const duration = playbackTime(row.duration);
  const position = playbackTime(row.position);
  const progress = row.duration > 0 && Number.isFinite(row.position) ? Math.round(percent(100 * row.position / row.duration)) : null;
  const video = [row.video_codec?.toUpperCase(), row.height ? `${row.height}p` : null].filter(Boolean).join(" ");
  const codecs = [video, row.audio_codec ? `${row.audio_codec.toUpperCase()} audio` : null].filter(Boolean).map(esc).join(" · ");
  const device = playbackDevice(row);
  return `<article class="playback-session"${row.id ? ` data-live-key="${esc(`playback:${row.id}`)}"` : ""}>
    <div class="playback-title"><strong>${esc(row.title)}</strong><span>${playbackMethodTag(row.method)}${row.paused ? '<span class="tag">Paused</span>' : ""}</span></div>
    ${row.episode ? `<div class="playback-meta">${esc(row.episode)}</div>` : ""}
    ${device ? `<div class="playback-meta">${device}</div>` : ""}
    ${codecs ? `<div class="playback-meta">${codecs}</div>` : ""}
    ${progress == null ? "" : `<div class="track" role="progressbar" aria-label="Playback progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span style="width:${progress}%"></span></div>`}
    ${position ? `<div class="playback-meta">${position}${duration ? ` / ${duration}` : ""}</div>` : ""}
  </article>`;
}

function renderWatch(row) {
  const duration = playbackTime(row.duration);
  const date = row.date ? `<time datetime="${esc(row.date)}">${esc(age(row.date))}</time>` : "";
  const detail = [playbackDevice(row), duration ? `${duration} watched` : ""].filter(Boolean).join(" · ");
  return `<article class="playback-watch">
    <div class="playback-title"><strong>${esc(row.title)}</strong>${date}</div>
    ${row.episode ? `<div class="playback-meta">${esc(row.episode)}</div>` : ""}
    ${detail ? `<div class="playback-meta">${detail}</div>` : ""}
    ${playbackMethodTag(row.method)}
  </article>`;
}

export function renderPlayback(data, connected) {
  const sessions = data.sessions || [];
  const history = data.history || [];
  const live = connected && !data.sessions_error;
  return `<div class="playback-grid">
    <section class="panel"><div class="panel-head"><h2>${live ? "Now playing" : "Last known streams"}${live ? `<span class="count-badge">${sessions.length}</span>` : ""}</h2></div>
      ${data.sessions_error ? `<p class="playback-note" role="status">${esc(data.sessions_error)}</p>` : ""}
      ${sessions.length ? sessions.map(renderSession).join("") : empty(live ? "Nothing playing" : "Live playback unavailable", "", "play")}
    </section>
    <section class="panel"><div class="panel-head"><h2>Recent watch history</h2></div>
      ${data.history_error ? `<p class="playback-note" role="status">${esc(data.history_error)}</p>` : ""}
      ${history.length ? history.map(renderWatch).join("") : empty(connected && !data.history_error ? "No watch history yet" : "Watch history unavailable", "", "clock")}
    </section>
  </div>`;
}
