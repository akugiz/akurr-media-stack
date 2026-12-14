"""Normalize Jellystat playback metadata for display in Akurr."""

from __future__ import annotations

from datetime import UTC, datetime
from hashlib import sha256
import json
from math import isfinite
from uuid import UUID

HISTORY_LIMIT = 15
STATS_LIMIT = 250
TICKS_PER_SECOND = 10_000_000
TRACK_COMMANDS = {"audio": "SetAudioStreamIndex", "subtitle": "SetSubtitleStreamIndex"}


def _text(value):
    return (value.strip() or None) if isinstance(value, str) else None


def _number(value):
    if type(value) not in (int, float, str):
        return None
    try:
        number = float(value)
    except (ValueError, OverflowError):
        return None
    return number if isfinite(number) and number >= 0 else None


def _objects(value):
    return [entry for entry in value if isinstance(entry, dict)] if isinstance(value, list) else []


def _poster_id(value):
    if isinstance(value, str):
        try:
            return UUID(value).hex
        except ValueError:
            pass
    return None


def visible_rows(rows, profile_id):
    """Keep unverified activity out of personal views and strip the internal owner ID."""
    return [{key: value for key, value in row.items() if key != "_profile_id"}
            for row in rows if isinstance(row, dict) and (not profile_id or row.get("_profile_id") == profile_id)]


def statistics(rows, profile_id):
    """Keep distinct accounts separate without exposing Jellyfin IDs or poster references."""
    viewers = {}
    plays = []
    for row in rows:
        owner = row.get("_profile_id")
        if profile_id and owner != profile_id:
            continue
        if len(plays) >= STATS_LIMIT:
            return {"rows": plays, "truncated": True}
        # Viewer numbers belong only to this result, never to a future query.
        key = ("id", owner) if owner else ("name", row.get("user"))
        viewer = viewers.setdefault(key, len(viewers))
        play = {field: row.get(field) for field in
                ("title", "episode", "user", "date", "device", "client", "duration", "method")}
        plays.append({**play, "viewer": viewer})
    return {"rows": plays, "truncated": False}


def _track_mode(direct, method):
    if direct is False:
        return "transcoding"
    if direct is True or method in ("Direct Play", "Direct Stream"):
        return "direct"
    return None


def _video_format(codec, width, height, bitrate):
    return {"codec": _text(codec), "width": _number(width), "height": _number(height), "bitrate": _number(bitrate)}


def _audio_format(codec, channels, layout, bitrate):
    return {"codec": _text(codec), "channels": _number(channels), "layout": _text(layout), "bitrate": _number(bitrate)}


def _track(mode, source, output):
    if not any(source.values()) and not any(output.values()):
        return None
    return {"mode": mode, "source": source, "output": output if mode == "transcoding" else None}


def _transcode_reasons(value):
    parts = value.split(",") if isinstance(value, str) else value if isinstance(value, list) else []
    return list(dict.fromkeys(reason for part in parts if (reason := _text(part)) and reason.lower() != "none"))


def _method(value, transcoding=None):
    if transcoding:
        video, audio = transcoding.get("IsVideoDirect"), transcoding.get("IsAudioDirect")
        if video is False or audio is False:
            return "Transcoding"
        if video is True and audio is True:
            return "Direct Stream"
    method = value.lower().replace(" ", "") if isinstance(value, str) else ""
    return {"directplay": "Direct Play", "directstream": "Direct Stream",
            "transcode": "Transcoding", "transcoding": "Transcoding"}.get(method)


def _title_and_episode(title, series, season, episode):
    title = _text(title)
    series = _text(series)
    if series:
        number = f"S{season:02}E{episode:02}" if type(season) is int and type(episode) is int else None
        return series, " · ".join(part for part in (number, title) if part) or None
    return title or "Unknown title", None


def _track_label(track):
    """Prefer the title from Jellyfin's track menu."""
    if title := _text(track.get("DisplayTitle")):
        return title
    language = _text(track.get("DisplayLanguage")) or _text(track.get("LocalizedLanguage")) or _text(track.get("Language"))
    if language:
        language = {"en": "English", "eng": "English", "lt": "Lithuanian", "lit": "Lithuanian"}.get(language.lower(), language)
    codec = (_text(track.get("Codec")) or "").upper()
    channels = _text(track.get("ChannelLayout"))
    if not channels and type(track.get("Channels")) is int:
        channels = f'{track["Channels"]} ch'
    parts = [language, _text(track.get("Title")), codec, channels]
    if track.get("Type") == "Subtitle":
        for flag, label in (("IsForced", "Forced"), ("IsHearingImpaired", "SDH"), ("IsExternal", "External")):
            if track.get(flag) is True:
                parts.append(label)
    return " · ".join(dict.fromkeys(part for part in parts if part)) or f'Track {track["Index"]}'


def _track_options(row, kind, tracks, index, source_id):
    """Return only TV controls, without file paths or raw media source data."""
    choices = {}
    for track in tracks:
        key = track.get("Index")
        if type(key) is not int or not 0 <= key <= 2**31 - 1:
            continue
        if key in choices:
            return {}  # The app could not distinguish these streams.
        choices[key] = _track_label(track)
    # Even a single subtitle stream can be switched on and off.
    if not choices or (kind == "audio" and len(choices) < 2):
        return {}
    commands = row.get("SupportedCommands")
    if commands is None and isinstance(row.get("Capabilities"), dict):
        commands = row["Capabilities"].get("SupportedCommands")
    # A session can stay open while the TV changes versions of the same movie.
    # Bind choices to this source and profile, independently of the current selection.
    revision = None
    if isinstance(commands, list) and TRACK_COMMANDS[kind] in commands:
        identity = [row.get("Id"), row.get("UserId"), row["NowPlayingItem"].get("Id"), source_id, choices]
        if kind == "subtitle":
            identity.append(kind)
        revision = sha256(json.dumps(identity).encode()).hexdigest()
    current = index if type(index) is int and index in choices else None
    if kind == "subtitle" and (index is None or index == -1):
        current = -1
    return {
        f"{kind}_tracks": [{"index": key, "label": label} for key, label in choices.items()],
        f"{kind}_index": current,
        f"{kind}_revision": revision,
    }


def session_row(row, *, tv_remote=False):
    if not isinstance(row, dict) or not isinstance(row.get("NowPlayingItem"), dict) or not row["NowPlayingItem"]:
        return None
    item = row["NowPlayingItem"]
    state = row.get("PlayState") if isinstance(row.get("PlayState"), dict) else {}
    transcode = row.get("TranscodingInfo") if isinstance(row.get("TranscodingInfo"), dict) else {}
    title, episode = _title_and_episode(item.get("Name"), item.get("SeriesName"), item.get("ParentIndexNumber"), item.get("IndexNumber"))
    position, duration = _number(state.get("PositionTicks")), _number(item.get("RunTimeTicks"))
    source_id = state.get("MediaSourceId")
    sources = _objects(item.get("MediaSources"))
    source = next((source for source in sources if source_id and source.get("Id") == source_id), {})
    if not source_id and len(sources) == 1:
        source = sources[0]
    streams = _objects(source.get("MediaStreams")) or _objects(item.get("MediaStreams"))
    audio_index = state.get("AudioStreamIndex")
    video = next((stream for stream in streams if stream.get("Type") == "Video"), {})
    audio_tracks = [stream for stream in streams if stream.get("Type") == "Audio"]
    options = {}
    if tv_remote and (source or not sources):
        active_id = source_id or source.get("Id")
        subtitles = [stream for stream in streams if stream.get("Type") == "Subtitle"]
        options = _track_options(row, "audio", audio_tracks, audio_index, active_id)
        options.update(_track_options(row, "subtitle", subtitles, state.get("SubtitleStreamIndex"), active_id))
        if options and len(audio_tracks) == 1 and type(audio_tracks[0].get("Index")) is int:
            options["audio_label"] = _track_label(audio_tracks[0])
    if audio_index is None:
        audio = next((stream for stream in audio_tracks if stream.get("IsDefault")), next(iter(audio_tracks), {}))
    else:
        audio = next((stream for stream in audio_tracks if stream.get("Index") == audio_index), {})
    video_output = transcode if transcode.get("IsVideoDirect") is not True else {}
    audio_output = transcode if transcode.get("IsAudioDirect") is not True else {}
    method = _method(state.get("PlayMethod"), transcode)
    source_video = _video_format(video.get("Codec"), video.get("Width"), video.get("Height"), video.get("BitRate"))
    output_video = _video_format(video_output.get("VideoCodec"), video_output.get("Width"), video_output.get("Height"), video_output.get("VideoBitrate"))
    source_audio = _audio_format(audio.get("Codec"), audio.get("Channels"), audio.get("ChannelLayout"), audio.get("BitRate"))
    output_audio = _audio_format(audio_output.get("AudioCodec"), audio_output.get("AudioChannels"), None, audio_output.get("AudioBitrate"))
    return {
        **options,
        "id": _text(row.get("Id")), "title": title, "episode": episode,
        "user": _text(row.get("UserName")), "device": _text(row.get("DeviceName")), "client": _text(row.get("Client")),
        "paused": state.get("IsPaused") is True, "method": method,
        "poster_id": _poster_id(item.get("SeriesId")) or _poster_id(item.get("Id")),
        "position": position / TICKS_PER_SECOND if position is not None else None,
        "duration": duration / TICKS_PER_SECOND if duration else None,
        "video_codec": output_video["codec"] or source_video["codec"],
        "height": output_video["height"] or source_video["height"],
        "audio_codec": output_audio["codec"] or source_audio["codec"],
        "video": _track(_track_mode(transcode.get("IsVideoDirect"), method), source_video, output_video),
        "audio": _track(_track_mode(transcode.get("IsAudioDirect"), method), source_audio, output_audio),
        "stream_bitrate": _number(transcode.get("Bitrate")) or None,
        "source_bitrate": _number(source.get("Bitrate")) or _number(item.get("Bitrate")) or None,
        "encoding_fps": _number(transcode.get("Framerate")) or None,
        "transcode_reasons": _transcode_reasons(transcode.get("TranscodeReasons")),
    }


def _utc_date(value):
    if not isinstance(value, str):
        return None
    try:
        date = datetime.fromisoformat(value)
        if date.tzinfo is None:
            date = date.replace(tzinfo=UTC)
        return date.astimezone(UTC).isoformat()
    except (ValueError, OverflowError):
        return None


def history_rows(groups, limit=HISTORY_LIMIT, *, profile_id=None):
    rows = []
    for group in groups:
        if not isinstance(group, dict):
            continue
        # Jellystat groups repeat plays of a title. Use the individual records and durations.
        events = group.get("results")
        for event in events[:limit] if isinstance(events, list) and events else [group]:
            if not isinstance(event, dict):
                continue
            owner = _poster_id(event.get("UserId", group.get("UserId")))
            if profile_id and owner != profile_id:
                continue
            title, episode = _title_and_episode(event.get("NowPlayingItemName") or group.get("NowPlayingItemName"),
                                                event.get("SeriesName") or group.get("SeriesName"),
                                                event.get("SeasonNumber", group.get("SeasonNumber")),
                                                event.get("EpisodeNumber", group.get("EpisodeNumber")))
            username = _text(event.get("UserName"))
            if not username and owner == _poster_id(group.get("UserId")):
                username = _text(group.get("UserName"))
            rows.append({
                "_profile_id": owner,
                "title": title, "episode": episode, "user": username,
                "poster_id": _poster_id(event.get("NowPlayingItemId")) or _poster_id(group.get("NowPlayingItemId")),
                "device": _text(event.get("DeviceName")), "client": _text(event.get("Client")),
                "method": _method(event.get("PlayMethod")), "duration": _number(event.get("PlaybackDuration")),
                "date": _utc_date(event.get("ActivityDateInserted")),
            })
    return sorted(rows, key=lambda row: row["date"] or "", reverse=True)[:limit]
