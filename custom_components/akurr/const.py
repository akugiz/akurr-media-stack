"""Constants for Akurr."""

DOMAIN = "akurr"
NAME = "Akurr"
VERSION = "0.1.10"
SERVICES = ("qbittorrent", "radarr", "sonarr", "seerr", "prowlarr", "jellystat")
LABELS = {
    "qbittorrent": "qBittorrent",
    "radarr": "Radarr",
    "sonarr": "Sonarr",
    "seerr": "Seerr",
    "prowlarr": "Torrent.ai / Prowlarr",
    "jellystat": "Jellystat (Playback)",
}
CARD_PATH = "/akurr/akurr-card.js"
CARD_URL = f"{CARD_PATH}?v={VERSION}"
