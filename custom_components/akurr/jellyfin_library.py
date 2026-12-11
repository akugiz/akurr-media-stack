"""Jellyfin movie library records safe to send to the card."""

from __future__ import annotations

from uuid import UUID

MOVIES_PER_PAGE = 48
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


def movie_summary(row):
    item = named_item(row)
    if not item or row.get("Type") != "Movie" or row.get("IsPlaceHolder"):
        return None
    tags = row.get("ImageTags")
    year, rating = row.get("ProductionYear"), row.get("CommunityRating")
    return {
        "id": item["id"], "title": item["name"],
        "year": year if type(year) is int and year > 0 else None,
        "rating": rating if type(rating) in (float, int) and 0 < rating <= 10 else None,
        "has_poster": isinstance(tags, dict) and bool(tags.get("Primary")),
    }


def movie_details(row):
    movie = movie_summary(row)
    if not movie:
        return None
    ticks = row.get("RunTimeTicks")
    genres = row.get("Genres")
    streams = row.get("MediaStreams")
    streams = [stream for stream in streams if isinstance(stream, dict)] if isinstance(streams, list) else []
    video = next((stream for stream in streams if stream.get("Type") == "Video"), {})
    movie.update({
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
    return movie


def can_view_library(coordinator, user):
    config = coordinator.entry.data.get("connections", {}).get("jellyfin", {})
    return bool(user and user.is_active and (user.is_admin or user.id in config.get("allowed_library_viewers", [])))
