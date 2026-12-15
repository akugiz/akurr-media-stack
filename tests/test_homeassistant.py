"""Run with `python tests/test_homeassistant.py` in a fresh Home Assistant process.

The isolated unit suite installs test doubles at import time. Discovery must
neither import Home Assistant here nor reuse those doubles for this check.
"""

import asyncio
import json
import logging
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import MappingProxyType, SimpleNamespace
from unittest import TestCase
from unittest.mock import create_autospec


async def smoke():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from homeassistant import config_entries
    from homeassistant.components import websocket_api
    from homeassistant.components.http import HomeAssistantHTTP
    from homeassistant.const import __version__
    from homeassistant.core import HomeAssistant
    from homeassistant.helpers import frame

    check = TestCase()
    with TemporaryDirectory() as config_dir:
        hass = HomeAssistant(config_dir)
        frame.async_setup(hass)
        try:
            from custom_components import akurr
            from custom_components.akurr import config_flow, media_player, sensor, websocket

            check.assertIs(config_entries.HANDLERS[akurr.DOMAIN], config_flow.AkurrConfigFlow)
            check.assertTrue(callable(media_player.async_setup_entry))

            # Keep the HTTP server and entity platform loader offline. Akurr's
            # setup, command registry, schema validators and coordinator are real.
            hass.http = create_autospec(HomeAssistantHTTP, instance=True)
            hass.config_entries = create_autospec(config_entries.ConfigEntries, instance=True)
            hass.config_entries.async_unload_platforms.return_value = True
            check.assertTrue(await akurr.async_setup(hass, {}))
            hass.http.async_register_static_paths.assert_awaited_once()
            hass.http.register_view.assert_called_once()

            # Empty connections exercise the full refresh path without any URLs,
            # API keys, client sessions, background notifications or media servers.
            entry = config_entries.ConfigEntry(
                domain=akurr.DOMAIN, title="Offline Akurr", source="user",
                version=1, minor_version=1, unique_id=None, data={"connections": {}},
                options={}, discovery_keys=MappingProxyType({}), subentries_data=(),
                state=config_entries.ConfigEntryState.SETUP_IN_PROGRESS,
            )
            token = config_entries.current_entry.set(entry)
            try:
                check.assertTrue(await akurr.async_setup_entry(hass, entry))
            finally:
                config_entries.current_entry.reset(token)
            coordinator = hass.data[akurr.DOMAIN][entry.entry_id]
            check.assertTrue(coordinator.last_update_success)
            entities = []
            await sensor.async_setup_entry(hass, entry, entities.extend)
            check.assertEqual(entities[0].native_value, 0)

            handlers = hass.data[websocket_api.DOMAIN]
            for name in ("entries", "subscribe", "permissions", "data", "action"):
                check.assertIn(f"akurr/{name}", handlers)
            for name, fields in (
                ("permissions", {"changes": [{"service": "jellyfin", "allowed": True, "user_id": "member"}]}),
                ("data", {"kind": "jellyfin_movies", "offset": 0}),
                ("action", {"action": "tv_playback_control", "playback_control": "pause",
                            "device_id": "tv", "jellyfin_item": "a" * 32, "playback_session": "session"}),
            ):
                command = f"akurr/{name}"
                schema = handlers[command][1]
                message = {"id": 1, "type": command, "entry_id": entry.entry_id, **fields}
                validated = schema(message)
                for key, value in message.items():
                    check.assertEqual(validated[key], value)
                with check.assertRaises(websocket.vol.Invalid):
                    schema({**message, "unexpected_field": True})

            # Dispatch through HA's own WebSocket handler without opening a socket.
            messages = []
            connection = websocket_api.ActiveConnection(
                logger=logging.getLogger(__name__), hass=hass,
                send_message=lambda msg: messages.append(msg if isinstance(msg, dict) else json.loads(msg)),
                user=SimpleNamespace(id="viewer", name="Viewer", is_active=True, is_admin=False),
                refresh_token=SimpleNamespace(id="offline"),
                # The newer slotted connection needs a remote address. Avoid evaluating
                # HA's type-only annotations via inspect.signature on Python 3.14.
                **({"remote": None} if hasattr(websocket_api.ActiveConnection, "remote") else {}),
            )
            try:
                connection.async_handle({"id": 1, "type": "akurr/entries"})
                check.assertEqual(messages[-1]["result"][0]["entry_id"], entry.entry_id)
                connection.async_handle({"id": 2, "type": "akurr/subscribe", "entry_id": entry.entry_id})
                check.assertTrue(messages[-2]["success"])
                check.assertFalse(messages[-1]["event"]["permissions"]["manage"])
                before = len(messages)
                await coordinator.async_refresh()
                check.assertEqual(len(messages), before + 1)
                check.assertEqual(messages[-1]["event"]["entry_id"], entry.entry_id)
                check.assertTrue(await akurr.async_unload_entry(hass, entry))
                check.assertNotIn(entry.entry_id, hass.data[akurr.DOMAIN])
                check.assertTrue(messages[-1]["event"]["reloading"])
                await coordinator.async_shutdown()
                token = config_entries.current_entry.set(entry)
                try:
                    check.assertTrue(await akurr.async_setup_entry(hass, entry))
                finally:
                    config_entries.current_entry.reset(token)
                coordinator = hass.data[akurr.DOMAIN][entry.entry_id]
                check.assertEqual(messages[-1]["event"]["entry_id"], entry.entry_id)
                check.assertFalse(messages[-1]["event"].get("reloading"))
                before = len(messages)
                await coordinator.async_refresh()
                check.assertEqual(len(messages), before + 1)
                check.assertEqual(messages[-1]["id"], 2)
                check.assertTrue(await akurr.async_unload_entry(hass, entry))
            finally:
                connection.async_handle_close()
                await coordinator.async_shutdown()
        finally:
            await hass.async_stop(force=True)

    print(f"Setup, WebSocket schemas, subscription, refresh, reload and unload passed on HA {__version__}.")


if __name__ == "__main__":
    asyncio.run(smoke())
