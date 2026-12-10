"""Queue, library, episode and manual release operations for Radarr/Sonarr."""

from __future__ import annotations

import asyncio
from hashlib import sha256
import json
import secrets
from time import monotonic

from .api import MediaError
from .models import activity_row, poster_url


async def activity(client):
    include = {"includeMovie": "true"} if client.service == "radarr" else {"includeSeries": "true", "includeEpisode": "true"}

    async def section(name):
        params = {"page": 1, "pageSize": 20, **include}
        if name == "history":
            params.update(sortKey="date", sortDirection="descending")
        data = await client.request("GET", name, params=params)
        return {"total": data.get("totalRecords", 0), "rows": [activity_row(r, name) for r in data.get("records", [])]}

    queue, history = await asyncio.gather(section("queue"), section("history"))
    return {"queue": queue, "history": history}


async def library(client):
    is_tv = client.service == "sonarr"
    records = await client.request("GET", "series" if is_tv else "movie")
    if not isinstance(records, list):
        raise MediaError("The manager returned an invalid library.")
    rows = []
    for media in records:
        stats = media.get("statistics") or {}
        has_file = stats.get("episodeFileCount", 0) > 0 if is_tv else bool(media.get("hasFile"))
        monitored = bool(media.get("monitored"))
        if is_tv:
            missing = max(0, stats.get("episodeCount", 0) - stats.get("episodeFileCount", 0))
            category = "missing" if missing and monitored else "downloaded" if has_file and monitored else "unmonitored" if has_file else "optional" if not monitored else "unreleased"
        else:
            missing = 0
            category = ("downloaded" if monitored else "unmonitored") if has_file else "unreleased" if not media.get("isAvailable") else "missing" if monitored else "optional"
        rows.append({
            "id": media.get("id"), "title": media.get("title") or "Unknown title", "year": media.get("year"),
            "poster": poster_url(media), "overview": media.get("overview") or "", "category": category,
            "monitored": monitored, "has_file": has_file, "missing_episodes": missing,
            "episodes": stats.get("episodeFileCount") if is_tv else None,
            "total_episodes": stats.get("episodeCount") if is_tv else None,
            "size": stats.get("sizeOnDisk") if is_tv else media.get("sizeOnDisk"),
        })
    return sorted(rows, key=lambda row: row["title"].casefold())


async def episodes(client, series_id):
    rows = await client.request("GET", "episode", params={"seriesId": series_id})
    return sorted([{
        "id": ep["id"], "season": ep["seasonNumber"], "episode": ep["episodeNumber"],
        "title": ep.get("title") or "Unknown episode", "has_file": ep.get("hasFile", False),
        "monitored": ep.get("monitored", False), "air_date": ep.get("airDateUtc"),
    } for ep in rows if ep.get("seriesId") == series_id], key=lambda ep: (ep["season"], ep["episode"]))


def _file_revision(record):
    fields = ("id", "movieId", "path", "relativePath", "size", "dateAdded")
    identity = json.dumps([record.get(name) for name in fields], separators=(",", ":"))
    return sha256(identity.encode()).hexdigest()


def _movie_file_details(record):
    path = record.get("path") or record.get("relativePath") or ""
    name = path.replace("\\", "/").rsplit("/", 1)[-1] or "Movie file"
    info = record.get("mediaInfo") or {}
    audio = [
        {field: track.get(field) for field in ("language", "codec", "channels", "title")}
        for track in info.get("audioStreams") or [] if isinstance(track, dict)
    ]
    if not audio and (info.get("audioCodec") or info.get("audioLanguages")):
        audio = [{"language": info.get("audioLanguages"), "codec": info.get("audioCodec"), "channels": info.get("audioChannels")}]
    subtitles = sorted({
        track["language"] for track in info.get("subtitleStreams") or []
        if isinstance(track, dict) and track.get("language")
    })
    return {
        "id": record["id"], "revision": _file_revision(record), "name": name, "path": path,
        "size": record.get("size"), "date_added": record.get("dateAdded"),
        "quality": ((record.get("quality") or {}).get("quality") or {}).get("name"),
        "resolution": info.get("resolution"), "video_codec": info.get("videoCodec"),
        "dynamic_range": info.get("videoDynamicRangeType") or info.get("videoDynamicRange"),
        "languages": [language["name"] for language in record.get("languages") or []
                      if isinstance(language, dict) and language.get("name")],
        "audio": audio, "subtitles": ", ".join(subtitles) or info.get("subtitles"),
    }


async def movie_files(client, movie_id):
    records = await client.request("GET", "moviefile", params={"movieId": movie_id})
    if not isinstance(records, list):
        raise MediaError("Radarr returned an invalid movie file list.")
    return [_movie_file_details(record) for record in records if isinstance(record, dict)
            and record.get("movieId") == movie_id and type(record.get("id")) is int and record["id"] > 0]


async def delete_movie_file(client, movie_id, file_id, revision):
    """Delete only the file the admin reviewed, through Radarr's file endpoint."""
    try:
        record = await client.request("GET", f"moviefile/{file_id}")
    except MediaError as err:
        if err.status == 404:
            raise MediaError("This file is no longer in Radarr. Reload the file list and review it again.") from err
        raise
    if (not isinstance(record, dict) or record.get("id") != file_id
            or record.get("movieId") != movie_id or _file_revision(record) != revision):
        raise MediaError("This movie file has changed. Reload the file list and review it again.")
    await client.request("DELETE", f"moviefile/{file_id}", timeout=60)


class ReleaseSelections:
    """Bind short-lived opaque download selections to a user and manager."""

    def __init__(self):
        self.tokens = {}

    def prune(self):
        now = monotonic()
        self.tokens = {key: value for key, value in self.tokens.items() if value[0] > now}
        # Bound memory even when a dashboard repeatedly searches many releases.
        if len(self.tokens) > 2000:
            self.tokens = dict(list(self.tokens.items())[-1000:])

    async def search(self, client, media_id, user_id, series_id=None):
        field = "episodeId" if client.service == "sonarr" else "movieId"
        rows = await client.request("GET", "release", params={field: media_id}, timeout=90)
        self.prune()
        result = []
        for raw in rows:
            row = {k: raw.get(k) for k in ("title", "indexer", "protocol", "size", "seeders", "leechers", "ageHours", "rejected")}
            row["quality"] = ((raw.get("quality") or {}).get("quality") or {}).get("name")
            row["languages"] = [l.get("name") for l in raw.get("languages", []) if l.get("name")]
            # Do not forward URLs, passkeys, or raw diagnostic objects from a tracker.
            row["rejections"] = [r for r in raw.get("rejections", []) if isinstance(r, str)
                                 and "://" not in r and not any(k in r.lower() for k in ("apikey", "passkey", "token="))]
            matches = True
            if client.service == "sonarr":
                matches = raw.get("mappedSeriesId") in (None, 0, series_id) and raw.get("episodeRequested") is not False
                if raw.get("episodeIds"):
                    matches = matches and media_id in raw["episodeIds"]
                row["full_season"] = bool(raw.get("fullSeason"))
            else:
                matches = raw.get("mappedMovieId") in (None, 0, media_id)
            if user_id and raw.get("guid") and raw.get("indexerId") and matches:
                token = secrets.token_urlsafe(24)
                self.tokens[token] = (monotonic() + 600, user_id, client.service,
                                      {"guid": raw["guid"], "indexerId": raw["indexerId"], field: media_id})
                row["token"] = token
            result.append(row)
        return result

    async def grab(self, client, token, user_id):
        value = self.tokens.get(token)
        if not value or value[0] <= monotonic() or value[1:3] != (user_id, client.service):
            raise MediaError("That release selection expired. Search again.")
        self.tokens.pop(token)
        await client.request("POST", "release", payload=value[3], timeout=60)
