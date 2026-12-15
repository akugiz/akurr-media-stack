# Changes

## 0.2.0-beta.1 (preview)

- Choose **Cinema** or **Classic** in **Edit card → Overview → Card layout**. Existing cards keep Classic. Cards added through the visual picker start in Cinema.
- Cinema adds a large Continue Watching section, Recently added movies and shows, a My requests shortcut and a shorter phone menu.
- Compare both layouts in the standalone preview with sample data.

## 0.1.75

- An invalid queue, history or torrent response now affects only that service. Offline services show when they last updated. Overview distinguishes missing data from an empty queue.
- Switching servers clears old searches and dialogs. Open dashboards reconnect automatically after you reconfigure Akurr.
- Only configured services appear in navigation. With Jellyfin alone, use **Open Library** or search from Overview.
- Radarr movies already queued or downloaded no longer offer duplicate standard requests. The 4K option stays separate. **My requests** keeps checking partially available shows and stops polling finished items.
- Missing artwork retries automatically. Jellyfin refreshes expiring posters without losing your page.
- Android volume controls recover from temporary errors. Changing the administrator’s Jellyfin device clears the previous TV, volume and wake settings.
- Release archives now include only the listed project files. Automated checks cover Home Assistant setup and reload, service failures, the card and packaging.

## 0.1.74

- 🏠 Open **Edit card → Overview** to show or hide the **Overview** tab (**Home** on a phone). Your choices stay saved when the tab is off.
- ☑️ Pick from 12 sections. You can now include **Now playing**, **Fresh releases** and **Popular TV shows**. Each person sees only the services they can access.
- 🎬 Resume a movie or episode from the first row. See speeds and storage together, then tap a recent event to open Radarr or Sonarr. An empty download list takes up one line.

## 0.1.73

- ✨ **Torrent.ai** is now **Releases**. Your existing indexer stays selected. Open **Edit card → Releases → Add indexer** to choose more sources from Prowlarr.
- ☑️ Pick **Movies**, **TV shows** and **Animation**. Choose categories separately for each indexer. Save a different selection on each card.
- 🌍 Filter new releases by indexer or language. Each row shows its source. If one indexer fails, you can still browse the others.

## 0.1.72

- 🔎 In **Movies** or **TV**, open **Activity** and tap **Release details** under a movie or episode. See the indexer and languages for downloads and recent history. The details stay open as progress updates.

## 0.1.71

- 🍿 Open **Discover → My requests** to follow your new Akurr requests. See approval, download progress, import and Jellyfin availability. The card shows the percentage, size and time left when available.
- 📺 Tap **Play on my TV** for a ready movie or **Choose episode** for a show. Akurr checks the linked Jellyfin library and uses your assigned TV.
- 🔒 Members see their own new requests here. Administrators keep the shared Seerr history under **All requests**.

## 0.1.70

- 📊 Open **Playback → Statistics** for watch time, plays, top titles, devices and playback methods. Choose today, 7 days or 30 days.
- 👥 Administrators can tap a viewer to see what they watched. Members with Playback access and a linked Jellyfin profile see their own statistics.
- ⏱️ **Activity** highlights who is watching and how much time is left.

## 0.1.69

- 🎬 Tap **Watch trailer** in **Seerr → Requests** or when choosing seasons. You can also watch trailers from movie and series details in **Jellyfin**.
- If Seerr has no direct link, tap **Find trailer** to search YouTube. Your TV keeps playing.

## 0.1.68

- ⚠️ See why Sonarr or Radarr flagged a movie, season pack or episode. Tap **Download** and then **Download anyway** to send the chosen release to the manager, even for **Unknown Series** or **Unknown Movie**.
- Unconfirmed matches can download separately. Akurr explains when a release matches a different title, season or episode, and keeps replacement controls limited to verified matches.

## 0.1.67

- ⏮️ Use the buttons beside Pause on the Android player to jump **−10 s / +10 s**. For shows, you can still choose **Previous / next episode** in the card settings.
- 🎬 The second line shows **Direct Play**, **Direct Stream** or **Transcoding** when Jellyfin reports it. Episode details stay hidden in **Controls only** mode.
- 🔊 Pair your TV for volume control. For extra **Vol − / Vol +** buttons in a silent notification, choose your phone under [On-screen volume buttons](docs/JELLYFIN.md#android-media-controls). This starts off for everyone.

## 0.1.66

- 📱 Control Jellyfin on your TV from the [Home Assistant Android app](docs/JELLYFIN.md#android-media-controls). Each person can add their own player. Supported phones also show controls on the lock screen.
- In **Edit card → Permissions → Household TVs & profiles**, set **Phone player** to **Controls only** or **Title and poster**. Players start off. Only the assigned account can control its player.

## 0.1.65

- 🔔 Choose a phone for each household member under **Edit card → Permissions → Household TVs & profiles**. Send alerts for new movies, TV episodes or both in their Jellyfin library.
- The first scan skips existing titles. Personal alerts work without a TV. Assigning a phone removes it from shared Radarr and Sonarr alerts on that connection.

## 0.1.64

- Turn off a paired TV from **Jellyfin → Now playing**. Tap the power button next to **Stop**, check the TV name, then choose **Cancel** or **Turn off**.
- The power button uses the paired TV for the current household member. **Stop** still ends playback and leaves the TV on.

## 0.1.63

- Tap **Audio & subtitles** below the volume controls to change audio, choose subtitles or turn them off. Close the row to keep the player compact.
- Each menu uses the tracks in the current movie or episode. The card checks the assigned TV and profile, then waits for Jellyfin to confirm the change.

## 0.1.62

- Switch audio tracks in **Jellyfin → Now playing** for movies and episodes with multiple tracks. The menu shows the tracks from the file playing on your TV.
- Check the assigned TV, profile and current file before sending a change. If the TV app cannot switch tracks remotely, the card explains where to change them.

## 0.1.61

- Link Home Assistant users to Jellyfin profiles under **Permissions → Household TVs & profiles**. The profile ID, individual library categories and Continue Watching work with **No TV access**.
- Keep the profile when changing or removing a TV. Use Jellyfin’s own per-user libraries for movie and series browsing.
- With Jellyfin connected, restrict the Playback tab to a linked member’s streams, history and posters. Administrators keep the household view. Existing non-admin Playback viewers need a linked profile to see the tab.

## 0.1.60

- Assign a Jellyfin device and profile per Home Assistant account under **Edit card → Permissions → Household TVs**. Use one dashboard with individual playback, watch progress and TV remotes.
- Check the assigned TV and active Jellyfin profile before sending a playback command. Keep the admin TV settings and Jellystat viewing permissions separate.
- Support paired Samsung TVs alongside LG webOS. Choose an available app source, a Home Assistant launch automation or manual app startup.

## 0.1.59

- Manage Seerr requests, Jellyfin library access and Playback viewers under **Edit card → Permissions**. Home Assistant administrators can save changes across all cards using that Akurr connection. Existing selections carry over.
- Update open cards when access changes, including the request form on an open movie or series.

## 0.1.58

- Hide empty, retired and inaccessible folders from Radarr and Sonarr tabs. Keep all movies and shows in the library when folders change.
- Refresh folder tabs while the page is open. If a selected tab disappears, return to **All**. Saved shortcuts stay editable so you can select the new folder.

## 0.1.57

- Show **Folder** beside **Quality profile** for movies and series.
- Choose a season and episode in **Sonarr → Library → Downloaded files** to review file details. Shared files count once toward the series total.

## 0.1.56

- Open a movie or show from **Torrent.ai** in the Seerr request form. Review the title, profile, folder and TV seasons before sending. Use **Change title** to search again without leaving the feed.
- Keep **Copy title** beside the request button on phones. Administrators can still select **Grab exact release** under **Tracker categories & options** for monitored titles.

## 0.1.55

- Give **Radarr → Activity → Find another release** the same **Replace…** and **Download separately** choices as Sonarr. Show connected seeders, filter by quality and hide releases already in the movie queue.
- Recheck the selected download before removal. Keep it if it finishes during the switch or Radarr cannot verify one distinct new download.

## 0.1.54

- Add **Grab & replace** to Sonarr Library searches for downloaded episodes and full seasons. Compare qualities and see how many episodes a pack will replace or add before confirming.
- Keep current files available during the download. Review eligible quality downgrades under **Sonarr → Activity → Import replacement**. Akurr checks the download and existing files again before submitting the import.

## 0.1.53

- Add **Find another release** to active Sonarr queue rows. Compare seeders, filter by quality, and search for the episode or a season pack.
- Show connected seeders when qBittorrent matches the torrent. Mark shared downloads and verify every affected episode before removing a replaced download.

## 0.1.52

- Add **Discover → Requests** with Seerr request history, posters, seasons, profiles, status filters and sorting.
- Open **Request more** directly from a show, review the next season and send without searching again. Refresh the list after sending.

## 0.1.51

- Fix Seerr TV requests when an earlier season is pending or processing. **Request more** starts with only the next unrequested season selected.
- Keep standard and 4K season choices separate. Remove submitted seasons from the open dialog and keep the remaining choices available.

## 0.1.50

- Add Radarr and Sonarr cover art to qBittorrent transfers in Downloads and Overview, with a fallback icon for unmatched torrents.
- Group the filter and selection controls, simplify transfer names and show time remaining only during downloads.
- Keep pause and resume beside each title. Expand a transfer for the full filename, detailed stats and Delete torrent.

## 0.1.49

- Group movie and series actions under the overview. On phones, give Play on TV its own row and align Edit and Find releases side by side.
- Keep quality and size visible. Put Import replacement with the downloaded files and move long paths, subtitles and Delete file into expandable File details.

## 0.1.48

- Show the assigned quality profile in Radarr movie and Sonarr series details, including titles with no downloaded file.

## 0.1.47

- Let Home Assistant administrators change a movie's or series' root folder and quality profile in the Radarr and Sonarr library dialogs.
- Preview the destination and choose whether the manager should move the files. Check for changed settings before saving.

## 0.1.46

- Refresh Radarr and Sonarr queues on each download poll and use matching qBittorrent progress and time remaining.
- Show a read-only movie row when a recent Radarr grab is already downloading in qBittorrent. The confirmed queue row takes over automatically.

## 0.1.45

- Add Watch trailer to Seerr movie and TV details. When no direct trailer is available, Find trailer opens a YouTube search.

## 0.1.44

- Remove the duplicate Folder dropdown from Radarr and Sonarr filters. Category tabs stay selected when you reset filters and no longer increase the filter count.

## 0.1.43

- Add a Stop button to the Jellyfin remote for movies and episodes. The TV stays on.

## 0.1.42

- Simplify the Jellyfin TV remote with one row of playback controls, a timeline with elapsed and total time, and separate volume controls on phones.
- Keep the TV and playback method visible. Expand Stream details to see video, audio and transcoding information.

## 0.1.41

- Add previous and next episode controls to Jellyfin TV playback.
- Show rich Jellyfin series details and episode file sizes, with Info and Episodes tabs on narrow screens.

## 0.1.40

- Expand Jellyfin movie details with cast, directors, and available Seerr and Radarr ratings.
- Show actual movie file sizes and formats for each version, including in Continue Watching.

## 0.1.39

- Import waiting Radarr downloads directly from Activity. Show why Radarr held the download and confirm any library file replacement.

## 0.1.38

- Add Radarr and Sonarr category shortcuts below the view tabs, with defaults from each service's root folders.
- Customize folder and genre shortcuts in the card editor.

## 0.1.37

- Make the desktop TV player more compact and highlight direct playback.
- Set independent skip-back and skip-forward durations in the card editor.

## 0.1.36

- Add a Recently added button to Radarr and Sonarr library views.
- Open a targeted replacement search from a movie in Radarr's download queue.
- Filter the release picker using indexer buttons.

## 0.1.35

- Pause and resume multiple torrents together in Downloads.

## 0.1.34

- Select and delete multiple torrents together in Downloads.

## 0.1.33

- Add per-torrent deletion in Downloads with an option to delete downloaded files.

## 0.1.32

- Add provider icons and links to Discover rating tiles, and enlarge cast portraits.

## 0.1.31

- Use Radarr movie metadata to fill in additional Discover ratings, including IMDb, Rotten Tomatoes, Metacritic, and Trakt.

## 0.1.30

- Add runtime, genres, cast, credits, age ratings, and separate rating sources to Discover title details.

## 0.1.29

- Load more Seerr titles in Discover Explore and let each card choose the page size and maximum number of pages.

## 0.1.28

- Give Discover a separate Explore grid with a back button, combined movie and TV browsing, and filters for status, year and sort order.

## 0.1.27

- Add a collapsible Filters panel and a separate Recently added button to the Jellyfin movie and TV libraries.

## 0.1.26

- Let the card follow the Home Assistant theme or use its own editable colour palette.

## 0.1.25

- Show Grab & replace for movies that already have a Radarr library file. Add manual replacement import for completed downloads that Radarr holds for review.

## 0.1.24

- Add Grab & replace to Radarr's release picker for movies with a queued download.

## 0.1.23

- Add Copy title to Torrent.ai releases to copy the movie or series name without release details.

## 0.1.22

- Add cover artwork to the Jellyfin Now Playing panel.
- Put volume down and up buttons beside the TV volume slider.

## 0.1.21

- Show Now Playing above Continue Watching on the Jellyfin tab and make the TV playback timeline draggable.
- Control TV or soundbar volume through the selected Home Assistant media player.

## 0.1.20

- Add pause, resume, and skipping to the TV playback dialog, with live Jellyfin stream and transcoding details.

## 0.1.19

- Include movie and series covers in phone notifications when artwork is available.

## 0.1.18

- Add optional Companion App phone alerts for successful Radarr movie and Sonarr episode imports.
- Alert when a previously missing movie or episode becomes available after a library scan and remember imports across Home Assistant restarts.

## 0.1.17

- Browse Jellyfin TV shows by library, genre and title, open seasons, and play individual episodes on a TV.
- Select a Jellyfin profile in the card editor to see Continue Watching and resume movies and episodes in the TV app. Open a series to play its next episode.

## 0.1.16

- Group card settings into expandable General, Appearance, Seerr, Jellyfin and Tab visibility sections.
- Add the Akurr integration icon for Home Assistant 2026.3 and later.

## 0.1.15

- Add a per-card automatic wake switch, an optional Home Assistant wake automation picker, and help text under Play on TV.

## 0.1.14

- Wake the selected LG webOS TV through its Home Assistant power action, then open Jellyfin and start the movie when the TV is ready.

## 0.1.13

- Add a Jellyfin tab with the complete movie library, poster grid, search, filters, sorting and movie details.
- Save, rename and reorder library and genre shortcuts in the card editor.
- Start the selected Jellyfin movie on a TV directly from its details, including movies without TMDB metadata.
- Allow selected Home Assistant accounts to browse the Jellyfin movie library.

## 0.1.12

- Start downloaded movies in a TV's Jellyfin app from Radarr and Discover.
- Choose a Jellyfin device in the card editor and optionally open the app on a paired LG webOS TV.

## 0.1.11

- Refresh Now Playing every second while Playback is visible, using a separate session check.
- Label FPS as processing speed and identify the last reported speed on paused streams.

## 0.1.10

- Show which audio and video tracks are transcoding, plus codec changes, stream bitrate, encoder speed and transcode reasons when reported.
- Display Jellyfin cover art on Now Playing and Recent Watch History.

## 0.1.9

- Add a Jellystat 1.x Playback tab with live streams, playback methods, progress and recent watch history.
- Allow Home Assistant administrators to select which additional accounts can view Playback.

## 0.1.8

- Filter Radarr and Sonarr libraries by download status, monitoring, year and genre, and sort by title, release year or recently added.

## 0.1.7

- Clear search or filter text from either search bar and the library and torrent filters.
- Choose the Home Assistant accounts that can see each tab in this card's visual editor.

## 0.1.6

- Show downloaded movies and their current Radarr queue progress on Seerr posters and title details.

## 0.1.5

- Keep the keyboard and cursor in place while Seerr search results and Radarr and Sonarr library filters update.

## 0.1.4

- Pick a season or individual episode for Sonarr interactive searches.
- Start season searches with full-season packs and filter release types in the results.

## 0.1.3

- Save separate Seerr quality profiles and root folders for movie and TV requests in the card editor.
- Show downloaded Radarr files, their paths, and media details. Administrators can confirm deletion of an individual file.
- Sort release results by seeders and filter by indexer.

## 0.1.2

- Keep the dashboard at its current scroll position while live data refreshes.

## 0.1.1

- Support qBittorrent 5.2 Web UI login responses and session cookies.
- Distinguish a rejected qBittorrent password from an HTTP 403 during setup.

## 0.1.0

- First combined Akurr integration and bundled custom card.
- Desktop service sidebar and a responsive phone layout.
- Connections, server-side display data and explicit action permissions for five services.
- Shared polling, per-service offline/stale handling and small HA sensors.
- Movie/TV discovery and requests, torrent controls, library browsing and manager-based release downloads.
- Sample-data preview, source packaging and isolated checks.

Live Home Assistant validation is pending.
