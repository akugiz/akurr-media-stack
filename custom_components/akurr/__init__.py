"""One integration and one bundled dashboard card for a household media stack."""

from __future__ import annotations

import logging
from datetime import UTC, datetime
from pathlib import Path

from homeassistant.components.http import StaticPathConfig
from homeassistant.components.lovelace.const import LOVELACE_DATA
from homeassistant.const import Platform
from homeassistant.core import callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.helpers.storage import Store

from .const import CARD_PATH, CARD_URL, DOMAIN
from .coordinator import AkurrCoordinator
from .request_progress import RequestTracker
from .jellyfin_posters import JellyfinPosterView
from .notifications import (
    ImportNotifications, LibraryNotifications, NOTIFICATION_INTERVAL, NOTIFY_PHONES, personal_phones,
    phone_services, storage_key,
)
from .websocket import rebind_subscriptions, register_commands

_LOGGER = logging.getLogger(__name__)
PLATFORMS = [Platform.SENSOR, Platform.MEDIA_PLAYER]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass, config):
    hass.data.setdefault(DOMAIN, {})
    await hass.http.async_register_static_paths([
        StaticPathConfig("/akurr", str(Path(__file__).parent / "frontend"), True),
    ])
    register_commands(hass)
    hass.http.register_view(JellyfinPosterView(hass))
    lovelace = hass.data.get(LOVELACE_DATA)
    resources = getattr(lovelace, "resources", None)
    if resources is not None and hasattr(resources, "async_create_item"):
        try:
            await resources.async_get_info()
            existing = next((r for r in resources.async_items() if r.get("url", "").split("?", 1)[0] == CARD_PATH), None)
            if existing:
                if existing.get("url") != CARD_URL or existing.get("type") != "module":
                    await resources.async_update_item(existing["id"], {"res_type": "module", "url": CARD_URL})
            else:
                await resources.async_create_item({"res_type": "module", "url": CARD_URL})
        except Exception:  # Card resource failure must not stop the backend connections.
            _LOGGER.warning("Add %s as a JavaScript module in Dashboard resources", CARD_URL)
    else:
        _LOGGER.info("Lovelace YAML resources: add %s as a JavaScript module", CARD_URL)
    return True


async def async_setup_entry(hass, entry):
    coordinator = AkurrCoordinator(hass, entry)
    if "seerr" in coordinator.clients:
        coordinator.request_tracker = RequestTracker(
            Store(hass, 1, f"{DOMAIN}.{entry.entry_id}.requests"), coordinator.client("seerr")
        )
    await coordinator.async_config_entry_first_refresh()
    hass.data[DOMAIN][entry.entry_id] = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    rebind_subscriptions(hass, entry.entry_id, coordinator)
    if {"radarr", "sonarr", "jellyfin"} & coordinator.clients.keys():
        _start_notifications(hass, entry, coordinator)
    return True


@callback
def _start_notifications(hass, entry, coordinator):
    monitor = ImportNotifications(hass, coordinator, Store(hass, 1, storage_key(entry.entry_id)))
    library = LibraryNotifications(hass, coordinator, Store(hass, 1, storage_key(entry.entry_id) + ".library"))

    @callback
    def check(now, *, settings_changed=False):
        if phone_services(entry.options.get(NOTIFY_PHONES)):
            entry.async_create_background_task(hass, monitor.async_poll(now), "Akurr media notifications")
        if "jellyfin" in coordinator.clients and (settings_changed or personal_phones(entry.data)):
            entry.async_create_background_task(hass, library.async_poll(now), "Akurr personal library notifications")

    async def options_updated(_hass, _entry):
        check(datetime.now(UTC), settings_changed=True)

    entry.async_on_unload(async_track_time_interval(hass, check, NOTIFICATION_INTERVAL))
    entry.async_on_unload(entry.add_update_listener(options_updated))
    check(datetime.now(UTC))


async def async_unload_entry(hass, entry):
    if unloaded := await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        hass.data[DOMAIN].pop(entry.entry_id, None)
        rebind_subscriptions(hass, entry.entry_id, None)
    return unloaded


async def async_remove_entry(hass, entry):
    await Store(hass, 1, f"{DOMAIN}.{entry.entry_id}.requests").async_remove()
    await Store(hass, 1, storage_key(entry.entry_id)).async_remove()
    await Store(hass, 1, storage_key(entry.entry_id) + ".library").async_remove()
