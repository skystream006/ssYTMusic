# ssYTMusic

ssYTMusic is a Chromium WebView-based Android app dedicated to YouTube Music. It opens directly to `https://music.youtube.com/` with no address bar, keeps normal WebView cookies/history, blocks common ad and tracking requests, and provides an in-app settings panel for:

- mobile or desktop user agent mode dropdown
- a **Disable app overlays** switch for troubleshooting taps on the website
- system, light, or dark app theme dropdown
- video display default for showing the song thumbnail instead of available video
- seven independent YouTube controls under **Block Page elements** (collapsed by default)
- an **Open supported links** shortcut to Android's settings for handling `music.youtube.com` links
- **Check for updates** using this repository's latest GitHub release
- back, forward, refresh, and home navigation
- optional debug logging
- a **Stats for nerds** overlay with live memory, network, and storage usage
- password-protected **Kid mode** for playlist-only listening
- browser-based **Login to Music Server** and playlist/song jobs for [ssYTDLP_Server](https://github.com/skystream006/ssYTDLP_Server)

System Back (button or gesture) and the settings Back button navigate through page history.
When no previous page is available, they open Home (Library in Kid mode) instead of exiting the app.

A fresh app open restores the last page and saved position without starting playback automatically.
Tap Play to start listening. Explicit notification/media controls still work, and reopening the app
does not interrupt music already playing in the background.

The app rotates normally with the device. The webpage resizes to fill the available
width and height in either orientation, without portrait scaling or side margins.
YouTube Music's orientation APIs still report portrait. Native settings and controls
rotate with the app.
Orientation-only JavaScript media queries also stay in portrait so rotating or opening
in landscape does not automatically make the media player fullscreen. Width/height
media queries and responsive CSS still use the full available window; explicit fullscreen
controls remain available.

Hold the Settings button for **3 seconds** to hide it for **5 seconds**, after which it
automatically reappears. A normal tap still opens Settings.

If the website scrolls but taps are being intercepted, try **Disable app overlays** in Settings.
It hides the native Stats for nerds panel and Debug shortcut, and moves Settings and Kid mode
Home (when enabled) to a bar below the website. The switch is off by default, persists across
app restarts, and applies without reloading the website. It does not hide YouTube Music's own
dialogs or change playback controls. Debug logging and log actions remain available in Settings.

**Advanced** contains Supported links first, followed by Kid mode, Diagnostics (Stats for nerds),
and Enable logging with its log actions. **Advanced** and **Block Page elements** start collapsed
each time Settings opens. Tap either heading to expand or collapse its controls.
**View log**, **Share log**, and **Clear log** appear together in one row.

## Block Page elements

All switches persist independently and update the current page without reloading playback.
Their defaults apply to new and existing installations that have not saved a choice:

| Setting | Default | Effect |
| --- | --- | --- |
| Block YouTube Shorts | On | Hides Shorts shelves, cards, and navigation links. |
| Block YouTube Playables | On | Hides game shelves, cards, and navigation links. |
| Block YouTube recommended content | Off | Hides suggested next videos, Related, automix suggestions, and end cards. |
| Block YouTube distracting elements | Off | Hides page sign-in/account buttons, menus, comments, and video descriptions. |
| Block YouTube thumbnails | Off | Hides browsing/search artwork and hover previews, retaining titles and play controls. |
| Block YouTube auto-dubbed videos | On | Hides marked video cards and filters auto-dubbed audio formats from newly loaded player responses. |
| Block YouTube members-only videos | On | Hides video cards with members-only badges/metadata. |

Turn off **Block YouTube distracting elements** to sign in or use page account/track menus.
The native Settings button, search, and playback controls remain usable. Blocking thumbnails
does not change current-player/notification artwork or **Show song thumbnail for videos**.
Recommendation blocking preserves the Home feed (also excluded by Brave's current recommendation
list) and your explicit Music playlist queue; it hides Music's Related and automix suggestions,
not the user-selected Up next queue. It does not disable autoplay or enforce Kid mode.
Disabling an option restores only this feature's presentation; it cannot undo Kid mode restrictions.
Auto-dubbed audio already loaded into a player changes on the next page load, not mid-song.

The option inventory was verified against Brave's
[Android media settings](https://github.com/brave/brave-core/blob/5281b2736873bb16f0aee09778e5019c3faa4db9/android/java/brave-res/xml/media_preferences.xml).
The [brave-browser overview](https://github.com/brave/brave-browser#readme) points to brave-core
for source. Behavior was traced through Brave's
[filter catalog](https://github.com/brave/adblock-resources/blob/6da9b247c3368baa8b4f24cd02046e18702a6527/filter_lists/list_catalog.json),
its [YouTube lists](https://github.com/brave/adblock-lists/tree/544b8275c5947b3f4a819007216cd776ef98724e/brave-lists),
and the catalog's [EasyList custom lists](https://github.com/easylist/easylist/tree/ba2dda41e2c9eb849a7688fb2eb8a0ed95d95452/custom-lists).
ssYTMusic implements these categories independently for its Music WebView, not Brave's filter engine.
No filter lists or executable scripts are downloaded at runtime.

Filtering is limited to the top-level `https://music.youtube.com` page, including dynamically
inserted/recycled results. It never runs on Google sign-in pages or changes playback media.
Brave's mobile YouTube-specific controls are adapted to Music's page structure, with support for
recognizable desktop/mobile YouTube renderers. Results depend on the site's current markup and
badges; this is not a content rating or access-control system. A current Android System WebView
allows installation at document start; older WebViews apply after page load and may briefly show
elements or miss early audio responses. Browser fixtures cover the behavior; live YouTube Music
and Android device verification are still needed.

## Player presentation

The launcher icon uses metallic silver-gradient ssYTM lettering and a matching music note,
with a red circular ring, border, and equalizer. Both standard and round launchers use the
same adaptive icon on Android 8 and later, so the launcher applies its own shape without
wrapping the artwork in a padded legacy badge. Android 13 and later also have a monochrome
layer for themed icons. Older versions use density-specific bitmap fallbacks.

The YouTube Music wordmark in the page is replaced with the bundled ssYTMusic logo, which is served
to the WebView from a synthetic same-origin path instead of the network.

In the expanded media view, swipe down on the video area to compact the player, up to
open **Up next**, left for the next song, or right for the previous song. These gestures also work while the song
thumbnail is shown. Swipes are disabled on compact/minimized media and all other pages.
The media follows a recognized drag along its main axis, then settles back on release or
cancellation; reduced-motion preferences disable the settling animation.
Taps and player controls retain their normal behavior.

The experimental **Compact player** shrinks the existing player page above the transport bar and exposes the
browse surface; **Expand player** restores its presentation. Dedicated native minimize/toggle
buttons use this app presentation while expanded. ssYTMusic does not replace/reload media, change
YouTube Music's internal player state, or resume an intentional pause. Track changes can continue
in compact mode while the same player remains expanded internally. If navigation changes that state,
the player is replaced, or fullscreen begins, compact presentation is removed rather than forcing
the site's state back. Temporarily hidden or inert page containers during backgrounding do not
discard compact presentation; reopening the app refreshes the existing controller without reloading
the page or restarting playback. On unsupported page structures, the minimize icon retains its normal site
action and swipe-down clicks an available native minimize control instead. This fallback can trigger
the site's playback restrictions; it does not force playback to resume. Compact mode depends on
YouTube Music's DOM and is not a verified workaround for
site playback restrictions. Live YouTube Music was unavailable during development; checks used
a synthetic browser page, not the live site. Browsing/navigation may still trigger site playback
restrictions. Live playback, browsing, and restricted-content behavior require device verification.

## Supported links

To open YouTube Music links in ssYTMusic, choose **Advanced → Open supported links** in the settings
panel, enable the Android setting, and select `music.youtube.com` if prompted. Android 12+
opens the app's link settings directly; older devices (or devices without that screen)
open App info, where **Open by default** can be configured. Android requires user approval;
the app cannot silently make itself the default link handler.

## Music Server

In Preferences, choose **Login to Music Server** and enter your server's HTTPS
`PASSKEY_ORIGIN`, including its port (for example, `https://music.example.com:4000`).
Register a passkey and obtain account approval in the server's web UI first.
The address must be reachable from your phone and its certificate trusted by both
Android and your browser; ssYTMusic never bypasses TLS verification.

Login opens in your external browser for passkey authorization, then returns through
`com.ssytdlp.app:/oauth/callback`. If Android asks which app to use, choose ssYTMusic.
The server currently requires this shared callback scheme; another installed
ssYTDLP client may also claim it. PKCE protects the authorization code.
Login state and sessions are encrypted with Android Keystore-backed keys in
app-private, non-backed-up storage. If you close the browser without completing
login, choose **Cancel server login** in Preferences before trying again.

Once logged in:
- **Send current playlist to Music Server** sends the current page URL to
  `POST /api/jobs`. It only appears when the page has a nonempty `list` parameter,
  and updates while Preferences stays open.
- **Send current song to Music Server** reads the current player track and sends
  a standalone `https://music.youtube.com/watch?v=…` URL without playlist, radio,
  index, or tracking parameters, even when browsing another page during playback.
  Start a song first if no current player track is available.
- **Log out of Music Server** removes the saved login. Log in again to switch servers.

Expired or rejected sessions require a new browser login. Requests report success
or failure and are not automatically retried, avoiding duplicate jobs after an
uncertain network result. This login is separate from YouTube Music sign-in.

## Kid mode

Sign in first, then open **Settings → Advanced → Kid mode**. Enabling immediately asks
you to choose and confirm a non-empty password. Cancelling leaves the mode unchanged.
Turning it off requires that same password; an incorrect password keeps it locked.
Only a salted, slow password verifier is stored in app-private preferences, not the password.
The setting survives restarts. Keep the password safe: there is no in-app password recovery.

While enabled, launches, incoming links, and Home open
`https://music.youtube.com/library`. A Home button overlays the upper-left corner
only in Kid mode, letting you return to Library without opening Settings.
The page logo remains visible but is disabled
instead of redirecting. Open a playlist in the library before playing its songs.
The page's settings/menu buttons, navigation buttons, mini guide, search box, and Related
tab are removed. Autoplay is switched off and its section hidden and disabled.
Songs must be verified against the opened playlist, including when using notification
controls or skipping tracks; radio mixes and standalone song links are not allowed.
Briefly missing playlist metadata does not pause an already-verified track while its
player, media element, source, and verified song identity remain unchanged. New sources,
track changes, unknown song identities, or a different playlist still require verification.
These checks never force playback to resume after a pause.

Kid mode requires a current Android System WebView with document-start script support.
It is an app-level restriction, not a device parental-control or explicit-content filter:
it does not rate songs, protect other apps, or prevent someone from clearing ssYTMusic's
Android app data. Restrictions depend on YouTube Music's page structure; if playlist
membership cannot be verified, playback is blocked rather than allowing an unknown song.

## App updates

The app and repository are now named **ssYTMusic**. The Android application ID remains
`com.skystream.ssmusic` so compatible, same-key APKs update existing installations rather
than installing a separate app. Internal preference, storage, and bridge identifiers are
unchanged to preserve settings, sign-in state, and logs.

Older builds still check the previous repository address and may reject GitHub's rename
redirects. If their update check fails, download the latest APK from the renamed repository's
releases and install it over the existing app once; do not uninstall and lose your app data.

On a fresh app launch, ssYTMusic checks the
[ssYTMusic releases](https://github.com/skystream006/ssYTMusic/releases/latest)
for a newer stable release and shows
**Update available to version {version}** when one exists. This automatic check does
not download or install anything.

Choose **Check for updates** in settings to check manually. If already current, a toast
shows **App is up to date with latest version {version}**. If behind, the app downloads
the release APK into its private storage, showing a progress bar and downloaded/total KB
below the update button, then opens Android's installer. Closing settings does not stop
the download; reopening settings shows its current progress. On Android 8+,
allow installation from ssYTMusic if prompted, then return to the app to continue.
Android requires your confirmation and a compatible signing key; updates are never
installed silently. Checking and downloading require an internet connection.

## Stats for nerds

Enable **Stats for nerds** under **Diagnostics** in settings. The preference is saved, and
the touch-through overlay stays above the app content but below settings, so playback and
navigation remain usable. Settings can be scrolled on smaller screens.

Memory shows the current app process's proportional set size (PSS), excluding isolated
WebView renderer processes. Network shows download/upload rates for the app UID as reported
by Android, which may exclude traffic attributed to isolated WebView processes. The first
network sample and unsupported metrics display **Unavailable**, not a misleading zero.
Memory and network refresh approximately every second while the app is visible.
Storage counts app-private data and cache (including WebView storage), plus app-specific
external files/cache, not the installed APK or device-wide usage. It refreshes approximately
every 30 seconds on a worker thread. Sampling stops when disabled or the app is hidden.

## Logging

Logging is off by default. Turn on **Enable logging** directly in settings, then choose:

- **Full logging**: the existing 512 KB rotation with one backup.
- **Reactive logging**: keeps the latest 100 messages in one bounded file, dropping the oldest
  message with its entire stack trace. Switching to this mode trims the current file and removes
  the full-log backup. Exceptionally large entries are capped at 16,384 characters with an explicit
  truncation marker (at most about 4.7 MiB for 100 UTF-8 entries).

Both modes stay enabled until turned off and survive restarts; existing enabled installations
continue with full logging. Canceling the choice leaves logging off. Turn logging off and on
again to change mode.

While logging is enabled, a native **Debug** button appears at the lower left above
the playback controls. Tap it to open the log viewer directly, with **Refresh** and
**Clear log** available without closing the viewer. The Debug button disappears when
logging is disabled. Choose **Full logging** when diagnosing intermittent pauses.

Verbose playback diagnostics record media play/pause/load call stacks (script URLs
redacted), playback/buffering/error events, media/source sequence numbers, ready/network
state, buffered ranges, and throttled progress snapshots. Native media-session commands
and sync state are logged alongside them to distinguish page calls, buffering, and
external controls. These diagnostics do not resume playback or log raw media source URLs.
Periodic notification updates are silent and only publish the newly synchronized
playback state; an already-active media session is not reactivated on each update.

Logging records app
activity — lifecycle events, navigation, permission decisions, blocked ad requests, playback
state, media notification commands, media-player swipes (direction, action, and whether the
control was clicked or unavailable), and uncaught exceptions. Every entry names the calling
code, and warnings, errors, and crashes carry a full stack trace. Entries go to logcat and to
a private log file (`files/logs/ssmusic.log`) managed by the selected mode. Use
**View log** to open a scrollable, selectable text snapshot in the app, with **Refresh** to
load newer entries and **Clear log** to delete the saved log and its backup. This also works
with logging disabled for entries already saved. Use **Share log** to send the file to another
app. Because the log records visited YouTube Music URLs and track metadata, only share it
with people you trust.

To diagnose swipes, enable logging, reproduce the gesture, then open **View log**. Native
touch reception and gesture rejection/cancellation are logged as well as completed actions,
so a gesture that never reaches the page's touch handlers is no longer silent.
Detailed gesture diagnostics also record native touch coordinates, pointer/move counts,
forwarding and handling results, and page touch/click delivery and default cancellation.
An asynchronous native hit test and page event hit tests describe nearby element tags,
bounds, visibility, and pointer-event state to help identify blocking overlays. A missing
window-bubble observation can indicate stopped propagation, but does not identify which
handler stopped it; a handled native event does not prove that a page action succeeded.
When the native hit test finds only the HTML root or no target, it also samples known page
containers independently of hit testing, at most once per second. That snapshot reports
viewport size, container styles and bounds, and whether the app's touch recovery was blocked.
These diagnostics run only with logging enabled, omit page text, form values, IDs, classes,
and URLs, and do not cancel or synthesize gestures. Move events are counted rather than
logged individually.

The app requests the browser permissions YouTube Music may need, including camera, microphone, notification, and foreground playback permissions. When you send the app to the background, it keeps a low-priority playback notification active so music can continue playing.

Buffering keeps the playback service active, and pausing retains notification controls so you can
resume without reopening the app. Audio focus remains managed by WebView: calls and other audio
apps can still interrupt playback. Force-stopping the app or device-specific battery restrictions
can stop playback and remove its notification.

Instead of automatically confirming **Are you still listening?**, ssYTMusic refreshes the page
when the sixth song starts without user interaction, including while the app is in the background.
A native check every five seconds backs up song-start events while the app is not interactive.
Refreshing or interacting with the page,
app, or notification playback controls resets the count; pausing, buffering, and resuming the
same song do not count as new songs. A refresh uses the site's normal page-loading behavior
and may briefly interrupt playback.

## Build

```sh
./gradlew test assembleDebug
```

The optional real-browser page-blocking and media-swipe regressions require Node.js and Playwright with Chromium
available on the Node module path:

```sh
node --test app/src/test/js/page_elements.test.js
node --test app/src/test/js/media_swipes.test.js
```

Set `CHROME_BIN` to use an existing Chromium/Chrome executable instead of Playwright's browser.
These tests use intercepted local fixtures, not the live YouTube Music service.

Builds require Git and a full-history checkout (`git fetch --unshallow` for an existing
shallow clone). `app/build.gradle` derives both Android version fields from the number
of first-parent commits after the fixed baseline commit `23d6b35` (version `0.10.02`,
code `36`). Each new commit on `main`, including a merged pull request, advances both
fields by one: the next version is `0.10.03`, code `37`. Patch and minor components
roll over at 100 (for example, `0.10.99` becomes `0.11.00`). Do not move the baseline
or manually bump the version fields.

GitHub Actions tests and builds debug APK artifacts and reads the version from the
built APK metadata, so the app, artifact name, and release tag agree.
The **Android APK** workflow runs on pushes to `main`, pull requests, and manual
dispatches. It only tests, builds, and uploads APK artifacts; it does not publish
GitHub releases automatically after merges.

To build a release manually, open **Actions → Manual Android Release → Run workflow**.
This separate, manual-only workflow always checks out the latest `main` and uses its
Git-derived version without incrementing it again. Rebuilding the same commit uses
the same version in either workflow. It runs tests,
uploads a debug-signed `ssYTMusic-v<versionName>.apk` artifact, and publishes a new release tagged
`v<versionName>` with generated release notes, marked as latest.
If that version's release already exists, it is left unchanged; the rebuilt APK is
still available in the workflow artifacts. Merge new changes into `main` when you
need a new release. Pull request artifact versions are previews, not reserved release
versions; the final version is calculated from the merged commit on `main`.

## AI engineering Skills

The canonical collection at
`/home/runner/work/ssYTMusic/ssYTMusic/Skills` contains six engineering domains:
**webview-shell**, **playback**, **kid-mode**, **music-server**, **diagnostics**,
and **delivery**, plus a lightweight **repo-router** for ambiguous or cross-domain
requests. Skill metadata selects the domain; concise control planes point to
source symbols, conventions and targeted tests in on-demand references.
Do not load the entire collection for each task.

For Copilot CLI, register the collection in an interactive session:

```text
/skills add /home/runner/work/ssYTMusic/ssYTMusic/Skills
/skills reload
/skills list
/skills info repo-router
```

Use your actual absolute checkout path if different. Directory registration
does not copy the Skills. Confirm all seven locations in a fresh session before
relying on automatic selection; registration was not run in the authoring
sandbox. This is a CLI integration, **not a claim of cloud-agent auto-discovery**
from the custom root. No duplicate tree or unverified symlink adapter is included.

See the [router](/home/runner/work/ssYTMusic/ssYTMusic/Skills/repo-router/SKILL.md)
for routing, and the
[discovery and validation guide](/home/runner/work/ssYTMusic/ssYTMusic/Skills/repo-router/references/validation.md)
for supported integration, test commands and coverage limitations. Repository
links in the references use the authoring checkout's absolute root; resolve their
suffixes against your checkout when working elsewhere.
