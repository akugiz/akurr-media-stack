"""Normalize upstream records into a small, credential-free card model."""

from __future__ import annotations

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
