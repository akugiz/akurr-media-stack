"""Normalize Jellystat playback metadata for display in Akurr."""

from __future__ import annotations

from datetime import UTC, datetime
from math import isfinite

HISTORY_LIMIT = 15
TICKS_PER_SECOND = 10_000_000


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


def session_row(row):
    if not isinstance(row, dict) or not isinstance(row.get("NowPlayingItem"), dict) or not row["NowPlayingItem"]:
        return None
    item = row["NowPlayingItem"]
    state = row.get("PlayState") if isinstance(row.get("PlayState"), dict) else {}
    transcode = row.get("TranscodingInfo") if isinstance(row.get("TranscodingInfo"), dict) else {}
    title, episode = _title_and_episode(item.get("Name"), item.get("SeriesName"), item.get("ParentIndexNumber"), item.get("IndexNumber"))
    position, duration = _number(state.get("PositionTicks")), _number(item.get("RunTimeTicks"))
    streams = item.get("MediaStreams")
    streams = [stream for stream in streams if isinstance(stream, dict)] if isinstance(streams, list) else []
    audio_index = state.get("AudioStreamIndex")
    video = next((stream for stream in streams if stream.get("Type") == "Video"), {})
    audio = next((stream for stream in streams if stream.get("Type") == "Audio"
                  and (audio_index is None or stream.get("Index") == audio_index)), {})
    video_output = transcode if transcode.get("IsVideoDirect") is not True else {}
    audio_output = transcode if transcode.get("IsAudioDirect") is not True else {}
    return {
        "id": _text(row.get("Id")), "title": title, "episode": episode,
        "user": _text(row.get("UserName")), "device": _text(row.get("DeviceName")), "client": _text(row.get("Client")),
        "paused": state.get("IsPaused") is True, "method": _method(state.get("PlayMethod"), transcode),
        "position": position / TICKS_PER_SECOND if position is not None else None,
        "duration": duration / TICKS_PER_SECOND if duration else None,
        "video_codec": _text(video_output.get("VideoCodec")) or _text(video.get("Codec")),
        "height": _number(video_output.get("Height")) or _number(video.get("Height")),
        "audio_codec": _text(audio_output.get("AudioCodec")) or _text(audio.get("Codec")),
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


def history_rows(groups, limit=HISTORY_LIMIT):
    rows = []
    for group in groups:
        if not isinstance(group, dict):
            continue
        # Jellystat groups repeat plays of a title. Use the individual records and durations.
        events = group.get("results")
        for event in events[:limit] if isinstance(events, list) and events else [group]:
            if not isinstance(event, dict):
                continue
            title, episode = _title_and_episode(event.get("NowPlayingItemName") or group.get("NowPlayingItemName"),
                                                event.get("SeriesName") or group.get("SeriesName"),
                                                event.get("SeasonNumber", group.get("SeasonNumber")),
                                                event.get("EpisodeNumber", group.get("EpisodeNumber")))
            rows.append({
                "title": title, "episode": episode, "user": _text(event.get("UserName")),
                "device": _text(event.get("DeviceName")), "client": _text(event.get("Client")),
                "method": _method(event.get("PlayMethod")), "duration": _number(event.get("PlaybackDuration")),
                "date": _utc_date(event.get("ActivityDateInserted")),
            })
    return sorted(rows, key=lambda row: row["date"] or "", reverse=True)[:limit]
