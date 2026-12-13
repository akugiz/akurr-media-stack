# First live Home Assistant check

These are checks for the next installation, not claims that live testing has already passed.

1. Copy only `custom_components/akurr` into the HA configuration directory and restart.
2. Add the integration. Connect qBittorrent first if you prefer a smaller initial test; then Reconfigure to add the other services.
3. Confirm that the card resource appears, that the card is available in the picker, and that all configured service indicators are correct.
4. Use a Panel view on PC. Open the same dashboard on a phone. Check that long release names, bottom navigation and dialogs fit the screen width.
5. Compare speeds, torrent count and free space with qBittorrent. Check a movie and a series cover against the corresponding Radarr and Sonarr transfers. Expand a row on your phone, check the full filename and ratio, and verify that it stays open through a refresh. Check that an unmatched torrent has an icon and completed transfers have no ETA. Pause and resume one noncritical transfer, checking the result in qBittorrent.
6. Compare Radarr and Sonarr queue/history rows. Open one movie, search releases and check that downloading submits the selected release to the correct manager. For Sonarr, check the connected seeder count against qBittorrent. On a shared download, switch between **This episode** and **Season packs**. Confirm that a single episode cannot replace the shared pack. Check the quality filter and cancel a replacement review. On a disposable test download only, confirm a matching replacement and check the new grab, affected episodes and removal in both services.
   - In **Radarr → Activity**, compare a movie's connected seeders with qBittorrent. Select **Find another release**, filter by quality and cancel a replacement review. With disposable test downloads, check that **Download separately** leaves the first transfer active. Confirm **Replace… → Grab & replace** for a different release and verify that only the selected old transfer is removed.
   - In **Sonarr → Library → Find releases**, check a downloaded episode, a missing episode, a partially downloaded season and a full season. Verify that **Grab & replace** shows the correct scope and current quality. Cancel and check that nothing was grabbed.
   - With disposable test episodes, confirm an exact match and check that the originals remain playable until import. For a held downgrade, review the files under **Activity → Import replacement**, cancel, then confirm and verify the imported episodes in Sonarr. Check that changing a file between review and confirmation stops the import.
7. Test a Seerr movie request and one TV season. Reload the card, open **Discover → Requests** and compare the list with Seerr. Filter to TV shows. While Season 1 is pending or processing, use **Request more**. Check that only Season 2 is selected, changing the 4K setting updates the choices, and closing the picker sends nothing. Confirm a test request, check the list refreshes and verify its seasons, account, profile, folder and 4K setting in Seerr.
8. Test Torrent.ai Movies, TV and Animacija. Compare native category and LT filters, seeder counts and details links. Choose an already monitored test title and confirm that the manager accepts the release and handles importing.
9. Sign in as a household user. Confirm browsing works, controls stay hidden, and only selected allowed requesters can view Seerr requests and submit new ones.
10. Temporarily stop one test service. Check the offline/stale indicator and that other pages still work; restart the service and verify recovery.
11. Restart Home Assistant and hard-refresh the browser once. Confirm card resource registration and reconnect behavior.

Record your HA version, qBittorrent version, manager versions and any error text. Remove addresses, keys and private tracker URLs from any logs or screenshots you share.
