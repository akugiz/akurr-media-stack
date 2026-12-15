"""Authenticated card API with explicit permissions for every write operation."""

from __future__ import annotations

from datetime import timedelta
from uuid import uuid4

try:
    import probatio as vol
except ImportError:
    import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.components.http.auth import async_sign_path
from homeassistant.core import callback

from . import feed, jellyfin_library, manager, playback, tv_playback
from .api import MediaError
from .const import (
    DOMAIN, JELLYFIN_POSTER_URL, MAX_SEERR_EXPLORE_TITLES, PHONE_BUTTON_MODES, PHONE_PLAYER_MODES,
    TORRENT_HASH_PATTERN, VIEWER_FIELDS,
)
from .models import media_result
from .notifications import LIBRARY_ALERTS, NOTIFY_PHONES, personal_phones, phone_services
from .phone_volume import android_phone_owners


def permissions(coordinator, user):
    active = bool(user and user.is_active)
    admin = active and user.is_admin
    return {"manage": admin, "request": active and (admin or user.id in coordinator.entry.data.get("allowed_requesters", []))}


def hub(hass, message):
    entries = hass.data.get(DOMAIN, {})
    key = message.get("entry_id")
    if key:
        if key in entries:
            return entries[key]
        raise MediaError("This Akurr connection is unavailable. Reload the card after integration setup.")
    if len(entries) != 1:
        raise MediaError("Select an Akurr integration in the card editor.")
    return next(iter(entries.values()))


def _playback_enabled(coordinator, user):
    viewers = coordinator.entry.data.get("connections", {}).get("jellystat", {}).get("allowed_viewers", [])
    return bool(user and user.is_active and (user.is_admin or user.id in viewers))


def can_view_playback(coordinator, user):
    if not _playback_enabled(coordinator, user):
        return False
    # A missing or revoked link must never reveal the entire household.
    return bool(user.is_admin or "jellyfin" not in coordinator.entry.data.get("connections", {})
                or _member_settings(coordinator, user))


def _member_settings(coordinator, user):
    """Resolve a Jellyfin profile and optional TV from the signed-in account."""
    if not jellyfin_library.can_view_library(coordinator, user) or user.is_admin:
        return None
    tv = coordinator.entry.data.get("tv_assignments", {}).get(user.id)
    if tv and jellyfin_library.item_id(tv.get("jellyfin_profile")):
        return tv
    return None


def _check_member_settings(coordinator, user, tv):
    if not jellyfin_library.can_view_library(coordinator, user) or tv != _member_settings(coordinator, user):
        raise MediaError("TV permissions changed. Open the title again.")


async def _library_options(coordinator, client, media_type, profile_id):
    return await coordinator.cached(
        f"jellyfin/library_options/{media_type}/{profile_id or 'shared'}", 120,
        lambda: client.library_options(media_type=media_type, user_id=profile_id),
    )


def snapshot(coordinator, user):
    data = coordinator.data or {}
    hidden = set()
    if not can_view_playback(coordinator, user):
        hidden.add("jellystat")
    if not jellyfin_library.can_view_library(coordinator, user):
        hidden.add("jellyfin")
    services = {name: service for name, service in data.get("services", {}).items() if name not in hidden}
    tv = _member_settings(coordinator, user)
    if (service := services.get("jellystat")) and service.get("data"):
        profile_id = tv["jellyfin_profile"] if tv else None
        view = dict(service["data"])
        for key in ("sessions", "history"):
            view[key] = playback.visible_rows(view.get(key, []), profile_id)
        services["jellystat"] = {**service, "data": view}
    result = {**data, "services": services, "permissions": permissions(coordinator, user)}
    if tv:
        result["assigned_tv"] = {
            "jellyfin_device_id": tv.get("device_id"), "jellyfin_resume_profile": tv["jellyfin_profile"],
            "tv_power_entity": tv.get("tv_entity"), "tv_volume_entity": tv.get("tv_entity"),
            "open_app_manually": bool(tv.get("device_id") and not (tv.get("app_source") or tv.get("wake_automation"))),
        }
    return result


def _signed_jellyfin_poster(hass, connection, coordinator, poster_id):
    url = JELLYFIN_POSTER_URL.format(entry_id=coordinator.entry.entry_id, movie_id=poster_id)
    return async_sign_path(hass, url, timedelta(hours=1), refresh_token_id=connection.refresh_token_id)


def _library_poster(hass, connection, coordinator, item):
    if item.pop("has_poster", False):
        item["poster"] = _signed_jellyfin_poster(hass, connection, coordinator, item.get("poster_id") or item["id"])


@websocket_api.websocket_command({vol.Required("type"): "akurr/entries"})
@callback
def ws_entries(hass, connection, msg):
    connection.send_result(msg["id"], [{"entry_id": c.entry.entry_id, "title": c.entry.title, "services": list(c.clients)}
                                      for c in hass.data.get(DOMAIN, {}).values()])


def _update_permissions(data, accounts, changes, tv_changes=(), phones=(), admin_id=None, volume_phones=None):
    """Apply only the permissions changed by this editor to the latest entry."""
    connections = dict(data["connections"])
    updated = {**data, "connections": connections}
    seen = set()
    for change in changes:
        service, uid, allowed = change["service"], change["user_id"], change["allowed"]
        if (service not in connections or service not in ("seerr", *VIEWER_FIELDS)
                or uid not in accounts or type(allowed) is not bool or (service, uid) in seen):
            raise MediaError("The accounts or services changed. Reload permissions and try again.")
        seen.add((service, uid))
        if service == "seerr":
            target, key = updated, "allowed_requesters"
        else:
            target = connections[service] = dict(connections[service])
            key = VIEWER_FIELDS[service]
        members = set(target.get(key, []))
        if allowed:
            members.add(uid)
        else:
            members.discard(uid)
        target[key] = sorted(members)
    assignments = dict(data.get("tv_assignments", {}))
    admin_players = dict(data.get("admin_players", {}))
    viewers = connections.get("jellyfin", {}).get(VIEWER_FIELDS["jellyfin"], [])
    for change in tv_changes:
        uid = change["user_id"]
        own = uid == admin_id and bool(admin_id)
        if (not own and uid not in accounts) or ("tv", uid) in seen or "jellyfin" not in connections:
            raise MediaError("Reload permissions and select an active Home Assistant account.")
        seen.add(("tv", uid))
        if len(change) == 1:
            (admin_players if own else assignments).pop(uid, None)
            continue
        if not own and uid not in viewers:
            raise MediaError("Enable Jellyfin library access before linking a profile.")
        profile = jellyfin_library.item_id(change.get("jellyfin_profile"))
        if not profile or profile == "0" * 32:
            raise MediaError("Select a Jellyfin profile.")
        if not change.get("device_id") and set(change) - {"user_id", "jellyfin_profile", "notify_phone", "notify_for"}:
            raise MediaError("Select a Jellyfin device to enable TV controls.")
        if (own or "phone_player" in change) and change.get("phone_player") not in PHONE_PLAYER_MODES:
            raise MediaError("Select a phone player display mode.")
        if "phone_buttons" in change and (not change.get("phone_player") or change["phone_buttons"] not in PHONE_BUTTON_MODES):
            raise MediaError("Choose TV show buttons for an enabled phone player.")
        if "volume_phone" in change:
            phone = change["volume_phone"]
            if not change.get("phone_player") or not change.get("tv_entity"):
                raise MediaError("Enable the phone player and pair a TV for volume first.")
            if phone not in phones or (volume_phones or {}).get(phone) != uid:
                raise MediaError("Choose an Android phone registered to this Home Assistant user.")
        if own:
            allowed = {"user_id", "jellyfin_profile", "device_id", "tv_entity", "phone_player", "phone_buttons", "volume_phone"}
            if set(change) - allowed:
                raise MediaError("Only your own phone player can be saved here.")
            admin_players[uid] = {key: value for key, value in change.items() if key != "user_id"}
            continue
        if change.get("app_source") and (not change.get("tv_entity") or change.get("wake_automation")):
            raise MediaError("Select a TV with an app source or choose a launch automation.")
        assignment = {key: value for key, value in change.items() if key != "user_id"}
        if "notify_phone" in change or "notify_for" in change:
            phone = change.get("notify_phone")
            previous = assignments.get(uid, {})
            if not phone_services([phone]) or change.get("notify_for") not in LIBRARY_ALERTS:
                raise MediaError("Choose a phone and the alerts to send.")
            if phone not in phones and phone != previous.get("notify_phone"):
                raise MediaError("That phone is unavailable. Reload permissions and choose a Companion App phone.")
            # A new subscription always starts quietly, even after an immediate unlink and relink.
            same = all(change[key] == previous.get(key) for key in ("jellyfin_profile", "notify_phone", "notify_for"))
            assignment["notify_key"] = (same and previous.get("notify_key")) or uuid4().hex
        assignments[uid] = assignment
    # Revoking library access also revokes the TV. Re-enabling browsing alone
    # must never silently restore permission to start a TV or read watch history.
    if assignments or "tv_assignments" in data:
        updated["tv_assignments"] = {uid: tv for uid, tv in assignments.items() if uid in viewers}
        assigned = [tv["notify_phone"] for tv in updated["tv_assignments"].values() if tv.get("notify_phone")]
        if len(assigned) != len(set(assigned)):
            raise MediaError("That phone already gets alerts for someone else. Choose another phone.")
    if admin_players or "admin_players" in data:
        updated["admin_players"] = admin_players
    return updated


@websocket_api.websocket_command({
    vol.Required("type"): "akurr/permissions",
    vol.Required("entry_id"): vol.All(str, vol.Length(min=1)),
    vol.Optional("changes"): [{
        vol.Required("service"): vol.In(("seerr", *VIEWER_FIELDS)),
        vol.Required("user_id"): str,
        vol.Required("allowed"): bool,
    }],
    vol.Optional("tv_changes"): [{
        vol.Required("user_id"): str,
        vol.Optional("device_id"): vol.All(str, vol.Length(min=1, max=1024)),
        vol.Optional("jellyfin_profile"): vol.Match(r"^[a-f0-9]{32}$"),
        vol.Optional("notify_phone"): vol.Match(r"^mobile_app_[a-z0-9_]+$"),
        vol.Optional("notify_for"): vol.In(tuple(LIBRARY_ALERTS)),
        vol.Optional("phone_player"): vol.In(PHONE_PLAYER_MODES),
        vol.Optional("phone_buttons"): vol.In(PHONE_BUTTON_MODES),
        vol.Optional("volume_phone"): vol.Match(r"^mobile_app_[a-z0-9_]+$"),
        vol.Optional("tv_entity"): vol.Match(r"^media_player\.[a-z0-9_]+$"),
        vol.Optional("app_source"): vol.All(str, vol.Length(min=1, max=200)),
        vol.Optional("wake_automation"): vol.Match(r"^automation\.[a-z0-9_]+$"),
    }],
})
@websocket_api.async_response
async def ws_permissions(hass, connection, msg):
    """Read or edit the connection's access lists, never the card configuration."""
    admin = connection.user
    if not (admin and admin.is_active and admin.is_admin):
        connection.send_error(msg["id"], "unauthorized", "Only Home Assistant administrators can manage permissions.")
        return
    try:
        accounts = {
            user.id: user for user in await hass.auth.async_get_users()
            if user.is_active and not user.system_generated and not user.is_admin
        }
        # Resolve the current entry after the asynchronous read. No await
        # between reading the latest permissions and committing all changes.
        if not msg.get("entry_id") or not (admin.is_active and admin.is_admin):
            raise MediaError("Select an Akurr connection as an administrator.")
        coordinator = hub(hass, msg)
        entry = coordinator.entry
        phones = phone_services(hass.services.async_services().get("notify", {})) if "jellyfin" in entry.data["connections"] else []
        volume_phones = {phone: uid for phone, uid in android_phone_owners(hass).items()
                         if phone in phones and (uid in accounts or uid == admin.id)} if phones else {}
        shared = phone_services(entry.options.get(NOTIFY_PHONES))
        if msg.get("changes") or msg.get("tv_changes"):
            data = _update_permissions(entry.data, accounts, msg.get("changes", ()), msg.get("tv_changes", ()),
                                       phones, admin.id, volume_phones)
            if data != entry.data:
                # Move a phone out of shared alerts atomically. Unlinking it later must leave it off.
                reserved = personal_phones(data)
                updates = {}
                if reserved.intersection(shared):
                    shared = [phone for phone in shared if phone not in reserved]
                    updates["options"] = {**entry.options, NOTIFY_PHONES: shared}
                hass.config_entries.async_update_entry(entry, data=data, **updates)
                coordinator.async_update_listeners()

        checks = {
            "seerr": lambda c, u: permissions(c, u)["request"],
            "jellyfin": jellyfin_library.can_view_library,
            "jellystat": _playback_enabled,
        }
        assignments = {uid: {k: v for k, v in tv.items() if k != "notify_key"}
                       for uid, tv in entry.data.get("tv_assignments", {}).items() if uid in accounts}
        connection.send_result(msg["id"], {
            "accounts": [{"id": u.id, "name": u.name or u.id} for u in accounts.values()],
            **({"phones": phones, "volume_phones": volume_phones, "shared_phones": shared,
                "own_player": entry.data.get("admin_players", {}).get(admin.id, {})}
               if "jellyfin" in entry.data["connections"] else {}),
            **({"tv_assignments": assignments} if assignments else {}),
            "access": {
                service: [u.id for u in accounts.values() if check(coordinator, u)]
                for service, check in checks.items() if service in entry.data["connections"]
            },
        })
    except MediaError as err:
        connection.send_error(msg["id"], "media_error", str(err))


_SUBSCRIPTIONS = f"{DOMAIN}_subscriptions"


@callback
def rebind_subscriptions(hass, entry_id, coordinator):
    """Keep open dashboards attached to the current instance of this entry."""
    for bind in tuple(hass.data.get(_SUBSCRIPTIONS, {}).get(entry_id, ())):
        bind(coordinator)


@websocket_api.websocket_command({vol.Required("type"): "akurr/subscribe", vol.Optional("entry_id"): str})
@callback
def ws_subscribe(hass, connection, msg):
    try:
        coordinator = hub(hass, msg)
    except MediaError as err:
        connection.send_error(msg["id"], "not_found", str(err))
        return

    entry_id = coordinator.entry.entry_id
    subscriptions = hass.data.setdefault(_SUBSCRIPTIONS, {})
    listeners = subscriptions.setdefault(entry_id, set())
    remove_listener = None

    @callback
    def bind(current):
        nonlocal remove_listener
        if remove_listener is not None:
            remove_listener()
            remove_listener = None
        if current is None:
            # A reload can take several seconds. Retire the old snapshot immediately.
            connection.send_message(websocket_api.event_message(msg["id"], {
                "entry_id": entry_id, "reloading": True, "services": {},
                "permissions": {"manage": False, "request": False},
            }))
            return

        @callback
        def update():
            if hass.data.get(DOMAIN, {}).get(entry_id) is current and bind in listeners:
                connection.send_message(websocket_api.event_message(msg["id"], snapshot(current, connection.user)))

        remove_listener = current.async_add_listener(update)
        update()

    @callback
    def unsubscribe():
        nonlocal remove_listener
        listeners.discard(bind)
        if not listeners and subscriptions.get(entry_id) is listeners:
            subscriptions.pop(entry_id)
        if remove_listener is not None:
            remove_listener()
            remove_listener = None

    listeners.add(bind)
    connection.subscriptions[msg["id"]] = unsubscribe
    connection.send_result(msg["id"])
    bind(coordinator)


@websocket_api.websocket_command({
    vol.Required("type"): "akurr/data",
    vol.Optional("entry_id"): str,
    vol.Required("kind"): vol.In((
        "library", "library_details", "library_options", "edit_options", "movie_files", "episode_files",
        "radarr_replacement_imports", "radarr_queue_imports", "search", "seerr_explore", "seerr_details", "episodes", "releases", "request_options", "ratings",
        "radarr_ratings", "seerr_requests", "sonarr_queue_imports", "release_indexers", "release_feed",
        "playback_posters", "playback_sessions", "playback_history", "playback_stats", "tv_player_options", "tv_playback_status", "tv_episode_neighbors", "jellyfin_options", "jellyfin_movies", "jellyfin_movie",
        "jellyfin_shows", "jellyfin_show", "jellyfin_episodes", "jellyfin_resume_users", "jellyfin_resume", "jellyfin_next_episode",
    )),
    vol.Optional("service"): vol.In(("radarr", "sonarr")),
    vol.Optional("category"): vol.In(tuple(feed.CATEGORIES)),
    vol.Optional("release_tabs"): vol.All([vol.In(tuple(feed.CATEGORIES))], vol.Length(max=3)),
    vol.Optional("release_sources"): vol.All([{
        vol.Required("id"): vol.Match(r"^[a-f0-9]{32}$"),
        vol.Required("groups"): vol.All([vol.Match(r"^\d{1,9}$")], vol.Length(max=256)),
    }], vol.Length(max=32)),
    vol.Optional("refresh_indexers"): bool,
    vol.Optional("query"): vol.All(str, vol.Length(min=2, max=200)),
    vol.Optional("page", default=1): vol.All(vol.Coerce(int), vol.Range(min=1, max=500)),
    vol.Optional("explore_limit"): vol.All(int, vol.Range(min=1, max=MAX_SEERR_EXPLORE_TITLES)),
    vol.Optional("personal", default=False): bool,
    vol.Optional("request_status"): vol.In(("all", "pending", "approved", "completed", "failed")),
    vol.Optional("request_sort"): vol.In(("newest", "oldest", "modified")),
    vol.Optional("media_type"): vol.In(("movie", "tv")),
    vol.Optional("media_id"): vol.All(vol.Coerce(int), vol.Range(min=1)),
    vol.Optional("series_id"): vol.All(vol.Coerce(int), vol.Range(min=1)),
    vol.Optional("season_number"): vol.All(int, vol.Range(min=0)),
    vol.Optional("replace_queue_id"): vol.All(int, vol.Range(min=1)),
    vol.Optional("queue_id"): vol.All(int, vol.Range(min=1)),
    vol.Optional("is_4k", default=False): bool,
    vol.Optional("poster_ids"): vol.All([vol.Match(r"^[0-9a-f]{32}$")], vol.Length(min=1, max=20)),
    vol.Optional("cached_poster_id"): vol.Match(r"^[a-f0-9]{32}$"),
    vol.Optional("jellyfin_item"): vol.Match(r"^[a-f0-9]{32}$"),
    vol.Optional("device_id"): vol.All(str, vol.Length(min=1, max=1024)),
    vol.Optional("playback_session"): vol.All(str, vol.Length(min=1, max=1024)),
    vol.Optional("jellyfin_season"): vol.Match(r"^[a-f0-9]{32}$"),
    vol.Optional("jellyfin_profile"): vol.Match(r"^[a-f0-9]{32}$"),
    vol.Optional("library_id"): vol.Match(r"^[a-f0-9]{32}$"),
    vol.Optional("genre_id"): vol.Match(r"^[a-f0-9]{32}$"),
    vol.Optional("movie_query", default=""): vol.All(str, vol.Length(max=200)),
    vol.Optional("movie_sort", default="title"): vol.In(tuple(jellyfin_library.MOVIE_SORT)),
    vol.Optional("offset", default=0): vol.All(int, vol.Range(min=0, max=2_147_483_599)),
})
@websocket_api.async_response
async def ws_data(hass, connection, msg):
    try:
        coordinator = hub(hass, msg)
        kind = msg["kind"]
        tv = _member_settings(coordinator, connection.user) if kind.startswith(("tv_", "jellyfin_", "playback_")) else None
        profile_id = tv["jellyfin_profile"] if tv else None
        if kind == "release_indexers":
            if not permissions(coordinator, connection.user)["manage"]:
                connection.send_error(msg["id"], "unauthorized", "Only administrators can list Prowlarr indexers.")
                return
            catalog = await coordinator.release_indexers(refresh=msg.get("refresh_indexers", False))
            result = [source["info"] for source in catalog.values()]
        elif kind == "release_feed":
            if not connection.user or not connection.user.is_active:
                connection.send_error(msg["id"], "unauthorized", "Sign in to browse releases.")
                return
            result = await coordinator.release_feed(
                msg.get("category", "movies"), msg.get("release_tabs", tuple(feed.CATEGORIES)), msg.get("release_sources"),
            )
        elif kind == "library":
            result = await coordinator.library(msg["service"])
        elif kind in ("library_details", "library_options"):
            result = await coordinator.library_details(msg["service"], include_profiles=kind == "library_details")
            if kind == "library_options":
                result = {
                    "root_folders": result["root_folders"],
                    "active_root_folders": result["active_root_folders"],
                    "genres": sorted({genre for row in result["rows"] for genre in row["genres"]}, key=str.casefold),
                }
        elif kind == "edit_options":
            if not permissions(coordinator, connection.user)["manage"]:
                connection.send_error(msg["id"], "unauthorized", "Only Home Assistant administrators can edit library titles.")
                return
            result = await manager.edit_options(coordinator.client(msg["service"]), msg["media_id"])
        elif kind == "movie_files":
            result = await manager.movie_files(coordinator.client("radarr"), msg["media_id"])
        elif kind == "episode_files":
            result = await manager.episode_files(coordinator.client("sonarr"), msg["series_id"])
        elif kind in ("radarr_replacement_imports", "radarr_queue_imports", "sonarr_queue_imports"):
            if not permissions(coordinator, connection.user)["manage"]:
                connection.send_error(msg["id"], "unauthorized", "Only Home Assistant administrators can import files.")
                return
            client = coordinator.client("sonarr" if kind == "sonarr_queue_imports" else "radarr")
            if kind == "sonarr_queue_imports":
                result = await coordinator.selections.sonarr_queue_imports(client, msg["media_id"], msg["queue_id"], connection.user.id)
            elif kind == "radarr_queue_imports":
                result = await coordinator.selections.queue_imports(client, msg["media_id"], msg["queue_id"], connection.user.id)
            else:
                result = await coordinator.selections.replacement_imports(client, msg["media_id"], connection.user.id)
        elif kind == "tv_player_options":
            if not permissions(coordinator, connection.user)["manage"]:
                connection.send_error(msg["id"], "unauthorized", "Only Home Assistant administrators can set up Play on TV.")
                return
            result = await tv_playback.player_options(hass, coordinator.client("jellyfin"))
        elif kind in ("tv_playback_status", "tv_episode_neighbors"):
            if not permissions(coordinator, connection.user)["manage"] and (
                    not tv or not tv.get("device_id") or msg.get("device_id") != tv["device_id"]):
                connection.send_error(msg["id"], "unauthorized", "This TV is unavailable to your account.")
                return
            client = coordinator.client("jellyfin")
            if kind == "tv_episode_neighbors":
                result = await tv_playback.episode_neighbors(client, msg["device_id"], msg["jellyfin_item"],
                                                            msg["playback_session"], required_profile=profile_id)
            else:
                result = await client.now_playing(msg["device_id"], msg.get("jellyfin_item"))
                if result and tv and result.get("jellyfin_user_id") != profile_id:
                    result = None
                if result:
                    result.pop("jellyfin_user_id", None)
                    if (poster_id := result.get("poster_id")) and poster_id != msg.get("cached_poster_id"):
                        result["poster"] = _signed_jellyfin_poster(hass, connection, coordinator, poster_id)
        elif kind in ("jellyfin_resume_users", "jellyfin_resume", "jellyfin_next_episode"):
            if not permissions(coordinator, connection.user)["manage"] and (
                    not tv or kind == "jellyfin_resume_users" or msg.get("jellyfin_profile") != profile_id):
                connection.send_error(msg["id"], "unauthorized", "This Jellyfin profile is unavailable to your account.")
                return
            client = coordinator.client("jellyfin")
            if kind == "jellyfin_resume_users":
                result = await coordinator.cached("jellyfin/resume_users", 60, client.resume_users)
            elif kind == "jellyfin_next_episode":
                result = await client.next_episode(msg["jellyfin_item"], msg["jellyfin_profile"])
            else:
                profile = msg["jellyfin_profile"]
                rows = await coordinator.cached(f"jellyfin/resume/{profile}", 30, lambda: client.continue_watching(profile))
                result = [dict(row) for row in rows]
                for item in result:
                    _library_poster(hass, connection, coordinator, item)
        elif kind in ("jellyfin_options", "jellyfin_movies", "jellyfin_movie", "jellyfin_shows", "jellyfin_show", "jellyfin_episodes"):
            if not jellyfin_library.can_view_library(coordinator, connection.user):
                connection.send_error(msg["id"], "unauthorized", "The Jellyfin library is available to allowed viewers.")
                return
            client = coordinator.client("jellyfin")
            if kind == "jellyfin_options":
                media_type = msg.get("media_type", "movie")
                result = await _library_options(coordinator, client, media_type, profile_id)
            elif kind in ("jellyfin_movies", "jellyfin_shows"):
                media_type, result_key = ("tv", "shows") if kind == "jellyfin_shows" else ("movie", "movies")
                if profile_id and msg.get("library_id"):
                    options = await _library_options(coordinator, client, media_type, profile_id)
                    if not any(row["id"] == msg["library_id"] for row in options["libraries"]):
                        raise MediaError("This library is unavailable to your Jellyfin profile.")
                result = await client.library_page(
                    offset=msg["offset"], query=msg["movie_query"].strip(), library_id=msg.get("library_id"),
                    genre_id=msg.get("genre_id"), sort=msg["movie_sort"], media_type=media_type, user_id=profile_id,
                )
                for item in result[result_key]:
                    _library_poster(hass, connection, coordinator, item)
            elif kind in ("jellyfin_movie", "jellyfin_show"):
                load_title = client.library_show if kind == "jellyfin_show" else client.library_movie
                result = await load_title(msg["jellyfin_item"], profile_id)
                _library_poster(hass, connection, coordinator, result)
                for person in result.get("cast", []):
                    if portrait_id := person.pop("portrait_id", None):
                        person["portrait"] = _signed_jellyfin_poster(hass, connection, coordinator, portrait_id)
            else:
                result = await client.library_episodes(msg["jellyfin_item"], msg["jellyfin_season"], profile_id)
        elif kind in ("playback_sessions", "playback_posters", "playback_history", "playback_stats"):
            # Only admins can read the extended household history. Ignore client-supplied profile IDs.
            household_stats = kind == "playback_stats" and not profile_id
            if (not can_view_playback(coordinator, connection.user) or (kind == "playback_history" and not profile_id)
                    or (household_stats and not connection.user.is_admin)):
                connection.send_error(msg["id"], "unauthorized", "Playback is unavailable to this account.")
                return
            if kind == "playback_sessions":
                result = playback.visible_rows(await coordinator.playback_sessions(), profile_id)
            elif kind == "playback_history":
                result = playback.visible_rows(await coordinator.profile_history(profile_id), profile_id)
            elif kind == "playback_stats":
                result = await coordinator.playback_statistics(profile_id)
            else:
                result = await coordinator.playback_posters(msg["poster_ids"], profile_id)
            current_tv = _member_settings(coordinator, connection.user)
            if (not can_view_playback(coordinator, connection.user) or tv != current_tv
                    or profile_id != (current_tv or {}).get("jellyfin_profile")
                    or (household_stats and not connection.user.is_admin)):
                raise MediaError("Playback permissions changed. Reload the card.")
        elif kind == "episodes":
            result = await manager.episodes(coordinator.client("sonarr"), msg["series_id"])
        elif kind == "search":
            data = await coordinator.client("seerr").search(msg["query"], msg["page"])
            result = {"page": data.get("page", 1), "total_pages": data.get("totalPages", 1),
                      "results": [item for raw in data.get("results", []) if (item := media_result(raw))]}
        elif kind == "seerr_explore":
            result = await coordinator.seerr_explore(msg["media_type"], msg["explore_limit"])
        elif kind == "seerr_requests":
            if not permissions(coordinator, connection.user)["request"]:
                connection.send_error(msg["id"], "unauthorized", "Only allowed requesters can view Seerr requests.")
                return
            admin, user_id = connection.user.is_admin, connection.user.id
            if msg.get("personal") or not admin:
                member = _member_settings(coordinator, connection.user)
                profile = msg.get("jellyfin_profile") if admin else (member or {}).get("jellyfin_profile")
                can_check = "jellyfin" in coordinator.clients and bool(admin or member)
                tracker = getattr(coordinator, "request_tracker", None)
                if not tracker:
                    raise MediaError("Connect Seerr in Akurr to track requests.")
                result = await tracker.page(
                    coordinator, user_id, msg.get("page", 1), msg.get("media_type", "all"),
                    msg.get("request_sort", "newest"), can_check=can_check, profile=profile,
                )
                if not admin and profile != (_member_settings(coordinator, connection.user) or {}).get("jellyfin_profile"):
                    raise MediaError("Your Jellyfin access changed. Refresh your requests.")
            else:
                result = await coordinator.client("seerr").request_history(
                    msg.get("page", 1), msg.get("media_type", "all"),
                    msg.get("request_status", "all"), msg.get("request_sort", "newest"),
                )
            if (user_id != connection.user.id or admin != connection.user.is_admin
                    or not permissions(coordinator, connection.user)["request"]
                    or hub(hass, msg) is not coordinator):
                raise MediaError("Your Seerr access changed. Reload the card.")
        elif kind == "seerr_details":
            country = getattr(getattr(hass, "config", None), "country", None)
            result = await coordinator.client("seerr").title_details(msg["media_type"], msg["media_id"], country)
        elif kind == "radarr_ratings":
            result = await manager.movie_ratings(coordinator.client("radarr"), msg["media_id"])
        elif kind == "releases":
            result = await coordinator.selections.search(
                coordinator.client(msg["service"]), msg.get("media_id"),
                connection.user.id if permissions(coordinator, connection.user)["manage"] else None,
                msg.get("series_id"), season_number=msg.get("season_number"), replace_queue_id=msg.get("replace_queue_id"),
            )
        elif kind == "request_options":
            if not permissions(coordinator, connection.user)["request"]:
                raise MediaError("Ask a Home Assistant admin to enable Seerr requests under Edit card → Permissions.")
            result = await coordinator.client("seerr").request_options(msg["media_type"], msg.get("media_id"), msg["is_4k"])
        else:
            result = await coordinator.client("seerr").title_ratings(msg["media_type"], msg["media_id"])
        if tv or kind.startswith("jellyfin_"):
            _check_member_settings(coordinator, connection.user, tv)
        connection.send_result(msg["id"], result)
    except (MediaError, KeyError, TypeError, ValueError) as err:
        connection.send_error(msg["id"], "media_error", str(err) if isinstance(err, MediaError) else "The service returned unexpected data or a required field is missing.")


@websocket_api.websocket_command({
    vol.Required("type"): "akurr/action",
    vol.Optional("entry_id"): str,
    vol.Required("action"): vol.In((
        "torrent", "delete_torrent", "request", "grab", "feed_grab", "delete_movie_file",
        "import_replacement", "update_title", "play_on_tv", "tv_playback_control", "refresh",
    )),
    vol.Optional("service"): vol.In(("radarr", "sonarr")),
    vol.Optional("torrent_action"): vol.In(("pause", "resume")),
    vol.Optional("torrent_hash"): vol.Match(TORRENT_HASH_PATTERN),
    vol.Optional("torrent_hashes"): vol.All([vol.Match(TORRENT_HASH_PATTERN)], vol.Length(min=1)),
    vol.Optional("delete_files"): bool,
    vol.Optional("media_type"): vol.In(("movie", "tv")),
    vol.Optional("media_id"): vol.All(vol.Coerce(int), vol.Range(min=1)),
    vol.Optional("file_id"): vol.All(int, vol.Range(min=1)),
    vol.Optional("file_revision"): vol.Match(r"^[a-f0-9]{64}$"),
    vol.Optional("edit_revision"): vol.Match(r"^[a-f0-9]{64}$"),
    vol.Optional("root_id"): vol.All(int, vol.Range(min=0)),
    vol.Optional("move_files"): bool,
    vol.Optional("is_4k", default=False): bool,
    vol.Optional("seasons", default="all"): vol.Any("all", vol.All([vol.All(vol.Coerce(int), vol.Range(min=0))], vol.Length(min=1))),
    vol.Optional("server_id"): vol.All(vol.Coerce(int), vol.Range(min=0)),
    vol.Optional("profile_id"): vol.All(vol.Coerce(int), vol.Range(min=0)),
    vol.Optional("root_folder"): vol.All(str, vol.Length(min=1, max=1024)),
    vol.Optional("token"): vol.All(str, vol.Length(min=20, max=100)),
    vol.Optional("replace_queue_id"): vol.All(int, vol.Range(min=1)),
    vol.Optional("replace_file_id"): vol.All(int, vol.Range(min=1)),
    vol.Optional("replace_library"): bool,
    vol.Optional("confirm_warning"): bool,
    vol.Optional("category"): vol.In(tuple(feed.CATEGORIES)),
    vol.Optional("release_id"): vol.Match(r"^[a-f0-9]{64}$"),
    vol.Optional("indexer_id"): vol.Match(r"^[a-f0-9]{32}$"),
    vol.Optional("tmdb_id"): vol.All(int, vol.Range(min=1)),
    vol.Optional("device_id"): vol.All(str, vol.Length(min=1, max=1024)),
    vol.Optional("playback_session"): vol.All(str, vol.Length(min=1, max=1024)),
    vol.Optional("playback_control"): vol.In((*tv_playback.PLAYSTATE_COMMANDS, *tv_playback.SKIP_SECONDS,
                                              *tv_playback.EPISODE_CONTROLS, "seek", "set_audio", "set_subtitle", "turn_off")),
    vol.Optional("confirmed_tv"): vol.Match(r"^media_player\.[a-z0-9_]+$"),
    vol.Optional("audio_index"): vol.All(int, vol.Range(min=0, max=2**31 - 1)),
    vol.Optional("audio_revision"): vol.Match(r"^[a-f0-9]{64}$"),
    vol.Optional("subtitle_index"): vol.All(int, vol.Range(min=-1, max=2**31 - 1)),
    vol.Optional("subtitle_revision"): vol.Match(r"^[a-f0-9]{64}$"),
    vol.Optional("position_seconds"): vol.All(int, vol.Range(min=0)),
    vol.Optional("skip_seconds"): vol.All(int, vol.Range(min=1, max=tv_playback.MAX_SKIP_SECONDS)),
    vol.Optional("jellyfin_item"): vol.Match(r"^[a-f0-9]{32}$"),
    vol.Optional("jellyfin_profile"): vol.Match(r"^[a-f0-9]{32}$"),
    vol.Optional("tv_entity"): vol.Match(r"^media_player\.[a-z0-9_]+$"),
    vol.Optional("app_source"): vol.All(str, vol.Length(min=1, max=200)),
    vol.Optional("wake_tv", default=True): bool,
    vol.Optional("wake_automation"): vol.Match(r"^automation\.[a-z0-9_]+$"),
})
@websocket_api.async_response
async def ws_action(hass, connection, msg):
    try:
        coordinator = hub(hass, msg)
        access = permissions(coordinator, connection.user)
        action, result = msg["action"], {"ok": True}
        tv = None
        if action in ("play_on_tv", "tv_playback_control") and not access["manage"]:
            tv = _member_settings(coordinator, connection.user)
            if (not tv or not tv.get("device_id") or msg.get("device_id") != tv["device_id"]
                    or msg.get("jellyfin_profile", tv["jellyfin_profile"]) != tv["jellyfin_profile"]
                    or any(key in msg for key in ("tv_entity", "app_source", "wake_automation"))):
                connection.send_error(msg["id"], "unauthorized", "Use your assigned TV and Jellyfin profile.")
                return
        elif not access["request" if action == "request" else "manage"]:
            connection.send_error(msg["id"], "unauthorized", "You do not have permission for this action.")
            return
        guard = {}
        if tv:
            guard = {"required_profile": tv["jellyfin_profile"], "check_access": lambda: _check_member_settings(coordinator, connection.user, tv)}
        if action == "play_on_tv":
            target = tv or msg
            result = await tv_playback.play_media(
                hass, coordinator.client("jellyfin"), connection.context(msg),
                tmdb_id=msg.get("tmdb_id"), device_id=target["device_id"], item_id=msg.get("jellyfin_item"),
                tv_entity=target.get("tv_entity"), app_source=target.get("app_source"),
                wake_tv=target.get("wake_tv", True), wake_automation=target.get("wake_automation"),
                media_type=msg.get("media_type", "movie"), resume_profile=msg.get("jellyfin_profile"), **guard,
            )
            connection.send_result(msg["id"], result)
            return
        if action == "tv_playback_control" and msg["playback_control"] == "turn_off":
            # Members can acknowledge the displayed TV but cannot override their assignment.
            entity_id = tv.get("tv_entity") if tv else msg.get("confirmed_tv")
            if not entity_id or msg.get("confirmed_tv") != entity_id:
                raise MediaError("Confirm the paired TV before turning it off.")
            await tv_playback.turn_off_tv(
                hass, coordinator.client("jellyfin"), connection.context(msg), entity_id=entity_id,
                device_id=msg["device_id"], item_id=msg["jellyfin_item"], session_id=msg["playback_session"], **guard,
            )
            connection.send_result(msg["id"], result)
            return
        if action == "tv_playback_control":
            episode_id = await tv_playback.control_playback(
                coordinator.client("jellyfin"), msg["device_id"], msg["jellyfin_item"],
                msg["playback_session"], msg["playback_control"],
                position_seconds=msg.get("position_seconds"), skip_seconds=msg.get("skip_seconds"),
                audio_index=msg.get("audio_index"), audio_revision=msg.get("audio_revision"),
                subtitle_index=msg.get("subtitle_index"), subtitle_revision=msg.get("subtitle_revision"), **guard,
            )
            if episode_id:
                result["item_id"] = episode_id
            connection.send_result(msg["id"], result)
            return
        if action in ("torrent", "delete_torrent"):
            hashes = msg["torrent_hashes"] if "torrent_hashes" in msg else [msg["torrent_hash"]]
            client = coordinator.client("qbittorrent")
            if action == "torrent":
                await client.control(msg["torrent_action"], hashes)
            else:
                await client.delete_torrents(hashes, delete_files=msg.get("delete_files", False))
        elif action == "request":
            user_id = connection.user.id
            confirmed = await coordinator.client("seerr").create_request(
                msg["media_type"], msg["media_id"], seasons=msg["seasons"], is_4k=msg["is_4k"],
                server_id=msg.get("server_id"), profile_id=msg.get("profile_id"), root_folder=msg.get("root_folder"),
            )
            tracker = getattr(coordinator, "request_tracker", None)
            tracked = bool(tracker) and await tracker.remember(user_id, msg, confirmed)
            result = {"id": confirmed.get("id"), "status": confirmed.get("status"), "tracked": tracked}
            coordinator.invalidate("seerr")
        elif action == "grab":
            warning = await coordinator.selections.grab(
                coordinator.client(msg["service"]), msg["token"], connection.user.id,
                replace_queue_id=msg.get("replace_queue_id"), replace_file_id=msg.get("replace_file_id"),
                replace_library=msg.get("replace_library", False),
                confirm_warning=msg.get("confirm_warning", False),
            )
            if warning:
                result["warning"] = warning
            coordinator.invalidate(msg["service"])
        elif action == "update_title":
            result = await coordinator.update_title(
                msg["service"], msg["media_id"], revision=msg["edit_revision"], profile_id=msg["profile_id"],
                root_id=msg["root_id"], move_files=msg["move_files"],
            )
        elif action == "delete_movie_file":
            await manager.delete_movie_file(coordinator.client("radarr"), msg["media_id"], msg["file_id"], msg["file_revision"])
            coordinator.invalidate("radarr")
        elif action == "import_replacement":
            service = msg.get("service", "radarr")
            await coordinator.selections.import_replacement(coordinator.client(service), msg["token"], connection.user.id)
            coordinator.invalidate(service)
        elif action == "feed_grab":
            category, service = msg["category"], msg["service"]
            if category != "animation" and service != ("radarr" if category == "movies" else "sonarr"):
                raise MediaError("Use Radarr for movies and Sonarr for TV releases.")
            catalog = await coordinator.release_indexers()
            source = (catalog.get(msg["indexer_id"]) if "indexer_id" in msg else
                      next((s for s in catalog.values() if s["info"]["default"]), None))
            if not source or not any(g["tab"] == category for g in source["info"]["groups"]):
                raise MediaError("This indexer or category is no longer available. Refresh Releases.")
            await feed.grab(coordinator.client("prowlarr"), source["number"], category, msg["release_id"],
                            coordinator.client(service), categories=feed.query_categories(source, category))
            coordinator.invalidate(service)
        else:
            for name in coordinator.clients:
                coordinator.invalidate(name)
        connection.send_result(msg["id"], result)
        # A failed refresh must never turn a confirmed write into an apparent failure.
        hass.async_create_task(coordinator.async_request_refresh())
    except (MediaError, KeyError, TypeError, ValueError) as err:
        connection.send_error(msg["id"], "media_error", str(err) if isinstance(err, MediaError) else "A required field is missing or the service returned unexpected data.")


def register_commands(hass):
    for command in (ws_entries, ws_permissions, ws_subscribe, ws_data, ws_action):
        websocket_api.async_register_command(hass, command)
