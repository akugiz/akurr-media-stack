"""Queue, library, episode and manual release operations for Radarr/Sonarr."""

from __future__ import annotations

import asyncio
from collections import Counter
from dataclasses import dataclass
from datetime import timedelta
from hashlib import sha256
import json
from pathlib import PurePosixPath, PureWindowsPath
import re
import secrets
from time import monotonic

from .api import MediaError
from .const import TORRENT_HASH_PATTERN
from .models import activity_row, download_percent, imdb_title_id, poster_url, radarr_ratings, release_metadata


def _torrent_key(value):
    if isinstance(value, str) and re.fullmatch(TORRENT_HASH_PATTERN, value):
        return value.lower()
    return None


def _torrent_media(records, service, *, history=None):
    """Keep only public artwork and title metadata, keyed privately by download ID."""
    matches = dict(history or {})
    field = "movie" if service == "radarr" else "series"
    for record in records:
        key = _torrent_key(record.get("downloadId"))
        item = record.get(field)
        if not key or not isinstance(item, dict) or not isinstance(item.get("title"), str):
            continue
        title = item["title"].strip()
        if not title:
            continue
        year = item.get("year")
        media = {"service": service, "title": title, "year": year if type(year) is int and year > 0 else None,
                 "poster": poster_url(item)}
        if key not in matches:
            matches[key] = media
        elif previous := matches[key]:
            # A Sonarr season pack can appear once per episode. A collection with
            # several different titles has no single reliable cover.
            if previous["title"] != title or (previous["year"] and media["year"] and previous["year"] != media["year"]):
                matches[key] = None
            elif media["poster"] and not previous["poster"]:
                matches[key] = media
    return matches


def attach_torrent_media(torrents, sources, previous):
    """Keep an exact match while the torrent remains, even after history rolls over."""
    known = {_torrent_key(row.get("hash")): row["media"] for row in previous if row.get("media")}
    for row in torrents:
        key = _torrent_key(row.get("hash"))
        if not key:
            continue
        matches = [items[key] for items in sources.values() if key in items]
        if len(matches) > 1:
            continue
        media = matches[0] if matches else known.get(key)
        if media and media["service"] in sources:
            row["media"] = media


def live_transfers(torrents):
    """Match only verified torrent hashes and usable progress from the current poll."""
    transfers = {}
    for torrent in torrents:
        key = _torrent_key(torrent.get("hash"))
        progress = torrent.get("progress")
        if not key or type(progress) not in (int, float) or not 0 <= progress <= 1:
            continue
        if torrent.get("group") == "downloading" or (progress == 1 and torrent.get("group") == "seeding"):
            transfers[key] = torrent
    return transfers


def _current_transfer(record, transfers):
    if (record.get("status") in ("downloading", "queued", None)
            and record.get("trackedDownloadState") in ("downloading", None)):
        return transfers.get(_torrent_key(record.get("downloadId")))
    return None


def _record_progress(progress, tmdb_id, percent):
    if type(tmdb_id) is not int or tmdb_id < 1:
        return
    key = str(tmdb_id)
    previous = progress.get(key)
    if previous is None or (percent is not None and percent > previous):
        progress[key] = percent


def _include(client):
    return {"includeMovie": "true"} if client.service == "radarr" else {"includeSeries": "true", "includeEpisode": "true"}


def _release_key(record):
    """Match only the same manager title and download, never a similar filename."""
    media = record.get("movie") or record.get("series") or {}
    media_id = media.get("id") or record.get("movieId") or record.get("seriesId")
    download = record.get("downloadId")
    if _valid_id(media_id) and isinstance(download, str) and download.strip():
        return media_id, _torrent_key(download) or download.strip()
    return None


def _grab_metadata(history):
    # A season pack can have several grab events. Skip conflicting fields.
    by_download = {}
    for record in history:
        if record.get("eventType") not in ("grabbed", 1) or not (key := _release_key(record)):
            continue
        details = by_download.setdefault(key, {})
        for field, value in release_metadata(record).items():
            if value and details.setdefault(field, value) != value:
                details[field] = None
    return by_download


def _fill_release(row, record, by_download):
    for field, value in by_download.get(_release_key(record), {}).items():
        if value and not row[field]:
            row[field] = value


def _activity_records(records):
    """Check record shapes before calculating progress or caching release metadata."""
    if not isinstance(records, list):
        raise MediaError("The manager returned an invalid activity list.")
    for row in records:
        if not isinstance(row, dict) or any(
            row.get(key) is not None and not isinstance(row[key], dict)
            for key in ("movie", "series", "episode", "quality")
        ):
            raise MediaError("The manager returned an invalid activity record.")
        quality = (row.get("quality") or {}).get("quality")
        if quality is not None and not isinstance(quality, dict):
            raise MediaError("The manager returned invalid quality details.")
    return records


def _activity_page(data):
    if not isinstance(data, dict):
        raise MediaError("The manager returned an invalid activity page.")
    records = _activity_records(data.get("records"))
    total = data.get("totalRecords", len(records))
    if type(total) is not int or total < 0:
        raise MediaError("The manager returned an invalid activity count.")
    return total, records


async def _history(client, page_size):
    # Look further back for seeding torrents in the same request. The Activity
    # tab and early-grab detection continue to use only the latest 20 records.
    params = {"page": 1, "pageSize": page_size,
              "sortKey": "date", "sortDirection": "descending", **_include(client)}
    data = await client.request("GET", "history", params=params)
    total, history = _activity_page(data)
    records = history[:20]
    rows = [activity_row(record, "history") for record in records]
    releases = _grab_metadata(history)
    for record, row in zip(records, rows):
        _fill_release(row, record, releases)
    grabs = {}
    if client.service == "radarr":
        # Newest event wins. Never revive a failed, removed or already imported download.
        seen = set()
        for record, row in zip(records, rows):
            key = _torrent_key(record.get("downloadId"))
            if not key or key in seen:
                continue
            seen.add(key)
            if (record.get("eventType") in ("grabbed", 1)
                    and type(row["media_id"]) is int and row["media_id"] > 0):
                grabs[key] = (row, (record.get("movie") or {}).get("tmdbId"))
    covers = _torrent_media(history, client.service)
    return {"total": total, "rows": rows}, grabs, covers, releases


async def _queue(client, with_movie_progress):
    include = _include(client)
    # Sonarr lists a season pack once per episode. Keep a typical season on the first page.
    params = {"page": 1, "pageSize": 100 if client.service == "sonarr" else 20, **include}
    if client.service == "radarr":
        params.update(sortKey="added", sortDirection="descending")
    data = await client.request("GET", "queue", params=params)
    total, page = _activity_page(data)
    records = page
    if with_movie_progress and total > len(page):
        try:
            all_records = await client.request("GET", "queue/details", params=include)
            records = _activity_records(all_records)
        except MediaError:
            pass  # The activity page and its available progress still work.
    return total, page, records


def _apply_transfer(row, torrent):
    row["percent"] = torrent["progress"] * 100
    seconds = torrent.get("eta")
    row["eta"] = str(timedelta(seconds=seconds)) if type(seconds) is int and 0 < seconds < 8640000 else None
    seeds = torrent.get("num_seeds")
    if row["percent"] < 100 and type(seeds) is int and seeds >= 0:
        row["connected_seeders"] = seeds


def _download_key(row):
    value = row.get("downloadId")
    return value.strip().casefold() if isinstance(value, str) else ""


def _sonarr_episode(row, *, waiting=False):
    """Keep active downloads and completed imports in separate flows."""
    episode = row.get("episode") or {}
    episode_id = row.get("episodeId") or episode.get("id")
    season = row.get("seasonNumber")
    if season is None:
        season = episode.get("seasonNumber")
    if not _valid_id(episode_id) or type(season) is not int or season < 0 or not _download_key(row):
        return None
    if waiting:
        return (episode_id, season) if _ready_for_queue_import(row) else None
    if (row.get("status") not in ("downloading", "queued", "paused", None)
            or (row.get("trackedDownloadState") or row.get("status")) not in ("downloading", "queued", "paused")
            or download_percent(row) == 100):
        return None
    return episode_id, season


async def activity(client, *, with_movie_progress=False, downloads=None, cached=None, torrent_media=None,
                   history_size=20):
    """Combine the current queue with recent history and this poll's qBittorrent snapshot."""
    total, page, records = await _queue(client, with_movie_progress)
    transfers = await downloads if downloads is not None else {}
    # A grab can precede Radarr's own scan. Don't infer missing rows from a partial queue.
    pending = {}
    if transfers and client.service == "radarr" and total == len(page):
        queued = {_torrent_key(record.get("downloadId")) for record in page}
        pending = {key: torrent for key, torrent in transfers.items()
                   if key not in queued and torrent["group"] == "downloading" and torrent["progress"] < 1}
    if cached:
        recent, grabs, covers, releases = await cached(
            f"{client.service}/history", 0 if pending else 30, lambda: _history(client, history_size)
        )
    else:
        recent, grabs, covers, releases = await _history(client, history_size)
    if torrent_media is not None:
        torrent_media.update(_torrent_media(records, client.service, history=covers))

    counts = Counter(_download_key(record) for record in page) if client.service == "sonarr" else None
    rows = []
    for record in page:
        row = activity_row(record, "queue")
        _fill_release(row, record, releases)
        if client.service == "radarr":
            row["can_import"] = _ready_for_queue_import(record)
        elif _sonarr_episode(record, waiting=True) and (record.get("episode") or {}).get("hasFile") is not False:
            row["can_import"] = True
        torrent = _current_transfer(record, transfers)
        if torrent:
            _apply_transfer(row, torrent)
        if counts and row["percent"] != 100 and (episode := _sonarr_episode(record)):
            row["episode_id"], row["season_number"] = episode
            row["shared_download"] = counts[_download_key(record)] > 1
        rows.append(row)

    progress = {}
    if with_movie_progress:
        for record in records:
            if record.get("status") != "failed":
                torrent = _current_transfer(record, transfers)
                percent = torrent["progress"] * 100 if torrent else download_percent(record)
                _record_progress(progress, (record.get("movie") or {}).get("tmdbId"), percent)

    # If Radarr lists the movie but omits its hash, keep its row without guessing a match.
    unidentified = {row["media_id"] for row, record in zip(rows, page) if not _torrent_key(record.get("downloadId"))}
    early_rows = []
    for key, (grab, tmdb_id) in grabs.items():
        if key in pending and grab["media_id"] not in unidentified:
            row = {**grab, "id": None, "state": "waitingForRadarr", "can_import": False}
            _apply_transfer(row, pending[key])
            early_rows.append(row)
            if with_movie_progress:
                _record_progress(progress, tmdb_id, row["percent"])
    queue = {"total": total + len(early_rows), "rows": early_rows + rows}
    if with_movie_progress:
        queue["movie_progress"] = progress
    return {"queue": queue, "history": recent}


async def library_records(client):
    records = await client.request("GET", "series" if client.service == "sonarr" else "movie")
    if not isinstance(records, list):
        raise MediaError("The manager returned an invalid library.")
    return records


def _library_path(value):
    if not isinstance(value, str) or not value:
        return None
    windows = PureWindowsPath(value)
    if windows.is_absolute():
        return windows
    posix = PurePosixPath(value)
    return posix if posix.is_absolute() else None


async def library_root_folders(client):
    try:
        records = await client.request("GET", "rootfolder")
    except MediaError:
        return None  # Fall back to the titles only when we cannot read the root list.
    if not isinstance(records, list):
        return None
    # Keep inaccessible roots for path matching so their titles don't fall
    # through to an enclosing folder after a rename.
    return {
        row["path"]: row.get("accessible") is not False
        for row in records if isinstance(row, dict) and _library_path(row.get("path"))
    }


def _library_row(media, is_tv):
    stats = media.get("statistics") or {}
    genres = media.get("genres")
    has_file = stats.get("episodeFileCount", 0) > 0 if is_tv else bool(media.get("hasFile"))
    monitored = bool(media.get("monitored"))
    if is_tv:
        missing = max(0, stats.get("episodeCount", 0) - stats.get("episodeFileCount", 0))
        category = "missing" if missing and monitored else "downloaded" if has_file and monitored else "unmonitored" if has_file else "optional" if not monitored else "unreleased"
    else:
        missing = 0
        category = ("downloaded" if monitored else "unmonitored") if has_file else "unreleased" if not media.get("isAvailable") else "missing" if monitored else "optional"
    return {
        "id": media.get("id"), "tmdb_id": media.get("tmdbId"),
        "title": media.get("title") or "Unknown title", "year": media.get("year"),
        "added": media.get("added"),
        "genres": [genre.strip() for genre in genres if isinstance(genre, str) and genre.strip()] if isinstance(genres, list) else [],
        "poster": poster_url(media), "overview": media.get("overview") or "", "category": category,
        "monitored": monitored, "has_file": has_file, "missing_episodes": missing,
        "episodes": stats.get("episodeFileCount") if is_tv else None,
        "total_episodes": stats.get("episodeCount") if is_tv else None,
        "size": stats.get("sizeOnDisk") if is_tv else media.get("sizeOnDisk"),
    }


def library_rows(records, service):
    is_tv = service == "sonarr"
    return sorted((_library_row(media, is_tv) for media in records), key=lambda row: row["title"].casefold())


def library_details(records, service, folders, profile_names):
    is_tv = service == "sonarr"
    roots = {_library_path(folder): folder for folder in folders or ()}
    # Use the most specific configured root for the actual title path.
    configured_roots = sorted(roots, key=lambda root: len(root.parts), reverse=True)
    used = set()
    rows = []
    for media in records:
        path = _library_path(media.get("path"))
        root = next((
            folder for folder in configured_roots
            if isinstance(folder, type(path)) and path.is_relative_to(folder)
        ), None)
        if root is None:
            root = _library_path(media.get("rootFolderPath"))
        # A title may still report a retired folder. Keep its actual location
        # in the details without adding the retired folder back to the tabs.
        if root and folders is None:
            roots.setdefault(root, str(root))
        root_folder = roots.get(root, str(root)) if root else ""
        used.add(root_folder)
        row = _library_row(media, is_tv)
        row["root_folder"] = root_folder
        profile_id = media.get("qualityProfileId")
        if _valid_id(profile_id) and profile_id in profile_names:
            row["quality_profile"] = profile_names[profile_id]
        if is_tv and media.get("pendingPath"):
            row["moving"] = True
        rows.append(row)
    available = sorted(
        (folder for folder in roots.values() if folders is None or folders[folder]),
        key=str.casefold,
    )
    return {
        "rows": sorted(rows, key=lambda row: row["title"].casefold()),
        "root_folders": available,
        "active_root_folders": [folder for folder in available if folder in used],
    }


def _valid_id(value):
    return type(value) is int and value > 0


def _profile_names(profiles):
    return {
        profile["id"]: profile["name"].strip() for profile in profiles
        if isinstance(profile, dict) and _valid_id(profile.get("id"))
        and isinstance(profile.get("name"), str) and profile["name"].strip()
    }


async def library_profile_names(client):
    try:
        profiles = await client.request("GET", "qualityprofile", timeout=5)
    except MediaError:
        return {}  # A missing profile list shouldn't prevent browsing titles.
    return _profile_names(profiles) if isinstance(profiles, list) else {}


def _edit_folders(path, records):
    """Derive destinations from configured roots and preserve the title's actual folder name."""
    roots = {}
    for item in records:
        if not isinstance(item, dict) or not _valid_id(item.get("id")):
            continue
        root = _library_path(item.get("path"))
        if not isinstance(root, type(path)) or ".." in root.parts or root.is_relative_to(path):
            continue
        roots[root] = item["id"]

    current = max((root for root in roots if path.is_relative_to(root)),
                  key=lambda root: len(root.parts), default=None)
    folders = []
    for root, root_id in roots.items():
        destination = path if root == current else root / path.name
        if destination.parent != root and root != current:
            continue
        if root != current and (path.is_relative_to(destination) or destination.is_relative_to(path)):
            continue
        if destination in roots:
            continue
        folders.append({"id": root_id, "path": str(root), "destination": str(destination)})
    # A missing old root must not cause a profile-only edit to change the title path.
    if current is None:
        folders.append({"id": 0, "path": str(path.parent), "destination": str(path)})
    return roots.get(current, 0), sorted(folders, key=lambda row: row["id"])


async def _edit_snapshot(client, media_id):
    if client.service not in ("radarr", "sonarr") or not _valid_id(media_id):
        raise MediaError("Choose a movie or series in your library.")
    endpoint = "movie" if client.service == "radarr" else "series"
    resource = f"{endpoint}/{media_id}"
    roots, profiles, item = await asyncio.gather(
        client.request("GET", "rootfolder"), client.request("GET", "qualityprofile"),
        client.request("GET", resource),
    )
    if (not isinstance(item, dict) or not _valid_id(item.get("id")) or item["id"] != media_id
            or not isinstance(roots, list) or not isinstance(profiles, list)):
        raise MediaError("The manager returned invalid title settings.")
    if item.get("pendingPath"):
        raise MediaError("A folder move is already in progress. Wait for it to finish before editing.")
    path = _library_path(item.get("path"))
    if not path or not path.name or ".." in path.parts or any(
        _library_path(root.get("path")) == path for root in roots if isinstance(root, dict)
    ):
        raise MediaError("Check this title's folder in the manager before editing.")
    current_id, folders = _edit_folders(path, roots)
    choices = [{"id": key, "name": name} for key, name in sorted(_profile_names(profiles).items())]
    profile_id = item.get("qualityProfileId")
    if (not _valid_id(profile_id) or not any(p["id"] == profile_id for p in choices)
            or not any(f["id"] == current_id for f in folders)):
        raise MediaError("The current folder or quality profile is unavailable. Check the manager settings.")
    options = {
        "path": str(path), "root_id": current_id, "profile_id": profile_id,
        "folders": folders, "profiles": choices,
    }
    # Bind the review to the title, its current settings and the exact options shown.
    identity = [client.service, media_id, item.get("tmdbId"), item.get("tvdbId"), options]
    options["revision"] = sha256(json.dumps(identity, sort_keys=True).encode()).hexdigest()
    return resource, item, options


async def edit_options(client, media_id):
    _, _, options = await _edit_snapshot(client, media_id)
    return options


async def update_title(client, media_id, *, revision, profile_id, root_id, move_files):
    resource, item, options = await _edit_snapshot(client, media_id)
    if revision != options["revision"]:
        raise MediaError("These settings have changed. Reload them and review the new values.")
    if not _valid_id(profile_id) or not any(row["id"] == profile_id for row in options["profiles"]):
        raise MediaError("Choose an available quality profile.")
    folder = next((row for row in options["folders"] if row["id"] == root_id), None)
    if type(root_id) is not int or folder is None:
        raise MediaError("Choose a configured root folder.")
    changed = root_id != options["root_id"]
    if type(move_files) is not bool or (move_files and not changed):
        raise MediaError("Review what to do with existing files.")
    if not changed and profile_id == options["profile_id"]:
        raise MediaError("Choose a different folder or quality profile.")

    # Use the latest full resource so tags, monitoring and Sonarr season settings survive.
    payload = {**item, "qualityProfileId": profile_id}
    if changed:
        payload.update(path=folder["destination"], rootFolderPath=folder["path"])
    await client.request("PUT", resource, params={"moveFiles": "true" if move_files else "false"}, payload=payload)
    return {"ok": True, "move_requested": move_files}


async def library(client):
    return library_rows(await library_records(client), client.service)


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


def _file_details(record, fallback_name):
    """Keep the same display fields for Radarr movies and Sonarr episode files."""
    path = record.get("path") or record.get("relativePath") or ""
    name = path.replace("\\", "/").rsplit("/", 1)[-1] or fallback_name
    info = record.get("mediaInfo")
    if not isinstance(info, dict):
        info = {}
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
        "id": record["id"], "name": name, "path": path,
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
    return [{**_file_details(record, "Movie file"), "revision": _file_revision(record)}
            for record in records if isinstance(record, dict)
            and record.get("movieId") == movie_id and _valid_id(record.get("id"))]


async def episode_files(client, series_id):
    """Read only this show's downloads, keeping every episode linked to a shared file."""
    rows = await client.request("GET", "episode", params={"seriesId": series_id, "includeEpisodeFile": "true"})
    if not isinstance(rows, list):
        raise MediaError("Sonarr returned an invalid episode list.")
    episodes_by_file = {}
    records = {}
    for row in rows:
        if not isinstance(row, dict) or row.get("seriesId") != series_id or row.get("hasFile") is False:
            continue
        season, number = row.get("seasonNumber"), row.get("episodeNumber")
        if type(season) is not int or season < 0 or type(number) is not int or number < 0:
            continue
        record = row.get("episodeFile") or {}
        if not isinstance(record, dict) or record.get("seriesId", series_id) != series_id:
            continue
        file_id = row.get("episodeFileId", record.get("id"))
        if not _valid_id(file_id) or record.get("id", file_id) != file_id:
            continue
        episodes_by_file.setdefault(file_id, {})[season, number] = row.get("title") or ""
        if record.get("id") == file_id:
            records[file_id] = record

    # Some responses include only the ID. Fetch the remaining files in one series lookup.
    missing = episodes_by_file.keys() - records.keys()
    if missing:
        extra = await client.request("GET", "episodefile", params={"seriesId": series_id})
        if not isinstance(extra, list):
            raise MediaError("Sonarr returned an invalid episode file list.")
        for record in extra:
            if (isinstance(record, dict) and record.get("seriesId") == series_id
                    and _valid_id(record.get("id")) and record["id"] in missing):
                records[record["id"]] = record

    files = []
    for file_id, record in records.items():
        episodes = [{"season": season, "episode": number, "title": title}
                    for (season, number), title in sorted(episodes_by_file[file_id].items())]
        files.append({**_file_details(record, "Episode file"), "episodes": episodes})
    return sorted(files, key=lambda file: (file["episodes"][0]["season"], file["episodes"][0]["episode"]))


async def movie_ratings(client, tmdb_id):
    try:
        movie = await client.request("GET", "movie/lookup/tmdb", params={"tmdbId": tmdb_id}, timeout=8)
    except MediaError as err:
        if err.status != 404:
            raise
        return {}
    if not isinstance(movie, dict) or type(movie.get("tmdbId")) is not int or movie["tmdbId"] != tmdb_id:
        return {}
    ratings = radarr_ratings(movie.get("ratings"))
    if imdb := imdb_title_id(movie.get("imdbId")):
        ratings["imdbId"] = imdb
    return ratings


async def _verify_movie_file(client, movie_id, file_id, revision):
    try:
        record = await client.request("GET", f"moviefile/{file_id}")
    except MediaError as err:
        if err.status == 404:
            raise MediaError("This file is no longer in Radarr. Reload the file list and review it again.") from err
        raise
    if (not isinstance(record, dict) or record.get("id") != file_id
            or record.get("movieId") != movie_id or _file_revision(record) != revision):
        raise MediaError("This movie file has changed. Reload the file list and review it again.")


async def delete_movie_file(client, movie_id, file_id, revision):
    """Delete only the file the admin reviewed, through Radarr's file endpoint."""
    await _verify_movie_file(client, movie_id, file_id, revision)
    await client.request("DELETE", f"moviefile/{file_id}", timeout=60)


def _sonarr_conflict(release, series_id, episode_id, season_number):
    """Distinguish a known different target from an unresolved interactive search result."""
    if release.get("mappedSeriesId") not in (None, 0, series_id):
        return "Sonarr matched a different series."
    mapped = [episode for episode in release.get("mappedEpisodeInfo") or [] if isinstance(episode, dict)]
    if season_number is None:
        mapped_ids = [episode["id"] for episode in mapped if _valid_id(episode.get("id"))]
        for ids in (release.get("episodeIds"), mapped_ids):
            if ids and episode_id not in ids:
                return "Sonarr matched a different episode."
        return None

    # Use Sonarr's mapped episode data first because scene numbering can differ.
    mapped_seasons = {episode["seasonNumber"] for episode in mapped if type(episode.get("seasonNumber")) is int}
    mapped_season = release.get("mappedSeasonNumber")
    parsed_season = release.get("seasonNumber")
    if not mapped_seasons and type(mapped_season) is int and mapped_season >= 0:
        mapped_seasons = {mapped_season}
    seasons = mapped_seasons or release.get("seasonNumbers") or []
    if not seasons and type(parsed_season) is int and parsed_season >= 0:
        seasons = [parsed_season]
    return "Sonarr matched a different season." if seasons and season_number not in seasons else None


def _release_warnings(release, service, *, unresolved):
    """Expose the manager's reasons without forwarding tracker URLs or credentials."""
    reasons = release.get("rejections") or []
    warnings = []
    for reason in (reasons if isinstance(reasons, list) else [reasons]):
        if isinstance(reason, dict):
            reason = reason.get("reason") or reason.get("message")
        if not isinstance(reason, str) or not (reason := reason.strip()):
            continue
        if re.search(r"://|magnet:|api[_ -]?key|passkey|(?:token|password|authkey)\s*[:=]", reason, re.I):
            continue
        if reason not in warnings:
            warnings.append(reason)
    if not warnings:
        if unresolved:
            warnings.append("Sonarr could not confirm the requested series or episodes." if service == "sonarr"
                            else "Radarr could not confirm the requested movie.")
        elif (reasons or release.get("rejected") or release.get("temporarilyRejected")
              or release.get("approved") is False or release.get("downloadAllowed") is False):
            warnings.append(f"{service.capitalize()} flagged this release. Check Interactive Search for details.")
    return warnings


def _covers_episodes(release, series_id, season, episodes):
    """Only Sonarr's resolved IDs can authorize a replacement, never the release title."""
    mapped = release.get("mappedEpisodeInfo") or []
    if (not _valid_id(release.get("mappedSeriesId")) or release["mappedSeriesId"] != series_id
            or release.get("mappedSeasonNumber") not in (None, season) or not isinstance(mapped, list)):
        return False
    if any(not isinstance(row, dict) or row.get("seasonNumber", season) != season for row in mapped):
        return False
    sources = ([row.get("id") for row in mapped], release.get("episodeIds"))
    return any(sources) and all(isinstance(ids, list) and all(_valid_id(value) for value in ids)
                                and set(ids) == episodes for ids in sources if ids)


@dataclass(frozen=True)
class _LibraryEpisode:
    id: int
    number: int
    file_id: int
    revision: str
    quality: str


@dataclass(frozen=True)
class _SonarrLibrary:
    series_id: int
    season: int
    whole_season: bool
    episodes: tuple[_LibraryEpisode, ...]

    @property
    def ids(self):
        return frozenset(ep.id for ep in self.episodes)

    def summary(self):
        existing = [ep for ep in self.episodes if ep.file_id]
        return {
            "season": self.season, "episode": None if self.whole_season else self.episodes[0].number,
            "existing": len(existing), "missing": len(self.episodes) - len(existing),
            "file_count": len({ep.file_id for ep in existing}),
            "qualities": sorted({ep.quality for ep in existing if ep.quality}),
        }


async def _sonarr_library(client, series_id, *, season=None, episode_ids=None):
    """Snapshot the whole selected scope, including missing episodes and shared files."""
    rows = await client.request("GET", "episode", params={
        "seriesId": series_id, "includeEpisodeFile": "true",
    }, timeout=15)
    if not isinstance(rows, list):
        return None
    selected, outside = {}, set()
    for row in rows:
        if not isinstance(row, dict) or row.get("seriesId") != series_id or not _valid_id(row.get("id")):
            return None
        file = row.get("episodeFile") or {}
        if not isinstance(file, dict):
            return None
        file_id = row.get("episodeFileId") or file.get("id") or 0
        if file_id and (not _valid_id(file_id) or file.get("id", file_id) != file_id):
            return None
        in_scope = row["id"] in episode_ids if episode_ids is not None else row.get("seasonNumber") == season
        if not in_scope:
            outside.add(file_id)
            continue
        if season is None:
            season = row.get("seasonNumber")
        number = row.get("episodeNumber")
        if (type(season) is not int or season < 0 or row.get("seasonNumber") != season
                or type(number) is not int or number < 0 or row["id"] in selected
                or row.get("hasFile", bool(file_id)) != bool(file_id)
                or file.get("seriesId", series_id) != series_id):
            return None
        model = file.get("quality")
        quality = model.get("quality") if isinstance(model, dict) else None
        name = quality.get("name") if isinstance(quality, dict) else None
        selected[row["id"]] = _LibraryEpisode(row["id"], number, file_id, _file_revision(file),
                                               name if isinstance(name, str) else "")
    if (not selected or (episode_ids is not None and selected.keys() != episode_ids)
            or not any(ep.file_id for ep in selected.values())
            or any(ep.file_id and ep.file_id in outside for ep in selected.values())):
        return None
    ordered = tuple(sorted(selected.values(), key=lambda ep: (ep.number, ep.id)))
    return _SonarrLibrary(series_id, season, episode_ids is None, ordered)


def _queue_identity(entry):
    return tuple(entry.get(field) for field in ("downloadId", "title", "downloadClient", "added"))


def _replaceable(entry):
    return (entry.get("trackedDownloadState") in ("downloading", "importBlocked", "importPending")
            and isinstance(entry.get("downloadId"), str) and bool(entry["downloadId"].strip())
            and isinstance(entry.get("title"), str) and bool(entry["title"].strip()))


@dataclass(frozen=True)
class _SonarrDownload:
    """A queue row identifies one episode, but removing it affects the entire download."""

    identity: tuple
    series_id: int
    season: int
    episode_id: int
    episodes: frozenset[int]

    @property
    def download_key(self):
        return self.identity[0].strip().casefold()

    @property
    def title(self):
        return self.identity[1]

    def covers_same_episodes(self, release):
        return _covers_episodes(release, self.series_id, self.season, self.episodes)


async def _sonarr_download(client, queue_id, *, waiting=False):
    # Read the complete queue, even when some episodes are beyond the Activity page.
    rows = await client.request("GET", "queue/details", timeout=10)
    if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
        raise MediaError("Sonarr returned an invalid queue.")
    selected = [row for row in rows if row.get("id") == queue_id]
    if not selected:
        return None
    item = selected[0]
    series_id = item.get("seriesId")
    key = _download_key(item)
    anchor = _sonarr_episode(item, waiting=waiting)
    if len(selected) != 1 or not key or type(series_id) is not int or series_id < 1 or not anchor:
        raise MediaError("The Sonarr download changed or finished. Check Activity again.")
    episode_id, season = anchor
    episodes = set()
    for row in rows:
        if _download_key(row) != key:
            continue
        episode = _sonarr_episode(row, waiting=waiting)
        if (not episode or episode[1] != season or row.get("seriesId") != series_id
                or row.get("downloadClient") != item.get("downloadClient")
                or not isinstance(row.get("title"), str) or not row["title"].strip()):
            raise MediaError("Sonarr cannot verify all episodes in this download. Review it in Sonarr.")
        episodes.add(episode[0])
    return _SonarrDownload(_queue_identity(item), series_id, season, episode_id, frozenset(episodes))


async def _sonarr_grabs(client, target, payload):
    """Sonarr records one grab per episode, sharing the new download ID."""
    rows = await client.request("GET", "history/series", timeout=10, params={
        "seriesId": target.series_id, "seasonNumber": target.season, "eventType": 1,
    })
    if not isinstance(rows, list):
        raise MediaError("Sonarr returned invalid grab history.")
    grabs = {}
    for row in rows:
        if (not isinstance(row, dict) or row.get("seriesId") != target.series_id
                or row.get("eventType") not in ("grabbed", 1) or type(row.get("id")) is not int
                or type(row.get("episodeId")) is not int or not isinstance(row.get("data"), dict)):
            continue
        data = {key.lower(): value for key, value in row["data"].items()}
        if (data.get("guid") == payload["guid"]
                and str(data.get("indexerid", payload["indexerId"])) == str(payload["indexerId"])):
            grabs[row["id"]] = (_download_key(row), row["episodeId"])
    return grabs


async def _radarr_movie_queue(client, movie_id):
    rows = await client.request("GET", "queue/details", params={"movieId": movie_id}, timeout=10)
    if not isinstance(rows, list):
        raise MediaError("Radarr returned an invalid movie queue.")
    return {row["id"]: row for row in rows if isinstance(row, dict) and type(row.get("movieId")) is int and row["movieId"] == movie_id
            and type(row.get("id")) is int and row["id"] > 0}


def _radarr_replacement_identity(entry):
    """A download that finished after the review is no longer the approved target."""
    if not entry or not _download_key(entry) or not isinstance(entry.get("title"), str) or not entry["title"].strip():
        return None
    held = _ready_for_queue_import(entry)
    if not held and (entry.get("status") not in ("downloading", "queued", "paused", None)
                     or (entry.get("trackedDownloadState") or entry.get("status")) not in ("downloading", "queued", "paused")
                     or download_percent(entry) == 100):
        return None
    return _queue_identity(entry), held


async def _radarr_grab_history(client, payload):
    movie_id = payload["movieId"]
    rows = await client.request("GET", "history/movie", params={"movieId": movie_id, "eventType": 1}, timeout=10)
    if not isinstance(rows, list):
        raise MediaError("Radarr returned invalid grab history.")
    grabs = {}
    for row in rows:
        if (not isinstance(row, dict) or type(row.get("movieId")) is not int or row["movieId"] != movie_id
                or type(row.get("id")) is not int or row.get("eventType") not in ("grabbed", 1)):
            continue
        data = row.get("data")
        if not isinstance(data, dict):
            continue
        fields = {key.lower(): value for key, value in data.items()}
        if fields.get("guid") == payload["guid"] and str(fields.get("indexerid")) == str(payload["indexerId"]):
            grabs[row["id"]] = _download_key(row)
    return grabs


def _ready_for_replacement(entry):
    return entry.get("status") == "completed" and _replaceable(entry)


def _ready_for_queue_import(entry):
    return (_ready_for_replacement(entry)
            and entry.get("trackedDownloadState") in ("importPending", "importBlocked"))


def _queue_import_messages(entry):
    groups = entry.get("statusMessages") or []
    reasons = [entry.get("errorMessage")]
    for group in groups:
        if isinstance(group, dict) and isinstance(group.get("messages"), list):
            reasons.extend(group["messages"])
    return list(dict.fromkeys(reason for reason in reasons if isinstance(reason, str) and reason.strip()))[:5]


_UPGRADE_REJECTIONS = (
    "not an upgrade for existing movie file",
    "not a quality revision upgrade for existing movie file",
    "not a custom format upgrade for existing movie file",
)


async def _radarr_import_candidates(client, movie_id, download_id):
    rows = await client.request("GET", "manualimport", params={
        "movieId": movie_id, "downloadId": download_id, "filterExistingFiles": "true",
    }, timeout=30)
    if not isinstance(rows, list):
        raise MediaError("Radarr returned an invalid list of import candidates.")
    candidates = []
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("movie"), dict) or row["movie"].get("id") != movie_id:
            continue
        if (row.get("downloadId") != download_id or row.get("movieFileId") or not isinstance(row.get("path"), str)
                or not row["path"].strip() or type(row.get("size")) is not int or row["size"] < 1
                or not isinstance(row.get("quality"), dict) or not isinstance(row["quality"].get("quality"), dict)
                or not isinstance(row.get("languages"), list)):
            continue
        rejections = row.get("rejections") or []
        if not isinstance(rejections, list) or any(
                not isinstance(rejection, dict) or not isinstance(rejection.get("reason"), str)
                or not rejection["reason"].lower().startswith(_UPGRADE_REJECTIONS) for rejection in rejections):
            continue
        candidate = {key: row.get(key) for key in ("path", "folderName", "quality", "languages", "releaseGroup", "indexerFlags")}
        candidates.append({
            "file": {**candidate, "downloadId": download_id, "movieId": movie_id}, "size": row["size"],
            "rejections": [rejection["reason"] for rejection in rejections],
        })
    return candidates


_EPISODE_UPGRADE_REJECTIONS = (
    "not an upgrade for existing episode file",
    "not a quality revision upgrade for existing episode file",
    "not a custom format upgrade for existing episode file",
)


async def _sonarr_import(client, series_id, queue_id):
    """Review one held download. Reject ambiguous mappings and non-quality blockers."""
    download = await _sonarr_download(client, queue_id, waiting=True)
    if not download or download.series_id != series_id:
        raise MediaError("This download is no longer waiting to import. Check Sonarr Activity again.")
    # Including seriesId here would ask Sonarr for the library instead of the download.
    rows = await client.request("GET", "manualimport", params={
        "downloadId": download.identity[0], "filterExistingFiles": "true",
    }, timeout=30)
    if not isinstance(rows, list) or not rows:
        return None
    files, covered = {}, set()
    for row in rows:
        if (not isinstance(row, dict) or _download_key(row) != download.download_key or row.get("episodeFileId")
                or not isinstance(row.get("series"), dict) or row["series"].get("id") != series_id
                or not isinstance(row.get("path"), str) or not row["path"].strip() or row["path"] in files
                or not _valid_id(row.get("size")) or not isinstance(row.get("quality"), dict)
                or not isinstance(row["quality"].get("quality"), dict) or not row["quality"]["quality"].get("name")
                or not isinstance(row.get("languages"), list) or not isinstance(row.get("episodes"), list)
                or not row["episodes"]):
            return None
        ids = []
        for episode in row["episodes"]:
            if (not isinstance(episode, dict) or episode.get("seriesId", series_id) != series_id
                    or episode.get("seasonNumber") != download.season or not _valid_id(episode.get("id"))
                    or episode["id"] not in download.episodes or episode["id"] in covered):
                return None
            ids.append(episode["id"])
            covered.add(episode["id"])
        reasons = row.get("rejections") or []
        if not isinstance(reasons, list) or any(
                not isinstance(reason, dict) or not isinstance(reason.get("reason"), str)
                or not reason["reason"].lower().startswith(_EPISODE_UPGRADE_REJECTIONS) for reason in reasons):
            return None
        source = {key: row[key] for key in ("path", "folderName", "quality", "languages", "releaseGroup",
                                            "indexerFlags", "releaseType") if row.get(key) is not None}
        source.update(seriesId=series_id, episodeIds=sorted(ids), downloadId=download.identity[0])
        files[row["path"]] = {"file": source, "size": row["size"], "held": bool(reasons)}
    if download.episode_id not in covered or not any(item["held"] for item in files.values()):
        return None
    library = await _sonarr_library(client, series_id, season=download.season, episode_ids=covered)
    if not library:
        return None
    # Multiple separate imports must never split or delete another episode's shared file.
    for item in files.values():
        ids = set(item["file"]["episodeIds"])
        old = {ep.file_id for ep in library.episodes if ep.id in ids and ep.file_id}
        if any(ep.file_id in old and ep.id not in ids for ep in library.episodes):
            return None
    return download, library, files


@dataclass(frozen=True)
class _SonarrImportSelection:
    expires: float
    user_id: str
    queue_id: int
    download: _SonarrDownload
    library: _SonarrLibrary
    files: dict


@dataclass(frozen=True)
class _ImportSelection:
    expires: float
    user_id: str
    movie_id: int
    current: dict | None
    queue_id: int
    queue_identity: tuple
    candidate: dict


@dataclass(frozen=True)
class _ReleaseSelection:
    expires: float
    user_id: str
    service: str
    payload: dict
    replace_targets: dict
    current: dict | _SonarrLibrary | None
    warned: bool


class ReleaseSelections:
    """Bind short-lived opaque download selections to a user and manager."""

    def __init__(self):
        self.tokens = {}
        self._imports = {}
        self._replacing_movies = set()
        self._replacing_series = set()
        self._replacing_downloads = set()

    def prune(self):
        now = monotonic()
        self.tokens = {key: value for key, value in self.tokens.items() if value.expires > now}
        self._imports = {key: value for key, value in self._imports.items() if value.expires > now}
        # Bound memory even when a dashboard repeatedly searches many releases.
        if len(self.tokens) > 2000:
            self.tokens = dict(list(self.tokens.items())[-1000:])
        if len(self._imports) > 1000:
            self._imports = dict(list(self._imports.items())[-500:])

    async def search(self, client, media_id, user_id, series_id=None, *, season_number=None, replace_queue_id=None):
        if replace_queue_id is not None and (not user_id or client.service not in ("radarr", "sonarr")
                                             or type(replace_queue_id) is not int or replace_queue_id < 1):
            raise MediaError("Choose a queued download as an administrator.")
        sonarr_target = None
        if client.service == "sonarr" and replace_queue_id is not None:
            sonarr_target = await _sonarr_download(client, replace_queue_id)
            if (not sonarr_target or series_id != sonarr_target.series_id
                    or (season_number is None and media_id != sonarr_target.episode_id)
                    or (season_number is not None and season_number != sonarr_target.season)):
                raise MediaError("This episode is no longer queued. Check Sonarr Activity again.")
        if season_number is not None:
            if (client.service != "sonarr" or media_id is not None or type(series_id) is not int
                    or series_id < 1 or type(season_number) is not int or season_number < 0):
                raise MediaError("Choose one Sonarr series and season to search.")
            params = {"seriesId": series_id, "seasonNumber": season_number}
            grab_target = {"seriesId": series_id}
        else:
            if type(media_id) is not int or media_id < 1:
                raise MediaError("Choose a movie or episode to search.")
            field = "episodeId" if client.service == "sonarr" else "movieId"
            params = grab_target = {field: media_id}
        rows = await client.request("GET", "release", params=params, timeout=90)
        if not isinstance(rows, list):
            raise MediaError("The manager returned an invalid release list.")
        queue, current, library = {}, None, None
        queued_titles, queued_hashes = set(), set()
        if client.service == "radarr" and user_id and rows:
            try:
                queue = await _radarr_movie_queue(client, media_id)
            except MediaError:
                if replace_queue_id is not None:
                    raise MediaError("Could not check the movie download. Reopen Radarr Activity and try again.") from None
            if replace_queue_id is not None:
                if replace_queue_id not in queue:
                    raise MediaError("This movie is no longer queued. Check Radarr Activity again.")
                queued_titles = {str(item.get("title") or "").strip().casefold() for item in queue.values()}
                queued_hashes = {key for item in queue.values() if (key := _download_key(item))}
                queue = {replace_queue_id: queue[replace_queue_id]}
            else:
                try:
                    files = await movie_files(client, media_id)
                    if len(files) == 1:
                        current = {key: files[0][key] for key in ("id", "name", "revision")}
                except MediaError:
                    pass  # Existing file replacement needs Radarr's current file details.
        elif client.service == "sonarr" and user_id and rows and not sonarr_target and _valid_id(series_id):
            try:
                library = await _sonarr_library(client, series_id, season=season_number,
                                                episode_ids={media_id} if media_id else None)
            except MediaError:
                pass  # Keep ordinary downloads available when file details are unavailable.
        movie_targets = {key: target for key, entry in queue.items()
                         if (target := _radarr_replacement_identity(entry))}
        self.prune()
        result = []
        for raw in rows:
            if not isinstance(raw, dict):
                continue
            row = {k: raw.get(k) for k in ("title", "indexer", "protocol", "size", "seeders", "leechers", "ageHours")}
            row["quality"] = ((raw.get("quality") or {}).get("quality") or {}).get("name")
            row["languages"] = [l.get("name") for l in raw.get("languages") or [] if l.get("name")]
            title = str(raw.get("title") or "").strip().casefold()
            info_hash = str(raw.get("infoHash") or "").strip().casefold()
            if client.service == "sonarr":
                conflict = _sonarr_conflict(raw, series_id, media_id, season_number)
                confirmed_match = (_valid_id(raw.get("mappedSeriesId")) and raw["mappedSeriesId"] == series_id
                                   and raw.get("episodeRequested") is not False)
                row["full_season"] = bool(raw.get("fullSeason"))
                if sonarr_target and (conflict or not title or title == sonarr_target.title.strip().casefold()
                                      or info_hash == sonarr_target.download_key):
                    continue
            else:
                conflict = "Radarr matched a different movie." if raw.get("mappedMovieId") not in (None, 0, media_id) else None
                confirmed_match = (_valid_id(raw.get("mappedMovieId")) and raw["mappedMovieId"] == media_id
                                   and raw.get("movieRequested") is not False)
                if replace_queue_id is not None and (
                        conflict or not title or title in queued_titles or info_hash in queued_hashes):
                    continue
            row["rejections"] = _release_warnings(raw, client.service, unresolved=not confirmed_match and not conflict)
            row["rejected"] = bool(row["rejections"])
            # The manager can resolve an unknown title from the original search target on a manual grab.
            # A different mapped ID would use another title from its cache, so never issue a token for it.
            if conflict:
                row["unavailable"] = conflict
            elif not isinstance(raw.get("guid"), str) or not raw["guid"].strip() or not _valid_id(raw.get("indexerId")):
                row["unavailable"] = "The release or indexer ID is missing. Search again."
            elif user_id:
                token = secrets.token_urlsafe(24)
                payload = {"guid": raw["guid"], "indexerId": raw["indexerId"], **grab_target}
                replace_targets = {}
                if movie_targets and confirmed_match:
                    replace_targets = {key: target for key, target in movie_targets.items()
                                       if queue[key]["title"].strip().casefold() != title
                                       and _download_key(queue[key]) != info_hash}
                if replace_targets:
                    row["replace_options"] = [{"id": key, "title": queue[key]["title"], **({"completed": True} if held else {})}
                                              for key, (_, held) in replace_targets.items()]
                if sonarr_target and confirmed_match and sonarr_target.covers_same_episodes(raw):
                    replace_targets[replace_queue_id] = sonarr_target
                    row["replace_options"] = [{"id": replace_queue_id, "title": sonarr_target.title,
                                               "episode_count": len(sonarr_target.episodes)}]
                target = current if confirmed_match else None
                if (library and confirmed_match and row["full_season"] == library.whole_season
                        and _covers_episodes(raw, series_id, library.season, library.ids)):
                    target = library
                    row["replace_library"] = library.summary()
                self.tokens[token] = _ReleaseSelection(monotonic() + 600, user_id, client.service, payload,
                                                       replace_targets, target, row["rejected"])
                row["token"] = token
                if current and confirmed_match:
                    row["replace_file"] = {key: current[key] for key in ("id", "name")}
            result.append(row)
        return result

    async def grab(self, client, token, user_id, *, replace_queue_id=None, replace_file_id=None, replace_library=False,
                   confirm_warning=False):
        value = self.tokens.get(token)
        if not value or value.expires <= monotonic() or value.user_id != user_id or value.service != client.service:
            raise MediaError("That release selection expired. Search again.")
        payload, replace_targets, current = value.payload, value.replace_targets, value.current
        if isinstance(current, _SonarrLibrary) and current.series_id in self._replacing_series:
            raise MediaError("A replacement for this series is already in progress.")
        if isinstance(current, _SonarrLibrary) and not replace_library:
            raise MediaError("Review the existing Sonarr files before requesting a replacement.")
        if replace_library:
            if (client.service != "sonarr" or not isinstance(current, _SonarrLibrary)
                    or replace_queue_id is not None or replace_file_id is not None):
                raise MediaError("Choose the matching Sonarr episode or season from this release search.")
            self._replacing_series.add(current.series_id)
            try:
                fresh = await _sonarr_library(client, current.series_id, season=current.season,
                                              episode_ids=None if current.whole_season else current.ids)
                if fresh != current:
                    raise MediaError("The episodes or files in Sonarr changed. Search again to review them.")
                self.tokens.pop(token, None)
                # Sonarr handles the swap at import. Never remove a library file to force a grab.
                await client.request("POST", "release", payload=payload, timeout=60)
            finally:
                self._replacing_series.discard(current.series_id)
            return None
        movie_id = payload.get("movieId")
        if movie_id in self._replacing_movies:
            raise MediaError("A replacement for this movie is already in progress.")
        if replace_queue_id is None and replace_file_id is None:
            if value.warned and confirm_warning is not True:
                raise MediaError("Review the release warning and choose Download anyway to continue.")
            self.tokens.pop(token)
            await client.request("POST", "release", payload=payload, timeout=60)
            return None
        if replace_file_id is not None:
            if (client.service != "radarr" or replace_queue_id is not None or not current
                    or type(replace_file_id) is not int or current["id"] != replace_file_id):
                raise MediaError("Choose the Radarr library file shown in this release search.")
            self._replacing_movies.add(movie_id)
            try:
                await _verify_movie_file(client, movie_id, current["id"], current["revision"])
                self.tokens.pop(token, None)
                await client.request("POST", "release", payload=payload, timeout=60)
            finally:
                self._replacing_movies.discard(movie_id)
            return None

        target = replace_targets.get(replace_queue_id)
        if client.service == "sonarr":
            if type(replace_queue_id) is not int or not isinstance(target, _SonarrDownload):
                raise MediaError("Choose the matching Sonarr download from this release search.")
            key = target.download_key
            if key in self._replacing_downloads:
                raise MediaError("This Sonarr download is already being replaced.")
            self._replacing_downloads.add(key)
            try:
                return await self._replace_sonarr(client, token, payload, replace_queue_id, target)
            finally:
                self._replacing_downloads.discard(key)
        if client.service != "radarr" or type(replace_queue_id) is not int or target is None:
            raise MediaError("Choose a queued Radarr download from this release search.")
        self._replacing_movies.add(movie_id)
        try:
            return await self._replace_radarr(client, token, payload, replace_queue_id, target)
        finally:
            self._replacing_movies.discard(movie_id)

    async def _replace_sonarr(self, client, token, payload, queue_id, target):
        if await _sonarr_download(client, queue_id) != target:
            raise MediaError("The Sonarr download or its episodes changed. Search again.")
        before = await _sonarr_grabs(client, target, payload)
        self.tokens.pop(token, None)
        await client.request("POST", "release", payload=payload, timeout=60)

        # A successful POST alone doesn't prove the selected release covers the whole pack.
        warning = "Sonarr accepted the release. Could not confirm replacement. Check Activity before trying again."
        try:
            after = await _sonarr_grabs(client, target, payload)
            new = [after[key] for key in after.keys() - before.keys()]
            downloads = {key for key, _ in new}
            if (len(downloads) != 1 or "" in downloads or target.download_key in downloads
                    or {episode for _, episode in new} != target.episodes):
                return warning
            current = await _sonarr_download(client, queue_id)
            if current is None:
                return None
            if current != target:
                return warning
            await client.request("DELETE", f"queue/{queue_id}", timeout=30, params={
                "removeFromClient": "true", "blocklist": "false", "skipRedownload": "true",
            })
        except MediaError:
            return warning
        return None

    async def _replace_radarr(self, client, token, payload, queue_id, target):
        movie_id = payload["movieId"]
        queue = await _radarr_movie_queue(client, movie_id)
        if _radarr_replacement_identity(queue.get(queue_id)) != target:
            raise MediaError("This queued download changed. Search again before replacing it.")

        existing_ids = {_download_key(row) for row in queue.values()}
        before = await _radarr_grab_history(client, payload)
        self.tokens.pop(token, None)
        await client.request("POST", "release", payload=payload, timeout=60)

        # A successful grab can still refer to the same torrent under another indexer.
        # Check Radarr's new grab record before removing the old download or its data.
        warning = "Radarr accepted the release. Could not confirm the switch. Check Activity before trying again."
        try:
            after = await _radarr_grab_history(client, payload)
            new_ids = {after[key] for key in after.keys() - before.keys()}
            if len(new_ids) != 1 or "" in new_ids or new_ids & existing_ids:
                return warning
            queued = (await _radarr_movie_queue(client, movie_id)).get(queue_id)
            if not queued:
                return None
            if _radarr_replacement_identity(queued) != target:
                return warning
            await client.request("DELETE", f"queue/{queue_id}", timeout=30, params={
                "removeFromClient": "true", "blocklist": "false", "skipRedownload": "true",
            })
        except MediaError:
            return warning
        return None

    async def replacement_imports(self, client, movie_id, user_id):
        files = await movie_files(client, movie_id)
        if len(files) != 1:
            return []
        queue = await _radarr_movie_queue(client, movie_id)
        ready = [entry for entry in queue.values() if _ready_for_replacement(entry)]
        return await self._import_choices(client, movie_id, user_id, files[0], ready)

    async def queue_imports(self, client, movie_id, queue_id, user_id):
        queued = (await _radarr_movie_queue(client, movie_id)).get(queue_id)
        if not queued or not _ready_for_queue_import(queued):
            raise MediaError("This download is no longer waiting to import. Check Radarr Activity again.")
        files = await movie_files(client, movie_id)
        if len(files) > 1:
            raise MediaError("Radarr found multiple library files for this movie. Review the import in Radarr.")
        choices = await self._import_choices(client, movie_id, user_id, files[0] if files else None, [queued])
        return {"choices": choices, "messages": _queue_import_messages(queued)}

    async def sonarr_queue_imports(self, client, series_id, queue_id, user_id):
        self.prune()
        reviewed = await _sonarr_import(client, series_id, queue_id)
        if not reviewed:
            return {"choices": [], "messages": []}
        download, library, files = reviewed
        token = secrets.token_urlsafe(24)
        self._imports[token] = _SonarrImportSelection(monotonic() + 600, user_id, queue_id, *reviewed)
        labels = {ep.id: f"S{library.season:02}E{ep.number:02}" for ep in library.episodes}
        details = [{
            "episodes": ", ".join(labels[key] for key in item["file"]["episodeIds"]),
            "name": path.replace("\\", "/").rsplit("/", 1)[-1],
            "quality": item["file"]["quality"]["quality"]["name"], "size": item["size"],
        } for path, item in sorted(files.items())]
        existing = ", ".join(labels[ep.id] for ep in library.episodes if ep.file_id)
        return {"messages": [], "choices": [{
            "token": token, "name": download.title, "current": existing, "files": details,
            "current_quality": ", ".join(library.summary()["qualities"]),
            "size": sum(item["size"] for item in details),
            "rejections": ["Sonarr flagged this download as a possible downgrade."],
        }]}

    async def _import_choices(self, client, movie_id, user_id, current, ready):
        self.prune()
        choices = []
        for entry in ready:
            for candidate in await _radarr_import_candidates(client, movie_id, entry["downloadId"]):
                token = secrets.token_urlsafe(24)
                self._imports[token] = _ImportSelection(
                    monotonic() + 600, user_id, movie_id, current, entry["id"], _queue_identity(entry), candidate,
                )
                source = candidate["file"]
                choices.append({
                    "token": token, "current": current["name"] if current else None,
                    "current_quality": current["quality"] if current else None, "release": entry["title"],
                    "name": source["path"].replace("\\", "/").rsplit("/", 1)[-1], "size": candidate["size"],
                    "quality": source["quality"]["quality"].get("name"),
                    "languages": [language["name"] for language in source["languages"]
                                  if isinstance(language, dict) and language.get("name")],
                    "rejections": candidate["rejections"],
                })
        return choices

    async def import_replacement(self, client, token, user_id):
        selection = self._imports.get(token)
        if not selection or selection.expires <= monotonic() or selection.user_id != user_id:
            raise MediaError("Review the completed download again before importing it.")
        if client.service == "sonarr" and isinstance(selection, _SonarrImportSelection):
            series_id = selection.download.series_id
            if series_id in self._replacing_series:
                raise MediaError("A replacement for this series is already in progress.")
            self._replacing_series.add(series_id)
            try:
                fresh = await _sonarr_import(client, series_id, selection.queue_id)
                if fresh != (selection.download, selection.library, selection.files):
                    raise MediaError("The download or existing episodes changed. Review the import again.")
                self._imports.pop(token, None)
                await client.request("POST", "command", timeout=60, payload={
                    "name": "ManualImport", "importMode": "copy",
                    "files": [item["file"] for item in selection.files.values()],
                })
            finally:
                self._replacing_series.discard(series_id)
            return
        if client.service != "radarr" or not isinstance(selection, _ImportSelection):
            raise MediaError("Review the completed download in the correct service.")
        movie_id = selection.movie_id
        if movie_id in self._replacing_movies:
            raise MediaError("A replacement for this movie is already in progress.")
        self._replacing_movies.add(movie_id)
        try:
            queued = (await _radarr_movie_queue(client, movie_id)).get(selection.queue_id)
            if not queued or _queue_identity(queued) != selection.queue_identity or not _ready_for_replacement(queued):
                raise MediaError("The completed download changed. Review the import again.")
            candidates = await _radarr_import_candidates(client, movie_id, queued["downloadId"])
            if selection.candidate not in candidates:
                raise MediaError("The download file changed. Review the import again.")
            current = selection.current
            if current:
                await _verify_movie_file(client, movie_id, current["id"], current["revision"])
            elif await movie_files(client, movie_id):
                raise MediaError("Radarr now has a library file for this movie. Review the import again.")
            self._imports.pop(token, None)
            await client.request("POST", "command", timeout=60, payload={
                "name": "ManualImport", "importMode": "copy", "files": [selection.candidate["file"]],
            })
        finally:
            self._replacing_movies.discard(movie_id)
