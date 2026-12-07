# India Metro for Android

**3.0: native map.** The map is drawn natively from bundles exported from the web app (`scripts/app_bundle.mjs`),
and routes, fares and timetables run offline in the website's own engine (`src/engine/engine.ts`) inside
Android's JS sandbox. Data is generated, not committed: run `BASE=<web app server> ./sync_from_web.sh`
before building.

The Play Store app for [metro.reclaimchennai.city](https://metro.reclaimchennai.city).

It is a native Kotlin/Jetpack Compose shell around the metro map:
- **Native** (Compose): splash, welcome (language, then metro system), the menu and settings,
  city and language pickers, About, Feedback, notifications, back handling, theme.
- **The map**: drawn natively (see above). The web-only views open the site in a WebView. Inside the app,
  the web code switches to *app mode* (the web app's `src/core/appbridge.ts`): no browser bar, none of
  its own top bar or map buttons, and it is driven by the native menu.

Version 1 was a Trusted Web Activity (tag `twa-v1`). It showed Chrome's URL bar on any phone
where the site's `assetlinks.json` wasn't live, and it couldn't put native screens around the map.

## What it does

- **Splash → welcome**: the system splash (the roundel), then a first-run welcome screen.
  - The user chooses a language from 13, each shown in its own script. The native strings switch
    language live.
  - Then they choose a metro system. Each of the 19 has its own landmark, taken from the site's
    pixel sprites (`src/art/sprites.ts`) and drawn as one uniform set: grey pictograms, with the
    chosen city in colour and a green dot.
  - The map loads behind the welcome screen. "Explore" waits for that city to be drawn, then the
    welcome scales away while the map flies in from the whole network (`MapView` `intro`).
- **Returning users**: the splash stays up until the map is ready (at most 2.5 s), then the same fly-in.
- **The map screen**: the map plus one round menu button at top right. It carries a red dot when
  the service has disruptions.
- **Menu**: grows out of the button as a circle into the settings page. Back or ✕ folds it away.
  - Header: close, "Settings", and the light/dark toggle at top right (the sun/moon switch from
    police.reclaimchennai.city).
  - City card: landmark, name, lines, stations and operator. It opens the same landmark grid.
  - Language: the same list as the welcome screen.
  - Map view: Schematic or Geographic.
  - Future lines on/off, and "Coming soon", which opens the site's opening timeline.
  - Service status, which opens the site's service panel.
  - Notifications, with an explanation of what is sent.
  - Footer: About · Feedback · version.
- **Notifications**: hourly (WorkManager), the app reads the operator notices the site already
  scrapes (`/service/<city>.json`) for the user's city and posts the new ones. The first check for
  a city only records what is already there. Today only Delhi (DMRC) has a feed; other cities
  start working as soon as their scraper publishes one. No push server and no Firebase.
- **Switching city**: the old map is held as a picture while the new one loads underneath, then
  dissolves (drifting slightly toward you) as the new map flies in.
- **Experimental** (menu card):
  - The 3D map (beta; Chennai so far). It opens the geographic view tilted, with viaducts,
    tunnels and entrances.
  - Metro Builder and the posters, opened in the same view with a "‹ Map" pill to return.
- **Feedback**: a native form (wrong data, not working, idea, plus an optional reply address). It
  posts to the site's relay (`/api/feedback`, the web app's `scripts/feedback_relay.py`), which forwards
  it to the "Indian metro rail" Telegram group through the project's bot. The bot token lives only
  on the server (`deploy/feedback.env`), never in the app.
- **Deep links**: `https://metro.reclaimchennai.city/...` links (`/delhi?from=rajiv-chowk&to=hauz-khas`)
  open in the app once `assetlinks.json` verifies. The link's `lang` is dropped, so the app keeps
  the user's own language. Links to other sites open in a Custom Tab.
- **Native details**:
  - Edge-to-edge with system bars in the map's colour.
  - Per-app language with no restart (Urdu right-to-left).
  - Haptic tick and spring press on every control.
  - Predictive back. Back on the bare map leaves the app warm instead of closing it.
  - Text size is fixed for the map so the phone's font scale can't break station labels.
  - Long press belongs to the map (station sheet), not text selection.
  - The renderer restarts instead of crashing if Android reclaims it.
- **Offline**: the site's service worker serves the shell and the cities already opened. If the
  first launch has no network, a native "No connection" screen with Try again is shown.
- **Size**: 1.4 MB release APK (R8 plus resource shrinking).
- **Fonts**: Schibsted Grotesk is bundled (OFL, `licenses/`). Indic scripts use the phone's Noto fonts.
- **Translations**: the app's own strings are in all 13 languages. The long About paragraphs and
  the offline message are translated into Hindi and Tamil, and are English in the other 11.

## Layout

```
app/src/main/java/city/reclaimchennai/metro/
  MainActivity.kt   splash, deep links, share sheet
  AppModel.kt       user choices + what the map reports; pushes commands to the page
  MetroWeb.kt       the WebView: settings, own-site navigation, Custom Tabs, renderer recovery
  WebBridge.kt      window.MetroAndroid: initial(), onState(), share()
  Prefs.kt, Cities.kt, Notices.kt
  ui/  MetroApp (map + menu reveal + welcome), Welcome, Menu (settings, pickers, About),
       Feedback, Common (landmark grid, language grid, theme toggle, menu button), Theme
app/src/main/assets/cities.json, res/drawable-nodpi/city_*.png, res/values*/web_strings.xml
       generated from the repo root: npx tsx scripts/android_export.ts android/app/src/main
app/src/main/res/values*/strings.xml   the app's own strings in 13 languages
```

Re-run the export whenever the web app adds a city, a landmark or one of the shared strings.

## Build and run

`./gradlew assemblePreview` builds the optimised release build signed with this Mac's debug key
(`app/build/outputs/apk/preview/app-preview.apk`). It installs over debug builds and is the one to
judge smoothness with: Compose in a debug build is much slower.

JDK 17 and the Android SDK are already on this Mac.

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

To try web changes before deploying them, run a local production build of the site (from the repo root:
`npx vite build --outDir /tmp/appdist && npx vite preview --outDir /tmp/appdist --port 4173`), then:

```bash
adb reverse tcp:4173 tcp:4173
./gradlew assembleDebug -PmetroBaseUrl=http://localhost:4173
```

Plain HTTP to localhost is allowed in debug builds only (`src/debug/res/xml/network_security_config.xml`).

On the Mac emulator, start the AVD with `-gpu host`. The "chennai" AVD has 2 GB RAM and swaps,
so its frame times (150–300 ms) say nothing about a real phone. Check animations on a device.

## Web app mode

The map, routes and fares are native and offline. The 3D view, the Builder, posters, the service
panel and the timeline open the live site in a WebView, which runs in "app mode" when the app's
`MetroAndroid` bridge is present (`src/core/appbridge.ts` in the web app): no top bar or map
buttons of its own, commands from the app, state reported back. Web visitors see no difference.

## Release signing and Play upload

Use **Play App Signing** with a separate upload key. Back the key up off this machine on the day
you make it: a lost upload key means a reset request to Google.

```bash
$JAVA_HOME/bin/keytool -genkeypair -v -keystore upload.jks -alias upload \
  -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Reclaim Chennai, O=Reclaim Chennai, C=IN"
cat > keystore.properties <<'EOF'
storeFile=upload.jks
storePassword=…
keyAlias=upload
keyPassword=…
EOF
./gradlew bundleRelease     # → app/build/outputs/bundle/release/app-release.aab
```

`keystore.properties`, `*.jks` and `*.keystore` are gitignored.

## Play Store checklist

1. **Developer account**: play.google.com/console, $25 once. A new *personal* account must run a
   closed test with 12 testers for 14 days before it can publish to production.
2. **Upload key**: create it and `keystore.properties` (above), and back both up.
3. **Create the app**: "India Metro", default language English (India), free.
4. **App signing**: enable Play App Signing. Put the app signing key's SHA-256 (Play Console →
   App integrity) and your upload key's SHA-256 into `public/.well-known/assetlinks.json`, then
   deploy the site. This makes shared links open the app instead of the browser.
5. **Build** with `./gradlew bundleRelease` and upload the `.aab` to Internal testing first.
6. **Store listing**:
   - Short description (80 characters) and full description.
   - 512×512 icon: `play/store_icon.png`.
   - 1024×500 feature graphic.
   - Phone screenshots: welcome, map, trip, menu.
7. **App content**:
   - Privacy policy URL (a page on the site).
   - Data safety: nothing collected by the app itself. Feedback is sent by the user's own email app.
   - Ads: none.
   - Content rating questionnaire: likely Everyone.
   - Target audience: 13+.
   - State in the listing that it is unofficial and not affiliated with CMRL, DMRC or any other
     operator; avoid operator logos.
8. **Testing**: closed testing (12 testers for 14 days if the account is new), then promote to
   Production.
9. **Updates**:
   - Map, data and fare changes ship with `./deploy.sh` and reach the app at once.
   - A new app release is only needed for native changes or Play's yearly target-API bump. For
     those, bump `versionCode` and `versionName` in `app/build.gradle.kts`.
