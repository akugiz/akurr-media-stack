"""Play and control Jellyfin movies and episodes in the selected TV app."""

from __future__ import annotations

import asyncio

from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import entity_registry

from .api import MediaError
from .playback import TICKS_PER_SECOND

TV_STANDBY_STATES = ("off", "standby", "unavailable", "unknown")
TV_TURN_OFF = 256  # MediaPlayerEntityFeature.TURN_OFF
TV_STARTUP_TIMEOUT = 30
JELLYFIN_CONNECT_TIMEOUT = 20
PLAYSTATE_COMMANDS = {"pause": "Pause", "resume": "Unpause", "stop": "Stop"}
EPISODE_CONTROLS = {"previous_episode": "previous", "next_episode": "next"}
SKIP_SECONDS = {"skip_back": -10, "skip_forward": 30}
MAX_SKIP_SECONDS = 2 ** 53 - 1


def _paired_tv(hass, entity_id):
    entry = entity_registry.async_get(hass).async_get(entity_id)
    if entry is not None and entry.platform in ("webostv", "samsungtv", "samsungtv_smart"):
        return hass.states.get(entity_id)
    return None


async def player_options(hass, client):
    players = await client.players()
    tvs = []
    for state in hass.states.async_all("media_player"):
        if _paired_tv(hass, state.entity_id) is not None:
            tvs.append({
                "id": state.entity_id, "name": state.name,
                "sources": state.attributes.get("source_list") or [],
            })
    return {
        "players": [{"id": p["device_id"], "name": p["name"], "profile_id": p.get("user_id")} for p in players],
        "tvs": tvs,
    }


async def _run_wake_automation(hass, entity_id, context):
    automation = hass.states.get(entity_id)
    if automation is None or automation.state != "on":
        raise MediaError("Enable the selected wake automation or choose another one in the card settings.")
    try:
        await hass.services.async_call(
            "automation", "trigger", {"entity_id": entity_id, "skip_condition": False},
            blocking=False, context=context,
        )
    except HomeAssistantError as err:
        raise MediaError("Home Assistant could not run the selected TV wake automation.") from err


async def _wake_tv(hass, tv, entity_id, source, context, wake_automation):
    try:
        async with asyncio.timeout(TV_STARTUP_TIMEOUT):
            if wake_automation:
                await _run_wake_automation(hass, wake_automation, context)
            else:
                await hass.services.async_call(
                    "media_player", "turn_on", {"entity_id": entity_id}, blocking=True, context=context,
                )
            while True:
                state = hass.states.get(entity_id)
                if state is not None and state.state not in TV_STANDBY_STATES:
                    if not source or state.attributes.get("source_list") or state.attributes.get("source") == source:
                        return state
                await asyncio.sleep(0.5)
    except TimeoutError as err:
        hint = "Check the selected automation's conditions and actions." if wake_automation else (
            "Try its Home Assistant power button to check Wake on LAN."
        )
        raise MediaError(f"Timed out waiting for {tv.name} to start. {hint}") from err
    except HomeAssistantError as err:
        raise MediaError(f"Home Assistant could not turn on {tv.name}. Check its Wake on LAN automation.") from err


async def _open_app(hass, entity_id, source, context, *, wake_tv, wake_automation, check_access):
    tv = _paired_tv(hass, entity_id)
    if tv is None:
        raise MediaError("Select an LG webOS or Samsung TV in the Akurr card settings.")
    if tv.state in TV_STANDBY_STATES:
        if not wake_tv:
            raise MediaError(f"Automatic wake is off. Turn on {tv.name} and then try Play on TV again.")
        tv = await _wake_tv(hass, tv, entity_id, source, context, wake_automation)
    if not source or tv.attributes.get("source") == source:
        return
    if source not in (tv.attributes.get("source_list") or []):
        raise MediaError("Open Jellyfin on the TV or select an available Jellyfin app source in the card settings.")
    if check_access:
        check_access()
    try:
        await hass.services.async_call(
            "media_player", "select_source",
            {"entity_id": entity_id, "source": source}, blocking=True, context=context,
        )
    except HomeAssistantError as err:
        raise MediaError("Home Assistant could not open the app on your TV.") from err


async def _wait_for_player(client, device_id, auto_open, *, timeout=JELLYFIN_CONNECT_TIMEOUT):
    try:
        async with asyncio.timeout(timeout):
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


async def play_media(
    hass, client, context, *, device_id, tmdb_id=None, item_id=None, tv_entity=None, app_source=None,
    wake_tv=True, wake_automation=None, media_type="movie", resume_profile=None,
    required_profile=None, check_access=None,
):
    if required_profile and resume_profile and resume_profile != required_profile:
        raise MediaError("Choose your assigned Jellyfin profile.")
    start_position = 0
    if tmdb_id is None:
        if not item_id:
            raise MediaError("Choose a Jellyfin title first.")
        if media_type == "tv" or resume_profile or required_profile:
            item_type = "Episode" if media_type == "tv" else "Movie"
            item = await client.library_item(item_id, item_type, required_profile or resume_profile)
            if resume_profile:
                start_position = item.get("resume_ticks", 0)
            if resume_profile and not start_position:
                raise MediaError("Jellyfin no longer has a saved position for this title. Open it from the library to start playing.")
        else:
            item = await client.library_movie(item_id)
    else:
        if media_type != "movie" or resume_profile:
            raise MediaError("Select the exact Jellyfin title before resuming a movie or playing a TV episode.")
        movies = await client.movies(tmdb_id, item_id, user_id=required_profile)
        if not movies:
            raise MediaError("This movie was not found in Jellyfin. Check that Jellyfin has scanned it into its library.")
        if len(movies) > 1:
            return {"movies": movies}
        item = movies[0]

    if app_source and not tv_entity:
        raise MediaError("Choose the TV for your Jellyfin app in the card settings.")
    wake_automation = wake_automation if wake_tv else None
    player = None
    if check_access:
        check_access()
    if tv_entity and (app_source or not wake_automation):
        await _open_app(hass, tv_entity, app_source, context, wake_tv=wake_tv,
                        wake_automation=wake_automation, check_access=check_access)
    elif wake_automation:
        players = await client.players(device_id)
        if players:
            player = players[0]
        else:
            if check_access:
                check_access()
            await _run_wake_automation(hass, wake_automation, context)
    if player is None:
        startup_timeout = TV_STARTUP_TIMEOUT if wake_automation and not app_source else 0
        player = await _wait_for_player(
            client, device_id, auto_open=bool(tv_entity or wake_automation),
            timeout=JELLYFIN_CONNECT_TIMEOUT + startup_timeout,
        )
    if check_access:
        check_access()
    if required_profile and (player.get("device_id") != device_id or player.get("user_id") != required_profile):
        raise MediaError("Open Jellyfin on your assigned TV, switch to your own profile and try again.")
    if resume_profile and player.get("user_id") != resume_profile:
        raise MediaError("Sign in to the same Jellyfin profile on the TV to resume this title.")
    try:
        if start_position:
            await client.play(player["session_id"], item["id"], start_position_ticks=start_position)
        else:
            await client.play(player["session_id"], item["id"])
    except MediaError as err:
        if err.status in (400, 403, 404):
            raise MediaError("Jellyfin could not start playback. Check that the TV's Jellyfin account can play this title.") from err
        raise
    return {"device": player["name"], "item_id": item["id"]}


async def _active_playback(client, device_id, item_id, session_id, required_profile, check_access):
    playback = await client.now_playing(device_id, item_id, session_id)
    if check_access:
        check_access()
    if playback is None or (required_profile and playback.get("jellyfin_user_id") != required_profile):
        raise MediaError("This title is no longer playing in the selected TV session.")
    return playback


async def turn_off_tv(hass, client, context, *, entity_id, device_id, item_id, session_id,
                      required_profile=None, check_access=None):
    """Recheck the active Jellyfin session and the paired TV after confirmation."""
    await _active_playback(client, device_id, item_id, session_id, required_profile, check_access)
    tv = _paired_tv(hass, entity_id)
    if tv is None or tv.state in TV_STANDBY_STATES:
        raise MediaError("The paired TV is already off or unavailable.")
    if not (tv.attributes.get("supported_features", 0) & TV_TURN_OFF):
        raise MediaError("This TV does not support turning off from Home Assistant.")
    try:
        async with asyncio.timeout(10):
            await hass.services.async_call(
                "media_player", "turn_off", {"entity_id": entity_id}, blocking=True, context=context,
            )
    except (TimeoutError, HomeAssistantError) as err:
        raise MediaError("Home Assistant could not confirm the power command. Check your TV.") from err


async def _adjacent_episodes(client, playback):
    if not playback.get("series_id"):
        return {"previous": None, "next": None}
    return await client.adjacent_episodes(playback["series_id"], playback["item_id"], playback.get("jellyfin_user_id"))


async def episode_neighbors(client, device_id, item_id, session_id, *, required_profile=None, check_access=None):
    playback = await _active_playback(client, device_id, item_id, session_id, required_profile, check_access)
    return await _adjacent_episodes(client, playback)


async def control_playback(client, device_id, item_id, session_id, control, *, position_seconds=None, skip_seconds=None,
                           audio_index=None, audio_revision=None, subtitle_index=None, subtitle_revision=None,
                           required_profile=None, check_access=None):
    playback = await _active_playback(client, device_id, item_id, session_id, required_profile, check_access)

    if control in ("set_audio", "set_subtitle"):
        if control == "set_subtitle":
            kind, index, revision = "subtitle", subtitle_index, subtitle_revision
        else:
            kind, index, revision = "audio", audio_index, audio_revision
        if not playback.get(f"{kind}_revision"):
            raise MediaError(f"Change the {kind} track in the Jellyfin app on your TV.")
        if revision != playback[f"{kind}_revision"]:
            raise MediaError(f"The {kind} tracks have changed. Choose a track again.")
        available = {track["index"] for track in playback[f"{kind}_tracks"]}
        if kind == "subtitle":
            available.add(-1)  # Jellyfin's Off command
        if type(index) is not int or index not in available:
            raise MediaError(f"Choose an available {kind} track.")
        if index != playback[f"{kind}_index"]:
            await client.set_stream(session_id, kind, index)
        return

    if control in EPISODE_CONTROLS:
        direction = EPISODE_CONTROLS[control]
        episode = (await _adjacent_episodes(client, playback))[direction]
        if not episode:
            raise MediaError(f"There is no {direction} playable episode for this title.")
        current = await _active_playback(client, device_id, item_id, session_id, required_profile, check_access)
        if current.get("jellyfin_user_id") != playback.get("jellyfin_user_id"):
            raise MediaError("The Jellyfin profile on the TV changed. Try again.")
        await client.play(session_id, episode["id"])
        return episode["id"]

    if control in PLAYSTATE_COMMANDS:
        await client.playstate(session_id, PLAYSTATE_COMMANDS[control])
        return

    if not playback["can_seek"]:
        raise MediaError("The TV app does not currently allow seeking in this stream.")
    if control == "seek":
        if type(position_seconds) is not int or position_seconds < 0:
            raise MediaError("Choose a valid playback position.")
        position = position_seconds
    else:
        offset = SKIP_SECONDS[control]
        if skip_seconds is not None:
            if type(skip_seconds) is not int or not 1 <= skip_seconds <= MAX_SKIP_SECONDS:
                raise MediaError("Choose a positive number of seconds to skip.")
            offset = -skip_seconds if offset < 0 else skip_seconds
        position = playback["position"] + offset
    seek_ticks = round(min(max(position, 0), playback["duration"]) * TICKS_PER_SECOND)
    await client.playstate(session_id, "Seek", seek_ticks=seek_ticks)
