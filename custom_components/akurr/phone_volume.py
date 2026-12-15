"""Opt-in, silent Android volume buttons for one active Akurr TV player."""

from __future__ import annotations

import asyncio
from hashlib import sha256
import logging
from time import monotonic
from uuid import uuid4

from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import slugify

_LOGGER = logging.getLogger(__name__)
_ACTION_EVENT = "mobile_app_notification_action"
_INITIAL_RETRY_SECONDS = 5
_MAX_RETRY_SECONDS = 60


def android_phone_owners(hass):
    """Match Companion notify services to their registration, rejecting ambiguous names."""
    owners = {}
    for entry in hass.config_entries.async_entries("mobile_app"):
        data = entry.data
        if not (name := data.get("device_name")):
            continue
        phone = slugify(f"mobile_app_{name}")
        if phone in owners or data.get("os_name") != "Android" or entry.disabled_by:
            owners[phone] = None
        else:
            owners[phone] = data.get("user_id")
    return {phone: uid for phone, uid in owners.items() if uid and hass.services.has_service("notify", phone)}


class VolumeButtons:
    """Keep one quiet notification per player, independent of library alerts."""

    def __init__(self, hass, unique_id, owner_id, step):
        self._hass = hass
        self._owner = owner_id
        self._step = step
        self._tag = "akurr_volume_" + sha256(unique_id.encode()).hexdigest()[:20]
        self._lock = asyncio.Lock()
        self._binding = None
        self._shown_on = None
        self._actions = {}
        self._unsubscribe = None
        self._retry_at = None
        self._retry_delay = _INITIAL_RETRY_SECONDS

    def _owns(self, phone):
        return android_phone_owners(self._hass).get(phone) == self._owner

    def update(self, pair):
        """Invalidate old buttons synchronously, including on profile or title changes."""
        binding = None
        if pair:
            target, row = pair
            phone = target.get("volume_phone")
            if phone and self._owns(phone):
                binding = (phone, target, row["id"], row["item_id"])
        if binding == self._binding:
            # Retry only on a fresh player poll with a valid phone and session.
            if binding and self._retry_at is not None and monotonic() >= self._retry_at:
                self._retry_at = None
                self._hass.async_create_task(self._sync(self._binding))
            return
        self._binding = binding
        self._retry_at = None
        self._retry_delay = _INITIAL_RETRY_SECONDS
        self._actions.clear()
        if binding and not self._unsubscribe:
            self._unsubscribe = self._hass.bus.async_listen(_ACTION_EVENT, self._handle_action)
        if not binding:
            self._stop_listening()
        self._hass.async_create_task(self._sync(binding))

    def _retry_notice(self, binding):
        """Replace the single-use buttons later, never repeat a volume command."""
        if binding is self._binding:
            self._actions.clear()
            self._retry_at = monotonic() + self._retry_delay
            self._retry_delay = min(_MAX_RETRY_SECONDS, self._retry_delay * 2)

    def _stop_listening(self):
        if self._unsubscribe:
            self._unsubscribe()
            self._unsubscribe = None

    async def async_close(self):
        self._stop_listening()
        self._binding = None
        self._retry_at = None
        self._actions.clear()
        await self._sync(None)

    async def _notify(self, phone, message, **data):
        if not self._owns(phone):
            return False
        try:
            async with asyncio.timeout(10):
                await self._hass.services.async_call("notify", phone, {
                    "message": message,
                    "data": {"tag": self._tag, "ttl": 30, "priority": "high", **data},
                }, blocking=True)
        except (HomeAssistantError, TimeoutError):
            _LOGGER.warning("Could not update the Akurr TV volume notification")
            return False
        return True

    async def _sync(self, binding):
        async with self._lock:
            if binding is not self._binding:
                return
            if self._shown_on and (not binding or self._shown_on != binding[0]):
                await self._notify(self._shown_on, "clear_notification")
                self._shown_on = None
            if not binding or binding is not self._binding:
                return
            buttons = {f"AKURR_{uuid4().hex}": direction for direction in ("volume_down", "volume_up")}
            # The tag replaces the previous notice. Only random, single-use action IDs
            # leave Home Assistant. No title, profile, TV or Jellyfin IDs are sent.
            self._actions = buttons
            self._shown_on = binding[0]
            sent = await self._notify(
                binding[0], "Akurr · TV volume", channel="Akurr TV volume", importance="low",
                notification_icon="mdi:volume-high", alert_once=True, timeout=14400,
                actions=[{"action": key, "title": "Vol −" if direction == "volume_down" else "Vol +"}
                         for key, direction in buttons.items()],
            )
            if not sent:
                self._retry_notice(binding)
            elif binding is self._binding:
                self._retry_delay = _INITIAL_RETRY_SECONDS

    async def _handle_action(self, event):
        key = event.data.get("action")
        binding = self._binding
        if (not binding or not isinstance(key, str) or key not in self._actions
                or event.context.user_id != self._owner or not self._owns(binding[0])):
            return
        direction = self._actions[key]
        self._actions.clear()
        try:
            # Reuse the player's live account, TV, session and volume capability checks.
            await self._step(direction, event.context)
        except (HomeAssistantError, TimeoutError):
            self._retry_notice(binding)
            return
        # Companion dismisses a notification when the action completes. Let it
        # finish before replacing the same tag with a fresh pair of buttons.
        await asyncio.sleep(0.5)
        if self._binding is binding:
            await self._sync(binding)
