# Akurr

One Home Assistant integration and one bundled dashboard card for **qBittorrent, Radarr, Sonarr, Seerr and Torrent.ai through Prowlarr**.

**Akurr is an early release.** The preview uses sample data, and the automated checks use simulated services.

The desktop card has a service sidebar and a single main workspace. Narrow cards and phones use bottom navigation. The layout responds to the card's actual width, including inside Home Assistant's dashboard columns.

## Install with HACS

1. In Home Assistant, open **HACS → ⋮ → Custom repositories**.
2. Add `https://github.com/akugiz/akurr-media-stack` as an **Integration**.
3. Open **Akurr** in HACS, download it, and restart Home Assistant. The install includes the dashboard card.
4. Open **Settings → Devices & services → Add integration → Akurr**. Choose your services and enter the addresses that Home Assistant can reach.
5. Add **Akurr** from the dashboard card picker. Use a **Panel (1 card)** view for the full desktop layout. Refresh the browser if the card is missing from the picker.

For a manual install, download the repository ZIP from **Code → Download ZIP** and copy `custom_components/akurr` into Home Assistant's `/config/custom_components/`. Restart Home Assistant and continue at step 4.

The Akurr integration icon appears in **Settings → Devices & services** on Home Assistant 2026.3 or later.

If you edit cards in YAML, use this configuration.

```yaml
type: custom:akurr-card
title: Akurr
default_page: overview
show_popular: true
show_service_status: true
theme_mode: akurr
colors:
  accent: '#b2edc6'
```

The integration registers the JavaScript resource automatically in Lovelace storage mode. If you manage resources in YAML, add this module to your existing `lovelace` configuration.

```yaml
lovelace:
  resources:
    - url: /akurr/akurr-card.js?v=0.1.61
      type: module
```

## Card appearance

Open **Edit card → Appearance → Theme**. **Home Assistant theme** follows the colours currently applied to the dashboard. **Akurr colours** uses the built-in palette and lets you edit surfaces, text, highlights, status colours, artwork placeholders, and overlays. Use a colour picker or enter a six-digit hex value. You can reset individual colours or the full palette. Your edits are saved with the card and restored when you switch back to Akurr colours.

For YAML cards, use `theme_mode: home_assistant` to follow the dashboard's theme. Use `theme_mode: akurr` and a `colors` mapping to save your own palette. Existing cards with an `accent` setting keep that colour in Akurr mode.

## Seerr request defaults

In **Edit card → Seerr**, choose a quality profile and root folder under **Movie defaults (Radarr)** and **TV defaults (Sonarr)**. These settings apply to this card. Each new request starts with your choices, and you can change them for that request before sending. If a saved choice is unavailable on the selected Seerr server, that field uses **Seerr default**. The account configured in Seerr needs **Advanced Requests**, **Manage Requests**, or administrator access to use custom profiles or folders.

YAML users can set the same defaults using the exact names and paths from their Seerr servers.

```yaml
movie_quality_profile: 'HD-1080p'
movie_root_folder: /data/media/movies
tv_quality_profile: 'HD-1080p'
tv_root_folder: /data/media/tv
```

## Your connections

| Service | What to enter | Used for |
| --- | --- | --- |
| qBittorrent | Web UI base URL, username and password | Transfer totals, per-torrent speeds, progress, ETA, ratio, pause, resume and delete |
| Radarr | Base URL and API key from Settings → General | Movie library, missing items, queue, history, release search and grabs |
| Sonarr | Base URL and API key from Settings → General | Series library, missing series, episode picker, queue, history and release grabs |
| Seerr | Base URL and API key; optional numeric Seerr user ID | Popular titles, search, details, ratings, quality/folder choices, season and 4K requests |
| Prowlarr | Base URL, API key and numeric Torrent.ai/Torrent.LT indexer ID | Movie, TV and animation feeds with LT and native tracker category filters |
| Jellystat 1.x | Base URL and a Jellystat API key | Live Jellyfin streams and recent watch history |
| Jellyfin | Server base URL and a key from Jellyfin Dashboard → API Keys | Browse movies and TV shows, continue watching, and control playback in a connected Jellyfin app |

The Prowlarr indexer ID is the number immediately before `/api` in its copied Torznab feed URL. Enter the base server URL separately; do not paste a private feed URL into the card.

For an existing reverse proxy, include its service path, for example `https://example.test/radarr`. The supplied URL must reach the service directly rather than redirecting to another URL or an interactive sign-in page.

Use **Akurr → ⋮ → Reconfigure** to edit the name, refresh interval and connections. A blank optional secret field keeps the existing value. Deselect a service to remove its connection. If you have multiple Akurr connections, choose one under **Edit card → General**.

## Permissions

Sign in as a Home Assistant administrator and open **Edit card → Permissions**. Select the Home Assistant users for each connected service, then press **Save permissions**. To revoke access, uncheck the user and save again. An empty group gives access only to administrators.

| Permission | What selected users can do |
|---|---|
| Seerr requests | Request movies and TV seasons, including from Torrent.ai, and see the shared Seerr request history. |
| Jellyfin library | Browse movies, series and episodes. |
| Household TVs & profiles | Browse the linked profile’s libraries and Continue Watching. Optionally pair a TV for playback and remote controls. |
| Playback | See personal live streams and history in Jellystat. With Jellyfin connected, each non-admin needs a linked profile. |

Akurr keeps the users selected in earlier versions. **Save permissions** updates the selected connection immediately, including other cards using it. Cancelling the dashboard editor afterwards leaves those permissions in place. Use **Tab visibility** to show or hide tabs on just one card.

## Jellyfin library and Play on TV

1. In **Settings → Devices & services → Akurr → Reconfigure**, enable **Jellyfin (Library & Play on TV)**. Enter the Jellyfin server URL and an API key from **Jellyfin Dashboard → API Keys**. If Jellyfin is already connected in Akurr, open the new **Jellyfin** tab.
2. Open the Jellyfin app on the TV and sign in to that server. In **Edit card → Jellyfin → Play on TV**, select the TV under **Jellyfin device**. Use **Refresh devices** after opening the app.
3. If you've paired an LG webOS or Samsung TV, select it and its Jellyfin app source if available in the same card settings. From standby, Akurr uses the TV's Home Assistant power action, waits for the TV to finish starting, and opens the selected source. Verify that the TV's **Turn on** button in Home Assistant works with your Wake on LAN automation.
4. Open a movie in the **Jellyfin** tab and press **Play on TV**, or choose **TV shows**, open a series and pick an episode. Shows imported by Sonarr appear here after Jellyfin scans the TV library. You can also play downloaded movies from **Radarr → Library** or **Discover**. If those tabs find several copies in Jellyfin, choose the one you want.

In **Edit card → Jellyfin → Play on TV**, use **Wake TV when playing** to control automatic power-on. With wake enabled, choose a **Wake automation** such as **Wake LG TV**. Akurr runs the enabled automation with its conditions checked. Choose **Use TV power action** to send Home Assistant's usual power-on request to your paired TV. For other TVs, choose an automation that turns on the TV and opens Jellyfin.

Use **All movies** to browse the full catalogue. Search by title, or open **Filters** to choose a Jellyfin library, genre or sort order. Select **Recently added** above the results to see the newest additions first. It works with your current search and filters. Select it again to return to your chosen sort order. Open a movie poster for the synopsis, genres, runtime, age rating, director, and cast. The popup shows the actual file size reported by Jellyfin, along with available video, audio, and subtitle information. Movies with multiple stored versions show each file's size and format. Akurr also shows available ratings from connected Seerr and Radarr services when the Jellyfin movie has a TMDB ID.

Open a Jellyfin series for its cast, creators, available ratings, and episode runtimes. Select a season to see the file sizes for its episodes when Jellyfin reports them. On phones, use **Info** and **Episodes** to switch between the series details and the episode list.

Under **Edit card → Jellyfin → Library categories**, customize the shortcuts above the library. You can add, rename, reorder, and remove shortcuts. Each shortcut can filter by library, genre, or both. These settings are saved with that card.

Administrators can browse the library by default. Choose **Edit card → Permissions → Jellyfin library** to share library access with other Home Assistant accounts. The **Tab visibility** setting controls whether the tab appears on an individual card. Play on TV requires a Jellyfin app that supports remote playback.

### One card for multiple Jellyfin profiles

Each person signs into Home Assistant with their own account. Administrators keep the card’s existing TV and Continue Watching settings.

1. As an administrator, open **Edit card → Permissions** and check the member under **Jellyfin library**.
2. Under **Household TVs & profiles**, select their **Home Assistant user**, then their **Jellyfin profile**. Akurr shows the profile ID and saves it for that Home Assistant account across cards on the same connection. No password or TV connection is needed.
3. Leave **Jellyfin device** on **No TV access** to keep browsing and Continue Watching without a remote. If the member also wants personal streams and viewing history, check **Playback**.
4. Press **Save permissions**. Check **Movies** and **TV shows** from the member’s account.

For example, if the Jellyfin user can access only **Filmai Lietuviski** and **Serialai Lietuviskai**, those are the libraries Akurr should show. **All movies** and **All TV shows** use that user's permissions too. Linked profiles use categories from Jellyfin in place of shared shortcuts. This controls the Jellyfin tab and progress. Other services such as Seerr have separate permissions.

**Shared library · all titles** gives access to the full shared catalogue and clears the profile and TV link. Uncheck **Jellyfin library** to remove access entirely. Changing the server address removes linked members’ library access until you link them again.

### Optional TV setup

Open Jellyfin on the member's TV, sign into their profile and leave the app open. In **Household TVs & profiles**, select the member, press **Refresh profiles and devices**, then choose the **Jellyfin device**. Select **TV in Home Assistant** for power and volume. Under **Open Jellyfin**, select an available Jellyfin source, an automation that wakes the TV and launches Jellyfin, or manual startup. Save permissions.

Akurr checks the TV session's Jellyfin profile before sending playback commands. If a different profile is active, switch profiles on the TV and try again. Choosing **No TV access** removes the remote and keeps the linked profile.

**Samsung Tizen** — Enable network wake on the TV and test power in the [Samsung Smart TV integration](https://www.home-assistant.io/integrations/samsungtv/). Some TVs only expose TV and HDMI inputs. If Jellyfin is missing from **Jellyfin device** even when it is open, confirm the app is connected to this server and supports remote playback.

### Continue Watching and remote controls

In **Edit card → Jellyfin → Continue Watching**, choose the Jellyfin profile you use on the TV. Home Assistant administrators can see its in-progress movies and episodes on **Overview** and **Jellyfin**. Open a title and select **Resume on TV** to start from its saved position. A series can also show **Play next episode** for the selected profile.

**Now playing** appears above **Continue Watching** when the selected TV is playing. The same remote is available in the active title's details dialog.

- Tap **■ Stop** at the top right to end the current movie or episode and leave the TV on. On the narrowest cards, the button shows just the square. The remote closes when Jellyfin reports that playback has ended.
- Tap the centre button to pause or resume. The curved arrows skip by the number of seconds inside them. Drag the timeline to seek when the TV app supports it.
- For TV shows, the outer **Previous** and **Next** buttons play the adjacent available episode, including across seasons. On phones, look for the triangle and vertical bar at either end of the row.
- Tap the speaker to mute or unmute. The volume slider and **−** and **+** controls appear when supported. On phones, volume sits below playback.
- Tap the TV name or playback method to expand **Stream details** for the Jellyfin user, app, video and audio formats, bitrate and transcode reasons when available.

Configure the admin remote under **Edit card → Jellyfin → Play on TV**. The volume controls use the selected TV by default. Choose **TV volume device** to control a different Home Assistant media player, such as a soundbar. Household members use the TV paired to their account, subject to Home Assistant's entity permissions. **Skip back (seconds)** and **Skip forward (seconds)** default to 10 seconds back and 30 seconds forward.

## Phone notifications

Open **Settings → Devices & services → Akurr → Configure** and select the phones that should receive alerts. Use **Movies ready** and **Episodes ready** to choose which alerts each selected phone gets. The phones must have the Home Assistant Companion App connected and notifications enabled.

Akurr checks Radarr and Sonarr for successful imports about once a minute. It also checks for previously missing files that appear during a library scan. Alerts run through Home Assistant while the dashboard is closed, and several titles found in one check are grouped.

Expand the phone notification to see the movie or series cover when it is available. A grouped alert includes the cover when the titles share one.

## Pages and actions

| Page | What you can do |
| --- | --- |
| Overview | Transfer statistics, free space on the qBittorrent download drive, combined queue count, active transfers, recent imports and popular movies |
| qBittorrent | Movie and TV covers, title and filename filters, speeds, progress, ETA, ratios, pause/resume, torrent deletion and lifetime traffic totals |
| Radarr | Activity, movie library, downloaded file paths and formats, individual file deletion, and manual release search |
| Sonarr | Activity, series library, downloaded episode file details, missing/unmonitored/upcoming views and manual release search for whole seasons or individual episodes |
| Seerr | Search, popular movies and shows, title details, ratings, season selection, quality profiles, root folders and 4K requests |
| Jellyfin | Movies, TV shows, season and episode browsing, filters, movie category shortcuts, Continue Watching and Play on TV |
| Torrent.ai | Movie/TV/Animacija feeds, Open in Seerr, seeder counts, details links, copy title, LT and tracker category filters, optional exact release grabs |
| Playback | Current title and device, playback position, cover art, individual audio and video modes, stream bitrate, encoder speed, and recent watch history |

In **Torrent.ai → Open in Seerr**, review the matched title, choose a quality profile and root folder, then select **Send request** or **Request more**. For TV, check the seasons before submitting. Akurr preselects only the season in the release name if it is available to request. If the title is unclear, choose a match or edit the search. **Change title** returns to the results. Closing the window keeps your feed filters.

Seerr requests a movie or full seasons. Radarr or Sonarr chooses the file using its settings. The **Lithuanian only** filter applies to the feed. To request Lithuanian audio, choose a profile configured for that language.

For an already monitored title, administrators can choose **Tracker categories & options → Release action → Grab exact release**. This sends the selected release directly to the manager, which may decline it under its monitoring, quality or language rules. For animation, choose Radarr for movies or Sonarr for series. Returning to the tab restores **Open in Seerr**. Installations without Seerr retain direct grabs.

In **Radarr → Library**, open a movie to find **Play on TV** (when available), **Edit movie** and **Find releases** together under the overview. In **Find releases**, sort by seeders or manager order and choose which indexers to show.

Under **Downloaded files**, check the quality, size, video and audio or choose **Import replacement**. Expand **File details** to see the filename, subtitles and Radarr path. **Delete file** asks you to confirm the individual file before Radarr removes it. The movie stays in your library.

Open a movie in **Radarr → Library** or a series in **Sonarr → Library** to see its **Quality profile** and **Folder** below the title. The folder name comes from the assigned root folder, such as **Movies**, **TV** or **Animation**. Hover over the folder to see the full root path. Akurr shows **Unavailable** for missing values.

In **Sonarr → Library → Downloaded files**, choose a season and episode to check the file's quality, size, video, audio, languages and date added. Expand **File details** for the filename, subtitles and Sonarr path. The section lists downloaded episodes only. A shared file shows all its episode numbers and counts once toward the total size. These details are read-only.

Home Assistant administrators can select **Edit movie** or **Edit series** to change the **Root folder** and **Quality profile**. Sonarr changes apply to the entire series. Changing only the profile leaves files in place.

For a new root, check the current and new paths. Akurr keeps the title's folder name. Choose **Move movie files** or **Move all seasons and files** to have the manager move them in the background. Choose **Update the path only** if you already moved the files or there are no files to move. Files left at the old location can appear missing. Save to confirm.

Use **Recently added** above the Radarr and Sonarr library results to see the newest additions first with your current filters. Select it again to return to your chosen sort order.

In **Radarr → Activity**, a movie can appear as **Downloading · Waiting for Radarr** as soon as its recent grab and an active qBittorrent download share the same torrent hash. Akurr replaces this read-only row with the regular queue entry when Radarr reports it. Only confirmed queue entries have import or replacement controls.

In **Radarr → Activity**, select **Import** beside a movie that is **Waiting to import** or **Import blocked**. Akurr shows the file, its quality, and any reason Radarr gives for holding it. Select **Review import** or **Review replacement** and confirm. If the movie already has a library file, **Import and replace** replaces that copy, including when you choose a lower-quality release. These actions require a Home Assistant administrator.

Select **Find another release** beside a queued movie. The current download shows its progress, quality and connected seeders when qBittorrent reports them. The releases below show seeder counts reported by indexers. Filter by **Quality** or indexer and sort by seeders to find another version.

- **Download separately** sends the new release to Radarr and keeps the original download.
- **Replace…** opens a review. Confirm **Grab & replace** to switch. Akurr checks that Radarr grabbed a different release for the same movie before asking it to remove the old download and its partial files. Progress does not transfer. If the original finishes during the switch or Akurr cannot verify the new download, check **Activity** before trying again.

**Grab & replace** also works when you already have the movie file. Your current file stays available during the download. If Radarr holds the finished copy for review, reopen the movie and choose **Import replacement**. Confirm the finished file to submit it through Radarr's manual import.

In **Sonarr → Activity**, administrators can select **Find another release** beside an active download. When the torrent hash matches qBittorrent, the queue shows the number of connected seeders. The search results show the seed counts reported by indexers, with the highest first. Use **Quality** to narrow the results.

**Shared download** means several episodes belong to one download. These rows start on **Season packs**. To get just one episode, choose **This episode → Download separately** and the original download stays in place. To switch releases, choose **Replace…**, review the affected episodes, then confirm **Grab & replace**. Akurr only offers replacement for the same set of episodes. It asks Sonarr to remove the old download and its partial files after verifying the new grab for all those episodes. If Akurr cannot confirm the switch, check Sonarr Activity before trying again.

In **Sonarr → Library**, open a series and select **Find releases**. Choose a season, then use **Search full season** for season packs or **Search episode** beside an episode. **Release type** lets you see other results from Sonarr, and the seeder sort and indexer filters work for both searches.

For an episode you already have, use **Grab & replace** to compare the current quality with the new release. For a season pack, the review shows how many episodes will be replaced and how many will be added. Akurr offers replacement when Sonarr matches the exact episode or the entire selected season and no existing file is shared with another episode outside that selection.

Confirming requests the new release through Sonarr. The existing files stay available during the download and your quality profile stays unchanged. If Sonarr holds a completed replacement for a quality downgrade, open **Sonarr → Activity → Import replacement**. Check the listed episodes, files and quality before confirming **Import and replace**. For uncertain matches or other import problems, review the download in Sonarr itself.

In **Radarr** and **Sonarr**, the row below **Activity**, **Library**, and **Missing** shows accessible root folders with at least one assigned movie or series. Titles count even before they download. Select a shortcut from Activity to open the filtered Library. In Missing, Unmonitored, or Upcoming, shortcuts filter the current view.

After a folder rename, refresh Akurr or leave the Radarr or Sonarr page open for its periodic refresh. When the old folder is empty, its tab disappears. If it was selected, the card returns to **All**. Titles under retired or unavailable paths stay in the library. If both folders still have titles, both tabs remain.

Open **Edit card → Radarr library categories** or **Sonarr library categories** to add, rename, reorder, or remove shortcuts. A shortcut can use a folder, a genre, or both. For a saved shortcut pointing to an old folder, select the new folder in the editor. **Use automatic categories** restores the current folder shortcuts. Removing a shortcut leaves your files and manager settings unchanged.

Choose a folder from the category row. Use **Filters** beside the library search to narrow that category by download status, monitoring, year, or genre. Sort by title, release year, or recently added. **Reset filters** keeps your category selected. Choose **All movies** or **All TV shows** to browse across folders. Akurr remembers your selections separately for movies and TV while you use the card.

In **Discover**, movie posters and details show **Downloaded** when Radarr has imported a file or Seerr reports the movie available. **In progress** follows the movie's queue percentage, including matching qBittorrent updates. The badges update with the card's live Radarr data.

Open **Discover → Requests** (desktop **Seerr → Requests**) to find earlier requests from the configured Seerr account. Switch to **TV shows** or **Movies**, filter by status, or sort by newest, oldest or recently updated. Tap a title for details. Use the refresh button to check changes made in Seerr.

To get another season without searching again, tap **Request more** on a show. When Season 1 is processing, Akurr selects just Season 2 if it is next. Review the seasons, quality profile and folder, then tap **Request more** in the dialog to send. Standard and 4K have separate season lists. The request list refreshes after submission.

Open any title in **Discover** for genres, runtime, age rating, director or creators, and up to six cast members with their roles and portraits where available. TV shows can include episode length and the number of seasons and episodes. The details label TMDB, Rotten Tomatoes critics and audience, and IMDb movie scores separately when Seerr provides them.

Select **Watch trailer** below the synopsis to open a movie or TV trailer on YouTube in a new tab. If Seerr has no usable YouTube trailer, **Find trailer** searches YouTube for the title, year and media type. Your request options stay open in Akurr.

With Radarr connected, Discover also checks its metadata for the exact movie by TMDB ID. This can fill in IMDb and Rotten Tomatoes scores and add Metacritic and Trakt scores. The lookup works for movies you have yet to add to Radarr. Each score is displayed when a provider returns it for the title.

Select a rating tile to open the provider in a new tab. Direct movie and TV links use matching IDs or provider pages when available. Other tiles open the provider's title search.

Select **Explore** on either popular shelf to browse a grid of Seerr's popular titles. Choose **All** to mix movies and TV shows, or use the separate media tabs. **Filters** opens status, year and sort options. Select **Back to Discover** to return to both popular shelves.

Use **Previous** and **Next** to browse the grid. In **Edit card → Seerr → Explore pages**, choose **Titles per page** (1–48) and **Maximum pages** (1–10). The defaults are 12 titles per page and up to 5 pages. Explore loads extra popular titles from Seerr and applies your filters and sort order before paginating. A filter may leave fewer pages.

Use the **X** in a search field to clear the search or filter. Clearing Discover also clears the search in the top bar and returns to browsing.

To add **Playback**, open **Akurr → Reconfigure** and select **Jellystat (Playback)**. Use the Jellystat base URL reachable by Home Assistant and a key from Jellystat's settings. Home Assistant administrators can see Playback by default. Choose other viewers under **Edit card → Permissions → Playback**.

With Jellyfin connected, administrators see the household view. Other viewers see only streams and watch history matching their linked Jellyfin user ID. Without a linked profile, the tab stays hidden for that viewer. Continue Watching is independent of this checkbox. Jellystat-only installations share household activity with selected viewers. If you remove Jellyfin, reselect any viewers who should have that shared access.

**Now playing** shows which video and audio tracks are direct or transcoding. When Jellyfin provides the details, Akurr shows the source and output formats, bitrate, processing speed in frames per second, and transcode reasons. A paused stream shows the last reported speed. Cover art is loaded from Jellystat for current sessions and recent plays.

Under **Edit card → Tab visibility**, choose **Everyone**, **Admins only**, **Selected users**, or **Hidden** for each tab. Use the account checkboxes to choose individual Home Assistant users. The rules apply to this card's tabs, shortcuts and Overview panels. Making a tab visible does not grant permission to use restricted actions.

Only Home Assistant administrators can pause, resume or delete torrents, grab releases, edit movie and series settings, delete Radarr files and force a refresh of all services. Signed-in Home Assistant users can browse titles in Discover. Grant request access under **Edit card → Permissions → Seerr requests**.

**Downloads** and **Downloading now** show movie and series covers when a torrent hash matches a Radarr or Sonarr queue entry or recent history record. Akurr checks up to 100 history records on the first read and keeps matches while the torrent stays listed. Unmatched torrents and unavailable images show a placeholder. No extra API key is needed.

In **Downloads**, filter by title or original filename. Use the round button to pause or resume a transfer. Tap the cover or title to expand the full filename, speeds, ratio, seeds, peers and **Delete torrent**. Time remaining appears only for incomplete downloads with a known estimate.

Use **Select** to pick several torrents. **Select all shown** selects the torrents that match your current filters. Choose **Pause**, **Resume** or **Delete** for the group. Your selections stay checked when you change filters or pause and resume. Review the selected names before confirming deletion. Downloaded files stay on disk unless you choose **Also delete downloaded files**.

Addresses and API keys stay in the integration configuration on the Home Assistant server. Browser messages contain display data and short-lived release selection tokens. Authenticated requests do not forward credentials through HTTP redirects. Public cover images are loaded from their image providers.

## Refreshes and failure handling

- qBittorrent, Radarr and Sonarr queues update together every 10 seconds by default. You can set the refresh interval from 5 to 300 seconds.
- Active downloads use qBittorrent progress and time remaining when the torrent hash matches. If qBittorrent is offline or the hash is missing, Akurr uses the manager's data. Radarr and Sonarr handle imports as usual.
- Akurr caches recent history for 30 seconds and checks Radarr history sooner for downloads missing from its queue. Libraries are cached for 2 minutes. With Seerr connected, Akurr also checks the Radarr library when a movie leaves the queue.
- Seerr discovery pages are cached for 2 minutes and fetched as Explore needs them. Torrent.ai feed pages refresh every 15 minutes, up to 50 entries per category.
- **Now playing** checks Jellystat every second while the Playback tab is visible. Recent watch history is cached for 2 minutes.
- All cards share the same integration cache. An unavailable service is marked offline, while other services keep working. Existing cached data remains visible with a stale warning.
- Small HA sensors expose connected-service count, download/upload speeds, torrent count and manager queue totals. Full libraries are not copied into sensor state attributes.

## Preview and development

Generate the sample-data preview and install ZIP from the repository root.

```sh
python tools/build.py
```

Open `akurr-preview.html` from the generated `outputs` folder. Switch between Desktop and Phone to compare the layouts, or try different user permissions.

Run the isolated tests from the same directory.

```sh
python -m unittest discover -s tests -p test_backend.py -v
node --test tests/frontend.test.mjs
python -m compileall -q custom_components tools tests
```

Backend tests use fake HTTP transports and a loop without network sockets; they check request construction, credential filtering, qBittorrent 4/5 controls, session renewal, Seerr seasons, tracker parsing and manager release selection. They do not prove compatibility with a running Home Assistant. See [the live check list](docs/LIVE_TESTING.md) for the next installation checks.

## Initial scope and known gaps

This first version connects one instance of each service per Akurr entry. It does not import the four old integrations' saved secrets automatically. Enter the connections once in the new setup.

The old integrations and cards can remain installed while you test this one. This package does not modify them or change existing torrents, libraries or download rules during setup.

The Sonarr Missing view lists series whose reported monitored episode totals have a shortfall; the episode picker shows individual episodes. Unknown or absent air dates cannot always be classified as upcoming. Manager history is the latest 20 records. Torrent status counts cover the complete qBittorrent list; library filters operate on the full manager response.

Future extensions include NAS volume inventory, historical transfer metrics, multiple language editions and per-request Seerr server selection.

Built from the ideas and existing work in [torrentai](https://github.com/akugiz/torrentai), [qbittorrent-dow](https://github.com/akugiz/qbittorrent-dow), [home-assistant-radarr-sonarr](https://github.com/akugiz/home-assistant-radarr-sonarr) and [seerr-home-assistant-card](https://github.com/akugiz/seerr-home-assistant-card). MIT license.
