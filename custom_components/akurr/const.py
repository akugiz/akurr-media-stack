"""Constants for Akurr."""

DOMAIN = "akurr"
NAME = "Akurr"
PHONE_PLAYER_MODES = ("controls", "details")
PHONE_BUTTON_MODES = ("skip", "episodes")
VERSION = "0.2.0-beta.1"
TORRENT_HASH_PATTERN = r"(?:[a-fA-F0-9]{40}|[a-fA-F0-9]{64})\Z"
MAX_SEERR_EXPLORE_TITLES = 480
SERVICES = ("qbittorrent", "radarr", "sonarr", "seerr", "prowlarr", "jellystat", "jellyfin")
VIEWER_FIELDS = {"jellyfin": "allowed_library_viewers", "jellystat": "allowed_viewers"}
LABELS = {
    "qbittorrent": "qBittorrent",
    "radarr": "Radarr",
    "sonarr": "Sonarr",
    "seerr": "Seerr",
    "prowlarr": "Prowlarr (Releases)",
    "jellystat": "Jellystat (Playback)",
    "jellyfin": "Jellyfin (Library & Play on TV)",
}
CARD_PATH = "/akurr/akurr-card.js"
CARD_URL = f"{CARD_PATH}?v={VERSION}"
JELLYFIN_POSTER_URL = "/api/akurr/{entry_id}/jellyfin/posters/{movie_id}"
