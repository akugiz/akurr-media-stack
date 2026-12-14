# Find and request movies and TV shows

[Akurr home](../README.md) · [Another season](#request-another-season) · [Quality and folders](#choose-quality-and-folder) · [Torrent.ai](#open-a-release-in-seerr) · [Request problems](#a-request-did-not-work)

Open **Seerr** on a wide card or **Discover** on a phone. To see movies you can watch now, go to **Jellyfin** or **Library**.

## Send your first request

1. Type at least two characters in the search box. You can also tap a popular title.
2. Open the poster. Check the title, year and whether it is a movie or a show.
3. For a show, tick the seasons you want. Check **Request 4K version** only if you want 4K and your server supports it.
4. Leave **Quality profile** and **Root folder** on **Seerr default** if you are unsure.
5. Check the selection and press **Send request**. Closing the window before sending leaves the request unsent.
6. Tap **Track in My requests** to see how it’s going.

**A request can need approval.** Once approved, Radarr manages movies and Sonarr manages shows. An **In progress** badge can show the movie's download percentage. **Downloaded** can come from Radarr or Seerr. Jellyfin still needs to scan the file before you can play it.

## My requests

Open **Discover → My requests** on your phone or **Seerr → My requests** on a wider screen. Choose movies or TV shows. While this page is open, Akurr checks active requests about every 15 seconds. You can also tap the refresh arrow.

- 🕓 **Waiting for approval** means the request is in Seerr. Once approved, it may take a while to find a release.
- ⬇️ **Downloading** shows how much has arrived. You’ll see a percentage, file size and time left when the services report them. A season pack counts once.
- 📂 **Importing** means the download finished. Radarr or Sonarr still has to put the file in the library.
- 🔎 **Waiting for Jellyfin** means Akurr is waiting to find the movie or a requested episode in your library. If it stays here, ask your admin to check the library scan and your profile’s access.
- 📺 **Ready in Jellyfin** lets you tap **Play on my TV** with a linked TV. For a show, tap **Choose episode** and pick one from the requested season. Some episodes can be ready before the whole season arrives.

**Why is my list empty?** Akurr remembers the last 100 confirmed requests sent through this connection from your Home Assistant login, starting with version 0.1.71. Each household member needs a separate Home Assistant login for their own list. Administrators can still see older requests and requests made directly in Seerr under **All requests**. That view also lets admins filter by status.

## Request another season

You can do this while an earlier season is still processing.

1. Go to **Seerr → My requests** and choose **TV shows**.
2. Find the show and tap **Request more**. For some requests the button says **Select seasons**.
3. Check **Requestable seasons**. For example, if season 1 is processing and season 2 is next, Akurr can select season 2 for you. Untick anything you do not want.
4. Check the folder and quality, then press **Request more** inside the window.

Seerr tracks standard and 4K seasons separately. Changing the 4K box can change the list. **No seasons left** means Akurr found no more seasons you can request for that version. To find a single missing episode, an administrator can use [Sonarr's episode search](DOWNLOADS.md#find-a-release).

## Browse without sending a request

- **Explore** opens a grid from either popular list. Choose **All**, **Movies** or **TV shows**. Filter by status or year, change the order, then use **Previous** and **Next**. **Back to Discover** returns to the popular lists.
- Tap a title to see the story, age rating, length, genres, cast and creators when available. Tap a rating to open the provider's page or search. Scores come from available sources such as TMDB, IMDb and Rotten Tomatoes. Radarr can add movie ratings from Metacritic and Trakt.
- 🎬 Tap **Watch trailer** on a title, in **Seerr → My requests** or when choosing seasons. It opens YouTube on your device. If a link is missing, **Find trailer** searches for the title and year. Neither button sends a request.
- Tap **×** in the search box to clear the search.

## Let someone request titles

An administrator opens **Edit card → Permissions → Seerr requests**, ticks the person's name and presses **Save permissions**. Signed-in users can browse Discover. Only administrators and allowed requesters can send requests and open **My requests**.

**Who sends the request?** Akurr uses the Seerr account on the connection. In **Akurr → Reconfigure**, the optional **Seerr user ID** is a number. The value `0` uses the API key's default account. Linking someone to a Jellyfin profile does not change this Seerr account. Akurr saves the request ID and the Home Assistant user who sent it locally. Only administrators can open the shared **All requests** list. [Link a Jellyfin profile and TV](JELLYFIN.md) to enable playback.

## Choose quality and folder

A **quality profile** is a set of rules Radarr or Sonarr uses when choosing a file. A **root folder** is the main folder where the finished movie or show belongs.

| Example | Quality profile | Root folder |
| --- | --- | --- |
| Movies | HD-1080p | `/data/media/movies` |
| TV shows | HD-1080p | `/data/media/tv` |

Use the names and paths from your own server. To reuse them on this card, open **Edit card → Seerr**.

1. Choose **Movie defaults (Radarr)** and **TV defaults (Sonarr)**.
2. Pick the profile and folder for each, then save the card.
3. Open a new request to check the choices. You can change them for that request.

If a saved choice is missing, Akurr uses **Seerr default** for that field. Seerr picks its default Radarr or Sonarr server for the chosen version, standard or 4K. You cannot switch servers inside a request. Custom choices need **Advanced Requests**, **Manage Requests** or administrator access in Seerr.

**Explore pages** in the same editor controls **Titles per page** (1–48, default 12) and **Maximum pages** (1–10, default 5). Filters can leave fewer pages.

## Connect Prowlarr

Prowlarr connects to sites that list releases. Each source in Prowlarr is called an **indexer**. Akurr's **Torrent.ai** tab uses your Torrent.ai or Torrent.LT indexer.

1. Check that the indexer works in Prowlarr. Find its Torznab feed address.
2. Read the number immediately before `/api`. For example, if the path ends in `/7/api`, the indexer ID is `7`.
3. In **Settings → Devices & services → Akurr → ⋮ → Reconfigure**, keep your existing services ticked and add **Torrent.ai / Prowlarr**.
4. Enter the Prowlarr server URL, Prowlarr API key and indexer ID in their own fields. Keep the full private feed address out of the card and screenshots.

## Open a release in Seerr

A **release** is one particular version of a movie or show. A **request** asks for the title or season and lets the manager choose a file.

1. Open **Torrent.ai** or **Releases**. Choose **Movies**, **TV shows** or **Animacija** (animation).
2. Use **Lithuanian only** or expand **Tracker categories** to narrow the results. Tap a linked title to see the listing or use **Copy title**.
3. Choose **Open in Seerr**. Check the match and year. If it is wrong, use **Change title** and edit the search.
4. For TV, check the selected season. Akurr can pick the season named in the release if it is available to request.
5. Review the quality and folder. Press **Send request** or **Request more**. Closing the window keeps the feed filters.

**Looking for Lithuanian audio?** The language filter helps you find listings. Seerr hands the title to Radarr or Sonarr. Choose a profile set up for your language and check the audio tracks after import. A folder name alone cannot guarantee the audio language.

### Grab an exact release

Administrators can send a specific listing to Radarr or Sonarr if the title is already monitored there.

Open **Tracker categories & options → Release action → Grab exact release**. For animation, choose **Radarr** for a movie or **Sonarr** for a series. Check the listing before pressing the manager button.

The manager can decline a release because of its monitoring, quality or language rules. If Seerr is connected, returning to the tab restores **Open in Seerr**. Without Seerr, administrators can still use direct grabs with the appropriate manager connected.

## A request did not work

| What you see | What to check |
| --- | --- |
| No request button | Check **Seerr requests** for the Home Assistant user. Check the title's current status and whether Seerr is online. |
| No folders or profiles | Check Seerr's default server for movies or TV and the configured user's rights. Try **Seerr default**. |
| A request is pending | Check whether it needs approval in Seerr before sending another one. |
| A release was declined | Check the title in Radarr or Sonarr, its quality profile and the manager's message. Use **Open in Seerr** for a new title. |
| A specific release disappeared | The feed holds up to 50 entries per category and refreshes about every 15 minutes. Refresh and check **Activity** before trying again. |

[Back to Akurr](../README.md) · [Check a download](DOWNLOADS.md) · [Play on TV](JELLYFIN.md)
