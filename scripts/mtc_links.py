"""Find the bus links worth drawing on a metro poster, from the MTC GTFS feed.

usage: python3 -I scripts/mtc_links.py <gtfs-dir> <stations.json> <out.json>

<stations.json> is {stations:[{id,en,ta,geo:[lat,lon],lines,status}], lines:[{id,stations}]}
(written from the city data). Three kinds of link come out:

  airport  routes that call at the airport, grouped by where they go
  rail     routes joining the main railway stations / bus termini to the airport
  metro    frequent routes joining two metro stations where the metro is a long
           way round (needs a change, or many more stops than the bus)

Each route is represented by its longest trip; frequency is trips per day on
the 'Regular' calendar. GTFS © MTC via ChennaiGTFS (ODbL).
"""
import csv, json, math, sys
from collections import defaultdict, deque

gtfs, stations_path, out_path = sys.argv[1:4]
R = 6371000.0
def dist(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

stops = {}
with open(f'{gtfs}/stops.txt', newline='') as f:
    for r in csv.DictReader(f):
        stops[r['stop_id']] = (r['stop_name'], float(r['stop_lat']), float(r['stop_lon']))
routes = {}
with open(f'{gtfs}/routes.txt', newline='') as f:
    for r in csv.DictReader(f):
        routes[r['route_id']] = (r['route_short_name'].strip(), r.get('route_long_name', '').strip())
trip_route, per_route = {}, defaultdict(int)
with open(f'{gtfs}/trips.txt', newline='') as f:
    for r in csv.DictReader(f):
        trip_route[r['trip_id']] = r['route_id']
        if r.get('service_id', 'Regular') == 'Regular':  # 'Weekend' trips are extra
            per_route[r['route_id']] += 1

# pass 1: stop count per trip → longest trip per route
count = defaultdict(int)
with open(f'{gtfs}/stop_times.txt', newline='') as f:
    for r in csv.DictReader(f):
        count[r['trip_id']] += 1
best = {}
for t, n in count.items():
    rid = trip_route.get(t)
    if rid and n > best.get(rid, (None, 0))[1]:
        best[rid] = (t, n)
chosen = {t: rid for rid, (t, _) in best.items()}
seq = defaultdict(list)
with open(f'{gtfs}/stop_times.txt', newline='') as f:
    for r in csv.DictReader(f):
        if r['trip_id'] in chosen:
            seq[chosen[r['trip_id']]].append((int(r['stop_sequence']), r['stop_id']))
route_stops = {rid: [s for _, s in sorted(v)] for rid, v in seq.items()}

data = json.load(open(stations_path))
metro = {s['id']: s for s in data['stations'] if s['geo'] and s['status'] == 'open'}

# metro graph for "how far round is the metro": hops, plus 4 per change of line
adj = defaultdict(set)
for l in data['lines']:
    st = [s for s in l['stations'] if s in metro]
    for a, b in zip(st, st[1:]):
        adj[(a, l['id'])].add((b, l['id'])); adj[(b, l['id'])].add((a, l['id']))
for s in metro.values():
    for l1 in s['lines']:
        for l2 in s['lines']:
            if l1 != l2: adj[(s['id'], l1)].add((s['id'], l2))
def metro_cost(a, b):
    best_c = math.inf
    for la in metro[a]['lines']:
        dq, seen = deque([((a, la), 0)]), {(a, la): 0}
        while dq:
            (st, ln), c = dq.popleft()
            if st == b: best_c = min(best_c, c)
            for nst, nln in adj[(st, ln)]:
                nc = c + (4 if nst == st else 1)
                if nc < seen.get((nst, nln), math.inf):
                    seen[(nst, nln)] = nc; dq.append(((nst, nln), nc))
    return best_c

# stops near each metro station (≤ 350 m)
near = defaultdict(set)
for sid, (_, la, lo) in stops.items():
    for m in metro.values():
        if dist((la, lo), m['geo']) <= 350:
            near[m['id']].add(sid)

PLACES = {  # anchor points that are not metro stations, matched by distance to known coordinates
    'airport': ('Chennai Airport', (12.9806, 80.1642), 700),
    'central_rly': ('Chennai Central', (13.0827, 80.2757), 450),
    'egmore_rly': ('Egmore', (13.0780, 80.2610), 400),
    'tambaram_rly': ('Tambaram', (12.9249, 80.1170), 600),
    'kilambakkam': ('Kilambakkam bus terminus (KCBT)', (12.8735, 80.0822), 600),
    'cmbt': ('Koyambedu bus terminus (CMBT)', (13.0694, 80.1948), 500),
}
place_stops = {k: {sid for sid, (_, la, lo) in stops.items() if dist((la, lo), p) <= r} for k, (_, p, r) in PLACES.items()}

def serves(rid, sset):
    return [i for i, s in enumerate(route_stops.get(rid, [])) if s in sset]

out = {'airport': [], 'rail': [], 'metro': [], 'places': {k: {'name': v[0], 'geo': v[1]} for k, v in PLACES.items()}}

# airport routes, grouped by the far end
for rid, st in route_stops.items():
    if rid not in routes or not serves(rid, place_stops['airport']): continue
    name, long = routes[rid]
    out['airport'].append({'route': name, 'long': long, 'trips': per_route.get(rid, 0),
                           'ends': [stops[st[0]][0], stops[st[-1]][0]]})
out['airport'].sort(key=lambda r: -r['trips'])

# rail / terminus ↔ airport
for k in ('central_rly', 'egmore_rly', 'tambaram_rly', 'kilambakkam', 'cmbt'):
    for rid in route_stops:
        a, b = serves(rid, place_stops[k]), serves(rid, place_stops['airport'])
        if a and b:
            out['rail'].append({'from': k, 'to': 'airport', 'route': routes[rid][0], 'trips': per_route.get(rid, 0),
                                'stops': abs(a[0] - b[0])})
out['rail'].sort(key=lambda r: (r['from'], -r['trips']))

# metro ↔ metro shortcuts
pairs = defaultdict(list)
ids = list(metro)
for rid, st in route_stops.items():
    pos = {}
    for i, s in enumerate(st):
        for m in ids:
            if s in near[m] and m not in pos: pos[m] = i
    ms = list(pos)
    for i in range(len(ms)):
        for j in range(i + 1, len(ms)):
            a, b = sorted((ms[i], ms[j]))
            gap = abs(pos[a] - pos[b])
            if 2 <= gap <= 14:
                pairs[(a, b)].append((routes[rid][0], per_route.get(rid, 0), gap))
for (a, b), rs in pairs.items():
    if set(metro[a]['lines']) & set(metro[b]['lines']): continue      # same line: the metro is better
    mc = metro_cost(a, b)
    bus_gap = min(g for _, _, g in rs)
    km = dist(metro[a]['geo'], metro[b]['geo']) / 1000
    # the bus is direct, short and frequent, while the metro needs a change and goes the long way
    if mc == math.inf or mc < 4 + bus_gap * 0.6 or km > 6: continue
    trips = sum(t for _, t, _ in rs)
    if trips < 60: continue
    rs.sort(key=lambda r: -r[1])
    out['metro'].append({'from': a, 'to': b, 'routes': [r for r, _, _ in rs[:4]], 'trips': trips,
                         'busStops': bus_gap, 'metroCost': mc, 'km': round(dist(metro[a]['geo'], metro[b]['geo']) / 1000, 1)})
out['metro'].sort(key=lambda r: -(r['trips'] * (r['metroCost'] - r['busStops'])))
# every route's stop path (longest trip), so a poster can draw a link along its real roads
out['route_geo'] = {}
for rid, st in route_stops.items():
    if rid in routes:
        out['route_geo'].setdefault(routes[rid][0], [[round(stops[s][1], 5), round(stops[s][2], 5)] for s in st])
json.dump(out, open(out_path, 'w'), ensure_ascii=False)
print(len(out['airport']), 'airport routes;', len(out['rail']), 'rail/terminus–airport;', len(out['metro']), 'metro shortcuts')
