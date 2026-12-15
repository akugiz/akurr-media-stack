"""Small server-side clients; service credentials never leave Home Assistant."""

from __future__ import annotations

import asyncio
from base64 import b64encode
import json
from math import isfinite
import re
from time import monotonic
from typing import Any
from urllib.parse import quote, urlsplit
from uuid import UUID

from aiohttp import ClientError

from . import jellyfin_library
from .const import TORRENT_HASH_PATTERN, VERSION
from .models import media_result, seerr_details, seerr_ratings, seerr_request_row, seerr_request_title
from .playback import HISTORY_LIMIT, TRACK_COMMANDS, history_rows, session_row

# Seerr's Admin, Manage Requests and Advanced Requests permission bits.
SEERR_ADVANCED_REQUEST_PERMISSIONS = 2 | 16 | 8192


class MediaError(Exception):
    """An error safe to display in the card."""

    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


async def _poster_data(response, service):
    body = bytearray()
    async for chunk in response.content.iter_chunked(16384):
        body.extend(chunk)
        if len(body) > 512_000:
            raise MediaError(f"{service.capitalize()} returned a poster that is too large.")
    if body.startswith(b"\xff\xd8\xff"):
        image_type = "jpeg"
    elif body.startswith(b"\x89PNG\r\n\x1a\n"):
        image_type = "png"
    elif body.startswith(b"RIFF") and body[8:12] == b"WEBP":
        image_type = "webp"
    else:
        raise MediaError(f"{service.capitalize()} returned an invalid poster.")
    return f"image/{image_type}", bytes(body)


def clean_url(value: str) -> str:
    """Accept only a server base URL, including an optional reverse-proxy path."""
    value = value.strip().rstrip("/")
    try:
        parts = urlsplit(value)
        if (parts.scheme not in ("http", "https") or not parts.hostname
                or parts.username is not None or parts.password is not None
                or parts.query or parts.fragment or any(c.isspace() for c in value)):
            raise ValueError
        _ = parts.port
    except ValueError as err:
        raise MediaError("Enter an http:// or https:// server URL without credentials or query parameters.") from err
    for suffix in ("/api/v1", "/api/v2", "/api/v3"):
        if value.endswith(suffix):
            value = value[:-len(suffix)]
    return value


class JsonClient:
    """Bound every request and do not forward credentials through redirects."""

    api_key_header = "X-Api-Key"

    def __init__(self, session, config: dict, service: str):
        self.session = session
        self.service = service
        self.base = clean_url(config["url"])
        self.ssl = None if config.get("verify_ssl", True) else False
        self.headers = {"Accept": "application/json"}
        if config.get("api_key"):
            self.headers[self.api_key_header] = config["api_key"].strip()
        if service == "seerr" and config.get("user_id"):
            self.headers["X-API-User"] = str(config["user_id"])

    def _url(self, path):
        version = "v3" if self.service in ("radarr", "sonarr") else "v1"
        if self.service == "qbittorrent":
            version = "v2"
        return f"{self.base}/api/{version}/{path.lstrip('/')}"

    async def request(self, method: str, path: str, *, params=None, payload=None,
                      form=None, headers=None, raw=False, image=False, timeout=30):
        url = self._url(path)
        try:
            async with asyncio.timeout(timeout):
                async with self.session.request(
                    method, url, params=params, json=payload, data=form,
                    headers={**self.headers, **(headers or {})}, ssl=self.ssl,
                    allow_redirects=False,
                ) as response:
                    if not 200 <= response.status < 300:
                        if method == "POST" and path == "release" and self.service in ("sonarr", "radarr"):
                            name = self.service.capitalize()
                            if response.status == 404:
                                raise MediaError(f"{name} couldn't find or match this release. Search again or check "
                                                 f"the title in {name} Interactive Search.", 404)
                            if response.status == 409:
                                raise MediaError(f"{name} couldn't get this release from the indexer. "
                                                 "Check Activity before choosing another release.", 409)
                        raise MediaError(
                            f"{self.service}: HTTP {response.status}. Check the connection and permissions.",
                            response.status,
                        )
                    if image:
                        return await _poster_data(response, self.service)
                    body = await response.text()
                    if raw:
                        return response.status, body, response.cookies
                    if not body.strip():
                        return None
                    try:
                        return json.loads(body)
                    except (ValueError, TypeError) as err:
                        raise MediaError(f"{self.service} returned an invalid response.") from err
        except (ClientError, TimeoutError) as err:
            message = (f"Could not confirm the action in {self.service}. Check its activity before retrying."
                       if method != "GET" else f"Cannot reach {self.service}. Check its address and connection.")
            raise MediaError(message) from err

    async def validate(self):
        path = "auth/me" if self.service == "seerr" else "system/status"
        result = await self.request("GET", path)
        if not isinstance(result, dict):
            raise MediaError(f"{self.service} returned an invalid connection response.")
        if self.service == "seerr" and self.headers.get("X-API-User"):
            if str(result.get("id")) != self.headers["X-API-User"]:
                raise MediaError("Seerr did not return the configured user.")
        return result


class QbitClient(JsonClient):
    """Keep the Web UI session cookies per configured server."""

    def __init__(self, session, config):
        super().__init__(session, config, "qbittorrent")
        self.username = config.get("username", "")
        self.password = config.get("password", "")
        self._session_cookie = ""
        self.version = ""
        self.lock = asyncio.Lock()
        parts = urlsplit(self.base)
        self.headers.update({"Referer": self.base + "/", "Origin": f"{parts.scheme}://{parts.netloc}"})

    async def login(self):
        self.version = ""
        self._session_cookie = ""
        status, body, cookies = await super().request("POST", "auth/login", form={
            "username": self.username, "password": self.password,
        }, raw=True)
        reply = body.strip()
        if status == 200 and reply == "Fails.":
            raise MediaError("qBittorrent rejected the username or password.", 401)
        # qBittorrent 5.2 replies with HTTP 204 and may use a port-qualified cookie name.
        if status != 204 and (status, reply) != (200, "Ok."):
            raise MediaError("The server did not return a qBittorrent login response. Check the Web UI URL.")
        self._session_cookie = "; ".join(
            f"{name}={cookie.coded_value}" for name, cookie in (cookies or {}).items()
        )
        _, version, _ = await super().request("GET", "app/version", headers=self._cookie(), raw=True)
        version = version.strip()
        if not version.removeprefix("v").split(".", 1)[0].isdigit():
            raise MediaError("The server did not return a qBittorrent version. Check the Web UI URL.")
        self.version = version

    def _cookie(self):
        return {"Cookie": self._session_cookie} if self._session_cookie else {}

    async def request(self, method, path, **kwargs):
        async with self.lock:
            if not self.version:
                await self.login()
            try:
                return await super().request(method, path, headers=self._cookie(), **kwargs)
            except MediaError as err:
                if err.status not in (401, 403):
                    raise
                await self.login()
                return await super().request(method, path, headers=self._cookie(), **kwargs)

    async def validate(self):
        async with self.lock:
            await self.login()
        return {"version": self.version}

    async def snapshot(self):
        info, torrents = await asyncio.gather(
            self.request("GET", "sync/maindata"),
            self.request("GET", "torrents/info", params={"sort": "added_on", "reverse": "true"}),
        )
        stats = info.get("server_state", {}) if isinstance(info, dict) else None
        if not isinstance(stats, dict) or not isinstance(torrents, list):
            raise MediaError("qBittorrent returned invalid transfer data.")

        def numbers(record, keys):
            values = {key: record.get(key) for key in keys}
            for value in values.values():
                if value is not None and not (type(value) is int or (type(value) is float and isfinite(value))):
                    raise MediaError("qBittorrent returned invalid transfer statistics.")
            return values

        rows = []
        for row in torrents:
            if not isinstance(row, dict):
                raise MediaError("qBittorrent returned an invalid torrent record.")
            fields = {key: row.get(key) for key in ("hash", "name", "state", "category")}
            if any(value is not None and not isinstance(value, str) for value in fields.values()):
                raise MediaError("qBittorrent returned an invalid torrent record.")
            fields.update(numbers(row, ("progress", "size", "downloaded", "uploaded", "dlspeed", "upspeed",
                                        "eta", "ratio", "num_seeds", "num_leechs")))
            rows.append(fields)
        return {
            "version": self.version,
            "stats": numbers(stats, (
                "dl_info_speed", "up_info_speed", "alltime_dl", "alltime_ul", "free_space_on_disk",
            )),
            "torrents": rows,
        }

    @staticmethod
    def _torrent_hash_parameter(torrent_hashes: str | list[str]) -> str:
        hashes = [torrent_hashes] if isinstance(torrent_hashes, str) else torrent_hashes
        if not hashes or any(not re.fullmatch(TORRENT_HASH_PATTERN, value) for value in hashes):
            raise MediaError("Select valid torrents.")
        return "|".join(dict.fromkeys(hashes))

    async def control(self, action: str, torrent_hash: str | list[str]):
        hashes = self._torrent_hash_parameter(torrent_hash)
        if not self.version:
            await self.validate()
        modern = self.version.lstrip("v").split(".")[0].isdigit() and int(self.version.lstrip("v").split(".")[0]) >= 5
        path = ("stop" if action == "pause" else "start") if modern else ("pause" if action == "pause" else "resume")
        await self.request("POST", f"torrents/{path}", form={"hashes": hashes}, raw=True)

    async def delete_torrents(self, torrent_hashes: list[str], *, delete_files: bool = False):
        await self.request("POST", "torrents/delete", form={
            "hashes": self._torrent_hash_parameter(torrent_hashes),
            "deleteFiles": "true" if delete_files is True else "false",
        }, raw=True)


class SeerrClient(JsonClient):
    """Browse and request with the configured Seerr account's permissions."""

    def __init__(self, session, config):
        super().__init__(session, config, "seerr")
        self._request_titles = {}
        self._title_slots = asyncio.Semaphore(4)

    async def search(self, query: str, page=1):
        return await self.request("GET", f"search?query={quote(query, safe='')}&page={page}")

    async def _request_title(self, kind, media_id):
        # Seerr's request list contains IDs, but usually no title or artwork.
        key = (kind, media_id)
        async with self._title_slots:
            stamp, title = self._request_titles.get(key, (0, None))
            if title and monotonic() - stamp < 3600:
                return title
            try:
                item = await self.request("GET", f"{kind}/{media_id}", timeout=5)
            except MediaError:
                item = None
            if isinstance(item, dict):
                result = seerr_request_title(item, kind)
                if result["title"]:
                    if len(self._request_titles) >= 128:
                        self._request_titles.pop(next(iter(self._request_titles)))
                    self._request_titles[key] = (monotonic(), result)
                    return result
            label = "TV series" if kind == "tv" else "Movie"
            return title or {"title": f"{label} #{media_id}"}

    async def request_history(self, page, media_type="all", status="all", sort="newest"):
        """Page the configured account's requests on demand, with fresh statuses."""
        size = 10
        data = await self.request("GET", "request", params={
            "take": size, "skip": (page - 1) * size, "mediaType": media_type, "filter": status,
            "sort": "modified" if sort == "modified" else "added",
            "sortDirection": "asc" if sort == "oldest" else "desc",
        })
        if not isinstance(data, dict) or not isinstance(data.get("results"), list):
            raise MediaError("Seerr returned an invalid request list.")
        rows = [row for item in data["results"][:size]
                if isinstance(item, dict) and (row := seerr_request_row(item))]
        keys = dict.fromkeys((row["media_type"], row["id"]) for row in rows)
        titles = await asyncio.gather(*(self._request_title(*key) for key in keys))
        by_title = dict(zip(keys, titles))
        for row in rows:
            row.update(by_title[row["media_type"], row["id"]])
        info = data.get("pageInfo")
        pages = info.get("pages") if isinstance(info, dict) else None
        return {"results": rows, "page": page,
                "total_pages": max(1, min(pages, 500)) if type(pages) is int else page}

    async def popular_page(self, media_type: str, page: int):
        section = "movies" if media_type == "movie" else "tv"
        data = await self.request("GET", f"discover/{section}", params={"page": page, "sortBy": "popularity.desc"})
        if not isinstance(data, dict) or not isinstance(data.get("results"), list):
            raise MediaError("Seerr returned an invalid list of popular titles.")
        total_pages = data.get("totalPages", page)
        if type(total_pages) is not int or total_pages < 0:
            total_pages = page
        rows = [item for raw in data["results"]
                if isinstance(raw, dict) and type(raw.get("id")) is int and (item := media_result(raw, media_type))]
        return {"results": rows, "total_pages": min(total_pages, 500)}

    async def _title_data(self, media_type: str, media_id: int):
        data = await self.request("GET", f"{media_type}/{media_id}")
        if not isinstance(data, dict):
            raise MediaError("Seerr returned invalid title details.")
        return data

    async def title_details(self, media_type: str, media_id: int, country=None):
        return seerr_details(await self._title_data(media_type, media_id), media_type, country)

    async def title_ratings(self, media_type: str, media_id: int):
        path = f"{media_type}/{media_id}/ratings"
        ratings = {}
        if media_type == "movie":
            try:
                combined = await self.request("GET", path + "combined", timeout=10)
            except MediaError:
                combined = None
            if isinstance(combined, dict):
                ratings = seerr_ratings(combined.get("rt"), combined.get("imdb"))
                if "criticsScore" in ratings or "audienceScore" in ratings:
                    return ratings
        try:
            return {**seerr_ratings(await self.request("GET", path, timeout=10)), **ratings}
        except MediaError as err:
            if err.status != 404 and not ratings:
                raise
            return ratings

    async def request_options(self, media_type: str, media_id: int | None = None, is_4k=False):
        options = {"seasons": []}
        if media_type == "tv" and media_id is not None:
            show = await self._title_data("tv", media_id)
            info = show.get("mediaInfo") or {}
            key = "status4k" if is_4k else "status"
            blocked = {s.get("seasonNumber") for s in info.get("seasons") or [] if s.get(key) in (2, 3, 4, 5)}
            for req in info.get("requests") or []:
                if bool(req.get("is4k")) == is_4k and req.get("status") in (1, 2):
                    blocked.update(s.get("seasonNumber") for s in req.get("seasons") or [])
            regular = {s["seasonNumber"] for s in show.get("seasons") or []
                       if type(s.get("seasonNumber")) is int and s["seasonNumber"] > 0 and s.get("episodeCount") != 0}
            # A series can be processing while only one of its seasons is requested.
            # Keep a fully available series protected even when season metadata is absent.
            if info.get(key) == 5 and not info.get("seasons"):
                blocked.update(regular)
            options["seasons"] = sorted(regular - blocked)
            options["has_requested_seasons"] = bool(regular & blocked)
        return {**await self.request_destinations(media_type, is_4k), **options}

    async def request_destinations(self, media_type: str, is_4k=False):
        service = "Sonarr" if media_type == "tv" else "Radarr"
        path = f"service/{service.lower()}"
        options = {"profiles": [], "folders": [], "server_id": None}
        try:
            servers = await self.request("GET", path)
            if not isinstance(servers, list):
                raise MediaError("Seerr returned an invalid server list.")
            server = next((s for s in servers if s.get("isDefault") and bool(s.get("is4k")) == is_4k), None)
            if server is None:
                mode = "4K" if is_4k else "standard"
                return {**options, "warning": f"Choose a default {mode} {service} server in Seerr to load its profiles and folders."}
            details = await self.request("GET", f"{path}/{server['id']}")
            if not isinstance(details, dict):
                raise MediaError("Seerr returned invalid request destinations.")
            options.update(
                server_id=server["id"],
                profiles=[{"id": p["id"], "name": p["name"]} for p in details.get("profiles") or []],
                folders=[f["path"] for f in details.get("rootFolders") or []],
            )
        except MediaError as err:
            if err.status in (401, 403):
                options["warning"] = f"Seerr denied access to {service} profiles and folders. Check the configured Seerr user's permissions."
            else:
                options["warning"] = f"Seerr could not load {service} profiles and folders. Check its {service} connection."
        return options

    async def create_request(self, media_type, media_id, *, seasons="all", is_4k=False,
                             server_id=None, profile_id=None, root_folder=None):
        payload: dict[str, Any] = {"mediaType": media_type, "mediaId": media_id, "is4k": is_4k}
        if media_type == "tv":
            payload["seasons"] = seasons
        if profile_id is not None or root_folder is not None:
            choices = await self.request_destinations(media_type, is_4k)
            target = choices["server_id"]
            if target is None or server_id not in (None, target):
                raise MediaError("The Seerr destination is unavailable or has changed. Reopen this title and choose again.")
            if profile_id is not None:
                if profile_id not in {profile["id"] for profile in choices["profiles"]}:
                    raise MediaError("That quality profile is no longer available. Reopen this title and choose again.")
                payload["profileId"] = profile_id
            if root_folder is not None:
                if root_folder not in choices["folders"]:
                    raise MediaError("That root folder is no longer available. Reopen this title and choose again.")
                payload["rootFolder"] = root_folder
            user = await self.validate()
            permission_bits = user.get("permissions")
            if type(permission_bits) is int and not permission_bits & SEERR_ADVANCED_REQUEST_PERMISSIONS:
                raise MediaError("The configured Seerr user needs Advanced Requests or Manage Requests to choose a profile or folder.", 403)
            payload["serverId"] = target
        data = await self.request("POST", "request", payload=payload)
        if not isinstance(data, dict):
            raise MediaError("Seerr did not confirm the request. Check Seerr before retrying.")
        owner = data.get("requestedBy")
        user_id = owner.get("id") if isinstance(owner, dict) else None
        return {"id": data.get("id"), "status": data.get("status"),
                "created_at": data.get("createdAt") if isinstance(data.get("createdAt"), str) else None,
                "seerr_owner": user_id if type(user_id) is int else None}


class JellystatClient(JsonClient):
    """Read live and historical playback through the Jellystat 1.x API."""

    api_key_header = "X-API-Token"

    def __init__(self, session, config):
        super().__init__(session, config, "jellystat")

    def _url(self, path):
        return f"{self.base}/{path.lstrip('/')}"

    async def sessions(self):
        data = await self.request("GET", "proxy/getSessions")
        if not isinstance(data, list):
            raise MediaError("Jellystat returned invalid playback sessions.")
        return [{**item, "_profile_id": jellyfin_library.item_id(row.get("UserId"))}
                for row in data if (item := session_row(row))]

    async def history(self, limit=HISTORY_LIMIT, *, profile_id=None):
        params = {"page": 1, "size": limit}
        if profile_id:
            data = await self.request("POST", "api/getUserHistory", params=params, payload={"userid": profile_id})
        else:
            data = await self.request("GET", "api/getHistory", params=params)
        if not isinstance(data, dict) or not isinstance(data.get("results"), list):
            raise MediaError("Jellystat returned an invalid playback history.")
        return history_rows(data["results"], limit, profile_id=profile_id)

    async def poster(self, item_id):
        image_type, body = await self.request(
            "GET", "proxy/Items/Images/Primary/",
            params={"id": item_id, "fillWidth": 144, "quality": 75}, image=True, timeout=10,
        )
        return f"data:{image_type};base64,{b64encode(body).decode('ascii')}"

    async def validate(self):
        await self.history(limit=1)
        await self.sessions()


class JellyfinClient(JsonClient):
    """Browse the library and send native playback commands to Jellyfin apps."""

    def __init__(self, session, config):
        super().__init__(session, {**config, "api_key": None}, "jellyfin")
        key = quote(config["api_key"].strip(), safe="")
        self.headers["Authorization"] = (
            'MediaBrowser Client="Akurr", Device="Home Assistant", DeviceId="akurr-home-assistant", '
            f'Version="{VERSION}", Token="{key}"'
        )

    def _url(self, path):
        return f"{self.base}/{path}"

    async def validate(self):
        result = await self.request("GET", "System/Info", timeout=10)
        if not isinstance(result, dict) or not result.get("Id"):
            raise MediaError("Jellyfin returned an invalid server response.")
        return result

    async def library_options(self, *, media_type="movie", user_id=None):
        folder_type, item_type = ("tvshows", "Series") if media_type == "tv" else ("movies", "Movie")
        scope = {"userId": user_id} if user_id else {}
        folders, genres = await asyncio.gather(
            self.request("GET", "UserViews", params=scope, timeout=10) if user_id
            else self.request("GET", "Library/MediaFolders", timeout=10),
            self.request("GET", "Genres", params={"includeItemTypes": item_type, "enableImages": "false", **scope}, timeout=10),
        )
        libraries = [
            item for row in self._items(folders)
            if (item := jellyfin_library.named_item(row)) and str(row.get("CollectionType") or "").lower() in (folder_type, "mixed", "")
        ]
        categories = [item for row in self._items(genres) if (item := jellyfin_library.named_item(row))]
        return {
            "libraries": sorted(libraries, key=lambda row: row["name"].casefold()),
            "genres": sorted(categories, key=lambda row: row["name"].casefold()),
        }

    @staticmethod
    def _items(data):
        if not isinstance(data, dict) or not isinstance(data.get("Items"), list):
            raise MediaError("Jellyfin returned an invalid library response.")
        return data["Items"]

    async def library_updates(self, user_id, kinds, since=None):
        """Only read the linked user's visible items, including backdated imports."""
        profile = jellyfin_library.item_id(user_id)
        if not profile or profile == "0" * 32 or not kinds or set(kinds) - {"Movie", "Episode"}:
            raise MediaError("Choose a Jellyfin profile and a notification type.")
        params = {
            "userId": profile, "includeItemTypes": ",".join(kinds), "recursive": "true",
            "isPlaceHolder": "false", "excludeLocationTypes": "Virtual", "collapseBoxSetItems": "false",
            "enableUserData": "false", "enableImages": "false", "enableTotalRecordCount": "true",
            "sortBy": "SortName", "limit": 300, "startIndex": 0,
        }
        # A file's creation date can be years before it was added to this server.
        if since:
            params["minDateLastSaved"] = since
        items = {kind: {} for kind in kinds}
        while True:
            data = await self.request("GET", "Items", params=params.copy(), timeout=20)
            rows = self._items(data)
            total = data.get("TotalRecordCount")
            if type(total) is not int or total < 0 or (not rows and params["startIndex"] < total):
                raise MediaError("Jellyfin returned an incomplete library page.")
            for row in rows:
                kind = row.get("Type") if isinstance(row, dict) else None
                if kind not in items or row.get("IsMissing"):
                    continue
                item = (jellyfin_library.episode_summary(row) if kind == "Episode"
                        else jellyfin_library.media_summary(row, "Movie"))
                if item:
                    items[kind][item["id"]] = item
            params["startIndex"] += len(rows)
            if params["startIndex"] >= total:
                return items

    async def library_page(self, *, offset, query, library_id, genre_id, sort, media_type="movie", user_id=None):
        item_type, result_key = ("Series", "shows") if media_type == "tv" else ("Movie", "movies")
        sort_by, sort_order = jellyfin_library.MOVIE_SORT[sort]
        params = {
            "recursive": "true", "includeItemTypes": item_type, "isPlaceHolder": "false",
            "enableUserData": "false", "enableImageTypes": "Primary", "imageTypeLimit": 1, "enableTotalRecordCount": "true",
            "startIndex": offset, "limit": jellyfin_library.MOVIES_PER_PAGE, "sortBy": sort_by, "sortOrder": sort_order,
        }
        for key, value in (("parentId", library_id), ("genreIds", genre_id), ("searchTerm", query), ("userId", user_id)):
            if value:
                params[key] = value
        data = await self.request("GET", "Items", params=params, timeout=15)
        items = [item for row in self._items(data) if (item := jellyfin_library.media_summary(row, item_type))]
        total = data.get("TotalRecordCount")
        if type(total) is not int or total < 0:
            raise MediaError("Jellyfin returned an invalid library count.")
        return {result_key: items, "total": total, "offset": offset, "page_size": jellyfin_library.MOVIES_PER_PAGE}

    async def library_movie(self, item_id, user_id=None):
        return await self.library_item(item_id, "Movie", user_id, extra_fields=("MediaSources", "People", "ProviderIds"))

    async def library_item(self, item_id, item_type, user_id=None, *, extra_fields=()):
        params = {
            "ids": item_id, "includeItemTypes": item_type,
            "fields": ",".join(("Overview", "Genres", "MediaStreams", *extra_fields)),
            "enableUserData": "true" if user_id else "false", "enableImageTypes": "Primary", "imageTypeLimit": 1,
        }
        if user_id:
            params["userId"] = user_id
        data = await self.request("GET", "Items", params=params, timeout=10)
        for row in self._items(data):
            item = jellyfin_library.media_details(row, item_type)
            if item and item["id"] == item_id:
                if user_id:
                    item["resume_ticks"] = jellyfin_library.resume_position(row)
                return item
        raise MediaError("This title is unavailable in your Jellyfin library.")

    async def library_show(self, series_id, user_id=None):
        show, data = await asyncio.gather(
            self.library_item(series_id, "Series", user_id, extra_fields=("People", "ProviderIds")),
            self.request("GET", f"Shows/{series_id}/Seasons", params={
                "isMissing": "false", "enableImages": "false", "enableUserData": "false",
                **({"userId": user_id} if user_id else {}),
            }, timeout=10),
        )
        seasons = []
        for row in self._items(data):
            if (season := jellyfin_library.named_item(row)) and row.get("Type") == "Season":
                seasons.append({**season, "number": jellyfin_library.nonnegative_int(row.get("IndexNumber"))})
        show["seasons"] = seasons
        return show

    async def library_episodes(self, series_id, season_id, user_id=None):
        data = await self.request("GET", f"Shows/{series_id}/Episodes", params={
            "seasonId": season_id, "isMissing": "false", "enableImages": "false",
            "enableUserData": "false", "sortBy": "IndexNumber", "fields": "MediaSources",
            **({"userId": user_id} if user_id else {}),
        }, timeout=10)
        return [episode for row in self._items(data) if (episode := jellyfin_library.episode_with_files(row))
                and episode["series_id"] == series_id]

    async def adjacent_episodes(self, series_id, episode_id, user_id=None):
        params = {
            "adjacentTo": episode_id, "isMissing": "false", "enableImages": "false", "enableUserData": "false",
        }
        if user_id:
            params["userId"] = user_id
        data = await self.request("GET", f"Shows/{series_id}/Episodes", params=params, timeout=5)
        episodes = [episode for row in self._items(data) if (episode := jellyfin_library.episode_summary(row))
                    and episode["series_id"] == series_id]
        for index, episode in enumerate(episodes):
            if episode["id"] == episode_id:
                return {
                    "previous": episodes[index - 1] if index > 0 else None,
                    "next": episodes[index + 1] if index + 1 < len(episodes) else None,
                }
        return {"previous": None, "next": None}

    async def resume_users(self):
        data = await self.request("GET", "Users", params={"isDisabled": "false"}, timeout=10)
        if not isinstance(data, list):
            raise MediaError("Jellyfin returned an invalid profile list.")
        return sorted(
            (user for row in data if (user := jellyfin_library.named_item(row))
             and not (row.get("Policy") or {}).get("IsDisabled")),
            key=lambda row: row["name"].casefold(),
        )

    async def continue_watching(self, user_id):
        data = await self.request("GET", "UserItems/Resume", params={
            "userId": user_id, "mediaTypes": "Video", "includeItemTypes": "Movie,Episode",
            "limit": jellyfin_library.RESUME_LIMIT, "enableUserData": "true",
            "enableImageTypes": "Primary", "imageTypeLimit": 1, "enableTotalRecordCount": "false",
        }, timeout=15)
        return [item for row in self._items(data) if (item := jellyfin_library.resume_item(row))][:jellyfin_library.RESUME_LIMIT]

    async def next_episode(self, series_id, user_id):
        data = await self.request("GET", "Shows/NextUp", params={
            "userId": user_id, "seriesId": series_id, "limit": 1, "enableImages": "false",
            "enableUserData": "false", "enableResumable": "false", "enableTotalRecordCount": "false",
        }, timeout=10)
        return next((episode for row in self._items(data) if (episode := jellyfin_library.episode_summary(row))
                     and jellyfin_library.item_id(row.get("SeriesId")) == series_id), None)

    async def poster(self, item_id):
        return await self.request(
            "GET", f"Items/{item_id}/Images/Primary",
            params={"fillWidth": 300, "fillHeight": 450, "quality": 80, "format": "Jpg"}, image=True, timeout=10,
        )

    async def _video_sessions(self, device_id=None):
        data = await self.request("GET", "Sessions", params={"deviceId": device_id} if device_id else None, timeout=5)
        if not isinstance(data, list):
            raise MediaError("Jellyfin returned invalid playback devices.")
        sessions = []
        for row in data:
            if not isinstance(row, dict) or row.get("SupportsMediaControl") is not True or row.get("IsActive") is False:
                continue
            device, session = row.get("DeviceId"), row.get("Id")
            if not isinstance(device, str) or not device or not isinstance(session, str) or not session:
                continue
            if device_id is not None and device != device_id:
                continue
            if row.get("PlayableMediaTypes") and "Video" not in row["PlayableMediaTypes"]:
                continue
            sessions.append(row)
        return sessions

    async def players(self, device_id=None):
        players = {}
        for row in await self._video_sessions(device_id):
            device, session = row["DeviceId"], row["Id"]
            label = " · ".join(str(value) for value in (row.get("DeviceName"), row.get("Client")) if value)
            profile = jellyfin_library.item_id(row.get("UserId"))
            player = players.setdefault(device, {
                "device_id": device, "session_id": session, "name": label or "Jellyfin device",
                "user_id": profile,
            })
            if player["user_id"] != profile:
                # Never guess which account owns a device with conflicting sessions.
                player["user_id"] = None
        return list(players.values())

    @staticmethod
    def _current_video(row):
        item = row.get("NowPlayingItem")
        playing_id = jellyfin_library.item_id(item.get("Id")) if isinstance(item, dict) else None
        if not playing_id:
            return None
        playback = session_row(row, tv_remote=True)
        playback["item_id"] = playing_id
        playback["jellyfin_user_id"] = jellyfin_library.item_id(row.get("UserId"))
        if item.get("Type") == "Episode":
            playback["series_id"] = jellyfin_library.item_id(item.get("SeriesId"))
        state = row.get("PlayState") or {}
        playback["can_seek"] = (
            isinstance(state, dict) and state.get("CanSeek") is True
            and playback["position"] is not None and playback["duration"] is not None
        )
        return playback

    async def phone_sessions(self, devices):
        """One private snapshot for all configured TVs, never the card's shared snapshot."""
        selected = {}
        for row in await self._video_sessions():
            device = row["DeviceId"]
            if device not in devices:
                continue
            # Do not present an ambiguous device or stale login as someone else's player.
            if device in selected:
                selected[device] = None
                continue
            selected[device] = None
            item = row.get("NowPlayingItem")
            if not isinstance(item, dict) or item.get("Type") not in ("Movie", "Episode"):
                continue
            if playback := self._current_video(row):
                playback["checked_in"] = row.get("LastPlaybackCheckIn")
                playback["kind"] = item["Type"]
                selected[device] = playback
        return selected

    async def now_playing(self, device_id, item_id=None, session_id=None):
        for row in await self._video_sessions(device_id):
            if session_id is not None and row["Id"] != session_id:
                continue
            playback = self._current_video(row)
            if playback and (item_id is None or playback["item_id"] == item_id):
                return playback
        return None

    async def movies(self, tmdb_id, item_id=None, *, user_id=None):
        params = {
            "recursive": "true", "includeItemTypes": "Movie", "fields": "ProviderIds,Path",
            "enableImages": "false", "enableUserData": "false", "isPlaceHolder": "false", "hasTmdbId": "true",
            "enableTotalRecordCount": "false", "sortBy": "SortName", "limit": 500,
        }
        if user_id:
            params["userId"] = user_id
        if item_id is not None:
            params["ids"] = item_id
        matches, start = {}, 0
        while True:
            data = await self.request("GET", "Items", params={**params, "startIndex": start}, timeout=10)
            rows = self._items(data)
            for row in rows:
                if not isinstance(row, dict) or row.get("Type") != "Movie" or row.get("IsPlaceHolder"):
                    continue
                providers = row.get("ProviderIds") or {}
                if not isinstance(providers, dict) or not any(
                    key.casefold() == "tmdb" and str(value) == str(tmdb_id) for key, value in providers.items()
                ):
                    continue
                try:
                    movie_id = UUID(row.get("Id", "")).hex
                except (ValueError, AttributeError, TypeError):
                    continue
                if item_id is not None and item_id != movie_id:
                    continue
                path = row.get("Path")
                filename = path.replace("\\", "/").rsplit("/", 1)[-1] if isinstance(path, str) else ""
                matches[movie_id] = {"id": movie_id, "name": row.get("Name") or "Movie", "filename": filename}
            if item_id is not None or len(rows) < params["limit"]:
                return list(matches.values())
            start += len(rows)

    async def play(self, session_id, item_id, *, start_position_ticks=0):
        params = {"playCommand": "PlayNow", "itemIds": item_id}
        if start_position_ticks:
            params["startPositionTicks"] = start_position_ticks
        await self.request(
            "POST", f"Sessions/{quote(session_id, safe='')}/Playing",
            params=params, timeout=10,
        )

    async def playstate(self, session_id, command, *, seek_ticks=None):
        await self.request(
            "POST", f"Sessions/{quote(session_id, safe='')}/Playing/{command}",
            params={"seekPositionTicks": seek_ticks} if seek_ticks is not None else None,
            timeout=5,
        )

    async def set_stream(self, session_id, kind, index):
        await self.request(
            "POST", f"Sessions/{quote(session_id, safe='')}/Command",
            payload={"Name": TRACK_COMMANDS[kind], "Arguments": {"Index": str(index)}},
            timeout=5,
        )


def make_client(session, service, config):
    if service == "qbittorrent":
        return QbitClient(session, config)
    if service == "seerr":
        return SeerrClient(session, config)
    if service == "jellystat":
        return JellystatClient(session, config)
    if service == "jellyfin":
        return JellyfinClient(session, config)
    return JsonClient(session, config, service)
