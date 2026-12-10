"""Constants for Akurr."""

DOMAIN = "akurr"
NAME = "Akurr"
VERSION = "0.1.6"
SERVICES = ("qbittorrent", "radarr", "sonarr", "seerr", "prowlarr")
LABELS = {
    "qbittorrent": "qBittorrent",
    "radarr": "Radarr",
    "sonarr": "Sonarr",
    "seerr": "Seerr",
    "prowlarr": "Torrent.ai / Prowlarr",
}
CARD_PATH = "/akurr/akurr-card.js"
CARD_URL = f"{CARD_PATH}?v={VERSION}"
