"""One guided setup for every media service, with reconfiguration support."""

from __future__ import annotations

from datetime import UTC, datetime

try:
    import probatio as vol
except ImportError:
    import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import selector
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from .api import MediaError, clean_url, make_client
from .const import DOMAIN, LABELS, NAME, SERVICES, VIEWER_FIELDS
from .notifications import NOTIFY_EPISODES, NOTIFY_MOVIES, NOTIFY_PHONES, NOTIFY_STARTED, personal_phones, phone_services


class AkurrConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return AkurrOptionsFlow()

    def __init__(self):
        self._connections = {}
        self._selected = []
        self._pending = []
        self._name = NAME
        self._poll = 10
        self._reconfigure_entry = None

    async def async_step_user(self, user_input=None):
        errors = {}
        if user_input is not None:
            self._name = user_input["name"].strip() or NAME
            self._selected = list(user_input["services"])
            self._poll = int(user_input["poll_interval"])
            if not self._selected:
                errors["base"] = "no_services"
            else:
                self._connections = {k: v for k, v in self._connections.items() if k in self._selected}
                self._pending = [s for s in SERVICES if s in self._selected]
                return await self._next()

        default_services = self._selected or [name for name in SERVICES if name not in ("jellystat", "jellyfin")]
        fields = {
            vol.Required("name", default=self._name): str,
            vol.Required("services", default=default_services): selector.SelectSelector(selector.SelectSelectorConfig(
                options=[{"value": s, "label": LABELS[s]} for s in SERVICES], multiple=True, mode=selector.SelectSelectorMode.LIST)),
            vol.Required("poll_interval", default=self._poll): vol.All(vol.Coerce(int), vol.Range(min=5, max=300)),
        }
        return self.async_show_form(step_id="user", data_schema=vol.Schema(fields), errors=errors)

    async def _next(self):
        if self._pending:
            return await self._service_step(self._pending[0])
        # Permissions can change in the card while this multi-step flow is open.
        current = self._reconfigure_entry.data if self._reconfigure_entry else {}
        connections = dict(self._connections)
        for service, field in VIEWER_FIELDS.items():
            if service in connections:
                viewers = current.get("connections", {}).get(service, {}).get(field, [])
                connections[service] = {**connections[service], field: viewers}
        data = {"connections": connections, "poll_interval": self._poll,
                "allowed_requesters": current.get("allowed_requesters", [])}
        previous = current.get("connections", {})
        linked = current.get("tv_assignments", {})
        if ("jellyfin" in connections and current.get("admin_players")
                and connections["jellyfin"].get("url") == previous.get("jellyfin", {}).get("url")):
            data["admin_players"] = current["admin_players"]
        if "jellyfin" in connections and linked:
            if connections["jellyfin"].get("url") == previous.get("jellyfin", {}).get("url"):
                data["tv_assignments"] = linked
            else:
                # Never turn a personal library into unrestricted browsing on a new server.
                field = VIEWER_FIELDS["jellyfin"]
                connections["jellyfin"][field] = [uid for uid in connections["jellyfin"][field] if uid not in linked]
        if "jellyfin" in previous and "jellyfin" not in connections and "jellystat" in connections:
            # Standalone Jellystat has no Jellyfin profile to restrict the history to.
            connections["jellystat"][VIEWER_FIELDS["jellystat"]] = []
        if self._reconfigure_entry:
            self.hass.config_entries.async_update_entry(self._reconfigure_entry, data=data, title=self._name)
            await self.hass.config_entries.async_reload(self._reconfigure_entry.entry_id)
            return self.async_abort(reason="reconfigure_successful")
        return self.async_create_entry(title=self._name, data=data)

    async def _service_step(self, service, user_input=None):
        errors = {}
        old = self._connections.get(service, {})
        if user_input is not None:
            values = {**old, **user_input}
            # Empty optional secret fields keep the saved secret during reconfigure.
            for field in ("api_key", "password"):
                if not user_input.get(field):
                    values[field] = old.get(field, "")
            try:
                values["url"] = clean_url(values["url"])
                if service != "qbittorrent" and not values.get("api_key"):
                    raise MediaError("Enter the service API key.")
                client = make_client(async_get_clientsession(self.hass), service, values)
                await client.validate()
                if service == "prowlarr" and values.get("indexer_id"):
                    await client.request("GET", f"indexer/{values['indexer_id']}")
            except MediaError as err:
                if service == "qbittorrent" and err.status == 403:
                    errors["base"] = "qbittorrent_forbidden"
                elif service == "qbittorrent" and err.status == 401:
                    errors["base"] = "qbittorrent_invalid_auth"
                else:
                    errors["base"] = "invalid_auth" if err.status in (401, 403) else "cannot_connect"
                old = {**old, **user_input}
            else:
                self._connections[service] = values
                self._pending.remove(service)
                return await self._next()

        fields = {
            vol.Required("url", default=old.get("url", "")): str,
            vol.Required("verify_ssl", default=old.get("verify_ssl", True)): bool,
        }
        if service == "qbittorrent":
            fields[vol.Required("username", default=old.get("username", "admin"))] = str
            fields[vol.Optional("password")] = selector.TextSelector(selector.TextSelectorConfig(type=selector.TextSelectorType.PASSWORD))
        else:
            fields[vol.Optional("api_key")] = selector.TextSelector(selector.TextSelectorConfig(type=selector.TextSelectorType.PASSWORD))
        if service == "prowlarr":
            fields[vol.Required("indexer_id", default=old.get("indexer_id", 0))] = vol.All(vol.Coerce(int), vol.Range(min=0))
        if service == "seerr":
            fields[vol.Optional("user_id", default=old.get("user_id", 0))] = vol.All(vol.Coerce(int), vol.Range(min=0))
        return self.async_show_form(step_id=service, data_schema=vol.Schema(fields), errors=errors)

    async def async_step_qbittorrent(self, user_input=None):
        return await self._service_step("qbittorrent", user_input)

    async def async_step_radarr(self, user_input=None):
        return await self._service_step("radarr", user_input)

    async def async_step_sonarr(self, user_input=None):
        return await self._service_step("sonarr", user_input)

    async def async_step_seerr(self, user_input=None):
        return await self._service_step("seerr", user_input)

    async def async_step_prowlarr(self, user_input=None):
        return await self._service_step("prowlarr", user_input)

    async def async_step_jellystat(self, user_input=None):
        return await self._service_step("jellystat", user_input)

    async def async_step_jellyfin(self, user_input=None):
        return await self._service_step("jellyfin", user_input)

    async def async_step_reconfigure(self, user_input=None):
        self._reconfigure_entry = self._get_reconfigure_entry()
        data = self._reconfigure_entry.data
        self._name = self._reconfigure_entry.title
        self._connections = dict(data["connections"])
        self._selected = list(self._connections)
        self._poll = data.get("poll_interval", 10)
        return await self.async_step_user(user_input)


class AkurrOptionsFlow(config_entries.OptionsFlow):
    async def async_step_init(self, user_input=None):
        entry = self.config_entry
        connections = entry.data["connections"]
        kinds = [key for service, key in (("radarr", NOTIFY_MOVIES), ("sonarr", NOTIFY_EPISODES)) if service in connections]
        if not kinds:
            return self.async_abort(reason="no_media_managers")

        old = entry.options
        registered = phone_services(self.hass.services.async_services().get("notify", {}))
        reserved = personal_phones(entry.data)
        saved = [p for p in phone_services(old.get(NOTIFY_PHONES)) if p not in reserved]
        phones = sorted((set(registered) | set(saved)) - reserved)
        if not phones:
            return self.async_abort(reason="all_phones_personal" if registered else "no_companion_phones")

        if user_input is not None:
            next_phones = [phone for phone in phone_services(user_input.get(NOTIFY_PHONES)) if phone in phones]
            flags = {key: user_input[key] for key in kinds}
            changed = next_phones != saved or any(flags[key] != old.get(key, True) for key in kinds)
            started = datetime.now(UTC).isoformat() if changed or not old.get(NOTIFY_STARTED) else old[NOTIFY_STARTED]
            return self.async_create_entry(title="", data={
                **old, NOTIFY_PHONES: next_phones, **flags, NOTIFY_STARTED: started,
            })

        choices = [{
            "value": phone,
            "label": phone.removeprefix("mobile_app_").replace("_", " ").title()
            + ("" if phone in registered else " (unavailable)"),
        } for phone in phones]
        fields = {
            vol.Optional(NOTIFY_PHONES, default=saved): selector.SelectSelector(selector.SelectSelectorConfig(
                options=choices, multiple=True,
            )),
            **{vol.Required(key, default=old.get(key, True)): bool for key in kinds},
        }
        return self.async_show_form(step_id="init", data_schema=vol.Schema(fields))
