"""Normalize upstream records into a small, credential-free card model."""

from __future__ import annotations

import re
from urllib.parse import parse_qsl, urlsplit


def public_url(value, *, tracker_only=False):
    if not isinstance(value, str):
        return None
    try:
        parts = urlsplit(value.strip())
        if (parts.scheme not in ("http", "https") or not parts.hostname
                or parts.username is not None or parts.password is not None):
            return None
        if tracker_only and parts.hostname not in ("torrent.ai", "www.torrent.ai", "torrent.lt", "www.torrent.lt"):
            return None
        if any(k.lower() in ("apikey", "api_key", "passkey", "token", "auth", "sid") for k, _ in parse_qsl(parts.query)):
            return None
        return value.strip()
    except ValueError:
        return None


def poster_url(media):
    candidates = [media.get("remotePoster")]
    images = media.get("images")
    if isinstance(images, list):
        candidates.extend(
            image.get("remoteUrl") for image in images
            if isinstance(image, dict) and image.get("coverType") == "poster"
        )
    return next((url for value in candidates if (url := public_url(value)) and not urlsplit(url).query), None)


def download_percent(record):
    size, left = record.get("size"), record.get("sizeleft", record.get("sizeLeft"))
    if isinstance(size, (int, float)) and size > 0 and isinstance(left, (int, float)):
        return round(max(0, min(100, 100 * (1 - left / size))), 1)
    return None


def _release_label(value):
    """Expose display names only, never tracker links or manager credentials."""
    if isinstance(value, dict):
        value = value.get("name")
    label = _detail_text(value)
    if (not label or len(label) > 160 or label.casefold() in {"unknown", "n/a", "none"}
            or re.search(r"[/\\?=&@]|[\x00-\x1f]|(?:api[ _-]?key|passkey|token)\s*:", label, re.I)):
        return None
    return label


def release_metadata(record):
    """Queue and grab history can use different field names for the same release."""
    data = record.get("data")
    data = data if isinstance(data, dict) else {}
    indexer = (_release_label(record.get("indexer")) or _release_label(data.get("indexer"))
               or _release_label(data.get("Indexer")))
    names = {}
    for value in (record.get("languages"), record.get("language")):
        for entry in value if isinstance(value, list) else [value]:
            if name := _release_label(entry):
                names.setdefault(name.casefold(), name)
        if names:
            break
    return {"indexer": indexer, "languages": list(names.values())}


def activity_row(record, section):
    movie, show, episode = record.get("movie") or {}, record.get("series") or {}, record.get("episode") or {}
    media = movie or show
    row = {
        "id": record.get("id"), "media_id": media.get("id") or record.get("movieId") or record.get("seriesId"),
        "title": media.get("title") or record.get("sourceTitle") or record.get("title") or "Unknown title",
        "poster": poster_url(media), "episode": None,
        "state": record.get("eventType") if section == "history" else record.get("trackedDownloadState") or record.get("status"),
        "date": record.get("date"), "quality": ((record.get("quality") or {}).get("quality") or {}).get("name"),
        "percent": download_percent(record), "eta": record.get("timeleft"),
        **release_metadata(record),
    }
    if episode.get("seasonNumber") is not None and episode.get("episodeNumber") is not None:
        row["episode"] = f"S{episode['seasonNumber']:02}E{episode['episodeNumber']:02}"
    return row


def media_result(item, media_type=None):
    kind = media_type or item.get("mediaType")
    if kind not in ("movie", "tv") or not item.get("id"):
        return None
    info = item.get("mediaInfo") or {}
    date = item.get("releaseDate") if kind == "movie" else item.get("firstAirDate")
    poster = item.get("posterPath")
    if not isinstance(poster, str) or not poster.startswith("/") or poster.startswith("//"):
        poster = None
    return {
        "id": item["id"], "media_type": kind,
        "title": item.get("title") or item.get("name") or "Unknown title",
        "year": date[:4] if isinstance(date, str) else None,
        "overview": item.get("overview") or "", "poster": f"https://image.tmdb.org/t/p/w342{poster}" if poster else None,
        "rating": item.get("voteAverage"), "media_status": info.get("status"),
        "media_status_4k": info.get("status4k"),
    }


def _detail_records(value):
    return [entry for entry in value if isinstance(entry, dict)] if isinstance(value, list) else []


def _detail_text(value):
    return value.strip() if isinstance(value, str) else ""


def _detail_names(records):
    return list(dict.fromkeys(name for entry in records if (name := _detail_text(entry.get("name")))))


def _positive_int(value):
    return value if type(value) is int and value > 0 else None


def seerr_request_row(request):
    """Keep request IDs distinct from the TMDB IDs used to open a title."""
    media = request.get("media")
    if not isinstance(media, dict):
        return None
    kind = request.get("type") or media.get("mediaType")
    media_id = _positive_int(media.get("tmdbId"))
    request_id = _positive_int(request.get("id"))
    if kind not in ("movie", "tv") or not media_id or not request_id:
        return None
    seasons = sorted({n for season in _detail_records(request.get("seasons"))
                      if (n := _positive_int(season.get("seasonNumber")))}) if kind == "tv" else []
    return {
        "id": media_id, "media_type": kind, "request_id": request_id,
        "is_4k": request.get("is4k") is True, "seasons": seasons,
        "request_status": _positive_int(request.get("status")),
        "media_status": _positive_int(media.get("status")),
        "media_status_4k": _positive_int(media.get("status4k")),
        "requested_at": _detail_text(request.get("createdAt")),
        "updated_at": _detail_text(request.get("updatedAt")),
        "profile": _detail_text(request.get("profileName")),
    }


def seerr_request_title(item, kind):
    """Only public, stable metadata is reusable across requests for one title."""
    def artwork(key, size):
        path = _detail_text(item.get(key))
        if re.fullmatch(r"/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)", path, re.I):
            return f"https://image.tmdb.org/t/p/{size}{path}"
        return None

    date = _detail_text(item.get("firstAirDate" if kind == "tv" else "releaseDate"))
    return {
        "title": _detail_text(item.get("title")) or _detail_text(item.get("name")),
        "year": date[:4] if date[:4].isdigit() else "",
        "poster": artwork("posterPath", "w342"), "backdrop": artwork("backdropPath", "w780"),
        "youtube_trailer_id": _seerr_trailer_id(item.get("relatedVideos")),
    }


def _media_score(value, maximum):
    return value if type(value) in (float, int) and 0 <= value <= maximum else None


def imdb_title_id(value):
    return value if isinstance(value, str) and re.fullmatch(r"tt[0-9]{7,12}", value) else None


def _rating_link_value(url, domain, pattern):
    checked = public_url(url)
    if not checked:
        return None
    parts = urlsplit(checked)
    if parts.hostname not in (domain, f"www.{domain}"):
        return None
    match = re.fullmatch(pattern, parts.path)
    return match.group(1) if match else None


def _seerr_trailer_id(videos):
    """Select a YouTube trailer without forwarding third-party URLs or query strings."""
    best_key = None
    best_rank = (-1, -1)
    for video in _detail_records(videos):
        if _detail_text(video.get("type")).lower() != "trailer" or _detail_text(video.get("site")).lower() != "youtube":
            continue
        key = _detail_text(video.get("key"))
        if not re.fullmatch(r"[A-Za-z0-9_-]{11}", key):
            continue
        official = video.get("official") is True or bool(re.search(r"\bofficial\b", _detail_text(video.get("name")), re.I))
        rank = (official, _positive_int(video.get("size")) or 0)
        if rank > best_rank:
            best_key, best_rank = key, rank
    return best_key


def _seerr_certification(item, media_type, country):
    ratings = item.get("contentRatings" if media_type == "tv" else "releases")
    if not isinstance(ratings, dict):
        return None
    available = {}
    for row in _detail_records(ratings.get("results")):
        region = _detail_text(row.get("iso_3166_1")).upper()
        rating = _detail_text(row.get("rating"))
        if not rating and media_type == "movie":
            rating = next((name for release in _detail_records(row.get("release_dates"))
                           if (name := _detail_text(release.get("certification")))), "")
        if region and rating:
            available.setdefault(region, rating)
    preferred = _detail_text(country).upper()
    for region in (preferred, "US", "GB"):
        if region in available:
            return f"{available[region]} ({region})"
    return None


def seerr_details(item, media_type, country=None):
    """Keep title metadata separate from Seerr's media and request records."""
    credits = item.get("credits")
    credits = credits if isinstance(credits, dict) else {}
    cast = []
    seen = set()
    for person in _detail_records(credits.get("cast")):
        name = _detail_text(person.get("name"))
        if not name or name in seen:
            continue
        seen.add(name)
        path = _detail_text(person.get("profilePath"))
        cast.append({
            "name": name, "character": _detail_text(person.get("character")),
            "portrait": public_url(f"https://image.tmdb.org/t/p/w185{path}")
            if path.startswith("/") and not path.startswith("//") else None,
        })
        if len(cast) == 6:
            break
    details = {
        "genres": _detail_names(_detail_records(item.get("genres"))),
        "overview": _detail_text(item.get("overview")), "cast": cast,
        "certification": _seerr_certification(item, media_type, country),
        "tmdb_score": _media_score(item.get("voteAverage"), 10),
    }
    trailer_id = _seerr_trailer_id(item.get("relatedVideos"))
    if trailer_id:
        details["youtube_trailer_id"] = trailer_id
    external_ids = item.get("externalIds")
    imdb = imdb_title_id(item.get("imdbId"))
    if not imdb and isinstance(external_ids, dict):
        imdb = imdb_title_id(external_ids.get("imdbId"))
    if imdb:
        details["imdb_id"] = imdb
    if media_type == "tv":
        runtimes = item.get("episodeRunTime")
        runtime_values = runtimes if isinstance(runtimes, list) else []
        details.update(
            episode_minutes=sorted({n for value in runtime_values if (n := _positive_int(value))}),
            seasons=_positive_int(item.get("numberOfSeasons")),
            episodes=_positive_int(item.get("numberOfEpisodes")),
            creators=_detail_names(_detail_records(item.get("createdBy"))),
        )
    else:
        details.update(
            runtime_minutes=_positive_int(item.get("runtime")),
            directors=_detail_names(row for row in _detail_records(credits.get("crew")) if row.get("job") == "Director"),
        )
    return details


def seerr_ratings(rt, imdb=None):
    rt = rt if isinstance(rt, dict) else {}
    ratings = {key: value for key in ("criticsScore", "audienceScore")
               if (value := _media_score(rt.get(key), 100)) is not None}
    path = _rating_link_value(rt.get("url"), "rottentomatoes.com",
                              r"(/(?:m|tv)/[A-Za-z0-9_-]+(?:/s[0-9]+)?)(?:/reviews)?/?")
    if path:
        ratings["rottenTomatoesPath"] = path
    if isinstance(imdb, dict) and (value := _media_score(imdb.get("criticsScore"), 10)):
        ratings["imdbScore"] = value
        imdb_id = _rating_link_value(imdb.get("url"), "imdb.com", r"/title/(tt[0-9]{7,12})(?:/ratings)?/?")
        if imdb_id:
            ratings["imdbId"] = imdb_id
    return ratings


def radarr_ratings(raw):
    if not isinstance(raw, dict):
        return {}
    ratings = {}
    for source, key, maximum in (
        ("imdb", "imdbScore", 10), ("tmdb", "tmdbScore", 10),
        ("trakt", "traktScore", 10), ("metacritic", "metacriticScore", 100),
    ):
        record = raw.get(source)
        if isinstance(record, dict):
            score = _media_score(record.get("value"), maximum)
            if score is not None and (maximum == 100 or score > 0):
                ratings[key] = score
    tomatoes = raw.get("rottenTomatoes")
    if isinstance(tomatoes, dict) and (score := _media_score(tomatoes.get("value"), 100)) is not None:
        kind = _detail_text(tomatoes.get("type")).lower()
        key = {"critic": "criticsScore", "user": "audienceScore"}.get(kind, "rottenTomatoesScore")
        ratings[key] = score
    return ratings


def torrent_group(row):
    state = row.get("state") or ""
    if state in ("error", "missingFiles", "unknown"):
        return "errors"
    if state.startswith(("paused", "stopped")):
        return "paused"
    if state in ("uploading", "stalledUP", "queuedUP", "forcedUP", "checkingUP"):
        return "seeding"
    if state in ("downloading", "metaDL", "forcedDL", "stalledDL", "queuedDL", "checkingDL", "checkingResumeData", "allocating", "forcedMetaDL"):
        return "downloading"
    return "other"
