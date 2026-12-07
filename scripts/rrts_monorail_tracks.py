"""
The Namo Bharat (Delhi–Meerut RRTS) for the Delhi map → src/cities/delhi.rrts.ts: its stops and the running
time and track distance between them. The distance between two stations is the shortest path over the OSM ways
cached in scripts/data/osm_rail/delhi_rrts.json.gz (© OpenStreetMap contributors, ODbL).

Stops and running times: NCRTC's static GTFS (Jul 2024) times Sahibabad–Modinagar North; the rest are the track
length at the corridor's ~100 km/h average, plus a stop.

The track geometry itself (City.tracks) is no longer written here: scripts/osm_tracks.py builds it for every
line of every city, this one and the Mumbai Monorail included.

usage: python3 scripts/rrts_monorail_tracks.py <ncrtc gtfs dir>
"""
import collections, csv, gzip, heapq, json, math, os, statistics, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
G = sys.argv[1]
OSM = os.path.join(ROOT, 'scripts', 'data', 'osm_rail')
APP = json.load(open(os.path.join(ROOT, 'scripts', 'data', 'fares', 'stations.json')))


def hav(a, b):
    p = math.pi / 180
    h = math.sin((b[0] - a[0]) * p / 2) ** 2 + math.cos(a[0] * p) * math.cos(b[0] * p) * math.sin((b[1] - a[1]) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def rdp(pts, eps):
    """Ramer–Douglas–Peucker, eps in km."""
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    kx = math.cos(math.radians(a[0])) * 111.3
    ax, ay, bx, by = a[1] * kx, a[0] * 110.6, b[1] * kx, b[0] * 110.6
    L = math.hypot(bx - ax, by - ay) or 1e-9
    best, at = 0, 0
    for i, p in enumerate(pts[1:-1], 1):
        d = abs((bx - ax) * (ay - p[0] * 110.6) - (ax - p[1] * kx) * (by - ay)) / L
        if d > best:
            best, at = d, i
    return rdp(pts[:at + 1], eps)[:-1] + rdp(pts[at:], eps) if best > eps else [a, b]


def graph(file):
    adj = collections.defaultdict(dict)
    key = lambda p: (round(p[0], 6), round(p[1], 6))
    for w in json.load(gzip.open(os.path.join(OSM, file), 'rt')):
        for p, q in zip(w['g'], w['g'][1:]):
            d = hav(p, q)
            adj[key(p)][key(q)] = d
            adj[key(q)][key(p)] = d
    # tracks mapped as ways that stop short of each other: join ends a few metres apart
    ends = [n for n, v in adj.items() if len(v) == 1]
    for i, a in enumerate(ends):
        for b in ends[i + 1:]:
            d = hav(a, b)
            if d < 0.06:
                adj[a][b] = adj[b][a] = d
    return adj


def path(adj, a, b):
    """From the track nodes near a to those near b: the shortest way that does not double back."""
    near = lambda g: sorted(adj, key=lambda n: hav(n, g))[:6]
    dist, prev, heap = {}, {}, []
    for n in near(a):
        dist[n] = hav(n, a)
        heapq.heappush(heap, (dist[n], n))
    goal = set(near(b))
    while heap:
        d, n = heapq.heappop(heap)
        if d > dist.get(n, 1e9):
            continue
        if n in goal:
            out = [n]
            while out[-1] in prev:
                out.append(prev[out[-1]])
            return out[::-1]
        for m, w in adj[n].items():
            if d + w < dist.get(m, 1e9):
                dist[m], prev[m] = d + w, n
                heapq.heappush(heap, (d + w, m))
    return None


def tracks_for(adj, ids, geo):
    """{'a|b' (ids sorted): [lat, lon, …] from a to b, ends excluded}, and the km between each pair."""
    out, km = {}, {}
    for x, y in zip(ids, ids[1:]):
        a, b = sorted((x, y))
        p = path(adj, geo[a], geo[b])
        if not p:
            print('no track', a, b)
            continue
        whole = [tuple(geo[a])] + p + [tuple(geo[b])]
        km[f'{a}|{b}'] = round(sum(hav(u, v) for u, v in zip(whole, whole[1:])), 2)
        inner = rdp(p, 0.012)
        out[f'{a}|{b}'] = [c for q in inner for c in q]
    return out, km


# ── Namo Bharat ──
STOPS = [
    ('jangpura', None, None), ('sarai_kale_khan', None, None), ('new_ashok_nagar', None, None), ('anand_vihar', None, None),
    ('sahibabad', 'Sahibabad', 'साहिबाबाद'), ('shaheed_sthal', None, None), ('guldhar', 'Guldhar', 'गुलधर'), ('duhai', 'Duhai', 'दुहाई'),
    ('duhai_depot', 'Duhai Depot', 'दुहाई डिपो'), ('murad_nagar', 'Murad Nagar', 'मुरादनगर'), ('modinagar_south', 'Modinagar South', 'मोदीनगर दक्षिण'),
    ('modinagar_north', 'Modinagar North', 'मोदीनगर उत्तर'), ('meerut_south', 'Meerut South', 'मेरठ दक्षिण'), ('shatabdi_nagar', 'Shatabdi Nagar', 'शताब्दी नगर'),
    ('begumpul', 'Begumpul', 'बेगमपुल'), ('modipuram', 'Modipuram', 'मोदीपुरम'),
]
gs = {r['stop_name']: r for r in csv.DictReader(open(os.path.join(G, 'stops.txt')))}
geo = {}
for sid, en, _ in STOPS:
    if en:
        geo[sid] = (float(gs[en]['stop_lat']), float(gs[en]['stop_lon']))
    else:
        geo[sid] = tuple(APP['delhi'][sid]['geo'])
ids = [s[0] for s in STOPS]
adj = graph('delhi_rrts.json.gz')
tracks, km = tracks_for(adj, ids, geo)

# GTFS: median minutes between neighbouring stops, dwell included
name_id = {en: sid for sid, en, _ in STOPS if en}
name_id['Ghaziabad'] = 'shaheed_sthal'
sec = lambda t: (lambda h, m, s: h * 3600 + m * 60 + s)(*map(int, t.split(':')))
trips = collections.defaultdict(list)
for r in csv.DictReader(open(os.path.join(G, 'stop_times.txt'))):
    trips[r['trip_id']].append((int(r['stop_sequence']), r['stop_id'], sec(r['arrival_time'])))
by_id = {r['stop_id']: r['stop_name'] for r in gs.values()}
hop = collections.defaultdict(list)
for v in trips.values():
    v.sort()
    for (_, a, ta), (_, b, tb) in zip(v, v[1:]):
        x, y = name_id.get(by_id[a]), name_id.get(by_id[b])
        if x and y:
            hop['|'.join(sorted((x, y)))].append((tb - ta + 20) / 60)
# Duhai Depot sits between two stops the 2024 feed runs through non-stop
mins = {k: statistics.median(hop[k]) if k in hop else d / 1.67 + 1 for k, d in km.items()}
open_hops = [k for k in km if 'jangpura' not in k]
# the corridor end to end: 82.15 km (NCRTC), about 64 minutes (Meerut Metro's route page)
k_km, k_min = 82.15 / sum(km[k] for k in open_hops), 64 / sum(mins[k] for k in open_hops)
run = {k: {'time': max(2, round(mins[k] * k_min)), 'distance': round(d * k_km, 2)} for k, d in km.items()}
print('end to end, Sarai Kale Khan–Modipuram:', sum(run[k]['time'] for k in open_hops), 'min,', round(sum(run[k]['distance'] for k in open_hops), 1), 'km')
# Where the four stations in Meerut stand: OpenStreetMap's station nodes of the line (network RapidX), the same
# points the Meerut Metro map uses (src/cities/meerut.ts). NCRTC's 2024 GTFS has them where they were planned, up to
# 3 km from where they were built (Modipuram). Only the positions written below change: the running times and
# distances above were fitted with the GTFS positions and to NCRTC's 82.15 km end to end, and are left as they were.
OSM_GEO = {'meerut_south': (28.90473, 77.63284), 'shatabdi_nagar': (28.94775, 77.67388), 'begumpul': (28.99674, 77.7056), 'modipuram': (29.07233, 77.70888)}
geo.update(OSM_GEO)
new = [{'id': sid, 'en': en, 'hi': hi, 'geo': [round(geo[sid][0], 5), round(geo[sid][1], 5)]} for sid, en, hi in STOPS if en]
L = ['// Generated by scripts/rrts_monorail_tracks.py from NCRTC\'s GTFS and OpenStreetMap. Do not edit by hand.', '',
     '/** The Namo Bharat in running order: Delhi to Meerut. */',
     'export const RRTS = ' + json.dumps(ids) + ';', '',
     '/** Stops not shared with the metro. */',
     'export const RRTS_STATIONS: { id: string; en: string; hi: string; geo: [number, number] }[] = ' + json.dumps(new, ensure_ascii=False) + ';', '',
     '/** Minutes and track km between neighbouring stops, keyed by the two ids sorted and joined by \'|\'. */',
     'export const RRTS_RUN: Record<string, { time: number; distance: number }> = ' + json.dumps(run, separators=(',', ':')) + ';', '']
open(os.path.join(ROOT, 'src', 'cities', 'delhi.rrts.ts'), 'w').write('\n'.join(L))
print('rrts', len(run), 'hops')
