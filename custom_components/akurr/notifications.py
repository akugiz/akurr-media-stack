"""Shared import alerts and opt-in alerts from individual Jellyfin libraries."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
import logging
import re
from uuid import uuid4

from homeassistant.exceptions import HomeAssistantError

from . import jellyfin_library
from .api import MediaError
from .const import DOMAIN
from .models import poster_url

_LOGGER = logging.getLogger(__name__)

NOTIFY_PHONES = "notify_phones"
NOTIFY_MOVIES = "notify_movies"
NOTIFY_EPISODES = "notify_episodes"
NOTIFY_STARTED = "notify_started"
LIBRARY_ALERTS = {"both": ("Movie", "Episode"), "movies": ("Movie",), "episodes": ("Episode",)}
NOTIFICATION_INTERVAL = timedelta(minutes=1)
_HISTORY_OVERLAP = 120
_MISSING_INTERVAL = 180
_RETRY_SECONDS = 86400
_IMPORTED = (3, "downloadFolderImported", "downloadImported", "movieFileImported", "episodeFileImported")


def phone_services(values):
    """Keep only Home Assistant Companion App notify action names."""
    return sorted({
        value for value in values if isinstance(value, str) and re.fullmatch(r"mobile_app_[a-z0-9_]+", value)
    }) if isinstance(values, (list, tuple, dict)) else []


def personal_phones(data):
    """Reserve each linked phone even while its profile or device is offline."""
    return set(phone_services([tv.get("notify_phone") for tv in data.get("tv_assignments", {}).values()]))


def storage_key(entry_id):
    return f"{DOMAIN}.{entry_id}.notifications"


def _iso_time(timestamp):
    return datetime.fromtimestamp(timestamp, UTC).isoformat()


def _timestamp(value):
    if isinstance(value, str):
        try:
            time = datetime.fromisoformat(value)
            return (time if time.tzinfo else time.replace(tzinfo=UTC)).timestamp()
        except (ValueError, OverflowError):
            pass
    return 0


def _ready_movie(movie):
    title = movie.get("title")
    if not isinstance(title, str) or not title.strip():
        return None
    year = movie.get("year")
    label = f"{title.strip()} ({year})" if type(year) is int and year > 0 else title.strip()
    return {"label": label, "poster": poster_url(movie) or poster_url({"remotePoster": movie.get("poster")})}


def _ready_episode(episode, series):
    title = series.get("title")
    if not isinstance(title, str) or not title.strip():
        return None
    season, number = episode.get("seasonNumber"), episode.get("episodeNumber")
    code = f"S{season:02}E{number:02}" if type(season) is int and type(number) is int else ""
    name = episode.get("title")
    label = " · ".join(part for part in (title.strip(), code, name) if isinstance(part, str) and part.strip())
    return {"label": label, "poster": poster_url(series)}


async def _read_imports(client, state, since, now):
    movies = client.service == "radarr"
    include = {"includeMovie": "true"} if movies else {"includeSeries": "true", "includeEpisode": "true"}
    # Both managers use event type 3 for a successful download import.
    earliest = max(since, state.get("history_checked", since) - _HISTORY_OVERLAP)
    records = await client.request("GET", "history/since", params={
        "date": _iso_time(earliest), "eventType": 3, **include,
    })
    if not isinstance(records, list):
        raise MediaError("The manager returned invalid import history.")
    seen = set(state.get("history_ids", []))
    retained, ready = set(), {}
    for row in records:
        if not isinstance(row, dict) or row.get("eventType") not in _IMPORTED:
            continue
        imported = _timestamp(row.get("date"))
        record_id = row.get("id")
        if imported < earliest or type(record_id) is not int:
            continue
        key = f"{record_id}:{imported}"
        if imported >= now - _HISTORY_OVERLAP:
            retained.add(key)
        if key in seen:
            continue
        media_id = row.get("movieId" if movies else "episodeId")
        if type(media_id) is not int or media_id <= 0:
            continue
        item = _ready_movie(row.get("movie") or {}) if movies else _ready_episode(row.get("episode") or {}, row.get("series") or {})
        if item:
            ready[media_id] = item
    return ready, {"history_checked": now, "history_ids": sorted(retained)}


async def _sonarr_missing_page(client, monitored):
    ids, page = set(), 1
    while True:
        data = await client.request("GET", "wanted/missing", params={
            "page": page, "pageSize": 250, "sortKey": "episodes.airDateUtc", "sortDirection": "ascending",
            "monitored": str(monitored).lower(), "includeSeries": "false", "includeImages": "false",
        })
        if not isinstance(data, dict) or not isinstance(data.get("records"), list) or type(data.get("totalRecords")) is not int:
            raise MediaError("Sonarr returned an invalid missing episodes list.")
        records = data["records"]
        ids.update(row["id"] for row in records if isinstance(row, dict) and type(row.get("id")) is int)
        if not records or page * 250 >= data["totalRecords"]:
            return ids
        page += 1


async def _read_missing(coordinator, service, previously_missing):
    if service == "radarr":
        rows = await coordinator.library(service, force=True)
        missing, ready = set(), {}
        for movie in rows:
            media_id = movie.get("id")
            if type(media_id) is not int:
                continue
            if not movie["has_file"]:
                missing.add(media_id)
            elif media_id in previously_missing and (item := _ready_movie(movie)):
                ready[media_id] = item
        return ready, missing

    client = coordinator.client(service)
    monitored, unmonitored = await asyncio.gather(
        _sonarr_missing_page(client, True), _sonarr_missing_page(client, False),
    )
    missing = monitored | unmonitored
    changed = sorted(previously_missing - missing)
    ready = {}
    for offset in range(0, len(changed), 50):
        ids = changed[offset:offset + 50]
        rows = await client.request("GET", "episode", params={
            "episodeIds": ids, "includeSeries": "true", "includeImages": "false",
        })
        if not isinstance(rows, list):
            raise MediaError("Sonarr returned invalid episode details.")
        for row in rows:
            if (isinstance(row, dict) and row.get("id") in ids and row.get("hasFile") is True
                    and (item := _ready_episode(row, row.get("series") or {}))):
                ready[row["id"]] = item
    return ready, missing


def _phone_notice(service, titles, phones, now):
    singular, plural = ("Movie", "movies") if service in ("radarr", "Movie") else ("TV episode", "TV episodes")
    items = sorted(titles.values(), key=lambda item: item["label"].casefold())
    count = len(items)
    title = f"{singular} ready" if count == 1 else f"{count} {plural} ready"
    lines = [item["label"] for item in items[:5]]
    if count > 5:
        lines.append(f"And {count - 5} more")
    notice = {
        "title": title, "message": "\n".join(lines), "phones": phones,
        "tag": f"akurr-{uuid4().hex}", "created": now,
    }
    cover = items[0]["poster"]
    if cover and all(item["poster"] == cover for item in items):
        notice["image"] = cover
    return notice


class ImportNotifications:
    """Poll independently of dashboard cards and keep progress across restarts."""

    def __init__(self, hass, coordinator, store):
        self._hass = hass
        self._coordinator = coordinator
        self._store = store
        self._state = None
        self._lock = asyncio.Lock()

    def _settings(self):
        entry = self._coordinator.entry
        options = entry.options
        reserved = personal_phones(entry.data)
        phones = [p for p in phone_services(options.get(NOTIFY_PHONES)) if p not in reserved]
        if not phones:
            return None
        sources = {
            service: self._coordinator.client(service).base
            for service, option in (("radarr", NOTIFY_MOVIES), ("sonarr", NOTIFY_EPISODES))
            if service in self._coordinator.clients and options.get(option, True)
        }
        return {"phones": phones, "sources": sources, "started": options.get(NOTIFY_STARTED)} if sources else None

    async def _collect(self, service, state, since, now):
        updated = dict(state)
        imports, added = {}, {}
        try:
            imports, history = await _read_imports(self._coordinator.client(service), state, since, now)
            updated.update(history)
        except (MediaError, ValueError, TypeError, KeyError) as err:
            _LOGGER.debug("Could not check %s import notifications: %s", service, err)

        missing = set(state.get("missing", []))
        if now - state.get("missing_checked", 0) >= _MISSING_INTERVAL:
            try:
                added, missing = await _read_missing(self._coordinator, service, missing)
                updated["missing_checked"] = now
            except (MediaError, ValueError, TypeError, KeyError) as err:
                _LOGGER.debug("Could not check %s missing media notifications: %s", service, err)
        if "missing_checked" in updated:
            updated["missing"] = sorted(missing - imports.keys())

        # A library scan can see a file just before the matching history row arrives.
        recent = {key: when for key, when in state.get("added", {}).items() if when >= now - 2 * _MISSING_INTERVAL}
        ready = {media_id: item for media_id, item in imports.items() if str(media_id) not in recent}
        for media_id in imports:
            recent.pop(str(media_id), None)
        for media_id, item in added.items():
            if media_id not in imports:
                ready[media_id] = item
                recent[str(media_id)] = now
        updated["added"] = recent
        return updated, ready

    async def async_poll(self, now):
        settings = self._settings()
        if settings is None or self._lock.locked():
            return
        timestamp = now.timestamp()
        async with self._lock:
            if self._state is None:
                self._state = await self._store.async_load() or {}
            state = self._state
            previous = state.get("settings", {})
            if (previous != settings and {**previous, "phones": settings["phones"]} == settings
                    and set(settings["phones"]) < set(previous["phones"])):
                # Moving one phone to a profile must not reset other phones' queues.
                pending = [{**job, "phones": [p for p in job["phones"] if p in settings["phones"]]}
                           for job in state["pending"]]
                state = {**state, "settings": settings, "pending": [job for job in pending if job["phones"]]}
            if state.get("settings") != settings:
                # Changing servers starts a fresh observation period for those connections.
                started = _timestamp(settings["started"]) or timestamp
                if state.get("settings", {}).get("started") == settings["started"] and state.get("settings"):
                    started = timestamp
                state = {"settings": settings, "since": started, "services": {}, "pending": []}
            sources = list(settings["sources"])
            scanned = await asyncio.gather(
                *(self._collect(service, state["services"].get(service, {}), state["since"], timestamp) for service in sources),
            )
            if self._settings() != settings:
                return
            pending = [job for job in state["pending"] if job["created"] >= timestamp - _RETRY_SECONDS]
            updated = {}
            for service, (snapshot, ready) in zip(sources, scanned, strict=True):
                updated[service] = snapshot
                if ready:
                    pending.append(_phone_notice(service, ready, settings["phones"], timestamp))
            next_state = {**state, "services": updated, "pending": pending}
            if next_state != self._state:
                await self._store.async_save(next_state)
                self._state = next_state
            await self._deliver(settings, next_state)

    async def _deliver(self, settings, state):
        remaining = []
        for job in state["pending"]:
            retry = []
            data = {"tag": job["tag"]}
            if cover := job.get("image"):
                data["image"] = cover
            for phone in job["phones"]:
                if self._settings() != settings:
                    return
                if not self._hass.services.has_service("notify", phone):
                    retry.append(phone)
                    continue
                try:
                    await self._hass.services.async_call("notify", phone, {
                        "title": job["title"], "message": job["message"], "data": data.copy(),
                    }, blocking=True)
                except HomeAssistantError as err:
                    retry.append(phone)
                    _LOGGER.debug("Could not send an Akurr phone notification: %s", err)
            if retry:
                remaining.append({**job, "phones": retry})
        if remaining != state["pending"]:
            updated = {**state, "pending": remaining}
            await self._store.async_save(updated)
            self._state = updated


def _personal_title(kind, item):
    if kind == "Movie":
        return _ready_movie(item)
    return _ready_episode({
        "title": item["title"] if item["series"] else "",
        "seasonNumber": item["season_number"], "episodeNumber": item["episode_number"],
    }, {"title": item["series"] or item["title"]})


class LibraryNotifications:
    """Track visible Jellyfin IDs separately from the household's import history."""

    def __init__(self, hass, coordinator, store):
        self._hass = hass
        self._coordinator = coordinator
        self._store = store
        self._state = None
        self._lock = asyncio.Lock()
        self._checked = {}

    def _subscriptions(self):
        data = self._coordinator.entry.data
        return {uid: tv for uid, tv in data.get("tv_assignments", {}).items()
                if tv.get("notify_key") and phone_services([tv.get("notify_phone")])
                and tv.get("notify_for") in LIBRARY_ALERTS and jellyfin_library.item_id(tv.get("jellyfin_profile"))}

    async def _allowed(self, uid, subscription):
        user = await self._hass.auth.async_get_user(uid)
        return (jellyfin_library.can_view_library(self._coordinator, user) and not user.is_admin
                and not user.system_generated and self._subscriptions().get(uid) == subscription)

    async def async_poll(self, now):
        if self._lock.locked():
            return
        async with self._lock:
            subscriptions = self._subscriptions()
            if self._state is None:
                self._state = await self._store.async_load() or {}
            keys = {tv["notify_key"] for tv in subscriptions.values()}
            state = {key: value for key, value in self._state.items() if key in keys}
            self._checked = {key: value for key, value in self._checked.items() if key in keys}
            if subscriptions:
                client = self._coordinator.client("jellyfin")
                try:
                    profiles = {row["id"] for row in await client.resume_users()}
                except (MediaError, ValueError, TypeError, KeyError):
                    _LOGGER.debug("Could not verify Jellyfin profiles for personal notifications")
                    return
                for uid, tv in subscriptions.items():
                    key = tv["notify_key"]
                    if tv["jellyfin_profile"] not in profiles or not await self._allowed(uid, tv):
                        state.pop(key, None)
                        self._checked.pop(key, None)
                        continue
                    try:
                        state[key] = await self._check(client, uid, tv, state.get(key), now.timestamp())
                    except (MediaError, ValueError, TypeError, KeyError):
                        _LOGGER.debug("Could not check a personal Jellyfin library")
            # An admin may have unlinked a phone while Jellyfin was responding.
            keys = {tv["notify_key"] for tv in self._subscriptions().values()}
            state = {key: value for key, value in state.items() if key in keys}
            if state != self._state:
                await self._store.async_save(state)
                self._state = state

    async def _check(self, client, uid, tv, previous, now):
        kinds = LIBRARY_ALERTS[tv["notify_for"]]
        phone = tv["notify_phone"]
        token = tv["notify_key"]
        # Narrow each poll in memory, checkpoint on delivery or once an hour when idle.
        since = _iso_time(self._checked.get(token, previous["checked"]) - _HISTORY_OVERLAP) if previous else None
        updates = await client.library_updates(tv["jellyfin_profile"], kinds, since)
        # Seed the full set once. Later metadata edits to old files are not new arrivals.
        # Keep IDs only. Failed deliveries must read current visibility again on retry.
        if not previous:
            return {"checked": now, "seen": sorted(key for kind in kinds for key in updates[kind])}
        seen = set(previous["seen"])
        retry = False
        for kind in kinds:
            fresh = {key: _personal_title(kind, row) for key, row in updates[kind].items() if key not in seen}
            if not fresh:
                continue
            if not await self._allowed(uid, tv):
                return previous
            if not self._hass.services.has_service("notify", phone):
                retry = True
                continue
            notice = _phone_notice(kind, fresh, [phone], now)
            try:
                await self._hass.services.async_call("notify", phone, {
                    "title": notice["title"], "message": notice["message"], "data": {"tag": notice["tag"]},
                }, blocking=True)
            except HomeAssistantError:
                _LOGGER.debug("Could not deliver a personal library notification")
                retry = True
            else:
                seen.update(fresh)
        if not retry:
            self._checked[token] = now
        if len(seen) == len(previous["seen"]) and (retry or now - previous["checked"] < 3600):
            return previous
        return {"checked": previous["checked"] if retry else now, "seen": sorted(seen)}
