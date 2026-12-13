# Akurr Media Stack

**Find a movie, request it, check the download and play it on your TV from one Home Assistant dashboard.** You can share the same card with your household. Each person can have their own Jellyfin libraries, Continue Watching list and TV.

The **integration** connects Home Assistant to your media apps. The **card** is the part you see and use. One download includes both.

[Install](#install-with-hacs) · [Connect your apps](#connect-your-apps) · [Add the card](#add-the-card) · [Share it](#permissions) · [Fix a problem](#troubleshooting)

**New here?** Pick one app you already use. If you have Jellyfin, connect just Jellyfin and open a movie. You can add the other apps later. Akurr expects the apps you choose to be installed and working already.

## What would you like to do?

The menu moves from the side to the bottom when the card is narrow. Use the first two columns to find the same page on a computer or phone.

| Wide card | Narrow card | What you can do |
| --- | --- | --- |
| [Overview](docs/DOWNLOADS.md#overview) | Home | Check free space, downloads and recent imports. |
| [qBittorrent](docs/DOWNLOADS.md#check-a-download) | Downloads | See speeds, time left and who is sharing a file. |
| [Radarr](docs/DOWNLOADS.md#find-a-movie-or-series) | Movies | Manage movies, check files and find another version. |
| [Sonarr](docs/DOWNLOADS.md#find-a-movie-or-series) | TV | Manage shows, seasons and episodes. |
| [Seerr](docs/REQUESTS.md) | Discover | Find a title, watch a trailer or request another season. |
| [Jellyfin](docs/JELLYFIN.md) | Library | Browse your library, resume a show, control your TV or [change audio and subtitles](docs/JELLYFIN.md#change-the-language-while-watching). |
| [Torrent.ai](docs/REQUESTS.md#open-a-release-in-seerr) | Releases | Check new releases from Prowlarr and open a title in Seerr. |
| [Playback](docs/JELLYFIN.md#see-who-is-watching) | Playback | See live streams and watch history from Jellystat. |

### How a movie gets to your TV

1. You ask for a movie in **Seerr**. It may need approval.
2. **Radarr** looks for a suitable file. **Sonarr** does this for TV shows.
3. Your download app, such as **qBittorrent**, gets the file.
4. Radarr or Sonarr **imports** it. This means it puts the finished file in your library.
5. **Jellyfin** scans that library. Now you can open the title and select **Play on TV**.

This example assumes the apps already work together. You can use Akurr for just one part of the process.

## Install with HACS

You need a Home Assistant administrator account. Akurr lists **Home Assistant 2025.7.0** or newer for installation through HACS, the Home Assistant Community Store. [Set up HACS](https://www.hacs.xyz/docs/use/) or [install Akurr manually](docs/SETTINGS.md#install-without-hacs).

1. In Home Assistant, open **HACS → ⋮ → Custom repositories**.
2. Paste `https://github.com/akugiz/akurr-media-stack` into **Repository**.
3. Choose **Integration** as the type and press **Add**. Close the window.
4. Search HACS for **Akurr**, open it and press **Download**.
5. Restart Home Assistant. Wait for it to come back online.

## Connect your apps

1. Open **Settings → Devices & services → Add integration**. Search for **Akurr**.
2. Give the connection a name. Tick the apps you want and **untick any you do not have**. Jellyfin and Jellystat start unticked.
3. Leave the download refresh interval at **10 seconds** to start.
4. Enter the details for each app. Akurr tests each connection before you continue.

### What do I enter?

A **server URL** is the address Home Assistant uses to reach the app. For example, if you open Jellyfin at `http://media-server:8096/web/index.html`, enter `http://media-server:8096`. Replace `media-server` and the port with your own values. Include a service path if you use one, such as `https://example.test/radarr`.

An **API key** is a secret that lets one app talk to another. Keep keys, passwords and private feed links out of the card, screenshots and GitHub issues.

| App | What you need as well as the address |
| --- | --- |
| qBittorrent | The username and password you use for its **Web UI**. |
| Radarr | The API key in **Settings → General** in Radarr. |
| Sonarr | Its own API key in **Settings → General** in Sonarr. |
| Seerr | The API key in **Settings → General**. Leave **Seerr user ID** at `0` to use the key's default account, or enter a numeric Seerr user ID. |
| Jellyfin | Open the Jellyfin admin **Dashboard → API Keys** and create a key for Akurr. |
| Jellystat 1.x | A key from Jellystat settings. This is separate from the Jellyfin key. |
| Torrent.ai / Prowlarr | The Prowlarr API key and the number for your [Torrent.ai or Torrent.LT indexer](docs/REQUESTS.md#connect-prowlarr). Use the Prowlarr server address. |

To change the apps later, open **Settings → Devices & services → Akurr → ⋮ → Reconfigure**. Keep the boxes ticked for the apps you want to keep. Leaving a saved password or key blank keeps its current value.

## Add the card

1. Open the dashboard and select **Edit dashboard**.
2. Add a card and search for **Akurr**. Choose it and press **Save**.
3. If you have several connections, choose one in **Edit card → General → Akurr connection**.
4. Open a tab for an app you connected. Check a title or a download against the same app.

For a full-width card, create a [Panel view](https://www.home-assistant.io/dashboards/panel/) and put only Akurr in it. A regular dashboard column works too. Most users can skip YAML.

**To test Jellyfin**, open **Jellyfin → Movies** or **Library → Movies** on a phone. Search for a movie you own and open its poster. You can do this with the TV off.

## Permissions

Use a separate Home Assistant login for each person. You can all open the same dashboard.

1. As an administrator, open **Edit card → Permissions**.
2. Tick the person's name for the features they need.
3. For a personal library, choose both their **Home Assistant user** and **Jellyfin profile** under **Household TVs & profiles** before saving.
4. Press **Save permissions**. Check the result using the person's login.

| Choice | What it gives the person |
| --- | --- |
| **Seerr requests** | Send requests and see the shared request list for the configured Seerr account. |
| **Jellyfin library** | Browse Jellyfin. Link a profile to use that person's library limits and watch progress. |
| **Household TVs & profiles** | Link a profile and, if wanted, assign a TV and remote. |
| **Playback** | See Jellystat streams and history. With Jellyfin connected, a member needs a linked profile and sees their own activity. With Jellystat alone, selected viewers see household activity. |

> [!IMPORTANT]
> **Shared library · all titles** gives access to the full shared Jellyfin catalogue. Choose the person's profile if they should see only certain libraries. **No TV access** keeps their profile and progress without giving them a remote.

**Save permissions** takes effect immediately on every card using that connection. Cancelling the card editor afterwards leaves those changes in place. Untick a name and save to remove access. An empty permission list leaves that feature with administrators.

**Tab visibility** changes the layout of one card. Hiding a tab does not restrict access to the underlying data. Jellyfin library limits apply inside Jellyfin. Other connected apps can still show titles and downloads. Only administrators can change files, manage downloads, grab releases or force a refresh of all services.

## Jellyfin library and Play on TV

You can [link a household member to a profile](docs/JELLYFIN.md#link-a-household-member) today and add their TV later. **Continue Watching** uses the profile's saved progress. The separate **Playback** tab uses [Jellystat](docs/JELLYFIN.md#see-who-is-watching) for viewing history.

### Optional TV setup

Open the Jellyfin app on the TV, sign in to the same server and leave the app open. Choose the guide for your setup.

- [Set up the administrator's TV](docs/JELLYFIN.md#set-up-the-administrators-tv)
- [Assign a TV to a household member](docs/JELLYFIN.md#assign-a-tv)
- [Make a Samsung or LG TV wake up](docs/JELLYFIN.md#wake-the-tv-and-open-jellyfin)
- [Play a movie or episode and use the remote](docs/JELLYFIN.md#watch-a-movie-or-an-episode)

## Where do I change a setting?

| I want to… | Go to… |
| --- | --- |
| Change an address, key or refresh interval | **Devices & services → Akurr → ⋮ → Reconfigure** |
| Get a phone alert when a movie or episode is ready | **Devices & services → Akurr → Configure** · [Phone alerts](docs/SETTINGS.md#phone-notifications) |
| Change colours, starting page or visible tabs | **Edit card** · [Card settings](docs/SETTINGS.md#change-the-card) |
| Choose a default folder or quality for requests | **Edit card → Seerr** · [Request defaults](docs/REQUESTS.md#choose-quality-and-folder) |
| Fix duplicate folders after a rename | [Check the saved paths](docs/DOWNLOADS.md#after-renaming-a-folder) |
| Update Akurr or install it manually | [Installation and updates](docs/SETTINGS.md#update-akurr) |

## Troubleshooting

| Problem | First thing to try |
| --- | --- |
| Akurr is missing from the card list | Restart Home Assistant after installation, then reload the browser or reopen the phone app. [Check the card resource](docs/SETTINGS.md#the-card-is-missing). |
| An app is offline | Check the address and credentials from [connection help](docs/SETTINGS.md#an-app-will-not-connect). Other apps can keep working. |
| A tab or button is missing | Check the selected connection, **Permissions** and **Tab visibility**. [Check access](docs/SETTINGS.md#a-tab-or-button-is-missing). |
| My Samsung TV is in Home Assistant but missing here | [Check the Jellyfin app and the two TV lists](docs/JELLYFIN.md#my-tv-is-missing). |
| The TV turns off but will not turn on | [Test power from standby](docs/JELLYFIN.md#wake-the-tv-and-open-jellyfin) before testing playback. |
| I already asked for season 1 | Go to **Seerr → Requests → Request more**. [Choose the next season](docs/REQUESTS.md#request-another-season). |
| A download is stuck or says 100% | Check **Radarr** or **Sonarr → Activity**. [Check the import](docs/DOWNLOADS.md#the-download-is-finished-but-i-cannot-watch-it). |

Still stuck? [Open an issue](https://github.com/akugiz/akurr-media-stack/issues) with your Home Assistant and Akurr versions, the app name, the step that failed and the exact message. Cover private details in any screenshots.

Akurr is an early release. The preview uses sample data. [Changes](CHANGELOG.md) · [Preview and tests](docs/SETTINGS.md#preview-and-tests) · [Live checks](docs/LIVE_TESTING.md) · [MIT licence](LICENSE)
