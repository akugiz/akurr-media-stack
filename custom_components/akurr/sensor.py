"""Small useful sensors, without putting entire libraries into HA state history."""

from homeassistant.components.sensor import SensorEntity
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, NAME, VERSION


async def async_setup_entry(hass, entry, async_add_entities):
    coordinator = hass.data[DOMAIN][entry.entry_id]
    descriptions = [("services", "Connected services", "mdi:server-network", None)]
    if "qbittorrent" in coordinator.clients:
        descriptions += [
            ("download_speed", "Download speed", "mdi:download-network", "B/s"),
            ("upload_speed", "Upload speed", "mdi:upload-network", "B/s"),
            ("torrents", "Torrents", "mdi:download-circle", None),
        ]
    for service in ("radarr", "sonarr"):
        if service in coordinator.clients:
            descriptions.append((service, f"{service.title()} queue", "mdi:playlist-play", None))
    async_add_entities(AkurrSensor(coordinator, entry, *item) for item in descriptions)


class AkurrSensor(CoordinatorEntity, SensorEntity):
    _attr_has_entity_name = True

    def __init__(self, coordinator, entry, key, name, icon, unit):
        super().__init__(coordinator)
        self.key = key
        self._attr_unique_id = f"{entry.entry_id}_{key}"
        self._attr_name, self._attr_icon = name, icon
        self._attr_native_unit_of_measurement = unit
        self._attr_device_info = {"identifiers": {(DOMAIN, entry.entry_id)}, "name": entry.title,
                                  "manufacturer": "akugiz", "model": NAME, "sw_version": VERSION}

    @property
    def available(self):
        if not super().available:
            return False
        if self.key == "services":
            return True
        name = self.key if self.key in ("radarr", "sonarr") else "qbittorrent"
        return bool(self.coordinator.data["services"].get(name, {}).get("connected"))

    @property
    def native_value(self):
        services = self.coordinator.data["services"]
        if self.key == "services":
            return sum(bool(s["connected"]) for s in services.values())
        data = services.get("qbittorrent", {}).get("data") or {}
        if self.key == "torrents":
            return data.get("counts", {}).get("all")
        if self.key in ("radarr", "sonarr"):
            return (services.get(self.key, {}).get("data") or {}).get("queue", {}).get("total")
        field = "dl_info_speed" if self.key == "download_speed" else "up_info_speed"
        return data.get("stats", {}).get(field)
