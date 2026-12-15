# 🎬 Akurr Media Stack

**One Home Assistant card for movies and TV shows.** Use your phone to request a movie, check the download and start it on your TV.

Everyone at home can use the same card with their own Jellyfin profile and TV.

Choose **Cinema** or **Classic** for each card under [**Edit card → Overview → Card layout**](docs/SETTINGS.md#change-the-card). Existing cards keep Classic when you update.

[🚀 Get started](#install-with-hacs) · [📺 Play on TV](#jellyfin-library-and-play-on-tv) · [👥 Share the card](#permissions) · [🛟 Get help](#troubleshooting)

<a id="what-would-you-like-to-do"></a>

## 📱 What can I do?

| Phone | Computer | What you can do |
| --- | --- | --- |
| 🏠 Home | [Overview](docs/DOWNLOADS.md#overview) | Choose what to see, from Continue Watching to downloads and new releases. |
| ⬇️ Downloads | [qBittorrent](docs/DOWNLOADS.md#check-a-download) | Check speed and time left. |
| 🎬 Movies | [Radarr](docs/DOWNLOADS.md#find-a-movie-or-series) | Check movie files and quality. |
| 📺 TV | [Sonarr](docs/DOWNLOADS.md#find-a-movie-or-series) | Find missing episodes and seasons. |
| 🔍 Discover | [Seerr](docs/REQUESTS.md) | Watch trailers and request movies or shows. |
| 🍿 Library | [Jellyfin](docs/JELLYFIN.md) | Play a movie or resume a show. |
| ✨ Releases | [Prowlarr](docs/REQUESTS.md#connect-prowlarr) | Pick indexers and categories. Filter by language and open a title in Seerr. |
| 🕒 Playback | [Playback](docs/JELLYFIN.md#see-who-is-watching) | See who’s watching and compare watch time, titles and devices. |

<a id="how-a-movie-gets-to-your-tv"></a>

<details>
<summary>🎞️ How does a movie get to my TV?</summary>

If your apps already work together, here's what happens.

1. You request a movie in **Seerr**. Someone may need to approve it.
2. **Radarr** finds the movie. **Sonarr** does the same for TV shows.
3. **qBittorrent** downloads the file.
4. Radarr or Sonarr puts the finished file in your library.
5. **Jellyfin** finds it. Open the poster and tap **Play on TV**.

</details>

<a id="install-with-hacs"></a>

## 🚀 Set up Akurr in 3 steps

You'll need **Home Assistant 2025.7.0** or newer, an **admin** login and one working media app.

💡 **Already use Jellyfin?** Start with just Jellyfin. Add other apps later.

### 1️⃣ Install with HACS

HACS is the Home Assistant Community Store. [Set up HACS](https://www.hacs.xyz/docs/use/) or [install Akurr without it](docs/SETTINGS.md#install-without-hacs).

1. [**📥 Open Akurr in HACS**](https://my.home-assistant.io/redirect/hacs_repository/?owner=akugiz&repository=akurr-media-stack&category=integration). If asked, choose **Integration**.
2. Tap **Download**. You get the integration and the card together.
3. **Restart Home Assistant.**

<details>
<summary>🔧 Can't open the link? Add Akurr to HACS yourself</summary>

1. In Home Assistant, open **HACS → ⋮ → Custom repositories**.
2. Copy this address into **Repository**.

   ```text
   https://github.com/akugiz/akurr-media-stack
   ```

3. Choose **Integration** and tap **Add**.
4. Close the window. Search HACS for **Akurr** and tap **Download**.
5. Restart Home Assistant.

</details>

<a id="connect-your-apps"></a>

### 2️⃣ Connect your apps

1. Open **Settings → Devices & services → Add integration**.
2. Search for **Akurr**. Give the connection a name.
3. Tick only the apps you use. Leave the refresh time at **10 seconds**.
4. Enter each app's address and sign-in details. Akurr checks each connection.

<a id="what-do-i-enter"></a>

<details>
<summary>🔑 Which address and API key do I use?</summary>

Use the address Home Assistant can reach. If you open Jellyfin at `http://media-server:8096/web/index.html`, enter `http://media-server:8096`. Replace `media-server` with your server name or IP address.

An **API key** is like a password for an app. Enter it during setup. Keep it out of screenshots, card settings and GitHub posts.

| App | Where to look |
| --- | --- |
| Jellyfin | **Dashboard → API Keys**. Create a key for Akurr. |
| Seerr | **Settings → General**. Leave **Seerr user ID** at `0` to use the default account. |
| Radarr and Sonarr | **Settings → General** in each app. Each has its own key. |
| qBittorrent | Use your Web UI username and password. |
| Jellystat 1.x | Use the key from Jellystat settings. |
| Prowlarr | Use the Prowlarr address and API key. [Choose indexers](docs/REQUESTS.md#connect-prowlarr) in the card editor. |

To add another app, open **Settings → Devices & services → Akurr → ⋮ → Reconfigure**. Keep the apps you still use ticked. Leave a saved key or password blank to keep it.

</details>

<a id="add-the-card"></a>

### 3️⃣ Add the card

1. Open your dashboard and tap **Edit dashboard → Add card**.
2. Search for **Akurr**, choose it and tap **Save**.
3. Open an app you connected. For Jellyfin, try **Library → Movies** on your phone.

[Make the card full width](https://www.home-assistant.io/dashboards/panel/) · [Change colours and tabs](docs/SETTINGS.md#change-the-card)

<a id="jellyfin-library-and-play-on-tv"></a>

## 📺 Play on your TV

1. Sign in to **Jellyfin on your TV**. Leave it open.
2. In Home Assistant, open **Edit card → Jellyfin → Play on TV**.
3. Tap **Refresh devices**, choose your TV under **Jellyfin device** and save.
4. On your phone, open **Library**, pick a movie and tap **Play on TV**.

Use **Now playing** to pause, skip or play the next episode.

- 🔊 **Audio & subtitles** shows the available languages. Choose **Off** to hide subtitles.
- ⏹️ **Stop** ends the video. The TV stays on.
- ⏻ **Power** asks before turning off the TV. Check the TV name, then tap **Cancel** or **Turn off**.

For power controls, [select your paired LG or Samsung TV](docs/JELLYFIN.md#set-up-the-administrators-tv) in the card settings.

📱 **Want to pause a movie with your phone locked?** [Set up Android media controls](docs/JELLYFIN.md#android-media-controls). The buttons beside Pause jump back or forward 10 seconds. Look under the title for **Direct Play**, **Direct Stream** or **Transcoding**. You can also add a silent **Vol − / Vol +** notification for a paired TV.

[🕹️ All remote controls](docs/JELLYFIN.md#use-the-remote) · [📡 My TV is missing](docs/JELLYFIN.md#my-tv-is-missing) · [💤 Wake my TV](docs/JELLYFIN.md#wake-the-tv-and-open-jellyfin)

<a id="permissions"></a>

## 👥 Share the card

Give each person their own Home Assistant login.

1. As an admin, open **Edit card → Permissions**.
2. Tick their name under **Jellyfin library**.
3. Under **Household TVs & profiles**, choose their Home Assistant user and Jellyfin profile.
4. 🔔 Want [personal alerts](docs/SETTINGS.md#phone-notifications)? Choose their phone and pick movies, TV episodes or both.
5. Choose their TV or leave **No TV access**. Tap **Save permissions**.

**Continue Watching** shows where that person stopped. Personal alerts only include new titles their Jellyfin profile can see. Both work without a TV.

> [!IMPORTANT]
> **Shared library · all titles** shows every Jellyfin title. To limit what someone sees in Jellyfin, link their own profile. Hiding a tab only changes the menu.

<details>
<summary>🔐 Who can request movies or see watch history?</summary>

- Under [**Seerr requests**](docs/REQUESTS.md#let-someone-request-titles), tick each person who can send requests. Each person can track their new requests in [**My requests**](docs/REQUESTS.md#my-requests). Admins can also see **All requests**.
- Under [**Playback**](docs/JELLYFIN.md#see-who-is-watching), choose who can see watch history. With Jellyfin connected, members need a linked profile and see their own activity. With Jellystat alone, selected viewers see everyone's activity.
- Only admins can manage downloads and files.

**Save permissions** changes access immediately on every card using this connection.

</details>

[👤 Link a profile](docs/JELLYFIN.md#link-a-household-member) · [📺 Assign a TV](docs/JELLYFIN.md#assign-a-tv)

<a id="where-do-i-change-a-setting"></a>
<a id="troubleshooting"></a>

## 🛟 Help and shortcuts

| I want to… | Open this guide |
| --- | --- |
| 🧩 Find a missing card | [Reload the card](docs/SETTINGS.md#the-card-is-missing) |
| 🔌 Fix an offline app | [Check the connection](docs/SETTINGS.md#an-app-will-not-connect) |
| 🔒 Find a missing button | [Check permissions](docs/SETTINGS.md#a-tab-or-button-is-missing) |
| ➕ Request the next season | [Use Request more](docs/REQUESTS.md#request-another-season) |
| ⚙️ Choose a download folder | [Set the folder and quality](docs/REQUESTS.md#choose-quality-and-folder) |
| 📁 Fix duplicate folders | [Check renamed folders](docs/DOWNLOADS.md#after-renaming-a-folder) |
| ⏳ Fix a download stuck at 100% | [Check why it's missing from Jellyfin](docs/DOWNLOADS.md#the-download-is-finished-but-i-cannot-watch-it) |
| 🔔 Get a phone alert | [Choose personal or shared alerts](docs/SETTINGS.md#phone-notifications) |
| 🔄 Update Akurr | [Update with HACS](docs/SETTINGS.md#update-akurr) |

Still stuck? [Report a problem](https://github.com/akugiz/akurr-media-stack/issues) with your Home Assistant version, Akurr version and error message. Hide private details first.

[What's new](CHANGELOG.md) · [Preview and tests](docs/SETTINGS.md#preview-and-tests) · [Live checks](docs/LIVE_TESTING.md) · [MIT licence](LICENSE)
