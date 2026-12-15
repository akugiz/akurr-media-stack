# Downloads, files and folders

[Akurr home](../README.md) · [Check a download](#check-a-download) · [File details](#check-downloaded-files) · [Renamed folders](#after-renaming-a-folder) · [Stuck downloads](#change-a-download-that-is-stuck) · [Missing imports](#the-download-is-finished-but-i-cannot-watch-it)

Open **qBittorrent** for the transfer, **Radarr** for the movie or **Sonarr** for the show. On a phone these are **Downloads**, **Movies** and **TV**. Home Assistant administrators can make changes. Other users can check progress.

## Overview

🏠 **Overview** is called **Home** on a phone. To change it, open **Edit dashboard → Edit card → Overview**.

Choose **Cinema** or **Classic** under **Card layout**. Cinema highlights Continue Watching when a profile is linked, or popular movies when available. Swipe the featured title or use its arrows. Choose **Resume** to play on your assigned TV. Under **Recently added**, switch between Jellyfin movies and TV shows without changing your Library filters. Use **My requests** to check your own requests. On phones, **More** opens the remaining tabs.

Classic keeps the original navigation and Continue Watching shelf. Cards you already use keep Classic until you choose Cinema.

1. Turn **Show Overview tab** on or off. Turning it off keeps your choices. If it was your starting page, Akurr opens the first available tab. You can pick a different one in **General**.
2. Tap **Clear all**, then tick the sections you want. Or use **Select all** or **Reset to defaults**.
3. Save the card and the dashboard. The layout applies to this card. Each person still needs access to the matching tab and service.

| Section | What you can show |
| --- | --- |
| 🍿 Watching | **Continue Watching** for the linked Jellyfin profile and **Now playing** from Playback. Tap a cover to resume a title or open **Playback** for stream details. |
| 📊 Server stats | Download speed, upload speed, free space on the qBittorrent drive and how many items are in the Radarr and Sonarr queues. |
| 📥 Activity | Downloads, recent movies, recent TV shows and fresh releases. Tap a recent event to open the matching Activity tab. Releases use your [chosen indexers and categories](REQUESTS.md#choose-what-appears-on-the-card). |
| 🔎 Discover | Popular movies and TV shows from Seerr. Swipe a row or use the arrows to see more. |

**Example** — For a simple TV dashboard, tick **Continue Watching**, **Now playing** and **Popular movies**. You can still open Downloads from the menu if you have access. For the TV remote, open [Jellyfin](JELLYFIN.md#use-the-remote).

## Check a download

1. Open **qBittorrent**. Search by title or original filename. Use the status filters to narrow the list.
2. Tap the cover or title to expand the row. Check the full filename, status, speeds and progress.
3. For more information about a movie or episode, open **Radarr → Activity** or **Sonarr → Activity**.

| Term | Meaning |
| --- | --- |
| ETA | Estimated time left. Akurr hides it if the download is complete or the estimate is unknown. |
| Seeds | People sharing a complete copy of the file. Zero connected seeds can explain a stalled download. |
| Peers | Other people connected to the transfer. |
| Ratio | How much you have uploaded compared with how much you downloaded. |
| Seeding | The file has downloaded and is being shared. |
| Import | Radarr or Sonarr puts the finished file into your library. |

The page also shows lifetime transfer totals. A cover appears when Akurr can match the download to a Radarr or Sonarr queue or history entry. A missing cover alone does not mean the download failed.

### Pause, resume or remove transfers

An administrator can use the round button to pause or resume a single transfer. For several transfers, press **Select**, tick the rows and choose **Pause**, **Resume** or **Delete**.

**Select all shown** picks the rows matching the current filters. Changing a filter can hide rows that are still selected. Read the names in the confirmation window.

> [!WARNING]
> **Delete torrent** normally removes the transfer and keeps the files. **Also delete downloaded files** asks qBittorrent to delete the files too. Leave that box clear if you want to keep them. Check that the manager has imported anything you need before removing a transfer.

## Find a movie or series

Open **Radarr** or **Sonarr** and choose a view.

| View | What it shows |
| --- | --- |
| Activity | Current queue and the latest 20 history entries. |
| Library | The movies or series that the manager knows about, including titles waiting for files. |
| Missing | Movies without files or shows with fewer downloaded episodes than the monitored total. Open a show to check individual episodes. |
| Unmonitored | Titles the manager is not watching for new releases. |
| Upcoming | Future titles when the manager has a usable date. |

🔎 In **Activity**, tap **Release details** under a movie or episode in **Download queue** or **Recent history**.

- **Indexer** tells you where Radarr or Sonarr found that release.
- **Languages** lists what Radarr or Sonarr reported for the release. The audio tracks in the finished file may differ. Check **Library → Downloaded files** for file information.
- **Not reported** means that information was missing. Akurr checks the original download record when it can match the same title and download ID.

Tap **Release details** again to close it. It stays open while progress updates.

Select a folder below the view buttons to narrow the results. Choosing a folder from **Activity** opens the filtered **Library**. In the other views, it keeps the view selected.

- Use **Filters** for download status, monitoring, year and genre. Sort by title, year or when the title was added.
- Tap **Recently added** to put new additions first. Tap it again to restore the previous order.
- **Reset filters** keeps the current category. Choose **All movies** or **All TV shows** to see every folder.

## Check downloaded files

Open a title in **Library**. **Quality profile** shows the rules for choosing a file. **Folder** shows the library root. Hover over the folder on a computer to see the full path.

**For a movie**, scroll to **Downloaded files**. Check quality, size, picture, audio, languages and date added. Open **File details** for the filename, subtitle details and path when available.

**For a show**, open **Downloaded files**, choose a season and then a downloaded episode. You can check the same file information here. If one file contains two episodes, Akurr lists both episode numbers and counts the size once. Missing episodes have no file to inspect. This section is read-only for shows.

> [!WARNING]
> In Radarr, **Delete file** removes the selected movie file from storage after you confirm. The movie stays listed in Radarr. This is different from removing a transfer in qBittorrent.

## Change a folder or quality profile

As an administrator, open **Library → title → Edit movie** or **Edit series**. Changing only **Quality profile** leaves the files where they are. A series change applies to the whole show.

If you change **Root folder**, compare **Current folder** and **New folder**. Akurr keeps the movie or series folder name.

| Where are the files now? | Which option should I choose? |
| --- | --- |
| Already in the new location | **Update the path only** |
| No files yet | **Update the path only** |
| Still in the old location and you want to move them | **Move movie files** or **Move all seasons and files** |
| Unsure | Cancel and check the actual files before saving. |

A move runs in the background. If you update the path while the files are still in the old location, the manager may show them as missing.

## After renaming a folder

Suppose you renamed `/data/Movies` to `/data/Movies English` on your storage server. Adding the new root in Radarr makes it available for selection. Existing movies can still point to the old path.

1. Check that the movie files really exist in the new location. Confirm that **Radarr** can see that folder. For TV shows, check **Sonarr**. The path inside the app can differ from the path you see on a computer.
2. Back up the manager's settings and database before changing many titles. Start with one title.
3. If the new folder is missing from the choices, add it as a root folder in the manager. Open the title in Akurr and check **Edit movie** or **Edit series**.
4. Choose the new root. If the files are already there, choose **Update the path only**. Save and check the file in the manager before changing other titles.
5. Refresh the library. Automatic folder tabs appear for accessible roots with assigned titles, even titles with no file yet. If both roots still have titles, both tabs can appear.
6. If a custom button still points to the old folder, open **Edit card → Radarr library categories** or **Sonarr library categories**. Select the new folder or choose **Use automatic categories**.

When the last title leaves an old root, its automatic tab disappears. If that tab was selected, the card returns to **All**. Titles with unavailable paths can still appear in the full library.

**Changing a category button only changes the card.** You can add, rename, reorder or remove buttons, and choose a folder, a genre or both. This leaves your files and manager settings alone.

## Find a release

A **release** is a particular file or set of files. A **grab** tells the manager to start getting that release.

- **Movie** — Open **Radarr → Library → movie → Find releases**.
- **One episode** — Open **Sonarr → Library → show → Find releases**. Choose the season and press **Search episode** beside the episode.
- **Full season** — Choose the season and press **Search full season**. A **season pack** contains several episodes in one download.

Compare quality, size, seeders and the manager's reasons for rejecting a release. Use the indexer buttons to choose which sources to show. In Sonarr, check **Release type** to see different matches.

Choose **Download** to send the release to Radarr or Sonarr. If a selection expires, search again. If you already have a download or a file, check the replacement choices below first.

### Download a release with a warning

The warning triangle shows why Sonarr or Radarr flagged a movie, season pack or episode. An administrator can tap **Download**, check the title and episode numbers, then choose **Download anyway**. Tap **Cancel** to leave the queue unchanged. This choice applies to that release only. Your quality profile stays the same.

For **Unknown Series** or **Unknown Movie**, the manager may still need help matching or importing the files. Check **Activity** after sending. A download started with **Download separately** keeps the original transfer. If the manager has already matched a different title, season or episode, Akurr explains why the button is unavailable. Check that release in the manager's **Interactive Search**.

## Change a download that is stuck

Open **Activity → Find another release** beside the download. Compare the connected seeds on your transfer with the seed counts reported by the sites listing other releases. The numbers can differ. Filter by quality and sort by seeders.

| Action | What happens to the original download? |
| --- | --- |
| **Download separately** | It stays active. The new download starts separately and can use extra space. |
| **Replace…** | Opens a review so you can check what would change. |
| **Grab & replace** in the queue | After verifying the new download matches, Akurr asks the manager to remove the original transfer and its partial files. Progress starts again. |

For a **Shared download** in Sonarr, check all affected episodes. To get just one episode while keeping the original season pack, choose **This episode → Download separately**. Akurr offers a switch only when the replacement covers the same episodes.

If the old download finishes during the switch or Akurr cannot confirm the new one, check **Activity** and qBittorrent before trying again. A new transfer may already exist.

### Replace a file you can already watch

Start from the movie or series in **Library → Find releases**. Review the current and new quality. For a season, check how many episodes will be added or replaced. Sonarr needs an exact episode or full season match. A file shared with an episode outside the selection can prevent replacement.

The current file stays available during the new download. The change happens when the replacement is imported. Your quality profile stays the same.

## The download is finished but I cannot watch it

**100% means the transfer finished.** Check the next two steps, import and library scan.

1. Open **Radarr → Activity** or **Sonarr → Activity**. Read any warning. **Downloading · Waiting for Radarr** is a temporary read-only row while the real queue entry appears.
2. For a movie marked **Waiting to import** or **Import blocked**, choose **Import**. Check the file, quality and reason. Use **Review import** or **Review replacement** if available.
3. For a held replacement, check **Radarr → Library → movie → Import replacement** or **Sonarr → Activity → Import replacement**.
4. Compare the title, episode numbers, files and quality before confirming. **Import and replace** can overwrite your current copy with a lower-quality one. If the match is uncertain, cancel and check it in the manager.
5. Check **Downloaded files**. Once the file is in the right folder, check that Jellyfin has scanned that library and the viewer has access.

[Back to Akurr](../README.md) · [Request another season](REQUESTS.md#request-another-season) · [Set up phone alerts](SETTINGS.md#phone-notifications)
