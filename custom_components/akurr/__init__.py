"""One integration and one bundled dashboard card for a household media stack."""

from __future__ import annotations

import logging
from pathlib import Path

from homeassistant.components.http import StaticPathConfig
from homeassistant.components.lovelace.const import LOVELACE_DATA
from homeassistant.const import Platform
from homeassistant.helpers import config_validation as cv

from .const import CARD_PATH, CARD_URL, DOMAIN
from .coordinator import AkurrCoordinator
from .jellyfin_posters import JellyfinPosterView
from .websocket import register_commands

_LOGGER = logging.getLogger(__name__)
PLATFORMS = [Platform.SENSOR]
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
    await coordinator.async_config_entry_first_refresh()
    hass.data[DOMAIN][entry.entry_id] = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass, entry):
    if unloaded := await hass.config_entries.async_unload_platforms(entry, PLATFORMS):
        hass.data[DOMAIN].pop(entry.entry_id, None)
    return unloaded
