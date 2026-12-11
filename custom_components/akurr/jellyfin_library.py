"""Jellyfin library records safe to send to the card."""

from __future__ import annotations

from uuid import UUID

MOVIES_PER_PAGE = 48
RESUME_LIMIT = 12
MOVIE_SORT = {
    "title": ("SortName", "Ascending"),
    "added": ("DateCreated,SortName", "Descending,Ascending"),
    "year": ("ProductionYear,SortName", "Descending,Ascending"),
    "rating": ("CommunityRating,SortName", "Descending,Ascending"),
}


def item_id(value):
    if isinstance(value, str):
        try:
            return UUID(value).hex
        except ValueError:
            pass
    return None


def named_item(row):
    if not isinstance(row, dict):
        return None
    key, name = item_id(row.get("Id")), row.get("Name")
    if key and isinstance(name, str) and name.strip():
        return {"id": key, "name": name.strip()}
    return None


def media_summary(row, item_type):
    item = named_item(row)
    if not item or row.get("Type") != item_type or row.get("IsPlaceHolder") or row.get("LocationType") == "Virtual":
        return None
    tags = row.get("ImageTags")
    year, rating = row.get("ProductionYear"), row.get("CommunityRating")
    return {
        "id": item["id"], "title": item["name"],
        "year": year if type(year) is int and year > 0 else None,
        "rating": rating if type(rating) in (float, int) and 0 < rating <= 10 else None,
        "has_poster": isinstance(tags, dict) and bool(tags.get("Primary")),
    }


def episode_summary(row):
    episode = media_summary(row, "Episode")
    if not episode:
        return None
    series = row.get("SeriesName")
    episode.update({
        "series": series if isinstance(series, str) else "",
        "season_number": nonnegative_int(row.get("ParentIndexNumber")),
        "episode_number": nonnegative_int(row.get("IndexNumber")),
        "media_type": "tv",
    })
    if item_id(row.get("SeriesId")) and row.get("SeriesPrimaryImageTag"):
        episode["poster_id"] = item_id(row["SeriesId"])
        episode["has_poster"] = True
    return episode


def nonnegative_int(value):
    return value if type(value) is int and value >= 0 else None


def media_details(row, item_type):
    media = episode_summary(row) if item_type == "Episode" else media_summary(row, item_type)
    if not media:
        return None
    ticks = row.get("RunTimeTicks")
    genres = row.get("Genres")
    streams = row.get("MediaStreams")
    streams = [stream for stream in streams if isinstance(stream, dict)] if isinstance(streams, list) else []
    video = next((stream for stream in streams if stream.get("Type") == "Video"), {})
    media.update({
        "overview": row["Overview"] if isinstance(row.get("Overview"), str) else "",
        "content_rating": row["OfficialRating"] if isinstance(row.get("OfficialRating"), str) else None,
        "minutes": round(ticks / 600_000_000) if type(ticks) is int and ticks > 0 else None,
        "genres": [name for name in genres if isinstance(name, str)] if isinstance(genres, list) else [],
        "video": {
            "codec": video.get("Codec"),
            "width": video.get("Width"),
            "height": video.get("Height"),
        },
        "audio": list(dict.fromkeys(
            name for track in streams if track.get("Type") == "Audio"
            and isinstance(name := (track.get("DisplayLanguage") or track.get("Language")), str)
        )),
    })
    return media


def resume_position(row):
    user_data = row.get("UserData")
    if not isinstance(user_data, dict) or user_data.get("Played") is True:
        return 0
    position = nonnegative_int(user_data.get("PlaybackPositionTicks"))
    duration = nonnegative_int(row.get("RunTimeTicks"))
    return position if position and (not duration or position < duration) else 0


def resume_item(row):
    if not isinstance(row, dict):
        return None
    media = episode_summary(row) if row.get("Type") == "Episode" else media_summary(row, "Movie")
    position = resume_position(row)
    if not media or not position:
        return None
    duration = nonnegative_int(row.get("RunTimeTicks"))
    return {
        "media_type": "movie", **media,
        "played_seconds": position // 10_000_000,
        "progress": max(1, min(99, round(100 * position / duration))) if duration else None,
    }


def can_view_library(coordinator, user):
    config = coordinator.entry.data.get("connections", {}).get("jellyfin", {})
    return bool(user and user.is_active and (user.is_admin or user.id in config.get("allowed_library_viewers", [])))
