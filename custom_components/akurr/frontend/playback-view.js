import {age, empty, esc, icon, percent, safeUrl} from "./helpers.js?v=0.1.20";

const playbackNumber = new Intl.NumberFormat(undefined, {maximumFractionDigits: 2});

export function playbackPosterIds(data) {
  return [...new Set([...(data.sessions || []), ...(data.history || [])].map(row => row.poster_id).filter(Boolean))];
}

function renderPlaybackCover(row, posters) {
  const image = posters.get(row.poster_id);
  const src = /^data:image\/(jpeg|png|webp);base64,/.test(image || "") ? image : safeUrl(row.poster);
  return `<div class="playback-cover" aria-hidden="true">${icon(row.episode ? "tv" : "film")}${src ? `<img src="${esc(src)}" alt="" loading="lazy">` : ""}</div>`;
}

function playbackBitrate(bits) {
  if (!Number.isFinite(bits) || bits <= 0) return "";
  if (bits >= 1_000_000) return `${playbackNumber.format(bits / 1_000_000)} Mbps`;
  return `${playbackNumber.format(bits / 1000)} kbps`;
}

function formatPlaybackTrack(format) {
  if (!format) return "";
  const resolution = format.width && format.height ? `${format.width}×${format.height}` : format.height ? `${format.height}p` : "";
  const channels = format.layout || (format.channels ? `${format.channels} ch` : "");
  return [format.codec?.toUpperCase(), resolution, channels, playbackBitrate(format.bitrate)].filter(Boolean).join(" · ");
}

function renderPlaybackTrack(label, track) {
  if (!track) return "";
  const source = formatPlaybackTrack(track.source);
  const output = formatPlaybackTrack(track.output);
  const format = [source, output].filter(Boolean).join(" → ");
  const mode = track.mode === "transcoding" ? playbackMethodTag("Transcoding")
    : track.mode === "direct" ? '<span class="tag good">Direct</span>' : "";
  return `<div class="playback-track"><div class="playback-track-head"><strong>${label}</strong>${mode}</div>
    ${format ? `<div class="playback-meta">${esc(format)}</div>` : ""}</div>`;
}

function renderPlaybackDiagnostics(row) {
  const tracks = renderPlaybackTrack("Video", row.video) + renderPlaybackTrack("Audio", row.audio);
  const bitrate = playbackBitrate(row.stream_bitrate || row.source_bitrate);
  const speed = row.encoding_fps > 0 ? `${playbackNumber.format(row.encoding_fps)} fps` : "";
  const reasons = (row.transcode_reasons || []).map(reason => reason.replace(/([a-z0-9])([A-Z])/g, "$1 $2")).join(" · ");
  const metrics = [
    [row.stream_bitrate ? "Stream bitrate" : "Source bitrate", bitrate],
    [row.paused ? "Last reported speed" : "Processing speed", speed],
  ].filter(([, value]) => value);
  return `${tracks ? `<div class="playback-tracks">${tracks}</div>` : ""}
    ${metrics.length ? `<dl class="playback-metrics">${metrics.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>` : ""}
    ${reasons ? `<div class="playback-meta"><strong>Transcode reasons</strong> · ${esc(reasons)}</div>` : ""}`;
}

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

function renderSession(row, posters, {cover = true, controls = ""} = {}) {
  const duration = playbackTime(row.duration);
  const position = playbackTime(row.position);
  const progress = row.duration > 0 && Number.isFinite(row.position) ? Math.round(percent(100 * row.position / row.duration)) : null;
  const video = [row.video_codec?.toUpperCase(), row.height ? `${row.height}p` : null].filter(Boolean).join(" ");
  const codecs = [video, row.audio_codec ? `${row.audio_codec.toUpperCase()} audio` : null].filter(Boolean).map(esc).join(" · ");
  const device = playbackDevice(row);
  return `<article class="playback-session"${row.id ? ` data-live-key="${esc(`playback:${row.id}`)}"` : ""}>
    ${cover ? renderPlaybackCover(row, posters) : ""}
    <div class="playback-body">
    <div class="playback-title"><strong>${esc(row.title)}</strong><span>${playbackMethodTag(row.method)}${row.paused ? '<span class="tag">Paused</span>' : ""}</span></div>
    ${row.episode ? `<div class="playback-meta">${esc(row.episode)}</div>` : ""}
    ${device ? `<div class="playback-meta">${device}</div>` : ""}
    ${codecs && !row.video && !row.audio ? `<div class="playback-meta">${codecs}</div>` : ""}
    ${progress == null ? "" : `<div class="track" role="progressbar" aria-label="Playback progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span style="width:${progress}%"></span></div>`}
    ${position ? `<div class="playback-meta">${position}${duration ? ` / ${duration}` : ""}</div>` : ""}
    ${controls}
    ${renderPlaybackDiagnostics(row)}
    </div>
  </article>`;
}

export function renderTvPlayback(session, {waiting, readError, controlError, pending}) {
  if (!session && !waiting) return "";
  const disabled = pending || Boolean(readError);
  const transport = session ? `<div class="tv-transport" role="group" aria-label="TV playback controls">
    <button type="button" class="button" data-action="tv-playback-control" data-control="skip_back"
      aria-label="Skip back 10 seconds" ${disabled || !session.can_seek ? "disabled" : ""}>−10 s</button>
    <button type="button" class="button primary" data-action="tv-playback-control" data-control="${session.paused ? "resume" : "pause"}"
      ${disabled ? "disabled" : ""}>${icon(session.paused ? "play" : "pause")} ${session.paused ? "Resume" : "Pause"}</button>
    <button type="button" class="button" data-action="tv-playback-control" data-control="skip_forward"
      aria-label="Skip forward 30 seconds" ${disabled || !session.can_seek ? "disabled" : ""}>+30 s</button>
  </div>` : "";
  return `<section class="panel" aria-label="TV playback">
    <div class="panel-head"><h2>${session ? "Now playing on TV" : "Starting on TV"}</h2></div>
    ${session ? renderSession(session, null, {cover: false, controls: transport}) : `<p class="playback-note" role="status">${esc(waiting)}</p>`}
    ${readError ? `<p class="playback-note" role="status">${esc(readError)}</p>` : ""}
    ${controlError ? `<p class="playback-note" role="alert">${esc(controlError)}</p>` : ""}
  </section>`;
}

function renderWatch(row, posters) {
  const duration = playbackTime(row.duration);
  const date = row.date ? `<time datetime="${esc(row.date)}">${esc(age(row.date))}</time>` : "";
  const detail = [playbackDevice(row), duration ? `${duration} watched` : ""].filter(Boolean).join(" · ");
  return `<article class="playback-watch">
    ${renderPlaybackCover(row, posters)}
    <div class="playback-body">
    <div class="playback-title"><strong>${esc(row.title)}</strong>${date}</div>
    ${row.episode ? `<div class="playback-meta">${esc(row.episode)}</div>` : ""}
    ${detail ? `<div class="playback-meta">${detail}</div>` : ""}
    ${playbackMethodTag(row.method)}
    </div>
  </article>`;
}

export function renderNowPlaying(data, connected, posters) {
  const sessions = data.sessions || [];
  const live = (data.sessions_live ?? connected) && !data.sessions_error;
  return `<div class="panel-head"><h2>${live ? "Now playing" : "Last known streams"}${live ? `<span class="count-badge">${sessions.length}</span>` : ""}</h2></div>
    ${data.sessions_error ? `<p class="playback-note" role="status">${esc(data.sessions_error)}</p>` : ""}
    ${sessions.length ? sessions.map(row => renderSession(row, posters)).join("") : empty(live ? "Nothing playing" : "Live playback unavailable", "", "play")}`;
}

export function renderPlayback(data, connected, posters = new Map()) {
  const history = data.history || [];
  return `<div class="playback-grid">
    <section class="panel" data-live-key="now-playing">${renderNowPlaying(data, connected, posters)}</section>
    <section class="panel"><div class="panel-head"><h2>Recent watch history</h2></div>
      ${data.history_error ? `<p class="playback-note" role="status">${esc(data.history_error)}</p>` : ""}
      ${history.length ? history.map(row => renderWatch(row, posters)).join("") : empty(connected && !data.history_error ? "No watch history yet" : "Watch history unavailable", "", "clock")}
    </section>
  </div>`;
}
