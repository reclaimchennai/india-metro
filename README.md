# India Metro

Metro maps, routes and fares for every metro system in India: one schematic map per city that
morphs into true geography, A→B routing with token and card fares, platforms, next trains and
which car to board, every line under construction with its expected opening, live service
changes, 13 languages, light and dark. A web app you can install, and an Android app that works
fully offline.

## Get it

| | |
|---|---|
| **Web app (PWA)** | https://metro.reclaimchennai.city — open and "Add to Home screen"; updates automatically |
| **Android APK** | [Latest GitHub release](https://github.com/reclaimchennai/india-metro/releases/latest) |
| **Auto-updating APK** | Add this repo (`reclaimchennai/india-metro`) in [Obtainium](https://github.com/ImranR98/Obtainium); it pulls each new GitHub release |

## Screenshots

| Android | | | |
|---|---|---|---|
| ![Language](docs/screenshots/01-language.png) | ![Choose your metro](docs/screenshots/02-choose-metro.png) | ![Map](docs/screenshots/03-map.png) | ![Route](docs/screenshots/04-route.png) |
| ![Settings](docs/screenshots/05-settings.png) | ![Dark](docs/screenshots/06-dark.png) | ![Web, phone](docs/screenshots/web-mobile.png) | |

![Web app](docs/screenshots/web-desktop.png)

## What's in this repo

| Path | What |
|---|---|
| `src/` | The web front end (React + TypeScript + Vite): map, router, trip sheet, posters, Builder |
| `src/cities/` | Every city as data: lines, stations, geography, fares, timetables |
| `src/core/` | The engines: schematic layout, routing, fares, schedules, crowding, GTFS export |
| `src/engine/engine.ts` | The offline route engine the Android app runs (routes, fares, timetables in one script) |
| `android/` | The Android app (Kotlin + Jetpack Compose): native map drawn from exported bundles, offline routing — see [android/README.md](android/README.md) |
| `scripts/` | Data pipelines (fares, OpenStreetMap tracks, GTFS, live service), the app bundle exporter |
| `deploy/` | Docker Compose and Caddy config for self-hosting |

## Cities

| City | Operator | Lines | Stations |
|---|---|---|---|
| Chennai | CMRL | 5 | 145 |
| Delhi NCR | DMRC | 12 | 277 |
| Bengaluru | BMRCL | 7 | 148 |
| Mumbai | MMR | 10 | 168 |
| Pune | Maha Metro | 3 | 61 |
| Kolkata | Metro Railway | 5 | 73 |
| Hyderabad | HMR | 3 | 63 |
| Ahmedabad | GMRC | 4 | 54 |
| Lucknow | UPMRC | 2 | 32 |
| Kochi | KMRL | 2 | 36 |
| Jaipur | JMRC | 1 | 14 |
| Nagpur | Maha Metro | 2 | 69 |
| Kanpur | UPMRC | 2 | 28 |
| Agra | UPMRC | 2 | 26 |
| Meerut | NCRTC | 1 | 13 |
| Patna | PMRCL | 2 | 24 |
| Bhopal | MPMRCL | 2 | 28 |
| Indore | MPMRCL | 1 | 29 |
| Surat | GMRC | 2 | 37 |

## Run

```bash
npm install
npm run dev                      # http://localhost:3010
npm run build                    # production build (dist/)
npx tsx scripts/validate.ts      # data integrity + layout checks, all cities
npx tsx scripts/smoke.ts         # routing regression tests
```

## Features

- **Schematic ↔ geographic toggle.** Every station carries a schematic position
  and a real lat/lon, and the map morphs between the two in place. The
  geographic view adds coast, rivers and lakes from OpenStreetMap, so you can
  see how far the diagram bends reality. Between stations it follows the real
  track where the map has it (`City.tracks`, from OpenStreetMap's railway ways:
  every stretch in service in the cities `scripts/osm_tracks.py` has been run
  for); a hop without track is drawn straight on the map and gets no shape in
  the GTFS feeds.
- **Future lines.** Each section has a status (`open`, `construction`,
  `planned`) and an expected opening. Unfinished sections are drawn faded with
  a date tag, and the **Coming soon** panel lists them by year. An exact date
  (`2026-10-11`) opens the section automatically on that day; partial dates
  (`2027-Q1`) never auto-open. Stations can open later than their line (trains
  pass without stopping).
- **Tap-to-route interaction.** Tap a station to get a callout with its lines,
  status and **From / To** buttons. Labels stay a constant size on screen and
  are placed automatically around each station without overlapping, so zooming
  in reveals more of them.
- **Live service changes** (⚙): close stations (`skip` = trains pass, `blocked`
  = line cut), set a degraded interval per line (e.g. 24 min), post alerts.
  Routing updates instantly.

## Architecture

- `src/core/types.ts`: the `City` schema. A city is pure data: lines (ordered
  stations, headways, hours, status sections, `loop` for rings), stations
  (names, `geo`, aliases, `opens`), segments, transfers, fares, a layout spec
  and water features.
- `src/core/layout.ts`: run-based schematic layout. Key stations (termini,
  junctions, bends) are placed by hand on a grid. Every other station is
  spaced evenly along octilinear runs between them and kept clear of corners.
- `src/core/network.ts`: turns city data into render geometry for both views
  (projection, parallel offsets for shared corridors, per-section status).
  Also holds the date-aware status helpers and `geoSegments`, which estimates
  hop times from coordinates.
- `src/core/labels.ts`: greedy label placement with eight candidate positions,
  avoiding labels, station marks and line strokes.
- `src/core/routing.ts`: Dijkstra over station×line nodes. Only open sections
  are routable, unserved stations act as skips, and trains are signed to the
  last station in service.
- `src/components/MapView.tsx`: SVG renderer. Imperative pan/zoom, the morph,
  faded construction sections, capsule interchange marks, and a route
  highlight.
- `src/cities/`: one lazy-loaded module per city, plus `*.water.ts` (generated)
  and the registry `index.ts`.

## Data provenance

- **Chennai Phase I**: official CMRL API and fare charts (see `../metro_app`).
- **Chennai Phase II**: station order from the official *CMRL Phase II map
  (updated)*, cross-checked with CMRL and Wikipedia. Coordinates come from OSM
  where mapped. Elsewhere they come from the PDF's vector station dots,
  georeferenced against 81 OSM-known stations (median error ≈ 39 m). Corridor 4
  is **Yellow** per CMRL; C4 and C5 share the Alapakkam–Alwarthirunagar
  double-decker.
- **Delhi / Bengaluru**: station order from DMRC/BMRCL and Wikipedia;
  coordinates and 2026 renames from OSM. Fifteen unmapped Phase 4 Delhi
  stations have estimated positions (`geoApprox`, about ±500 m).
- **Opening dates**: news reports up to 10 Oct 2026; see `sources` in each city
  file. Targets often slip; update `sections[].opens` as dates firm up.
- **Track between stations**: OpenStreetMap railway ways, cached in
  `scripts/data/osm_rail/` (© OpenStreetMap contributors, ODbL). Distances in
  the app are not taken from it: most are still 1.12 × the straight line.
- Hop times for new lines are estimated from geometry (≈35 km/h including
  dwell). Fares: CMRL slabs, DMRC Aug 2025 slabs, BMRCL 2025 slabs.

## Tooling

- `scripts/osm-fetch.sh`: station nodes for a bounding box via Overpass.
- `scripts/osm_tracks.py`: the track between neighbouring stations of every
  line in service, from OSM railway ways (`fetch` once, `build` offline), and
  `scripts/check_shapes.py`, which fails a GTFS export whose shapes are not
  track.
- `scripts/osm_water.py`: coast, sea, rivers and lakes for the geographic
  view, simplified and written as TypeScript.
- `scripts/autolayout.ts`: proposes key-station grid positions from geography
  (fisheye core expansion, spacing relaxation). Use it as a starting point for
  a new city's layout, then refine by hand.

## Adding a city

1. Write `src/cities/<city>.ts`: stations with `geo`, line orders, statuses.
   Copy `bengaluru.ts` as a template. Use `geoSegments` if hop times are
   unpublished.
2. Generate water with `scripts/osm_water.py`.
3. Run `npx tsx scripts/autolayout.ts <city> <centreStation>` and paste the
   nodes into `layout`. Tune nodes and `runs` until
   `npx tsx scripts/validate.ts` is clean and the map reads well.
4. Register the city in `src/cities/index.ts`.

## Android / iOS

This is a standard Vite PWA. You can install it from the browser, or wrap it
with Capacitor for store builds:

```bash
npm i @capacitor/core @capacitor/cli
npx cap init "India Metro" com.example.indiametro --web-dir=dist
npx cap add android && npx cap add ios
npm run build && npx cap sync
```

## Not yet included

Delhi Red Line extension to Narela/Kundli (station names still provisional),
the Central Vista line, Rapid Metro Gurugram and the Noida Aqua Line (separate
fare systems), and the Chennai Airport–Kilambakkam extension (awaiting
approval).

Map data © OpenStreetMap contributors (ODbL).
