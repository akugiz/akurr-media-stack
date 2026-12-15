"""Independent service refreshes, shared across every open card."""

from __future__ import annotations

import asyncio
import logging
from datetime import UTC, datetime, timedelta
from math import ceil
from time import monotonic

from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator

from . import feed, manager, playback
from .api import MediaError, make_client
from .const import DOMAIN
from .models import torrent_group

_LOGGER = logging.getLogger(__name__)


class AkurrCoordinator(DataUpdateCoordinator):
    def __init__(self, hass, entry):
        super().__init__(hass, _LOGGER, config_entry=entry, name=entry.title,
                         update_interval=timedelta(seconds=entry.data.get("poll_interval", 10)))
        self.entry = entry
        self.config = entry.data["connections"]
        self.clients = {name: make_client(async_get_clientsession(hass), name, config)
                        for name, config in self.config.items()}
        self.selections = manager.ReleaseSelections()
        self._cache = {}
        self._locks = {}
        self._release_slots = asyncio.Semaphore(4)

    def client(self, name):
        if name not in self.clients:
            raise MediaError(f"Connect {name} in Akurr's integration settings first.")
        return self.clients[name]

    async def cached(self, key, ttl, factory):
        async with self._locks.setdefault(key, asyncio.Lock()):
            stamp, value = self._cache.get(key, (0, None))
            if value is not None and monotonic() - stamp < ttl:
                return value
            value = await factory()
            self._cache[key] = (monotonic(), value)
            return value

    def invalidate(self, service):
        for key in list(self._cache):
            if key.startswith(service + "/"):
                self._cache.pop(key, None)

    async def _read_service(self, name, *, downloads=None, torrent_media=None):
        client = self.client(name)
        if name == "qbittorrent":
            data = await client.snapshot()
            counts = {key: 0 for key in ("downloading", "seeding", "paused", "errors", "other")}
            for row in data["torrents"]:
                row["group"] = torrent_group(row)
                counts[row["group"]] += 1
            data["counts"] = {**counts, "all": len(data["torrents"])}
            return data
        if name in ("radarr", "sonarr"):
            with_movie_progress = name == "radarr" and "seerr" in self.clients
            # Backfill existing seeders on the first read without increasing normal polling traffic.
            backfill = torrent_media is not None and f"{name}/history" not in self._cache
            data = await manager.activity(
                client, with_movie_progress=with_movie_progress, downloads=downloads, cached=self.cached,
                torrent_media=torrent_media, history_size=100 if backfill else 20,
            )
            if with_movie_progress:
                downloaded_ids = await self._downloaded_movies(data["queue"]["movie_progress"])
                data = {**data, "downloaded_movie_ids": downloaded_ids}
            return data
        if name == "prowlarr":
            # A card can have a different selection. Only load actual releases on that tab.
            sources = await self.release_indexers()
            default = next((s["info"]["id"] for s in sources.values() if s["info"]["default"]), None)
            return {"on_demand": True, "default_id": default}
        if name == "jellystat":
            return await self._read_playback(client)
        if name == "jellyfin":
            await self.cached("jellyfin/connection", 60, client.validate)
            return {}

        movies, shows = await asyncio.gather(
            self.seerr_popular_page("movie", 1), self.seerr_popular_page("tv", 1),
        )
        return {"movies": movies["results"][:12], "tv": shows["results"][:12]}

    async def release_indexers(self, *, refresh=False):
        client = self.client("prowlarr")
        return await self.cached(
            "prowlarr/indexers", 0 if refresh else 300,
            lambda: feed.catalog(client, self.entry.entry_id, self.config["prowlarr"].get("indexer_id")),
        )

    async def release_feed(self, tab, tabs, selections):
        catalog = await self.release_indexers()
        if selections is None:
            selections = [{"id": key} for key, source in catalog.items() if source["info"]["default"]]
        warnings = []
        wanted = {}
        available_tabs = set()
        for item in selections:
            key = item["id"]
            if key not in catalog:
                if not warnings:
                    warnings.append("An indexer is unavailable. Check Prowlarr or choose it again in Edit card → Releases.")
                continue
            groups = catalog[key]["info"]["groups"]
            allowed = {g["id"] for g in groups}
            selected = set(item["groups"]) & allowed if "groups" in item else allowed
            wanted[key] = selected
            available_tabs.update(g["tab"] for g in groups if g["id"] in selected and g["tab"] in tabs)
        if tab not in available_tabs:
            tab = next((t for t in feed.CATEGORIES if t in available_tabs), None)
        result = {"indexers": [catalog[key]["info"] for key in wanted], "warnings": warnings, "category": tab}
        if not tab:
            return result

        async def page(key):
            source = catalog[key]
            groups = {g["id"] for g in source["info"]["groups"] if g["tab"] == tab}
            selected = wanted[key] & groups
            if not selected:
                return []

            async def read():
                async with self._release_slots:
                    try:
                        rows = await feed.fetch(self.client("prowlarr"), source, tab)
                    except (MediaError, ValueError, TypeError, KeyError):
                        rows = None
                return {"rows": rows}

            # Cache short failures as well so several open cards don't repeat a broken search.
            cache_key = f"prowlarr/{key}/{tab}"
            cached = self._cache.get(cache_key)
            ttl = 60 if cached and cached[1]["rows"] is None else 900
            data = await self.cached(cache_key, ttl, read)
            if data["rows"] is None:
                warnings.append(f"{source['info']['name']} could not load releases. Check the indexer in Prowlarr.")
                return []
            return [row for row in data["rows"] if selected == groups or selected.intersection(row["group_ids"])]

        pages = await asyncio.gather(*(page(key) for key in wanted))
        result[tab] = sorted((row for rows in pages for row in rows), key=lambda row: row["published"] or 0, reverse=True)
        return result

    async def seerr_popular_page(self, media_type, page):
        return await self.cached(
            f"seerr/discover/{media_type}/{page}", 120, lambda: self.client("seerr").popular_page(media_type, page),
        )

    async def seerr_explore(self, media_type, limit):
        first = await self.seerr_popular_page(media_type, 1)
        titles = {row["id"]: row for row in first["results"]}
        page_size = max(1, len(first["results"]))
        last_page = first["total_pages"]
        next_page = 2
        while next_page <= last_page and len(titles) < limit:
            # Keep requests small enough for local Seerr instances and reuse the shelf's first page.
            batch_size = min(4, ceil((limit - len(titles)) / page_size), last_page - next_page + 1)
            pages = await asyncio.gather(*(
                self.seerr_popular_page(media_type, page) for page in range(next_page, next_page + batch_size)
            ))
            previous_count = len(titles)
            for result in pages:
                for row in result["results"]:
                    titles.setdefault(row["id"], row)
                last_page = min(last_page, result["total_pages"])
            if len(titles) == previous_count:
                break
            next_page += batch_size
        return list(titles.values())[:limit]

    async def playback_sessions(self):
        return await self.cached("jellystat/sessions", 1, self.client("jellystat").sessions)

    async def playback_statistics(self, profile_id):
        # The extra row tells the card when the selected period may be incomplete.
        async def load():
            rows = await self.client("jellystat").history(limit=playback.STATS_LIMIT + 1, profile_id=profile_id)
            return playback.statistics(rows, profile_id)

        return await self.cached(f"jellystat/stats/{profile_id or 'household'}", 120, load)

    async def profile_history(self, profile_id):
        # Fetch the member's own latest plays, even if the last 15 shared plays
        # all belong to someone else. Only load this when Playback is open.
        return await self.cached(
            f"jellystat/history/{profile_id}", 120, lambda: self.client("jellystat").history(profile_id=profile_id),
        )

    async def _read_playback(self, client):
        previous = (self.data or {}).get("services", {}).get("jellystat", {}).get("data") or {}
        sessions, history = await asyncio.gather(
            self.playback_sessions(), self.cached("jellystat/history", 120, client.history), return_exceptions=True,
        )
        if isinstance(sessions, MediaError) and isinstance(history, MediaError):
            raise sessions
        data = {}
        for key, result in (("sessions", sessions), ("history", history)):
            if isinstance(result, MediaError):
                data[key] = previous.get(key, [])
                data[f"{key}_error"] = str(result)
            elif isinstance(result, BaseException):
                raise result
            else:
                data[key] = result
        return data

    async def playback_posters(self, poster_ids, profile_id=None):
        data = (self.data or {}).get("services", {}).get("jellystat", {}).get("data") or {}
        _, sessions = self._cache.get("jellystat/sessions", (0, data.get("sessions", [])))
        rows = [*sessions, *data.get("history", [])]
        if profile_id:
            _, history = self._cache.get(f"jellystat/history/{profile_id}", (0, []))
            rows.extend(history)
        available = {row.get("poster_id") for row in playback.visible_rows(rows, profile_id)}
        requested = [poster_id for poster_id in dict.fromkeys(poster_ids) if poster_id in available]
        if not requested:
            return {}
        client = self.client("jellystat")
        limit = asyncio.Semaphore(4)

        async def fetch(poster_id):
            async with limit:
                try:
                    return poster_id, await client.poster(poster_id)
                except MediaError:
                    return poster_id, None

        return dict(await asyncio.gather(*(fetch(poster_id) for poster_id in requested)))

    async def _async_update_data(self):
        previous = (self.data or {}).get("services", {})

        async def read(name, **kwargs):
            try:
                data = await self._read_service(name, **kwargs)
                return {"connected": True, "data": data, "error": None, "last_success": datetime.now(UTC).isoformat()}
            except (MediaError, ValueError, TypeError, LookupError, AttributeError, OverflowError) as err:
                # Keep the last good data for this service without cancelling other polls.
                error = str(err) if isinstance(err, MediaError) else "The service returned unexpected data."
                last = previous.get(name, {})
                stale = {"connected": False, "data": last.get("data"), "error": error}
                if last.get("last_success"):
                    stale["last_success"] = last["last_success"]
                return stale

        # Reuse this poll's qBittorrent request, never its stale data after a failed read.
        async def live_transfers(snapshot):
            service = await snapshot
            return manager.live_transfers(service["data"]["torrents"]) if service["connected"] else {}

        async with asyncio.TaskGroup() as group:
            jobs = {}
            torrent_media = {}
            downloads = None
            if "qbittorrent" in self.clients:
                jobs["qbittorrent"] = group.create_task(read("qbittorrent"))
                if "radarr" in self.clients or "sonarr" in self.clients:
                    downloads = group.create_task(live_transfers(jobs["qbittorrent"]))
            for name in self.clients:
                if name in jobs:
                    continue
                if downloads is not None and name in ("radarr", "sonarr"):
                    torrent_media[name] = {}
                    jobs[name] = group.create_task(read(name, downloads=downloads, torrent_media=torrent_media[name]))
                else:
                    jobs[name] = group.create_task(read(name))
        services = {name: jobs[name].result() for name in self.clients}
        if torrent_media and services["qbittorrent"]["connected"]:
            previous_qb = previous.get("qbittorrent", {}).get("data") or {}
            manager.attach_torrent_media(services["qbittorrent"]["data"]["torrents"], torrent_media,
                                         previous_qb.get("torrents", []))
        return {"entry_id": self.entry.entry_id, "title": self.entry.title, "services": services}

    async def _downloaded_movies(self, movie_progress):
        previous = (self.data or {}).get("services", {}).get("radarr", {}).get("data") or {}
        previous_progress = previous.get("queue", {}).get("movie_progress", {})
        # A movie leaving the queue may have been imported since the cached library snapshot.
        refresh = bool(previous_progress.keys() - movie_progress.keys())
        try:
            movies = await self.library("radarr", force=refresh)
        except (MediaError, ValueError, TypeError, KeyError):
            return []
        return sorted({
            row["tmdb_id"] for row in movies
            if row["has_file"] and type(row["tmdb_id"]) is int and row["tmdb_id"] > 0
        })

    async def update_title(self, service, media_id, **settings):
        async with self._locks.setdefault(f"{service}/edit", asyncio.Lock()):
            result = await manager.update_title(self.client(service), media_id, **settings)
            # Finish any older read before dropping the cached library.
            async with self._locks.setdefault(f"{service}/library", asyncio.Lock()):
                self.invalidate(service)
            return result

    async def _library_snapshot(self, name, *, force=False):
        async def read():
            records = await manager.library_records(self.client(name))
            return records, manager.library_rows(records, name)

        key = f"{name}/library"
        cached = self._cache.get(key)
        moving = name == "sonarr" and cached and any(item.get("pendingPath") for item in cached[1][0])
        return await self.cached(key, 0 if force else 15 if moving else 120, read)

    async def library(self, name, *, force=False):
        _, rows = await self._library_snapshot(name, force=force)
        return rows

    async def library_details(self, name, *, include_profiles=True):
        client = self.client(name)

        async def profile_names():
            if not include_profiles:
                return {}
            return await self.cached(f"{name}/quality_profiles", 120, lambda: manager.library_profile_names(client))

        (records, _), roots, profiles = await asyncio.gather(
            self._library_snapshot(name),
            self.cached(f"{name}/root_folders", 120, lambda: manager.library_root_folders(client)),
            profile_names(),
        )
        return manager.library_details(records, name, roots, profiles)
