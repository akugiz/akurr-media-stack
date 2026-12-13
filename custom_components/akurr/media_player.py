"""Optional Android media controls for an assigned Jellyfin TV and profile."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
from hashlib import sha256
import logging
from math import isfinite

from homeassistant.components.media_player import (
    MediaPlayerDeviceClass, MediaPlayerEntity, MediaPlayerEntityFeature as Feature, MediaPlayerState, MediaType,
)
from homeassistant.core import callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry
from homeassistant.helpers.update_coordinator import CoordinatorEntity, DataUpdateCoordinator, UpdateFailed

from . import jellyfin_library, tv_playback
from .api import MediaError
from .const import DOMAIN, NAME, PHONE_PLAYER_MODES
from .phone_volume import VolumeButtons

_LOGGER = logging.getLogger(__name__)
PARALLEL_UPDATES = 1
_TRANSPORT = Feature.PLAY | Feature.PAUSE | Feature.STOP
_SOUND = Feature.VOLUME_SET | Feature.VOLUME_STEP | Feature.VOLUME_MUTE
_SKIP_SECONDS = 10


def _episode_buttons(target, row):
    """Only change titles when the owner has explicitly chosen episode navigation."""
    return target.get("phone_buttons") == "episodes" and row["kind"] == "Episode"


def _volume_level(tv):
    level = tv.attributes.get("volume_level")
    return level if type(level) in (float, int) and 0 <= level <= 1 else None


def _sound_features(tv):
    features = _SOUND & tv.attributes.get("supported_features", 0)
    # Android can send volume_up/down even when a TV only has an absolute slider.
    if features & Feature.VOLUME_SET and _volume_level(tv) is not None:
        features |= Feature.VOLUME_STEP
    return features


def _target(hub, user):
    """Derive the target from trusted settings, never from a service call."""
    if ("jellyfin" not in hub.clients or not jellyfin_library.can_view_library(hub, user)
            or user.system_generated):
        return None
    key = "admin_players" if user.is_admin else "tv_assignments"
    tv = hub.entry.data.get(key, {}).get(user.id, {})
    profile = jellyfin_library.item_id(tv.get("jellyfin_profile"))
    if (tv.get("phone_player") not in PHONE_PLAYER_MODES or not tv.get("device_id")
            or not profile or profile == "0" * 32):
        return None
    fields = ("device_id", "jellyfin_profile", "tv_entity", "phone_player", "phone_buttons", "volume_phone")
    return {key: tv.get(key) for key in fields}


async def async_setup_entry(hass, entry, async_add_entities):
    hub = hass.data[DOMAIN][entry.entry_id]
    prefix = f"{entry.entry_id}_phone_tv_"
    players = {}
    lock = asyncio.Lock()

    async def read():
        # One request per connection. Never put these rows in Akurr's common card data.
        # Account removal and deactivation do not update the Akurr config entry.
        targets = {user.id: target for user in await hass.auth.async_get_users()
                   if user.id in players and (target := _target(hub, user))}
        if not targets:
            return {}
        try:
            sessions = await hub.client("jellyfin").phone_sessions({tv["device_id"] for tv in targets.values()})
        except (MediaError, KeyError, TypeError, ValueError) as err:
            raise UpdateFailed("Cannot read Jellyfin TV sessions") from err
        return {uid: (tv, row) for uid, tv in targets.items()
                if (row := sessions.get(tv["device_id"])) and row["jellyfin_user_id"] == tv["jellyfin_profile"]}

    coordinator = DataUpdateCoordinator(
        hass, _LOGGER, config_entry=entry, name=f"{entry.title} TV players",
        update_interval=timedelta(seconds=5), update_method=read,
    )

    async def sync(_hass, _entry):
        async with lock:
            users = {u.id: u for u in await hass.auth.async_get_users() if _target(hub, u)}
            registry = entity_registry.async_get(hass)
            wanted = {prefix + uid for uid in users}
            for record in entity_registry.async_entries_for_config_entry(registry, entry.entry_id):
                if (record.platform == DOMAIN and record.domain == "media_player"
                        and record.unique_id.startswith(prefix) and record.unique_id not in wanted):
                    registry.async_remove(record.entity_id)
            for uid in set(players) - users.keys():
                players.pop(uid)
            added = []
            for uid, owner in users.items():
                if uid in players:
                    players[uid].owner = owner
                else:
                    players[uid] = PhonePlayer(coordinator, hub, owner, prefix + uid)
                    added.append(players[uid])
            # Drop the old session immediately when a person switches TV or profile.
            coordinator.async_update_listeners()
            if players:
                await coordinator.async_refresh()
            if added:
                async_add_entities(added)

    entry.async_on_unload(entry.add_update_listener(sync))
    await sync(hass, entry)


def _position_time(value):
    now = datetime.now(UTC)
    if isinstance(value, str):
        try:
            stamp = datetime.fromisoformat(value)
            if stamp.tzinfo and now - timedelta(minutes=2) < stamp <= now:
                return stamp
        except ValueError:
            pass
    return now


class PhonePlayer(CoordinatorEntity, MediaPlayerEntity):
    """An opt-in player for a single Home Assistant account."""

    _attr_device_class = MediaPlayerDeviceClass.TV
    _attr_has_entity_name = False
    _unrecorded_attributes = frozenset({"media_title", "media_artist", "media_duration", "media_content_type"})

    def __init__(self, coordinator, hub, owner, unique_id):
        super().__init__(coordinator)
        self.hub = hub
        self.owner = owner
        self._attr_unique_id = unique_id
        self._attr_name = f"{hub.entry.title or NAME} – {owner.name or 'Household'} TV"
        self._attr_device_info = {"identifiers": {(DOMAIN, hub.entry.entry_id)}, "name": hub.entry.title}
        self._buttons = None
        self._set_session(None)

    async def async_added_to_hass(self):
        await super().async_added_to_hass()
        self._buttons = VolumeButtons(self.hass, self._attr_unique_id, self.owner.id, self._volume_step)
        self._set_session(self._current())

    async def async_will_remove_from_hass(self):
        buttons, self._buttons = self._buttons, None
        if buttons:
            await buttons.async_close()
        await super().async_will_remove_from_hass()

    def _current(self):
        pair = (self.coordinator.data or {}).get(self.owner.id)
        if self.coordinator.last_update_success and pair and pair[0] == _target(self.hub, self.owner):
            return pair
        return None

    @callback
    def _handle_coordinator_update(self):
        self._set_session(self._current())
        super()._handle_coordinator_update()

    def _sound(self, target):
        if not target.get("tv_entity"):
            return None
        tv = tv_playback._paired_tv(self.hass, target["tv_entity"])
        return tv if tv and tv.state not in tv_playback.TV_STANDBY_STATES else None

    def _set_session(self, pair):
        self._session = pair
        self._attr_state = MediaPlayerState.OFF
        self._attr_supported_features = _TRANSPORT
        self._attr_media_content_type = self._attr_media_title = self._attr_media_artist = None
        self._attr_media_position = self._attr_media_position_updated_at = self._attr_media_duration = None
        self._attr_media_image_hash = self._attr_volume_level = self._attr_is_volume_muted = None
        if pair and (tv := self._sound(pair[0])):
            self._attr_supported_features |= _sound_features(tv)
            self._attr_volume_level = _volume_level(tv)
            self._attr_is_volume_muted = tv.attributes.get("is_volume_muted")
        if self._buttons:
            self._buttons.update(pair if self._attr_supported_features & Feature.VOLUME_STEP else None)
        if not pair:
            return
        target, row = pair
        self._attr_state = MediaPlayerState.PAUSED if row["paused"] else MediaPlayerState.PLAYING
        self._attr_media_title = "TV playback"
        self._attr_media_content_type = MediaType.VIDEO
        # Companion uses the artist as the second line of the Android player.
        self._attr_media_artist = row.get("method") or "Jellyfin"
        if target["phone_player"] == "details":
            self._attr_media_title = row["title"]
            if row["episode"]:
                self._attr_media_artist += f" · {row['episode']}"
            self._attr_media_content_type = MediaType.TVSHOW if row["kind"] == "Episode" else MediaType.MOVIE
            if row["poster_id"]:
                self._attr_media_image_hash = sha256(row["poster_id"].encode()).hexdigest()[:16]
        if row["duration"]:
            self._attr_media_duration = round(row["duration"])
        if row["position"] is not None:
            self._attr_media_position = int(row["position"])
            self._attr_media_position_updated_at = _position_time(row.get("checked_in"))
        if row["can_seek"]:
            self._attr_supported_features |= Feature.SEEK
        can_step = row.get("series_id") if _episode_buttons(target, row) else row["can_seek"]
        if can_step:
            self._attr_supported_features |= Feature.NEXT_TRACK | Feature.PREVIOUS_TRACK

    async def async_get_media_image(self):
        """Use HA's media proxy. Never attach a Jellyfin token or URL to an entity."""
        pair = self._session
        if not self._attr_media_image_hash or not pair or pair != self._current():
            return None, None
        target, row = pair
        client = self.hub.client("jellyfin")
        try:
            await tv_playback._active_playback(client, target["device_id"], row["item_id"], row["id"],
                                               target["jellyfin_profile"], None)
            mime, image = await client.poster(row["poster_id"])
        except MediaError:
            return None, None
        current = self._current()
        if not current or current[0] != target or current[1]["poster_id"] != row["poster_id"]:
            return None, None
        return image, mime

    async def _command(self, control, *, seconds=None, sound=None, context=None):
        pair = self._session
        if context is None:
            context = self._context
        if not context or context.user_id != self.owner.id or not pair:
            raise HomeAssistantError("Only the assigned account can use this active TV player.")
        target, row = pair
        user = await self.hass.auth.async_get_user(context.user_id)

        def check():
            if _target(self.hub, user) != target or not self.coordinator.last_update_success:
                raise HomeAssistantError("This TV assignment is no longer available.")

        check()
        client = self.hub.client("jellyfin")
        try:
            if sound is not None:
                await tv_playback._active_playback(client, target["device_id"], row["item_id"], row["id"],
                                                   target["jellyfin_profile"], check)
                feature, values = sound
                tv = self._sound(target)
                if not tv or not _sound_features(tv) & feature:
                    raise HomeAssistantError("This TV volume control is unavailable.")
                if feature == Feature.VOLUME_STEP and not tv.attributes["supported_features"] & Feature.VOLUME_STEP:
                    level = _volume_level(tv) + (0.01 if control == "volume_up" else -0.01)
                    control, values = "volume_set", {"volume_level": min(1.0, max(0.0, round(level, 4)))}
                await self.hass.services.async_call("media_player", control, {"entity_id": tv.entity_id, **values},
                                                    blocking=True, context=context)
            else:
                # The two buttons beside Pause arrive as previous/next track.
                # Use Jellyfin's live position rather than the last phone poll.
                skip = None
                if control in ("next", "previous"):
                    if _episode_buttons(target, row):
                        if not row.get("series_id"):
                            raise HomeAssistantError("This episode has no series information.")
                        control += "_episode"
                    else:
                        if not row["can_seek"]:
                            raise HomeAssistantError("This stream does not support skipping.")
                        control = "skip_forward" if control == "next" else "skip_back"
                        skip = _SKIP_SECONDS
                await tv_playback.control_playback(
                    client, target["device_id"], row["item_id"], row["id"], control,
                    position_seconds=seconds, skip_seconds=skip, required_profile=target["jellyfin_profile"], check_access=check,
                )
        except MediaError as err:
            raise HomeAssistantError(str(err)) from err
        await self.coordinator.async_request_refresh()

    async def async_media_play(self):
        await self._command("resume")

    async def async_media_pause(self):
        await self._command("pause")

    async def async_media_stop(self):
        await self._command("stop")

    async def async_media_seek(self, position):
        if not isfinite(position) or position < 0:
            raise HomeAssistantError("Choose a valid playback position.")
        await self._command("seek", seconds=round(position))

    async def async_media_next_track(self):
        await self._command("next")

    async def async_media_previous_track(self):
        await self._command("previous")

    async def async_set_volume_level(self, volume):
        if not isfinite(volume) or not 0 <= volume <= 1:
            raise HomeAssistantError("Choose a valid volume.")
        await self._command("volume_set", sound=(Feature.VOLUME_SET, {"volume_level": volume}))

    async def _volume_step(self, control, context=None):
        await self._command(control, sound=(Feature.VOLUME_STEP, {}), context=context)

    async def async_volume_up(self):
        await self._volume_step("volume_up")

    async def async_volume_down(self):
        await self._volume_step("volume_down")

    async def async_mute_volume(self, mute):
        await self._command("volume_mute", sound=(Feature.VOLUME_MUTE, {"is_volume_muted": mute}))
