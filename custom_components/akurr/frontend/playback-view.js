import {age, empty, esc, icon, JELLYFIN_POSTER_PATH, percent, safeUrl, TV_SKIP_SETTINGS} from "./helpers.js?v=0.1.41";

const playbackNumber = new Intl.NumberFormat(undefined, {maximumFractionDigits: 2});

export function playbackPosterIds(data) {
  return [...new Set([...(data.sessions || []), ...(data.history || [])].map(row => row.poster_id).filter(Boolean))];
}

function renderPlaybackCover(row, posters) {
  const image = posters?.get(row.poster_id);
  const poster = JELLYFIN_POSTER_PATH.test(row.poster || "") ? row.poster : safeUrl(row.poster);
  const src = /^data:image\/(jpeg|png|webp);base64,/.test(image || "") ? image : poster;
  return `<div class="playback-cover" aria-hidden="true">${icon(row.episode ? "tv" : "film")}${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</div>`;
}

export function playbackBitrate(bits) {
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
  const direct = track.mode === "direct";
  const mode = track.mode === "transcoding" ? playbackMethodTag("Transcoding")
    : direct ? '<span class="tag good">Direct</span>' : "";
  return `<div class="playback-track${direct ? " playback-track-direct" : ""}"><div class="playback-track-head"><strong>${label}</strong>${mode}</div>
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

export function playbackTime(seconds) {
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

function renderPlaybackPosition(row, seek) {
  const duration = playbackTime(row.duration);
  const position = playbackTime(row.position);
  const progress = row.duration > 0 && Number.isFinite(row.position) ? Math.round(percent(100 * row.position / row.duration)) : null;
  if (seek && row.can_seek && progress !== null) {
    const end = Math.floor(row.duration);
    const value = Math.min(end, Math.max(0, Math.floor(seek.position ?? row.position)));
    const time = playbackTime(value);
    return `<div class="tv-range">
      <input type="range" data-change="tv-seek" aria-label="Playback position" aria-valuetext="${time} of ${duration}"
        min="0" max="${end}" step="1" value="${value}" ${seek.disabled ? "disabled" : ""}>
      <div class="playback-meta"><span data-tv-range-value>${time}</span> / ${duration}</div>
    </div>`;
  }
  return `${progress == null ? "" : `<div class="track" role="progressbar" aria-label="Playback progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><span style="width:${progress}%"></span></div>`}
    ${position ? `<div class="playback-meta">${position}${duration ? ` / ${duration}` : ""}</div>` : ""}`;
}

function renderSession(row, posters, {cover = "side", controls = "", seek} = {}) {
  const video = [row.video_codec?.toUpperCase(), row.height ? `${row.height}p` : null].filter(Boolean).join(" ");
  const codecs = [video, row.audio_codec ? `${row.audio_codec.toUpperCase()} audio` : null].filter(Boolean).map(esc).join(" · ");
  const device = playbackDevice(row);
  const key = ["playback", row.id, row.item_id].filter(Boolean).join(":");
  const artwork = cover !== "none" ? renderPlaybackCover(row, posters) : "";
  const summary = `<div class="playback-summary">
    <div class="playback-title"><strong>${esc(row.title)}</strong><span>${playbackMethodTag(row.method)}${row.paused ? '<span class="tag">Paused</span>' : ""}</span></div>
    ${row.episode ? `<div class="playback-meta">${esc(row.episode)}</div>` : ""}
    ${device ? `<div class="playback-meta">${device}</div>` : ""}
    ${codecs && !row.video && !row.audio ? `<div class="playback-meta">${codecs}</div>` : ""}
  </div>`;
  return `<article class="playback-session"${row.id ? ` data-live-key="${esc(key)}"` : ""}>
    ${cover === "side" ? artwork : ""}
    <div class="playback-body">
    ${cover === "title" ? `<div class="tv-playback-summary">${artwork}${summary}</div>` : summary}
    ${renderPlaybackPosition(row, seek)}
    ${controls}
    ${renderPlaybackDiagnostics(row)}
    </div>
  </article>`;
}

function renderTvVolume(volume) {
  if (!volume) return "";
  const disabled = volume.pending ? "disabled" : "";
  const level = volume.level == null ? "" : `${volume.level}%`;
  const step = (action, label, symbol) => volume.step || volume.set ? `<button type="button" class="button tv-volume-step"
    data-action="tv-volume" data-control="${action}" aria-label="${label}" ${disabled}>${symbol}</button>` : "";
  return `<div class="tv-volume tv-range" role="group" aria-label="TV volume">
    <div class="playback-meta tv-volume-label"><strong>TV volume</strong><span data-tv-range-value>${level}</span></div>
    <div class="tv-volume-controls">
      ${step("volume_down", "Volume down", "−")}
      ${volume.set ? `<input type="range" data-change="tv-volume" aria-label="TV volume" aria-valuetext="${level}"
        min="0" max="100" step="1" value="${volume.level}" ${disabled}>` : ""}
      ${step("volume_up", "Volume up", "+")}
      ${volume.muted == null ? "" : `<button type="button" class="button tv-volume-mute" data-action="tv-volume" data-control="volume_mute"
        ${disabled}>${volume.muted ? "Unmute" : "Mute"}</button>`}
    </div>
    ${volume.error ? `<p class="playback-meta" role="alert">${esc(volume.error)}</p>` : ""}
  </div>`;
}

export function renderTvPlayback(session, {
  waiting, readError, controlError, pending, seekPosition, volume, showCover,
  episodeChoices, episodeError, switchingEpisode,
  skipBack = TV_SKIP_SETTINGS.jellyfin_skip_back_seconds, skipForward = TV_SKIP_SETTINGS.jellyfin_skip_forward_seconds,
}) {
  if (!session && !waiting) return "";
  const disabled = pending || Boolean(readError);
  const transport = session ? `<div class="tv-transport" role="group" aria-label="TV playback controls">
    <button type="button" class="button" data-action="tv-playback-control" data-control="skip_back"
      aria-label="Skip back ${skipBack} second${skipBack === 1 ? "" : "s"}" ${disabled || !session.can_seek ? "disabled" : ""}>−${skipBack} s</button>
    <button type="button" class="button primary" data-action="tv-playback-control" data-control="${session.paused ? "resume" : "pause"}"
      ${disabled ? "disabled" : ""}>${icon(session.paused ? "play" : "pause")} ${session.paused ? "Resume" : "Pause"}</button>
    <button type="button" class="button" data-action="tv-playback-control" data-control="skip_forward"
      aria-label="Skip forward ${skipForward} second${skipForward === 1 ? "" : "s"}" ${disabled || !session.can_seek ? "disabled" : ""}>+${skipForward} s</button>
  </div>` : "";
  const episodeButton = (control, label, choice) => {
    const number = choice && Number.isInteger(choice.season_number) && Number.isInteger(choice.episode_number)
      ? `S${String(choice.season_number).padStart(2, "0")}E${String(choice.episode_number).padStart(2, "0")}` : "";
    const target = choice ? [number, choice.title].filter(Boolean).join(" · ") : "";
    return `<button type="button" class="button" data-action="tv-playback-control" data-control="${control}"
      ${target ? `title="${esc(target)}"` : ""} ${disabled || !choice ? "disabled" : ""}>${label}</button>`;
  };
  const episodes = session?.series_id ? `<div class="tv-episode-controls" role="group" aria-label="Episode navigation">
    ${episodeButton("previous_episode", "Previous episode", episodeChoices?.previous)}
    ${episodeButton("next_episode", "Next episode", episodeChoices?.next)}
  </div>` : "";
  const seek = {position: seekPosition, disabled};
  const cover = showCover ? "title" : "none";
  const volumeControls = renderTvVolume(volume);
  const controls = `<div class="tv-controls${volumeControls ? " tv-controls-with-volume" : ""}">${transport}${volumeControls}</div>${episodes}`;
  return `<section class="panel${showCover ? " tv-library-remote" : ""}" aria-label="TV playback">
    <div class="panel-head"><h2>${session ? "Now playing on TV" : "Starting on TV"}</h2></div>
    ${session ? renderSession(session, null, {cover, seek, controls}) : `<p class="playback-note" role="status">${esc(waiting)}</p>`}
    ${switchingEpisode ? '<p class="playback-note" role="status">Starting episode…</p>' : ""}
    ${episodeError ? `<p class="playback-note" role="status">${esc(episodeError)}</p>` : ""}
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
