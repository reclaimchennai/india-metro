"""
Running times from DMRC's own static GTFS (Delhi Transport Stack): the median minutes between each
pair of neighbouring stations over every weekday trip, for every DMRC line plus the Aqua Line and
Rapid Metro; and, for the Aqua Line and Rapid Metro (which DMRC's frequency notices don't cover),
first/last trains and trains-per-hour bands. → src/cities/delhi.gtfs.ts

usage: python3 scripts/dmrc_gtfs.py <gtfs dir>
"""
import csv, json, math, os, re, statistics, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
G = sys.argv[1]
OUT = os.path.join(ROOT, 'src', 'cities', 'delhi.gtfs.ts')
APP = json.load(open(os.path.join(ROOT, 'scripts', 'data', 'fares', 'stations.json')))['delhi']
LINES = json.load(open(os.path.join(ROOT, 'scripts', 'data', 'fares', 'lines.json')))['delhi']


def km(a, b):
    return math.hypot((a[0] - b[0]) * 110.6, (a[1] - b[1]) * 111.3 * math.cos(math.radians(a[0])))


# '(East)' / '(West)' tell stations apart; '(Rapid Metro)' does not
norm = lambda s: re.sub(r'[^a-z0-9]', '', re.sub(r'\((rapid metro)\)|\b(metro|station|the)\b', '', (s or '').lower()))
by_norm = defaultdict(list)
for aid, a in APP.items():
    for n in [a['en'], *(a.get('alias') or [])]:
        by_norm[norm(n)].append(aid)
ALIAS = {'phase1': 'dlf_phase_1', 'phase2': 'dlf_phase_2', 'phase3': 'phase_3', 'sector5556': 'sector_55_56', 'sector5354': 'sector_53_54',
         'sector4243': 'sector_42_43', 'sector54chowk': 'sector_54_chowk', 'huda city centre': 'millennium_city_centre', 'hudacitycentre': 'millennium_city_centre', 'mundkaindustrialareamia': 'mundka_industrial_area'}

stops = {}
for r in csv.DictReader(open(os.path.join(G, 'stops.txt'))):
    g = (float(r['stop_lat']), float(r['stop_lon']))
    n = norm(r['stop_name'])
    named = by_norm.get(n, [])
    # a unique name is trusted even where the GTFS position is wrong (Adarsh Nagar sits 4 km off)
    cand = ([ALIAS[n]] if n in ALIAS else []) or [x for x in named if km(APP[x]['geo'], g) < 3] or (named if len(named) == 1 else [])
    if not cand:
        near = min(APP, key=lambda x: km(APP[x]['geo'], g))
        cand = [near] if km(APP[near]['geo'], g) < 0.4 else []
    if cand:
        stops[r['stop_id']] = cand[0]
print(f"stops: {len(stops)} of {sum(1 for _ in open(os.path.join(G, 'stops.txt'))) - 1} matched")

route_name = {r['route_id']: r['route_long_name'] for r in csv.DictReader(open(os.path.join(G, 'routes.txt')))}
trips = {r['trip_id']: r for r in csv.DictReader(open(os.path.join(G, 'trips.txt'))) if r['service_id'] == 'weekday'}
times = defaultdict(list)
for r in csv.DictReader(open(os.path.join(G, 'stop_times.txt'))):
    if r['trip_id'] in trips:
        times[r['trip_id']].append((int(r['stop_sequence']), r['stop_id'], r['departure_time'], r['arrival_time']))
sec = lambda t: (lambda h, m, s: h * 3600 + m * 60 + s)(*map(int, t.split(':')))

hop = defaultdict(list)
deps = defaultdict(list)   # (route long name) -> first departures (s)
passing = defaultdict(list)  # (route long name, station) -> (time, start, end)
for tid, rows in times.items():
    rows.sort()
    for (_, a, da, _), (_, b, _, ab) in zip(rows, rows[1:]):
        if a in stops and b in stops and stops[a] != stops[b]:
            hop['|'.join(sorted((stops[a], stops[b])))].append((sec(ab) - sec(da)) / 60 + 20 / 60)  # + the ~20 s dwell
    deps[route_name[trips[tid]['route_id']]].append((sec(rows[0][2]), stops.get(rows[0][1]), stops.get(rows[-1][1])))
    for _, st_, dt, _ in rows:
        if st_ in stops:
            passing[(route_name[trips[tid]['route_id']], stops[st_])].append((sec(dt), stops.get(rows[0][1]), stops.get(rows[-1][1])))
run = {k: max(1, round(statistics.median(v))) for k, v in hop.items() if len(v) >= 3}

# app lines' neighbouring pairs that the GTFS times
covered = sum(1 for l in LINES.values() for a, b in zip(l, l[1:]) if '|'.join(sorted((a, b))) in run)
total = sum(len(l) - 1 for l in LINES.values())
print(f'run times for {len(run)} station pairs; {covered} of {total} neighbouring pairs on the app\'s lines')


def schedule(prefix):
    """First/last from each terminal and the headway by hour, from the weekday trips of routes named prefix…"""
    up, down = [], []
    for name, ds in deps.items():
        if not name.upper().startswith(prefix):
            continue
        for t, a, b in ds:
            (up if a and b and a < b else down).append(t) if False else None
    return None


def bands_for(prefix, order):
    """Weekday departures from each end of the line, from trips of routes named prefix… (any start)."""
    first, last, per_hour = {}, {}, defaultdict(list)
    for name, ds in deps.items():
        if not name.upper().startswith(prefix):
            continue
        for t, a, b in ds:
            if a not in order or b not in order:
                continue
            d = 'up' if order.index(b) > order.index(a) else 'down'
            first[d] = min(first.get(d, 10 ** 9), t)
            last[d] = max(last.get(d, 0), t)
            per_hour[d].append(t)
    if not first:
        return None
    hh = lambda s: f'{s // 3600 % 24:02d}:{s // 60 % 60:02d}'
    # every: median gap between trains passing the middle of the line (short workings and long ones together),
    # in the 'up' direction
    mid = order[len(order) // 2]
    ts = sorted(t for (name, st_), xs in passing.items() if name.upper().startswith(prefix) and st_ == mid
                for t, a, b in xs if a in order and b in order and order.index(b) > order.index(a))
    gaps = defaultdict(list)
    for a, b in zip(ts, ts[1:]):
        gaps[a // 3600].append((b - a) / 60)
    bands = []
    for h in sorted(gaps):
        e = max(2, round(statistics.median(gaps[h])))
        if bands and bands[-1]['every'] == e:
            bands[-1]['to'] = f'{min(24, h + 1):02d}:00'
        else:
            bands.append({'from': f'{h:02d}:00', 'to': f'{min(24, h + 1):02d}:00', 'every': e})
    return {'first': {k: hh(v) for k, v in first.items()}, 'last': {k: hh(v) for k, v in last.items()}, 'bands': bands}


sched = {}
for lid, prefix in (('aqua', 'AQUA'), ('rapid', 'RAPID')):
    s = bands_for(prefix, LINES[lid] + [x for k in ('rapid_loop', 'rapid_back') if lid == 'rapid' for x in LINES.get(k, []) if x not in LINES[lid]])
    if s:
        sched[lid] = s
        print(lid, s['first'], s['last'], [(b['from'], b['to'], b['every']) for b in s['bands']])

L = ["// Generated by scripts/dmrc_gtfs.py from DMRC's static GTFS (Delhi Transport Stack). Do not edit by hand.", "",
     "/** Minutes between neighbouring stations (weekday median, dwell included), keyed by the two ids sorted and joined by '|'. */",
     "export const DELHI_RUN: Record<string, number> = " + json.dumps(run, separators=(',', ':')) + ";", "",
     "/** Weekday first/last trains and headway bands from the GTFS, for lines DMRC's frequency notices don't cover. */",
     "export const DELHI_GTFS_SCHEDULE: Record<string, { first: { up?: string; down?: string }; last: { up?: string; down?: string }; bands: { from: string; to: string; every: number }[] }> = "
     + json.dumps(sched, indent=1) + ";", ""]
open(OUT, 'w').write('\n'.join(L))
