import {age, empty, esc, icon, JELLYFIN_POSTER_PATH, percent, safeUrl, TV_SKIP_SETTINGS} from "./helpers.js?v=0.2.0-beta.1";
import {renderPlaybackStats, watchTimestamp} from "./playback-stats.js?v=0.2.0-beta.1";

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
  const timed = row.duration > 0 && Number.isFinite(row.position);
  const end = timed ? Math.floor(row.duration) : 0;
  const interactive = seek && row.can_seek && end > 0;
  const value = interactive ? Math.min(end, Math.max(0, Math.floor(seek.position ?? row.position))) : row.position;
  const position = playbackTime(value);
  const progress = timed ? percent(100 * value / (interactive ? end : row.duration)) : null;
  const track = progress == null ? "" : `<div class="track" role="progressbar" aria-label="Playback progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress)}"><span style="width:${progress}%"></span></div>`;
  if (!seek) {
    const remaining = timed && row.position < row.duration ? ` · ${playbackTime(row.duration - row.position)} left` : "";
    return `${track}${position ? `<div class="playback-meta">${position}${duration ? ` / ${duration}` : ""}${remaining}</div>` : ""}`;
  }
  if (!position) return "";
  const slider = interactive ? `<input type="range" data-change="tv-seek" aria-label="Playback position" aria-valuetext="${position} of ${duration}"
    min="0" max="${end}" step="1" value="${value}" style="--tv-fill:${progress}%" ${seek.disabled ? "disabled" : ""}>` : track;
  return `<div class="tv-range tv-timeline"><span data-tv-range-value>${position}</span>${slider}${duration ? `<span>${duration}</span>` : ""}</div>`;
}

function playbackCodecs(row) {
  if (row.video || row.audio) return "";
  const video = [row.video_codec?.toUpperCase(), row.height ? `${row.height}p` : null].filter(Boolean).join(" ");
  const codecs = [video, row.audio_codec ? `${row.audio_codec.toUpperCase()} audio` : null].filter(Boolean).map(esc).join(" · ");
  return codecs ? `<div class="playback-meta">${codecs}</div>` : "";
}

function playbackKey(row) {
  return row.id ? ` data-live-key="${esc(["playback", row.id, row.item_id].filter(Boolean).join(":"))}"` : "";
}

export function renderPlaybackPreview(row, posters) {
  return `<article class="overview-stream"${playbackKey(row)}>
    ${renderPlaybackCover(row, posters)}
    <div class="playback-body">
      <div class="playback-title"><strong>${esc(row.title)}</strong>
        <span>${row.paused ? '<span class="tag">Paused</span>' : playbackMethodTag(row.method)}</span></div>
      ${row.episode ? `<div class="playback-meta">${esc(row.episode)}</div>` : ""}
      <div class="playback-meta">${playbackDevice(row)}</div>
      ${renderPlaybackPosition(row)}
    </div>
  </article>`;
}

function renderSession(row, posters) {
  const device = playbackDevice({...row, user: null});
  return `<article class="playback-session"${playbackKey(row)}>
    ${renderPlaybackCover(row, posters)}
    <div class="playback-body">
      <div class="playback-summary">
        <div class="playback-title"><strong>${esc(row.title)}</strong><span>${playbackMethodTag(row.method)}${row.paused ? '<span class="tag">Paused</span>' : ""}</span></div>
        ${row.episode ? `<div class="playback-meta">${esc(row.episode)}</div>` : ""}
        ${row.user || device ? `<div class="playback-meta playback-viewer">
          ${row.user ? `<strong>${icon("users")}${esc(row.user)}</strong>` : ""}${device}</div>` : ""}
        ${playbackCodecs(row)}
      </div>
      ${renderPlaybackPosition(row)}
      ${renderPlaybackDiagnostics(row)}
    </div>
  </article>`;
}

function renderTvVolume(volume) {
  if (!volume) return "";
  const disabled = volume.pending ? "disabled" : "";
  const level = volume.level == null ? "" : `${percent(volume.level)}%`;
  const step = (action, label, symbol) => volume.step || volume.set ? `<button type="button" class="tv-volume-step"
    data-action="tv-volume" data-control="${action}" aria-label="${label}" title="${label}" ${disabled}>${symbol}</button>` : "";
  const muteLabel = volume.muted ? "Unmute" : "Mute";
  const speaker = volume.muted == null ? icon("speaker") : `<button type="button" class="tv-volume-mute${volume.muted ? " is-muted" : ""}"
    data-action="tv-volume" data-control="volume_mute" aria-label="${muteLabel}" title="${muteLabel}" ${disabled}>${icon(volume.muted ? "muted" : "speaker")}</button>`;
  return `<div class="tv-volume tv-range" role="group" aria-label="TV volume">
    <div class="tv-volume-controls">
      ${speaker}${step("volume_down", "Volume down", "−")}
      ${volume.set ? `<input type="range" data-change="tv-volume" aria-label="TV volume" aria-valuetext="${level}"
        min="0" max="100" step="1" value="${percent(volume.level)}" style="--tv-fill:${level}" ${disabled}>` : ""}
      ${step("volume_up", "Volume up", "+")}
      ${level ? `<span data-tv-range-value>${level}</span>` : ""}
    </div>
    ${volume.error ? `<p role="alert">${esc(volume.error)}</p>` : ""}
  </div>`;
}

function renderTvTransport(session, disabled, choices, skipBack, skipForward) {
  const episodeButton = (control, label, direction) => {
    if (!session.series_id) return "";
    const choice = choices?.[direction];
    const number = choice && Number.isInteger(choice.season_number) && Number.isInteger(choice.episode_number)
      ? `S${String(choice.season_number).padStart(2, "0")}E${String(choice.episode_number).padStart(2, "0")}` : "";
    const target = choice ? [number, choice.title].filter(Boolean).join(" · ") : "";
    return `<button type="button" class="tv-episode" aria-label="${label} episode" data-action="tv-playback-control" data-control="${control}"
      ${target ? `title="${esc(target)}"` : ""} ${disabled || !choice ? "disabled" : ""}>${icon(direction)}<span>${label}</span></button>`;
  };
  const skip = (control, direction, seconds) => {
    const label = `Skip ${direction} ${seconds} second${seconds === 1 ? "" : "s"}`;
    return `<button type="button" class="tv-skip" data-action="tv-playback-control" data-control="${control}"
      title="${label}" aria-label="${label}" ${disabled || !session.can_seek ? "disabled" : ""}>
      ${icon("replay")}<span${seconds > 99 ? ' class="tv-long-skip"' : ""}>${seconds}</span>
    </button>`;
  };
  const label = session.paused ? "Resume" : "Pause";
  return `<div class="tv-transport" role="group" aria-label="TV playback controls">
    ${episodeButton("previous_episode", "Previous", "previous")}
    ${skip("skip_back", "back", skipBack)}
    <button type="button" class="tv-play" data-action="tv-playback-control" data-control="${session.paused ? "resume" : "pause"}"
      aria-label="${label}" title="${label}" ${disabled ? "disabled" : ""}>${icon(session.paused ? "play" : "pause")}</button>
    ${skip("skip_forward", "forward", skipForward)}
    ${episodeButton("next_episode", "Next", "next")}
  </div>`;
}

function renderTrackMenu(row, kind, disabled, switching) {
  const subtitle = kind === "subtitle";
  const available = row[`${kind}_tracks`];
  if (!Array.isArray(available) || available.length < (subtitle ? 1 : 2)) return "";
  const tracks = subtitle ? [{index: -1, label: "Off"}, ...available] : available;
  const current = switching?.index ?? row[`${kind}_index`];
  const revision = row[`${kind}_revision`];
  const name = subtitle ? "Subtitles" : "Audio track";
  const what = subtitle ? "subtitles" : "audio";
  const hint = !revision ? `Change ${what} in the Jellyfin app on your TV.`
    : switching ? `Switching ${what}…` : "";
  return `<div class="tv-track" data-live-key="tv-${kind}">
    <label>${name}
      <select aria-label="${name}" data-change="tv-${kind}" data-revision="${esc(revision)}"
        ${disabled || !revision || switching ? "disabled" : ""}>
        ${tracks.some(track => track.index === current) ? "" : '<option value="" disabled selected>Choose a track</option>'}
        ${tracks.map(({index, label}) => {
          const duplicate = tracks.some(other => other.index !== index && other.label === label);
          return `<option value="${esc(index)}"${index === current ? " selected" : ""}>${esc(label)}${duplicate ? " · Track " + esc(index) : ""}</option>`;
        }).join("")}
      </select>
    </label>
    ${hint ? `<span role="status">${hint}</span>` : ""}
  </div>`;
}

function renderTvTracks(row, disabled, audioSwitch, subtitleSwitch) {
  const audio = renderTrackMenu(row, "audio", disabled, audioSwitch);
  const subtitles = renderTrackMenu(row, "subtitle", disabled, subtitleSwitch);
  if (!audio && !subtitles) return "";
  const singleAudio = row.audio_label ? `<div class="tv-track-info">Audio track<span>${esc(row.audio_label)}</span></div>` : "";
  return `<details class="tv-details tv-tracks" data-live-key="tv-tracks" data-preserve-open>
    <summary class="tv-status"><span class="tv-device">${icon("captions")}<span>Audio &amp; subtitles</span></span>${icon("chevronDown")}</summary>
    <div class="tv-track-list">
      ${audio || singleAudio}
      ${subtitles || '<div class="tv-track-info">Subtitles<span>None available</span></div>'}
    </div>
  </details>`;
}

function renderTvDetails(row) {
  const connection = [row.user, row.client].filter(Boolean).map(esc).join(" · ");
  const content = `${connection ? `<div class="playback-meta">${connection}</div>` : ""}${playbackCodecs(row)}${renderPlaybackDiagnostics(row)}`.trim();
  const method = row.method ? `<span class="tv-method${row.method === "Transcoding" ? " transcode" : ""}">${esc(row.method)}</span>` : "";
  const status = `<span class="tv-device">${icon("tv")}<span>${esc(row.device || "TV")}</span></span>${method}`;
  if (!content) return row.device || method ? `<div class="tv-status">${status}</div>` : "";
  return `<details class="tv-details" data-live-key="stream-info" data-preserve-open>
    <summary class="tv-status" title="Stream details">${status}<span class="tv-details-label">Stream details</span>${icon("chevronDown")}</summary>
    <div class="tv-diagnostics">${content}</div>
  </details>`;
}

function renderTvSession(row, {showCover, volume, seekPosition, episodeChoices, skipBack, skipForward, pending, readError,
                               stopping, audioSwitch, subtitleSwitch, power, confirmOff, turningOff}) {
  const busy = pending || stopping || turningOff || Boolean(readError);
  const disabled = busy || confirmOff;
  const status = turningOff ? "Turning off TV…" : stopping ? "Stopping…" : "";
  const transport = renderTvTransport(row, disabled, episodeChoices,
    skipBack ?? TV_SKIP_SETTINGS.jellyfin_skip_back_seconds, skipForward ?? TV_SKIP_SETTINGS.jellyfin_skip_forward_seconds);
  return `<article class="tv-player" aria-label="Now playing on TV"${playbackKey(row)}>
    <div class="tv-header">
      ${showCover ? renderPlaybackCover(row) : ""}
      <div class="tv-title">
        <span class="tv-state" role="status">${status || `${icon(row.paused ? "pause" : "equalizer")}${row.paused ? "Paused" : "Now playing"}`}</span>
        <h2>${esc(row.title)}</h2>
        ${row.episode ? `<div>${esc(row.episode)}</div>` : ""}
      </div>
    </div>
    <div class="tv-end-actions">
      <button type="button" class="tv-stop" data-action="tv-playback-control" data-control="stop"
        aria-label="Stop playback" title="Stop playback" ${disabled ? "disabled" : ""}>${icon("stop")}<span>Stop</span></button>
      ${power ? `<button type="button" class="tv-power" data-action="tv-power" aria-label="Turn off TV"
        title="Turn off TV" aria-expanded="${Boolean(confirmOff)}" ${disabled ? "disabled" : ""}>${icon("power")}</button>` : ""}
    </div>
    ${power && confirmOff ? `<div class="tv-power-confirm" data-live-key="tv-power-confirm" role="group" aria-label="Turn off ${esc(power.name)}?">
      <div role="alert"><strong>Turn off ${esc(power.name)}?</strong><span>This will stop playback and turn off the TV.</span></div>
      <button type="button" data-action="tv-power-cancel">Cancel</button>
      <button type="button" class="tv-off-yes" data-action="tv-power-confirm" ${busy ? "disabled" : ""}>${icon("power")}Turn off</button>
    </div>` : ""}
    ${renderPlaybackPosition(row, {position: seekPosition, disabled})}
    ${transport}
    ${renderTvVolume(volume)}
    ${renderTvTracks(row, disabled, audioSwitch, subtitleSwitch)}
    ${renderTvDetails(row)}
  </article>`;
}

export function renderTvPlayback(session, options) {
  const {waiting, readError, controlError, showCover, episodeError, switchingEpisode} = options;
  if (!session && !waiting) return "";
  return `<section class="panel${showCover ? " tv-library-remote" : ""}" aria-label="TV playback">
    ${session ? renderTvSession(session, options) : `<div class="panel-head"><h2>Starting on TV</h2></div><p class="playback-note" role="status">${esc(waiting)}</p>`}
    ${switchingEpisode ? '<p class="playback-note" role="status">Starting episode…</p>' : ""}
    ${episodeError ? `<p class="playback-note" role="status">${esc(episodeError)}</p>` : ""}
    ${readError ? `<p class="playback-note" role="status">${esc(readError)}</p>` : ""}
    ${controlError ? `<p class="playback-note" role="alert">${esc(controlError)}</p>` : ""}
  </section>`;
}

function renderWatch(row, posters) {
  const duration = playbackTime(row.duration);
  const date = row.date ? `<time datetime="${esc(row.date)}" title="${esc(watchTimestamp(row.date))}">${esc(age(row.date))}</time>` : "";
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

export function renderPlayback(data, connected, posters = new Map(), canSeeStats = false, stats = null) {
  const tabs = canSeeStats ? `<div class="toolbar playback-switcher"><div class="tabs" role="group" aria-label="Playback view">
    <button type="button" class="tab ${stats ? "" : "active"}" data-action="playback-activity" aria-pressed="${!stats}">Activity</button>
    <button type="button" class="tab ${stats ? "active" : ""}" data-action="playback-stats" aria-pressed="${!!stats}">Statistics</button>
  </div></div>` : "";
  if (canSeeStats && stats) return tabs + renderPlaybackStats(stats);
  const history = data.history || [];
  return tabs + `<div class="playback-grid">
    <section class="panel" data-live-key="now-playing">${renderNowPlaying(data, connected, posters)}</section>
    <section class="panel"><div class="panel-head"><h2>Recent watch history</h2></div>
      ${data.history_error ? `<p class="playback-note" role="status">${esc(data.history_error)}</p>` : ""}
      ${history.length ? history.map(row => renderWatch(row, posters)).join("") : empty(connected && !data.history_error ? "No watch history yet" : "Watch history unavailable", "", "clock")}
    </section>
  </div>`;
}
