"""Personal Seerr timelines. Only confirmed IDs are associated with an HA login."""

from __future__ import annotations

import asyncio
from hashlib import sha256
import logging
from math import ceil, isfinite
import re

from . import jellyfin_library
from .api import MediaError
from .models import seerr_request_row

_LOGGER = logging.getLogger(__name__)
PAGE_SIZE = 5
HISTORY_SIZE = 100


def _positive(value):
    return type(value) is int and value > 0


def _folder(path):
    if isinstance(path, str):
        return path.replace("\\", "/").rstrip("/").rsplit("/", 1)[-1][:120]
    return ""


def _eta(value):
    if type(value) is int:
        return value if 0 < value < 8640000 else None
    if isinstance(value, str) and re.fullmatch(r"\d{1,4}:[0-5]\d:[0-5]\d", value):
        hours, minutes, seconds = map(int, value.split(":"))
        return _eta(hours * 3600 + minutes * 60 + seconds)
    return None


def _number(value):
    return type(value) in (float, int) and isfinite(value) and value >= 0


def _service(services, name):
    item = services.get(name) or {}
    return (item.get("data") or {}) if item.get("connected") else {}


def _transfer(entries, seasons, torrents):
    """Count a season pack once. Never infer a transfer from a release title."""
    if not isinstance(entries, list):
        return None
    groups = {}
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        if seasons is not None:
            episode = entry.get("episode")
            season = episode.get("seasonNumber") if isinstance(episode, dict) else None
            if type(season) is not int or season not in seasons:
                continue
        key = entry.get("downloadId")
        key = key.strip().lower() if isinstance(key, str) else ""
        groups.setdefault(key or len(groups), entry)
    if not groups:
        return None
    total = left = 0
    reliable = complete = True
    estimates = []
    for key, entry in groups.items():
        state = str(entry.get("status", "")).lower()
        if state in ("failed", "warning", "error"):
            return {"stage": "failed"}
        size, remaining = entry.get("size"), entry.get("sizeLeft")
        eta = _eta(entry.get("timeLeft"))
        torrent = torrents.get(key)
        if torrent and _number(torrent.get("progress")) and torrent["progress"] <= 1:
            if _number(torrent.get("size")) and torrent["size"] > 0:
                size = torrent["size"]
            if _number(size):
                remaining = size * (1 - torrent["progress"])
            eta = _eta(torrent.get("eta")) or eta
        if state in ("completed", "importpending", "importing", "imported"):
            remaining = 0
        elif not _number(size) or not size or not _number(remaining) or remaining:
            complete = False
        if not _number(size) or not size or not _number(remaining) or remaining > size:
            reliable = False
        else:
            total += size
            left += remaining
        if eta and remaining:
            estimates.append(eta)
    if complete:
        return {"stage": "importing"}
    if not reliable:
        return {"stage": "downloading"}
    return {"stage": "downloading", "percent": min(99.9, round(100 * (1 - left / total), 1)),
            "size": total, "downloaded": int(total - left), "eta": max(estimates, default=None)}


def stage_for(row, media, services):
    """Use only the requested version, and only the requested TV seasons."""
    status = row["request_status"]
    if status not in (2, 5):
        return {"stage": {1: "pending", 3: "declined", 4: "failed"}.get(status, "unknown")}
    tv = row["media_type"] == "tv"
    four = row["is_4k"]
    suffix = "4k" if four else ""
    state = media.get("status" + suffix)
    if state in (6, 7):
        return {"stage": "unavailable"}
    if status == 5 or (state == 5 and not tv):
        return {"stage": "waiting"}
    torrents = {item["hash"].lower(): item for item in _service(services, "qbittorrent").get("torrents", [])
                if isinstance(item.get("hash"), str)}
    transfer = _transfer(media.get("downloadStatus" + suffix), row["seasons"] if tv else None, torrents)
    if transfer:
        return transfer
    if state == 5:
        return {"stage": "waiting"}
    # Radarr has no version flag. Never borrow progress from another version.
    if not tv and not four and not media.get("externalServiceId4k") and media.get("status4k") in (None, 1):
        radarr = _service(services, "radarr")
        queue = radarr.get("queue", {}).get("movie_progress", {})
        progress = queue.get(str(row["id"]))
        if _number(progress) and progress <= 100:
            return {"stage": "importing"} if progress == 100 else {"stage": "downloading", "percent": progress}
        if str(row["id"]) in queue:
            return {"stage": "downloading"}
        if row["id"] in radarr.get("downloaded_movie_ids", []):
            return {"stage": "waiting"}
    return {"stage": "approved"}


async def _library_ids(client, kind, profile, four, exact):
    """Keep only IDs. No paths, user data or artwork leave the library lookup."""
    params = {"recursive": "true", "includeItemTypes": kind, "fields": "ProviderIds",
              "enableImages": "false", "enableUserData": "false", "isPlaceHolder": "false",
              "isMissing": "false", "sortBy": "SortName", "limit": 500}
    if exact:
        params["ids"] = exact
    if profile:
        params["userId"] = profile
    if four and kind == "Movie":
        params["is4K"] = "true"
    index, start = {}, 0
    while True:
        response = await client.request("GET", "Items", params={**params, "startIndex": start}, timeout=8)
        items = client._items(response)
        for item in items:
            if not isinstance(item, dict) or item.get("Type") != kind or item.get("IsPlaceHolder") or item.get("IsMissing"):
                continue
            item_id = jellyfin_library.item_id(item.get("Id"))
            if not item_id or (exact and item_id != exact):
                continue
            ids = item.get("ProviderIds")
            if isinstance(ids, dict):
                for provider, value in ids.items():
                    if provider.lower() == "tmdb" and str(value).isdigit():
                        index.setdefault(str(value), set()).add(item_id)
        start += len(items)
        count = response.get("TotalRecordCount")
        if exact or len(items) < params["limit"] or (type(count) is int and start >= count):
            return index
        if start >= 50000:
            raise MediaError("Could not verify the full Jellyfin library.")


async def _ready(coordinator, row, media, profile):
    """Resolve an exact playable movie or a requested season containing real episodes."""
    client = coordinator.client("jellyfin")
    tv = row["media_type"] == "tv"
    kind = "Series" if tv else "Movie"
    four = row["is_4k"]
    exact = jellyfin_library.item_id(media.get("jellyfinMediaId4k" if four else "jellyfinMediaId"))
    cache = f"jellyfin/requests/{profile or 'admin'}/{kind}/{int(four)}"
    if exact:
        matches = await _library_ids(client, kind, profile, four, exact)
    else:
        matches = await coordinator.cached(cache, 30, lambda: _library_ids(client, kind, profile, four, None))
    ids = matches.get(str(row["id"]), set())
    if len(ids) != 1:
        return {"stage": "multiple"} if ids else None
    item_id = next(iter(ids))
    if not tv:
        return {"stage": "ready", "item_id": item_id}
    if not row["seasons"]:
        return None
    params = {"isMissing": "false", "enableImages": "false", "enableUserData": "false",
              **({"userId": profile} if profile else {}), **({"fields": "MediaStreams"} if four else {})}
    # One series can have old seasons. Only offer episodes from this request.
    data = await client.request("GET", f"Shows/{item_id}/Episodes", params=params, timeout=8)
    available = set()
    for episode in client._items(data):
        if (not isinstance(episode, dict) or episode.get("Type") != "Episode" or episode.get("IsMissing")
                or episode.get("IsPlaceHolder") or not jellyfin_library.item_id(episode.get("Id"))):
            continue
        season = episode.get("ParentIndexNumber")
        if type(season) is not int or season not in row["seasons"]:
            continue
        if four and not any(isinstance(stream, dict) and stream.get("Type") == "Video"
                            and _number(stream.get("Width")) and stream["Width"] >= 3800
                            for stream in episode.get("MediaStreams") or []):
            continue
        available.add(season)
    if available:
        return {"stage": "ready", "item_id": item_id, "season": min(available),
                "partial": len(available) < len(row["seasons"]) or media.get("status4k" if four else "status") == 4}
    return None


class RequestTracker:
    """One local index per entry. Shared Seerr credentials cannot identify a person."""

    def __init__(self, store, client):
        self.store = store
        self.client = client
        identity = (client.base, client.headers.get("X-API-User"))
        self.server = sha256(repr(identity).encode()).hexdigest()
        self._lock = asyncio.Lock()
        self._slots = asyncio.Semaphore(4)
        self._owners = None

    async def _load(self):
        if self._owners is None:
            data = await self.store.async_load() or {}
            self._owners = data.get("owners", {}) if data.get("server") == self.server else {}
        return self._owners

    async def remember(self, user_id, message, result):
        request_id = result.get("id")
        if not _positive(request_id):
            return False
        record = {"request": request_id, "type": message["media_type"], "tmdb": message["media_id"],
                  "four": bool(message.get("is_4k")), "created": result.get("created_at"),
                  "owner": result.get("seerr_owner")}
        try:
            async with self._lock:
                owners = await self._load()
                # A recycled ID must never remain attached to another household member.
                owners = {uid: [r for r in rows if r["request"] != request_id] for uid, rows in owners.items()}
                owners[user_id] = [record, *owners.get(user_id, [])][:HISTORY_SIZE]
                await self.store.async_save({"server": self.server, "owners": owners})
                self._owners = owners
            return True
        except Exception:
            # Seerr has already confirmed this write. A retry could submit a duplicate.
            _LOGGER.warning("Seerr accepted the request but Akurr could not save its owner")
            return False

    async def _row(self, record, coordinator, can_check, profile):
        async with self._slots:
            try:
                raw = await self.client.request("GET", f"request/{record['request']}", timeout=8)
            except MediaError as err:
                if err.status in (403, 404):
                    return None
                raise
            row = seerr_request_row(raw) if isinstance(raw, dict) else None
            if (not row or row["request_id"] != record["request"] or row["id"] != record["tmdb"]
                    or row["media_type"] != record["type"] or row["is_4k"] != record["four"]
                    or (record.get("created") and record["created"] != row["requested_at"])
                    or (record.get("owner") and record["owner"] != (raw.get("requestedBy") or {}).get("id"))):
                return None
            row.update(await self.client._request_title(row["media_type"], row["id"]))
            media = raw["media"]
            progress = stage_for(row, media, (coordinator.data or {}).get("services", {}))
            if folder := _folder(raw.get("rootFolder")):
                progress["folder"] = folder
            partial = row["media_type"] == "tv" and media.get("status4k" if row["is_4k"] else "status") == 4
            if progress["stage"] == "waiting" or (partial and progress["stage"] == "approved"):
                if not can_check:
                    if progress["stage"] == "waiting":
                        progress["stage"] = "reported"
                else:
                    try:
                        match = await _ready(coordinator, row, media, profile)
                        if match:
                            progress.update(match)
                    except MediaError:
                        progress["stage"] = "offline"
            return {**row, "progress": progress}

    async def page(self, coordinator, user_id, page, media_type, sort, *, can_check, profile):
        try:
            async with self._lock:
                owners = await self._load()
                records = [r for r in owners.get(user_id, []) if media_type in ("all", r["type"])]
        except Exception as err:
            raise MediaError("Could not read your saved requests.") from err
        if sort == "oldest":
            records.reverse()
        offset = (page - 1) * PAGE_SIZE
        visible = records[offset:offset + PAGE_SIZE]
        rows = await asyncio.gather(*(self._row(r, coordinator, can_check, profile) for r in visible),
                                    return_exceptions=True)
        results = [r for r in rows if isinstance(r, dict)]
        async with self._lock:
            if any(record not in self._owners.get(user_id, []) for record in visible):
                raise MediaError("Your requests changed. Refresh the list.")
        if rows and all(isinstance(r, BaseException) for r in rows):
            raise MediaError("Could not check your requests. Check the Seerr connection.")
        return {"results": results, "page": page, "total_pages": max(1, ceil(len(records) / PAGE_SIZE)),
                "unavailable": len(rows) - len(results)}
