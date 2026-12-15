# Jellyfin, household profiles and TVs

[Akurr home](../README.md) · [Link a profile](#link-a-household-member) · [Assign a TV](#assign-a-tv) · [Android controls](#android-media-controls) · [Missing TV](#my-tv-is-missing) · [Wake a TV](#wake-the-tv-and-open-jellyfin) · [Watch history](#see-who-is-watching)

You can use one dashboard for the whole house. A person can browse their own library and see where they stopped watching even if their TV is off.

🎬 **Watch a trailer** — Open a movie or TV show and tap **Watch trailer**. Akurr uses the trailer from Seerr. If there is no link, **Find trailer** searches YouTube for the title and year. This opens on your phone or computer and leaves your TV alone.

## Three things to choose

| Setting | What it means | Example |
| --- | --- | --- |
| **Home Assistant user** | Who opened the dashboard? | Alex |
| **Jellyfin profile** | Whose libraries and progress should appear? | Alex's Jellyfin account |
| **Jellyfin device** | Which open Jellyfin app should play the video? | Bedroom TV · Alex |

A fourth choice, **TV in Home Assistant**, appears after you choose a Jellyfin device. It lets Akurr use a paired TV for power, volume and opening the app where supported.

## Link a household member

First, give each person their own Home Assistant login. In Jellyfin, check [which libraries that person can open](https://jellyfin.org/docs/general/server/users/adding-managing-users/). In Akurr, [connect Jellyfin](../README.md#connect-your-apps) once for the household.

1. Sign in to Home Assistant as an administrator. Open **Edit card → Permissions**.
2. Under **Jellyfin library**, tick the person's name.
3. Scroll to **Household TVs & profiles**. Choose the same person under **Home Assistant user**.
4. Choose their **Jellyfin profile**. Akurr shows the profile ID for you. You do not need to type it, enter their password or use their Seerr ID.
5. Leave **Jellyfin device** on **No TV access** for now. Press **Save permissions**.
6. Ask the person to open the dashboard with their own login. Check both **Movies** and **TV shows** in **Jellyfin**.

**Example for a Lithuanian library**

Suppose Alex can open only `Filmai Lietuviski` and `Serialai Lietuviskai` in Jellyfin. After linking Alex's profile, **All movies** and **All TV shows** in the Jellyfin tab should stay within those libraries. Search and Continue Watching use Alex's profile too. The category buttons come from Jellyfin.

These limits apply to the **Jellyfin** tab and personal progress. Other services have their own data. A movie may still appear in Seerr search, Radarr or a download list.

🔔 Under **Phone notifications**, choose Alex's phone and the types of [personal alerts](SETTINGS.md#phone-notifications) to send. These follow Alex's Jellyfin access and work without a TV.

> [!IMPORTANT]
> Choosing **Shared library · all titles** clears the profile, TV and personal alerts and opens the full shared catalogue. To stop sharing entirely, untick **Jellyfin library** and save. To remove only the remote, select **No TV access** and save.

**Profile linked** means the person has a profile without a TV. **TV assigned** means they have both. Repeat the steps for each household member. You can add their TV later.

## Assign a TV

Do this when the TV is free. The first test only needs an open Jellyfin app.

1. Open **Jellyfin on the TV**. Connect to the same server as Akurr and sign in as the member.
2. Leave the app open. In Home Assistant, go to **Edit card → Permissions → Household TVs & profiles**.
3. Select the member and press **Refresh profiles and devices**.
4. Open **Jellyfin device**. Choose the entry for that TV and profile. If you see only your own browser or your own TV, [check the device list](#my-tv-is-missing).
5. You can leave **TV in Home Assistant** unpaired for the first test. Press **Save permissions**.
6. From the member's dashboard, open a movie in **Jellyfin** and press **Play on TV**. Check that the right screen starts playing.

Akurr checks the member's assigned device and active Jellyfin profile before playback. If somebody else is signed in on the TV, switch profiles in the TV app and try again. Akurr cannot sign the person in for you.

Once playback works, you can [add power and volume controls](#wake-the-tv-and-open-jellyfin). If you change **Jellyfin device** later, check the TV and app settings again.

## Set up the administrator's TV

Administrators use the TV settings saved on the card. Other members use their own links under **Permissions**.

When you change the administrator’s Jellyfin device, select the TV, app source, volume device and wake automation again if you use them. Switching the card to another server also clears the administrator’s device and resume profile.

1. Open Jellyfin on your TV and sign in.
2. In **Edit card → Jellyfin → Play on TV**, press **Refresh devices**. Choose your **Jellyfin device**.
3. If you want power or volume controls, select **LG webOS or Samsung TV**. If the TV offers Jellyfin as a source, choose it under **Jellyfin app source**.
4. In **Edit card → Jellyfin → Continue Watching**, choose the profile you use on that TV. Save the card.

Administrators using this card can see the chosen profile's progress. The admin library remains shared. To check a member's view, sign in with that member's Home Assistant account.

## Android media controls

📱 Pause a movie from your phone while it plays on the TV. You can close the dashboard. Each person picks their own player in the Home Assistant Android app.

**1️⃣ Set up the player once as an admin**

1. Open **Edit card → Permissions → Household TVs & profiles**.
2. Select your name marked **(you)** or a [household member with Jellyfin access](#link-a-household-member).
3. Check the **Jellyfin profile** and **Jellyfin device**. Open Jellyfin on the TV and tap **Refresh profiles and devices** if either is missing. For volume, you can also pair the LG or Samsung TV.
4. Under **Android media controls → Phone player**, choose **Controls only** or **Title and poster**.
5. To add **Vol −** and **Vol +**, select an Android phone under **On-screen volume buttons**. This option appears after you pair a TV. Leave it **Off** to skip the extra notification.
6. Tap **Save permissions**. Repeat for anyone else who wants a player.

> [!IMPORTANT]
> Only the assigned Home Assistant account can send commands through this player. Anyone with access to the player in Home Assistant can see activity and progress. **Title and poster** also shows what is playing. Use **Controls only** to keep titles and artwork hidden.

**2️⃣ On each person's Android phone**

1. Sign in to the Home Assistant app with that person's account.
2. Open **Settings → Companion app → Media controls → Add media player**.
3. Search for **Akurr** and select that person's player, such as **Akurr – Alex TV**. If you named the connection differently, search for that name.
4. Play a movie or episode on the assigned TV. Swipe down on the phone and try **Pause** and **Play**. The video stays on the TV, even if Android says **This phone**.

**3️⃣ Try the controls**

| What you see | What it does |
| --- | --- |
| ⏮ and ⏭ beside Pause | Jump **−10 seconds** or **+10 seconds** when the TV allows seeking. Android chooses the icons. Drag the progress bar for bigger jumps. |
| **Direct Play**, **Direct Stream** or **Transcoding** | Shows how Jellyfin is playing the video. Expand the player to see this line. If Jellyfin has no information yet, it says **Jellyfin**. |
| Phone volume keys | Adjust the paired TV when Android and the TV support it. |
| **Vol − / Vol +** | Expand the separate **Akurr · TV volume** notification to see both buttons. It stays silent by default and clears when playback stops. |

**Prefer to skip whole episodes?** Choose **TV show buttons → Previous / next episode** and save. Movies still use 10 seconds. The remote inside the Akurr card keeps its own skip settings, audio tracks, subtitles and power controls.

**Missing volume buttons?** Pair the correct TV under **TV for volume** for yourself or **TV in Home Assistant** for a member. Sign in to the Android app with that person's Home Assistant account, allow notifications and reload permissions. Check that the **Akurr TV volume** notification channel is allowed. Someone holding a locked phone may be able to use these buttons.

**Nothing on the lock screen?** Check the [Android media controls](https://companion.home-assistant.io/docs/integrations/android-media-controls/) in the notification shade first. On supported Samsung phones, check **Settings → Lock screen and AOD → Now bar → Media player**. Lock screen options vary by phone.

**Wrong player or no controls?** Make sure the TV is playing a movie or episode under the selected profile. Akurr switches the player off when playback stops or the profile changes. To remove the player, set **Phone player** to **Off** and save. Your library alerts keep their own settings.

## My TV is missing

**The TV is in Home Assistant, but the Jellyfin list is empty**

The **Jellyfin device** list comes from live apps on the Jellyfin server. Akurr looks for apps that support remote video playback.

1. Open Jellyfin on the TV. Check the server and the name of the signed-in person.
2. Play a video for a few seconds. Check whether it appears on the Jellyfin server's admin **Dashboard**.
3. If it is missing there, check the app's connection to that server.
4. If it appears there, keep the app open and refresh devices in Akurr. If it still does not appear, the app may not report support for remote video control.

**I see the app, but I cannot find the TV for power or volume**

Select the Jellyfin device first. Then look for the physical TV under **TV in Home Assistant**. Akurr lists paired LG webOS and Samsung TV media players here. In **Settings → Devices & services**, a TV under **Discovered** may still need **Add** and a pairing confirmation on the TV.

**Home Assistant found a DLNA Digital Media Renderer**

This can be another way to send media to the same TV. [DLNA](https://www.home-assistant.io/integrations/dlna_dmr/) is optional. Adding it does not sign in to Jellyfin or create a Jellyfin device entry. You can skip it for this setup.

## Wake the TV and open Jellyfin

Test these three steps separately. That tells you where the problem is.

1. **Power.** Put the TV in standby with its remote. Leave it plugged in. After a few minutes, use the TV's **Turn on** control in Home Assistant.
2. **Open the app.** Check whether Home Assistant offers Jellyfin in the TV's source list. A source is an input or app the TV can open.
3. **Play.** Once Jellyfin is open on the right account, test **Play on TV** in Akurr.

### Samsung Tizen

- Pair the TV with [Samsung Smart TV](https://www.home-assistant.io/integrations/samsungtv/). On models such as the [Samsung RU7400](https://www.manua.ls/samsung/series-7-ue55ru7400u/manual?p=26), check **Settings → General → Network → Expert Settings → Power On with Mobile**. Switch it on. Menu names vary by model.
- Home Assistant can try **Wake on LAN** if it knows the TV's network address, called its MAC address. The TV must allow waking over the network. If manual setup is needed, use the MAC address for the connection the TV uses, Wi-Fi or Ethernet.
- Some TVs list only TV and HDMI inputs. If Jellyfin is missing from the sources, open it manually or use a Home Assistant automation that can open the app on your TV.

### LG webOS

Pair the TV with [LG webOS TV](https://www.home-assistant.io/integrations/webostv/). Follow its **Turning on the TV from Home Assistant** instructions. For the built-in power button, create an automation using **TV turn on requested** and an action that can wake your TV, such as [Wake on LAN](https://www.home-assistant.io/integrations/wake_on_lan/). Test it in Home Assistant first.

### Choose how Akurr starts the TV

- **For a member**, return to **Household TVs & profiles**. Choose **TV in Home Assistant**. Under **Open Jellyfin**, choose the TV's Jellyfin source, an automation that wakes the TV and opens Jellyfin, or manual startup. Press **Save permissions**.
- **For an administrator**, go to **Jellyfin → Play on TV**. Enable **Wake TV when playing**. Under **Wake automation**, select **Use TV power action** for the paired TV or choose an enabled automation. Turn automatic wake off if you prefer to switch the TV on yourself.

Akurr checks the automation's conditions. If the TV wakes but stays on the home screen, check the selected app source. If you rely on an automation without an app source, make sure the automation also opens Jellyfin.

## Watch a movie or an episode

- **Movie** — Open **Jellyfin → Movies**. Search by title, or open **Filters** to pick a library, genre or sort order. **Recently added** puts the newest additions first. Tap it again to go back to your previous order.
- **TV show** — Open **Jellyfin → TV shows**, choose the show, season and episode. On a phone, use **Info** and **Episodes**. Look for **Play next episode** when available.
- **Resume** — Open **Continue Watching** on **Overview** or **Jellyfin**. Choose a title and select **Resume on TV**. Jellyfin needs a saved position for that profile.
- **Another way to start a movie** — Open a downloaded movie from **Radarr → Library** or **Seerr**. If Jellyfin finds more than one copy, select the version you want.

Open a poster to check the cast, running time and ratings. When Jellyfin provides them, you can compare file sizes, video, audio and subtitles. A movie can have several versions. For shows, select a season to see episode sizes.

## Use the remote

When the assigned app is playing, look for **Now playing** above **Continue Watching** or open the current title.

| Control | What happens |
| --- | --- |
| Centre button | Pause or resume. |
| Curved arrows | Skip back 10 seconds or forward 30 seconds by default. Change the seconds in **Jellyfin → Play on TV**. |
| Timeline | Drag to jump to a different point if the app allows it. |
| Previous or Next | Play the adjacent available episode, even across seasons. |
| Speaker, slider or − / + | Mute or change volume when supported. Members use their paired TV. An admin can choose a soundbar under **TV volume device**. |
| Audio & subtitles | Open the track menus to change the sound, turn on subtitles or switch them off. |
| Stop ■ | End the video and leave the TV on. |
| Power ⏻ | Tap the button next to **Stop**. Check the TV name, then choose **Turn off** or **Cancel**. |
| TV name or playback method | Expand **Stream details** to see how the file is playing. |

If volume controls fail, check whether that Home Assistant user can control the paired media player.

The power button appears during playback when the paired LG or Samsung TV is on and supports **Turn off** in Home Assistant. For your own TV, select **LG webOS or Samsung TV** in the card settings. For each household member, choose **TV in Home Assistant** under their TV assignment. The button always uses this TV, even if you have selected a separate volume device.

If you change your mind, choose **Cancel** or press **Escape**. The question also closes after 30 seconds. Akurr checks the TV and the playing title again before sending the command.

### Change the language while watching

1. Open **Jellyfin** on the card while the movie or episode plays on your TV.
2. In **Now playing**, tap **Audio & subtitles** below the volume controls.
3. Use **Audio track** to change the sound. Use **Subtitles** to choose a language or **Off**. You can listen in English and read Lithuanian subtitles if the file has both.
4. Give the TV a few seconds to switch. Tap **Audio & subtitles** again to close the menus. The **Direct Play** or **Transcoding** row opens separately.

The row appears when Jellyfin reports at least two audio tracks or one subtitle track in the file you are watching. A separate copy of the movie in another library has its own tracks. If a menu is disabled or the TV does not confirm the change, use the Jellyfin app on the TV.

## See who is watching

**Continue Watching** uses Jellyfin's saved progress. The separate **Playback** tab uses **Jellystat 1.x** for live streams and recent viewing history. You can use the remote without giving someone access to Playback.

1. Connect **Jellystat (Playback)** under **Akurr → Reconfigure**.
2. In **Edit card → Permissions → Playback**, tick the viewers and press **Save permissions**.
3. With Jellyfin connected, link each member's Jellyfin profile too. A member sees their own sessions and history. Administrators see the household view.

> [!NOTE]
> With Jellystat alone, selected viewers see household activity. If you remove Jellyfin, Akurr clears the selected Playback viewers. Choose again only if you want to share that household view.

### 📊 Watch statistics

1. Open **Playback → Statistics** and choose **Today**, **7 days** or **30 days**. The dates follow the clock on your phone or computer.
2. As an administrator, tap a name under **By viewer** to see that person's watch time, favourite titles, devices and playback methods. Tap the name again to see everyone.
3. Scroll to **What was watched** for individual plays, including episode numbers, dates and times. Tap **Show more** to see older entries.

Members with Playback access and a linked Jellyfin profile see only their own statistics. The longer household report is for administrators. The **Activity** tab keeps its usual permissions.

Akurr checks up to 250 recent plays from Jellystat. Repeat plays count separately. Watch time adds up recorded durations, so two people watching for an hour each count as two hours. Live streams appear under **Activity**. If the limit is reached, the card warns that older plays may be missing. Reopen **Statistics** to refresh the report after two minutes.

**Direct Play** means the device can play the original file. **Transcoding** means the server is converting video or audio while it plays. Video can play directly while audio is converted. Expand the details to check the formats, bitrate, conversion speed and reason when available.

[Back to Akurr](../README.md) · [Requests and seasons](REQUESTS.md) · [Card settings](SETTINGS.md)
