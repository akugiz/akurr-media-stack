# Settings, updates and help

[Akurr home](../README.md) · [Card settings](#change-the-card) · [Phone alerts](#phone-notifications) · [Update](#update-akurr) · [Connection help](#an-app-will-not-connect) · [YAML](#optional-yaml) · [Tests](#preview-and-tests)

## Which settings do I need?

| Place | What it changes |
| --- | --- |
| **Settings → Devices & services → Akurr → ⋮ → Reconfigure** | Name, services, addresses, sign-in details and download refresh interval for one connection. |
| **Settings → Devices & services → Akurr → Configure** | Shared alerts from Radarr and Sonarr. |
| **Edit card → Permissions** | Access, profiles, personal phone alerts, TVs and [Android media controls](JELLYFIN.md#android-media-controls) on every card using this connection. |
| **Edit card** elsewhere | The layout, defaults and administrator's TV on this card. |

If you have two media servers, you can add another Akurr integration entry. Give each a clear name and pick the right one under **General** on each card. Each entry connects to one instance of each service.

The card hides services you have not configured. A configured service stays visible if it goes offline. Check the last update time before relying on saved values. With Jellyfin alone, **Open Library** takes you to your collection and the search box on Overview searches Jellyfin.

## Change the card

Open the dashboard editor, find Akurr and select **Edit**. Save the card after making changes.

- **General** — Change the title, connection or starting page. For a dashboard mainly used to watch films, try **Jellyfin** as the starting page.
- **Overview → Card layout** — Choose **Cinema** for large artwork and a shorter phone menu, or **Classic** for the original shelves and server statistics. This changes only the card you are editing. The setting is available even when **Show Overview tab** is off. Choose [which sections to show](DOWNLOADS.md#overview) separately.
- **Appearance** — Choose **Home Assistant theme** to match your dashboard or **Akurr colours** to pick your own. Use a colour picker or a six-digit colour such as `#b2edc6`. Reset one colour or the whole palette. Switching themes keeps your saved Akurr colours.
- **Appearance** also lets you show the service status strip or use compact lists.
- **Seerr** — Choose [request defaults and Explore page sizes](REQUESTS.md#choose-quality-and-folder).
- **Jellyfin** — Set up the [administrator's TV and Continue Watching](JELLYFIN.md#set-up-the-administrators-tv). Under **Library categories**, add movie shortcuts for a library, genre or both. Linked members see their own Jellyfin libraries.
- **Radarr library categories** and **Sonarr library categories** — Add, rename, reorder or remove buttons. Choose **Use automatic categories** to return to the current folder list. [Help with old folders](DOWNLOADS.md#after-renaming-a-folder).
- **Releases** — [Choose Prowlarr indexers and categories](REQUESTS.md#choose-what-appears-on-the-card) for this card. Admins can add or hide sources and choose which tabs to show.
- **Tab visibility** — Choose **Everyone**, **Admins only**, **Selected users** or **Hidden** per tab. This also changes related shortcuts and Overview panels on this card.

**Example for a shared card** — Set **Radarr** and **Sonarr** to **Admins only** to keep the menu simple for others. Give members [Jellyfin access and a profile](JELLYFIN.md#link-a-household-member) under **Permissions**. Set **Jellyfin** to **Everyone** or include them under **Selected users**. Check the result using a member's login.

## Phone notifications

First, sign in to the **Home Assistant Companion App** on the phone and allow notifications. Alerts work with the dashboard closed.

### 🔔 Personal alerts from Jellyfin

Use this when people have different libraries. If Alex can only see Lithuanian movies and shows in Jellyfin, Alex's phone only gets alerts for those libraries.

1. As an admin, open **Edit card → Permissions**. Tick the person under **Jellyfin library**.
2. Open **Household TVs & profiles**. Choose their Home Assistant user and [their Jellyfin profile](JELLYFIN.md#link-a-household-member).
3. Under **Phone notifications → Send to**, choose their phone. Check the name carefully. Titles can appear on the lock screen.
4. Pick **Movies only**, **TV episodes only** or **Movies and TV episodes**.
5. Tap **Save permissions**. Repeat for each person. The TV can be off or unassigned.

The first check is quiet. After that, Akurr checks Jellyfin about once a minute. It groups new movies or episodes in a text alert. It waits until Jellyfin can show the title to that person. A new show triggers an alert when an episode arrives.

Each phone can belong to one member per Akurr connection. Saving a personal phone removes it from that connection's shared alerts. To stop personal alerts, choose **Off** and save. Shared alerts stay off. If you change profiles, choose the phone again.

**Phone missing?** Check that it can receive other Home Assistant alerts. Check whether another member already uses it. Save any changes, then tap **Reload** in Permissions.

### 📢 Shared alerts from Radarr and Sonarr

These phones get **all selected imports**, even titles outside their Jellyfin libraries. Use this for a household phone or an admin.

1. Connect **Radarr** for movies or **Sonarr** for episodes.
2. Open **Settings → Devices & services → Akurr → Configure**.
3. Choose the **Phones**. Tick **Movies ready (Radarr)**, **Episodes ready (Sonarr)** or both. Save.

Akurr checks successful imports about once a minute. It also checks for missing files that appear during a later scan. Expand an alert to see artwork when available. Clear the phone list to stop shared alerts.

**No alert yet?** For personal alerts, open Jellyfin as that person and check the title is there. For shared alerts, check whether Radarr or Sonarr imported the file. A finished transfer can still be [waiting to import](DOWNLOADS.md#the-download-is-finished-but-i-cannot-watch-it).

## Update Akurr

Read the [change log](../CHANGELOG.md) and make a backup before updating.

1. Install the offered Akurr update. To download again through HACS, open **HACS → Akurr → ⋮ → Redownload**. Choose the version you want if a selector appears.
2. Restart Home Assistant. Reload the dashboard in your browser or close and reopen the phone app.
3. Open the card and check your services. If you manage dashboard resources in YAML, update the version in the [resource URL](#optional-yaml) too.

**Update information** only checks what is available. You still need to download the update. See the [HACS download guide](https://www.hacs.xyz/docs/use/repositories/dashboard/).

When upgrading from a version that allowed household Playback access, check **Permissions**. If Jellyfin is connected, each non-admin Playback viewer now needs a linked Jellyfin profile.

## Install without HACS

1. On the [GitHub repository](https://github.com/akugiz/akurr-media-stack), select **Code → Download ZIP** and extract it.
2. Copy the `akurr` folder inside `custom_components` into the `custom_components` folder in your Home Assistant configuration directory.
3. Check that the file is at `/config/custom_components/akurr/manifest.json` if your configuration directory is `/config`. Avoid an extra `akurr/akurr` folder.
4. Restart Home Assistant, then [connect your apps and add the card](../README.md#connect-your-apps).

For a manual update, back up your installation and replace that same integration folder with the new copy. Restart and reload the dashboard.

**Moving from an older standalone card?** You can keep it while you test Akurr. Enter the connections again. Akurr does not copy saved keys from the older integrations. Adding the integration leaves existing files, downloads and manager rules in place.

## The card is missing

1. If **Akurr** is missing under **Add integration**, check that HACS installed it as an **Integration**. Restart Home Assistant and reload the browser. The integration icon itself requires Home Assistant 2026.3 or later.
2. If the integration is present but the **card** is missing, check **Settings → Dashboards → ⋮ → Resources**. With the usual dashboard settings, Akurr registers its own JavaScript module.
3. Look for an entry starting with `/akurr/akurr-card.js`. Avoid duplicates. If there is no entry after restarting, add the URL shown under [Optional YAML](#optional-yaml) as a **JavaScript module**. If you already manage resources in YAML, update that list instead.
4. Reload the browser. On a computer, try a hard refresh. On a phone, close the app fully and open it again.

## An app will not connect

| Message or symptom | What to check |
| --- | --- |
| Cannot connect | Use an address Home Assistant can reach, with `http://` or `https://` and the right port. A browser on your PC may reach an address that Home Assistant cannot. |
| The app is in another container | `localhost` usually points to Home Assistant itself. Use the other app's reachable server address or network name. |
| A proxy or sign-in page opens | Use the direct service address. Include the service path when needed. Akurr does not send login details through redirects. |
| HTTPS certificate error | Check the certificate and the name in the URL. Keep **Verify SSL certificate** enabled for a trusted HTTPS connection. |
| Login rejected | Check the key for that exact app. For qBittorrent, test the Web UI username and password. |
| qBittorrent says 403 | Check the Web UI logs for a temporary login block or a proxy error before retrying. |
| Offline or stale data | The last successful result may stay visible. Check the service itself before acting on old data. Other services can keep working. |

**Changed the Jellyfin server address?** Akurr removes linked members' library access when the address changes. Check the new server, then grant library access and link each profile again. Removing Jellyfin also clears the selected Jellystat viewers.

## A tab or button is missing

1. In **Edit card → General**, check which Akurr connection this card uses.
2. Check that the required app is connected. For example, **Playback** uses Jellystat and **Library** on a phone uses Jellyfin.
3. Check **Tab visibility** for that user and **Permissions** for the feature. After an access change, press **Save permissions**.
4. For a missing request button, check [Seerr](REQUESTS.md#a-request-did-not-work). For a missing TV, check the [Jellyfin device list](JELLYFIN.md#my-tv-is-missing). File and transfer controls require an administrator.

## How often does the card update?

| Information | Normal timing |
| --- | --- |
| qBittorrent and manager queues | Every 10 seconds by default. Choose 5–300 seconds under **Reconfigure**. |
| Radarr and Sonarr history | About 30 seconds. Radarr can check sooner for a new download. |
| Manager libraries, Seerr popular pages and Jellystat history | About 2 minutes. Some pages load only when opened. |
| Seerr → My requests | About every 15 seconds while this page is visible and a request is in progress. |
| Releases | About 15 minutes while open. Up to 50 recent releases per indexer for the selected tab, before filters. |
| Jellystat live sessions | About once a second while **Playback → Activity** is visible. |
| Jellystat statistics | Loaded when you open **Playback → Statistics**. Results can be reused for 2 minutes. |

Cards using the same connection share saved results. For a matching download, Akurr uses qBittorrent progress and time remaining. Otherwise it uses the manager's information. On the first check it can look through up to 100 history entries to match download covers. **Activity** displays the latest 20.

Home Assistant also gets small **sensors**, values you can use on other dashboards or in automations. These include connected service count, download and upload speeds in bytes per second, torrent count and the Radarr and Sonarr queue totals. Available sensors depend on the connected apps.

## Optional YAML

Most people can use the card editor. If you prefer YAML, this is a working starting point for one Akurr connection.

```yaml
type: custom:akurr-card
title: Akurr
card_layout: cinema
default_page: overview
show_overview: true
overview_sections:
  now_playing: true
  popular_tv: true
  upload_speed: false
show_popular: true
show_service_status: true
compact: false
theme_mode: akurr
colors:
  accent: '#b2edc6'
```

Set `card_layout` to `cinema` or `classic`. Existing cards without this key keep Classic. New cards created through the visual picker start in Cinema. Switching layouts preserves the selected sections, theme, profiles, TV and access rules. In Cinema, set `recently_added: false` under `overview_sections` to hide the extra library row.

For `default_page` use `overview`, `qbittorrent`, `radarr`, `sonarr`, `seerr`, `jellyfin`, `prowlarr` or `jellystat`. For dashboard colours use `theme_mode: home_assistant`. Existing cards with an `accent` setting keep it in Akurr mode.

You can add these Seerr defaults to the same card. Replace the examples with the profile names and paths Seerr offers.

```yaml
movie_quality_profile: 'HD-1080p'
movie_root_folder: /data/media/movies
tv_quality_profile: 'HD-1080p'
tv_root_folder: /data/media/tv
```

**Skip this block if Home Assistant manages your resources.** If you already manage them in YAML, merge the entry below into your existing `lovelace` resources in `configuration.yaml`. Keep your other resources. Use the version of Akurr you installed in the URL.

```yaml
lovelace:
  resource_mode: yaml
  resources:
    - url: /akurr/akurr-card.js?v=0.2.0-beta.1
      type: module
```

[Home Assistant's resource guide](https://contributors.home-assistant.io/frontend/custom-ui/resources/) explains how to reload the list. Keep server addresses, passwords, private feeds and API keys in the integration settings. They do not belong in card YAML.

## Preview and tests

From the repository folder, build the sample dashboard and installation ZIP.

```sh
python tools/build.py
```

Open `akurr-preview.html` in the generated `outputs` directory beside the repository folder. Switch between **Desktop** and **Phone**. Try the different user roles or simulate an offline app. Use **Edit card → Overview** to switch between Cinema and Classic. Saving remembers these preview settings in this browser when local storage is available. The preview uses sample data and illustrated artwork. An installed card uses artwork from your media services.

Run these checks after building the preview.

```sh
python -m unittest discover -s tests -p "test_*.py" -v
node --test tests/*.test.mjs
python -m compileall -q custom_components tools tests
python tools/verify.py
```

GitHub Actions also runs `python tests/test_homeassistant.py` in a separate Home Assistant container with networking disabled. It checks setup, WebSocket messages, reload and unload. The tests use simulated media services. Use the [live testing checklist](LIVE_TESTING.md) to check a real Home Assistant installation, apps and TVs. Remove private details from any logs or screenshots you share.

Akurr builds on [torrentai](https://github.com/akugiz/torrentai), [qbittorrent-dow](https://github.com/akugiz/qbittorrent-dow), [home-assistant-radarr-sonarr](https://github.com/akugiz/home-assistant-radarr-sonarr) and [seerr-home-assistant-card](https://github.com/akugiz/seerr-home-assistant-card).

[Back to Akurr](../README.md) · [Household profiles and TVs](JELLYFIN.md) · [Requests](REQUESTS.md) · [Downloads and files](DOWNLOADS.md)
