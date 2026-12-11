"""Serve signed Jellyfin poster URLs through Home Assistant."""

from __future__ import annotations

import asyncio

from aiohttp import web

from homeassistant.components.http import HomeAssistantView
from homeassistant.components.http.auth import SIGN_QUERY_PARAM
from homeassistant.components.http.const import KEY_HASS_USER

from .api import MediaError
from .const import DOMAIN, JELLYFIN_POSTER_URL
from .jellyfin_library import can_view_library, item_id

class JellyfinPosterView(HomeAssistantView):
    url = JELLYFIN_POSTER_URL
    name = "api:akurr:jellyfin-poster"
    requires_auth = True

    def __init__(self, hass):
        self._hass = hass
        self._limit = asyncio.Semaphore(8)

    async def get(self, request, entry_id, movie_id):
        if SIGN_QUERY_PARAM not in request.query or "Authorization" in request.headers:
            raise web.HTTPForbidden
        coordinator = self._hass.data.get(DOMAIN, {}).get(entry_id)
        if not coordinator or item_id(movie_id) != movie_id:
            raise web.HTTPNotFound
        if not can_view_library(coordinator, request[KEY_HASS_USER]):
            raise web.HTTPForbidden
        try:
            async with self._limit:
                content_type, body = await coordinator.client("jellyfin").poster(movie_id)
        except MediaError as err:
            raise web.HTTPNotFound from err
        return web.Response(body=body, content_type=content_type, headers={"Cache-Control": "private, max-age=600"})
