"""Start a Jellyfin movie in an existing TV app session."""

from __future__ import annotations

import asyncio

from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry

from .api import MediaError


def _webos_tv(hass, entity_id):
    entry = entity_registry.async_get(hass).async_get(entity_id)
    if entry is not None and entry.platform == "webostv":
        return hass.states.get(entity_id)
    return None


async def player_options(hass, client):
    players = await client.players()
    tvs = []
    for state in hass.states.async_all("media_player"):
        if _webos_tv(hass, state.entity_id) is not None:
            tvs.append({
                "id": state.entity_id, "name": state.name,
                "sources": state.attributes.get("source_list") or [],
            })
    return {
        "players": [{"id": player["device_id"], "name": player["name"]} for player in players],
        "tvs": tvs,
    }


async def _open_app(hass, entity_id, source, context):
    tv = _webos_tv(hass, entity_id)
    if tv is None:
        raise MediaError("Select an LG webOS TV in the Akurr card settings.")
    if tv.state in ("off", "unavailable", "unknown"):
        raise MediaError(f"Turn on {tv.name} and then try Play on TV again.")
    if source not in (tv.attributes.get("source_list") or []):
        raise MediaError("Select the Jellyfin app from your LG TV's app sources in the card settings.")
    if tv.attributes.get("source") != source:
        try:
            await hass.services.async_call(
                "media_player", "select_source",
                {"entity_id": entity_id, "source": source}, blocking=True, context=context,
            )
        except HomeAssistantError as err:
            raise MediaError("Home Assistant could not open the app on your LG TV.") from err


async def _wait_for_player(client, device_id, auto_open):
    try:
        async with asyncio.timeout(20):
            while True:
                players = await client.players(device_id)
                if players:
                    return players[0]
                if not auto_open:
                    break
                await asyncio.sleep(1)
    except TimeoutError:
        pass
    raise MediaError("Open Jellyfin on the selected TV and sign in to this Jellyfin server, then try again.")


async def play_movie(hass, client, context, *, device_id, tmdb_id=None, item_id=None, tv_entity=None, app_source=None):
    if tmdb_id is None:
        if not item_id:
            raise MediaError("Choose a Jellyfin movie first.")
        movies = [await client.library_movie(item_id)]
    else:
        movies = await client.movies(tmdb_id, item_id)
    if not movies:
        raise MediaError("This movie was not found in Jellyfin. Check that Jellyfin has scanned it into its library.")
    if len(movies) > 1:
        return {"movies": movies}

    if bool(tv_entity) != bool(app_source):
        raise MediaError("Choose both the LG TV and its Jellyfin app in the card settings.")
    if tv_entity:
        await _open_app(hass, tv_entity, app_source, context)
    player = await _wait_for_player(client, device_id, auto_open=bool(tv_entity))
    try:
        await client.play(player["session_id"], movies[0]["id"])
    except MediaError as err:
        if err.status in (400, 403, 404):
            raise MediaError("Jellyfin could not start playback. Check that the TV's Jellyfin account can play this movie.") from err
        raise
    return {"device": player["name"]}
