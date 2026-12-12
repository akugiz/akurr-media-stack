"""Jellyfin library records safe to send to the card."""

from __future__ import annotations

from uuid import UUID

from .models import imdb_title_id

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
        "series_id": item_id(row.get("SeriesId")),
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


def _text(value):
    return value.strip() if isinstance(value, str) else ""


def _records(value):
    return [entry for entry in value if isinstance(entry, dict)] if isinstance(value, list) else []


def _track_languages(streams, track_type):
    return list(dict.fromkeys(
        name for track in streams if track.get("Type") == track_type
        and (name := (_text(track.get("DisplayLanguage")) or _text(track.get("Language"))))
    ))


def _stream_info(streams):
    tracks = _records(streams)
    video = next((track for track in tracks if track.get("Type") == "Video"), {})
    return {
        "video": {
            "codec": _text(video.get("Codec")),
            "width": nonnegative_int(video.get("Width")),
            "height": nonnegative_int(video.get("Height")),
        },
        "audio": _track_languages(tracks, "Audio"),
        "subtitles": _track_languages(tracks, "Subtitle"),
    }


def _media_files(row, streams):
    sources = _records(row.get("MediaSources"))
    files = []
    for source in sources:
        # Keep the item-level tracks as a fallback only for the matching file.
        source_streams = source.get("MediaStreams")
        matches = len(sources) == 1 or item_id(source.get("Id")) == item_id(row.get("Id"))
        tracks = _stream_info(source_streams) if source_streams or not matches else streams
        files.append({
            "name": _text(source.get("Name")),
            "size": nonnegative_int(source.get("Size")) or None,
            "container": _text(source.get("Container")),
            "bitrate": nonnegative_int(source.get("Bitrate")) or None,
            **tracks,
        })
    return files


def _title_credits(row):
    providers = row.get("ProviderIds")
    providers = {key.lower(): value for key, value in providers.items()} if isinstance(providers, dict) else {}
    tmdb = str(providers.get("tmdb") or "")
    tmdb_id = int(tmdb) if tmdb.isascii() and tmdb.isdecimal() and len(tmdb) <= 10 else 0
    people = _records(row.get("People"))
    directors = list(dict.fromkeys(
        name for person in people if person.get("Type") == "Director" and (name := _text(person.get("Name")))
    ))
    cast, seen = [], set()
    for person in people:
        name = _text(person.get("Name"))
        if person.get("Type") not in ("Actor", "GuestStar") or not name or name.casefold() in seen:
            continue
        seen.add(name.casefold())
        cast.append({
            "name": name, "character": _text(person.get("Role")),
            "portrait_id": item_id(person.get("Id")) if person.get("PrimaryImageTag") else None,
        })
        if len(cast) == 6:
            break
    return {
        "directors": directors, "cast": cast, "imdb_id": imdb_title_id(providers.get("imdb")),
        "tmdb_id": tmdb_id if 0 < tmdb_id <= 2_147_483_647 else None,
    }


def media_details(row, item_type):
    media = episode_summary(row) if item_type == "Episode" else media_summary(row, item_type)
    if not media:
        return None
    ticks = row.get("RunTimeTicks")
    genres = row.get("Genres")
    streams = _stream_info(row.get("MediaStreams"))
    media.update({
        "overview": _text(row.get("Overview")),
        "content_rating": _text(row.get("OfficialRating")) or None,
        "minutes": round(ticks / 600_000_000) if type(ticks) is int and ticks > 0 else None,
        "genres": [name for name in genres if isinstance(name, str)] if isinstance(genres, list) else [],
        "video": streams["video"],
        "audio": streams["audio"],
    })
    if item_type in ("Movie", "Series"):
        media.update(_title_credits(row))
    if item_type == "Movie":
        media.update(media_type="movie", files=_media_files(row, streams), subtitles=streams["subtitles"])
    return media


def episode_with_files(row):
    episode = episode_summary(row)
    if episode:
        streams = _stream_info(row.get("MediaStreams"))
        episode["files"] = _media_files(row, streams)
    return episode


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
