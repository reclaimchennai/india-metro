# Chennai Metro: one feed

Three feeds described Chennai Metro, none complete (audit D2 §3c, 4 Dec 2026). `chennai-india-metro`, built by
`scripts/gtfs_export.ts`, is now the single authoritative one. This note says what it takes from where and what the
other two should become.

## What `chennai-india-metro` holds

| Part | Source | Notes |
|---|---|---|
| Station and route ids | this repo (`src/cities/chennai.ts`) | `blue`, `green`, `yellow`, `mrts`; station ids as in the app, so GTFS-Realtime alerts (`scripts/gtfs_rt.py`) keep resolving |
| Blue and Green trains, Monday to Saturday | Chennai One's CMRL feed (`chennai_one/dataset/gtfs_clean/cmrl`), through `scripts/chennai_one_import.ts` | real times to the second at every stop. Cleaned on the way in: line and direction decided from the stops, the terminus added (below), two garbage trips dropped |
| Blue and Green on Sunday | this repo's Sunday headways (`frequencies.txt`, `exact_times=0`) | see "Sunday" |
| Yellow Line (Poonamallee Bypass–Vadapalani, the 11 open stations) | this repo: CMRL's notice of 23 Oct 2026 (headway bands), one trip per train | Chennai One has it only as four headway templates |
| MRTS (Beach–St. Thomas Mount) | this repo (`src/cities/chennai.mrts.ts`, Southern Railway's timetable from 1 Nov 2026) | one trip per train number, agency `sr`, `route_type` 2 |
| Station entrances (212 at 41 stations) and the walkway from each to the platforms | Chennai One's CMRL feed | entrance ids kept (`ENT_…`); parent is this repo's station id |
| Platforms and changes between lines | this repo (`City.transfers`) | a platform stop per line at each station (`<station>:<line>`), `transfers.txt` with the app's walking times; the MRTS's own stations where they stand apart (Park Town at Central) are separate stops |
| Colours, names in Tamil and Hindi | this repo | |
| Fares | this repo | CMRL's fares under `cmrl`, the MRTS's under `sr`; no through fare |
| Track shapes | OpenStreetMap ways, through `scripts/osm_tracks.py` | |

### The crosswalk

Chennai One's 51 platform stops (`S00001`…`S00051`) each match one station here by position (all within 300 m; three
are 211–269 m away: Koyambedu, Vadapalani, Egmore, where the two sources place the station point differently). The
table is `crosswalk` in `scripts/data/chennai_one/cmrl.json`. Three names differ in spelling only (Thiruvotriyur /
Thiruvottriyur Theradi, Iyappanthangal / Iyyappanthangal, Poonamallee Government / Govt. Hospital).

### What the import changes in Chennai One's trains

Chennai One builds its timetable from CMRL's station departure boards, which leaves marks:

- **No train reaches its terminus.** A departure board does not list a train at its last stop, so all 749 trains end one
  station short (no trip arrives at Airport, Wimco Nagar Depot, Central on the Green Line, or St. Thomas Mount). The
  import adds that last stop, timed by this repo's running time for the hop, with `timepoint=0` (approximate). 747
  trains got one.
- **Line labels and directions.** Two early Green Line trains are labelled Blue; 45 trains (the peak Washermenpet–Alandur
  short workings and others) carry the wrong `direction_id`. The import decides both from the stops.
- **Green Line trains to the Airport** (about half of them) are kept as Green Line trips that continue over the Blue
  Line's Alandur–Airport stations.
- **Dropped:** `1062301_WD` and `0172601_WD` (three stops at one minute, a stop repeated).

### Sunday

Chennai One's feed runs its weekday timetable on all seven days (one service, `Regular`). Its build of 1 Sep 2026 has
separate Sunday trains, but only from 15:25 onwards (a capture of one Sunday afternoon), so the sources hold no whole
Sunday timetable. The feed therefore uses this repo's Sunday headways for the Blue and Green Lines: every 8 minutes
(Blue) and 9 (Green) between the first and last train, as `frequencies.txt` with `exact_times=0`. The Yellow Line and
the MRTS have their own Sunday service already.

Saturday is open: the weekday trains run Monday to Saturday here, as in Chennai One. CMRL announces a "Saturday
timetable" on some holidays, which suggests Saturdays differ; nothing in the sources gives one.

## What the other two feeds should become

| Feed | Today | Should become |
|---|---|---|
| `chennai-metro` in India_GTFS (ChennaiGTFS, built from Chennai One in October) | Blue and Green only, no Yellow Line, no colours, weekday timetable on Sundays, trains ending one stop short | **Superseded by `chennai-india-metro`.** Mark it so in `feeds.json` and the README, keep the zip for history, and leave it out of the national merge |
| `chennai_one/dataset/gtfs_clean/cmrl` (Chennai One's own build, 29 Nov) | the source of the real train times and entrances; its own ids (`S000nn`, which collide with Chennai One's suburban feed) | **Stays as a source, not a published feed.** Chennai One keeps building it for its own app; `scripts/chennai_one_import.ts` is re-run here when it changes. Worth fixing at the source: the missing terminus stop, the direction flags, a Sunday service |

The MRTS is also in Chennai One's suburban feed (one route per train number, Fares v2). `chennai-india-metro` carries it
as one coloured route so that metro and MRTS interchanges are in one feed; a national merge should take the MRTS from
one of the two, not both.
