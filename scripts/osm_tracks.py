#!/usr/bin/env python3
"""The real track between neighbouring stations of every line in service, from OpenStreetMap railway ways
(© OpenStreetMap contributors, ODbL) → src/cities/<city>.tracks.ts, the City's `tracks` (geographic view, GTFS shapes).

    python3 scripts/osm_tracks.py fetch [city ...]     the ways of each city's box, once, into scripts/data/osm_rail/
    python3 scripts/osm_tracks.py build [city ...]     the tracks, offline, from those files

The hops come from the app's own data (scripts/track_hops.ts): each pair of neighbouring stations on an open stretch
of a line. The track of a hop is the shortest path over the graph of OSM ways from the track beside one station to
the track beside the other:
- metro lines use railway=subway | light_rail | monorail ways (the Namo Bharat is mapped as subway too); the lines in
  ON_RAIL run on Indian Railways track and use railway=rail ways only (Chennai's MRTS), so that a station standing
  beside both never borrows the other's track;
- ways still tagged railway=construction (of the same kind) are tried only when the open ways give nothing (a
  stretch that opened before OSM was retagged); those hops are listed;
- a path is refused, and the hop gets no track at all (the GTFS export then writes no shape over it, never a straight
  line), when it starts or ends more than NEAR_M from the station, or is more than DETOUR times the straight distance
  and DETOUR_KM longer (LONG_WAY names the hops where that is the real track), or runs out and back beside itself;
- two stops that are neighbours in the timetable only because trains pass the stations between them without calling
  (a station not open yet) also get an entry: the tracks of the hops between them, joined;
- where two lines run between the same two stations and one has platforms of its own there (StationDef.lineGeo), that
  line's own track is written under "a|b@line" beside the hop's "a|b";
- kept paths are simplified (Ramer–Douglas–Peucker, EPS_M) and then given a point at least every STEP_M, so a long
  straight stretch still reads as track and not as a station-to-station chord.
Distances and running times in the app are not touched.

The files in scripts/data/osm_rail/ are the build's only input: <city>_metro.json.gz (ways) and
<city>_metro_stations.json (station nodes, used to check station positions), plus <city>_rail.json.gz where a line
runs on railway=rail. `fetch` asks one Overpass mirror at a time, one city at a time, several seconds apart.
"""
import collections, gzip, heapq, json, math, os, subprocess, sys, tempfile, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OSM = os.path.join(ROOT, 'scripts', 'data', 'osm_rail')
MIRRORS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter',
           'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
UA = 'rail-geometry-fetch/1.0 (offline map build script)'
METRO = ('subway', 'light_rail', 'monorail')
ON_RAIL = {'chennai': ['mrts']}
# Lines whose track goes into a file of its own, <city>.<line>.tracks.ts: the suburban maps draw them too and need not
# carry the rest of the city's metro.
OWN_FILE = {'delhi': ['rrts'], 'mumbai': ['mono']}
# Hops whose real track is far longer than the straight line, checked by eye on the OSM ways: the detour rule is waived.
LONG_WAY = {
    'delhi': ['ashok_park_main|satguru_ram_singh_marg',      # the Green Line's branch leaves eastwards and turns back: 1.97 km for 1.09
              'duhai_depot|murad_nagar'],                    # Duhai Depot stands on the depot spur: a train calling there comes back along it
    'bengaluru': ['garudacharpalya|hoodi'],                  # the Purple Line turns from Whitefield Road south onto ITPL Road: 1.59 km for 0.98
    'mumbai': ['bhakti_park|wadala_depot'],                  # the monorail loops north round the depot: 2.34 km for 1.16
}
NEAR_M, DETOUR, DETOUR_KM = 150, 1.6, 0.4
EPS_M, STEP_M, SPLIT_M, JOIN_M = 6, 200, 25, 60


def hav(a, b):
    p = math.pi / 180
    h = math.sin((b[0] - a[0]) * p / 2) ** 2 + math.cos(a[0] * p) * math.cos(b[0] * p) * math.sin((b[1] - a[1]) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def hops():
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'hops.json')
        subprocess.run(['npx', 'tsx', 'scripts/track_hops.ts', f], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
        return json.load(open(f))


# ── fetch ──
def overpass(q):
    """One mirror at a time, the one that answered last first; waits longer after each refusal."""
    for attempt in range(8):
        url = MIRRORS[0]
        try:
            req = urllib.request.Request(url, data=urllib.parse.urlencode({'data': q}).encode(), headers={'User-Agent': UA})
            d = json.loads(urllib.request.urlopen(req, timeout=240).read())
            if 'elements' in d and not (d.get('remark') or '').startswith('runtime error'):
                return d
            print('  refused:', (d.get('remark') or '')[:80], file=sys.stderr)
        except (urllib.error.URLError, TimeoutError, ValueError, ConnectionError) as e:
            print('  failed:', url.split('/')[2], str(e)[:60], file=sys.stderr)
        MIRRORS.append(MIRRORS.pop(0))
        time.sleep(15 * (attempt + 1))
    return None


def box(pts, pad=0.012):
    la, lo = [p[0] for p in pts], [p[1] for p in pts]
    return f'({min(la) - pad:.4f},{min(lo) - pad:.4f},{max(la) + pad:.4f},{max(lo) + pad:.4f})'


def slim(el):
    t = el.get('tags', {})
    w = {'id': el['id'], 'railway': t.get('railway')}
    for k in ('construction', 'name', 'service', 'usage'):
        if t.get(k):
            w[k] = t[k]
    w['g'] = [[p['lat'], p['lon']] for p in el['geometry']]
    return w


def fetch(only):
    H = hops()
    for city, v in H.items():
        if only and city not in only:
            continue
        jobs = [('metro', [p for h in v['hops'].values() for p in (h['a'], h['b'])],
                 'way["railway"~"^(subway|light_rail|monorail|construction)$"]{b};', True)]
        rail = [p for h in v['hops'].values() if set(h['lines']) & set(ON_RAIL.get(city, ())) for p in (h['a'], h['b'])]
        if rail:
            jobs.append(('rail', rail, 'way["railway"="rail"]{b};', False))
        for kind, pts, sel, nodes in jobs:
            out = os.path.join(OSM, f'{city}_{kind}.json.gz')
            if os.path.exists(out):
                continue
            b = box(pts)
            q = f'[out:json][timeout:180];({sel.format(b=b)});out tags geom;'
            if nodes:
                q += f'(node["railway"~"^(station|halt|stop)$"]{b};node["public_transport"="station"]{b};);out body;'
            print(city, kind, b, flush=True)
            d = overpass(q)
            if d is None:
                print('  gave up on', city, kind, flush=True)
                continue
            ways = [slim(e) for e in d['elements'] if e['type'] == 'way' and e.get('geometry')]
            json.dump(ways, gzip.open(out, 'wt'), separators=(',', ':'))
            if nodes:
                st = [{'id': e['id'], 'geo': [e['lat'], e['lon']], **{k: e['tags'][k] for k in
                       ('name', 'name:en', 'railway', 'public_transport', 'station', 'subway', 'light_rail', 'train', 'monorail', 'network', 'operator', 'line') if k in e.get('tags', {})}}
                      for e in d['elements'] if e['type'] == 'node' and e.get('tags')]
                json.dump(st, open(os.path.join(OSM, f'{city}_metro_stations.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
            print('  ', len(ways), 'ways', flush=True)
            time.sleep(10)


# ── graph ──
def load(city, kind):
    f = os.path.join(OSM, f'{city}_{kind}.json.gz')
    return json.load(gzip.open(f, 'rt')) if os.path.exists(f) else []


def graph(ways):
    """Adjacency over way nodes; long edges get nodes every SPLIT_M so a station finds the track beside it."""
    adj = collections.defaultdict(dict)
    for w in ways:
        if w.get('service') == 'yard':
            continue
        g = [tuple(p) for p in w['g']]
        for p, q in zip(g, g[1:]):
            d = hav(p, q)
            n = int(d * 1000 // SPLIT_M)
            chain = [p] + [(round(p[0] + (q[0] - p[0]) * k / (n + 1), 7), round(p[1] + (q[1] - p[1]) * k / (n + 1), 7)) for k in range(1, n + 1)] + [q]
            for a, b in zip(chain, chain[1:]):
                if a != b:
                    adj[a][b] = adj[b][a] = d / (n + 1)
    # ways that stop a few metres short of each other: join loose ends
    ends = [n for n, v in adj.items() if len(v) == 1]
    cells = collections.defaultdict(list)
    for n in ends:
        cells[(int(n[0] * 500), int(n[1] * 500))].append(n)
    for a in ends:
        cx, cy = int(a[0] * 500), int(a[1] * 500)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for b in cells.get((cx + dx, cy + dy), ()):
                    if b != a and b not in adj[a]:
                        d = hav(a, b)
                        if d * 1000 < JOIN_M:
                            adj[a][b] = adj[b][a] = d
    grid = collections.defaultdict(list)
    for n in adj:
        grid[(int(n[0] * 500), int(n[1] * 500))].append(n)
    return adj, grid


def near(grid, g, m):
    cx, cy = int(g[0] * 500), int(g[1] * 500)
    out = []
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for n in grid.get((cx + dx, cy + dy), ()):
                d = hav(n, g) * 1000
                if d <= m:
                    out.append((d, n))
    return out


def path(G, a, b):
    """The shortest way from the track beside a to the track beside b; a walk from the station to the track counts triple."""
    adj, grid = G
    src, dst = near(grid, a, NEAR_M), dict((n, d) for d, n in near(grid, b, NEAR_M))
    if not src or not dst:
        return None
    dist, prev, heap = {}, {}, []
    for d, n in src:
        dist[n] = 3 * d / 1000
        heapq.heappush(heap, (dist[n], n))
    best, at = 1e9, None
    while heap:
        d, n = heapq.heappop(heap)
        if d >= best:
            break
        if d > dist.get(n, 1e9):
            continue
        if n in dst and d + 3 * dst[n] / 1000 < best:
            best, at = d + 3 * dst[n] / 1000, n
        for m, w in adj[n].items():
            if d + w < dist.get(m, 1e9):
                dist[m], prev[m] = d + w, n
                heapq.heappush(heap, (d + w, m))
    if at is None:
        return None
    out = [at]
    while out[-1] in prev:
        out.append(prev[out[-1]])
    return out[::-1]


def rdp(pts, eps):
    """Ramer–Douglas–Peucker, eps in km (iterative)."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        a, b = pts[i], pts[j]
        kx = math.cos(math.radians(a[0])) * 111.3
        ax, ay, bx, by = a[1] * kx, a[0] * 110.6, b[1] * kx, b[0] * 110.6
        L = math.hypot(bx - ax, by - ay)
        best, at = 0, 0
        for k in range(i + 1, j):
            px, py = pts[k][1] * kx, pts[k][0] * 110.6
            d = abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / L if L > 1e-9 else math.hypot(px - ax, py - ay)
            if d > best:
                best, at = d, k
        if best > eps:
            keep[at] = True
            stack += [(i, at), (at, j)]
    return [p for p, k in zip(pts, keep) if k]


def stepped(pts, step):
    """A point at least every `step` km along the line."""
    out = [pts[0]]
    for p, q in zip(pts, pts[1:]):
        n = int(hav(p, q) // step)
        out += [(p[0] + (q[0] - p[0]) * k / (n + 1), p[1] + (q[1] - p[1]) * k / (n + 1)) for k in range(1, n + 1)] + [q]
    return out


def km_of(pts):
    return sum(hav(p, q) for p, q in zip(pts, pts[1:]))


def doubles_back(pts, apart=0.3, close=0.03):
    """True when the path comes back beside itself (within `close` km of a point `apart` km earlier along it): out to
    a crossover and back on the other track, which no train does between two neighbouring stations."""
    acc = [0.0]
    for p, q in zip(pts, pts[1:]):
        acc.append(acc[-1] + hav(p, q))
    j = 0
    for i in range(len(pts)):
        while acc[i] - acc[j] > apart:
            j += 1
        for k in range(0, j, 2):
            if abs(pts[i][0] - pts[k][0]) < 0.0005 and abs(pts[i][1] - pts[k][1]) < 0.0005 and hav(pts[i], pts[k]) < close:
                return True
    return False


def build(only):
    H = hops()
    report = {}
    for city, v in H.items():
        if only and city not in only:
            continue
        metro = load(city, 'metro')
        if not metro:
            print(city, ': no OSM ways cached, run fetch')
            continue
        rail = load(city, 'rail')
        on_rail = set(ON_RAIL.get(city, ()))
        pools = {
            ('metro', False): [w for w in metro if w['railway'] in METRO],
            ('metro', True): [w for w in metro if w['railway'] in METRO or (w['railway'] == 'construction' and w.get('construction') in METRO + (None,))],
            ('rail', False): rail,
            ('rail', True): rail + [w for w in metro if w['railway'] == 'construction' and w.get('construction') == 'rail'],
        }
        graphs = {}
        def G(kind, building):
            if (kind, building) not in graphs:
                graphs[(kind, building)] = graph(pools[(kind, building)])
            return graphs[(kind, building)]
        tracks, missing, building, rows = {}, {}, [], []
        def find(key, a, b, kind):
            """The track from a to b as (path, km, on construction ways), or the reason there is none."""
            straight = hav(a, b)
            why = 'no track near a station'
            for built in (False, True):
                p = path(G(kind, built), a, b)
                if not p:
                    continue
                L = hav(a, p[0]) + km_of(p) + hav(p[-1], b)
                if key not in LONG_WAY.get(city, ()):
                    if L > DETOUR * straight and L - straight > DETOUR_KM:
                        why = f'only a detour: {L:.2f} km for {straight:.2f} km straight'
                        continue
                    if doubles_back(p):
                        why = 'only a path that doubles back on itself'
                        continue
                return (p, L, built), None
            return None, why
        at = {}
        for key, h in sorted(v['hops'].items()):
            a, b = tuple(h['a']), tuple(h['b'])
            for s_id, g in zip(key.split('|'), (a, b)):
                at.setdefault(s_id, g)
            kind = 'rail' if set(h['lines']) & on_rail else 'metro'
            got, why = find(key, a, b, kind)
            if not got:
                missing[key] = why
                continue
            p, L, built = got
            if built:
                building.append(key)
            inner = stepped(rdp(p, EPS_M / 1000), STEP_M / 1000)
            tracks[key] = [round(c, 5) for q in inner for c in q]
            rows.append((key, L, hav(a, b), h['km'], hav(a, p[0]) * 1000, hav(b, p[-1]) * 1000))
        # Two lines between the same two stations, one of them from platforms of its own (StationDef.lineGeo): that
        # line's track goes under "a|b@line" (Pune's Line 3 and Purple Line between Shivajinagar and District Court)
        own = []
        for key, h in sorted(v['hops'].items()):
            for line, (a, b) in sorted((h.get('ends') or {}).items()):
                got, why = find(key, tuple(a), tuple(b), 'rail' if line in on_rail else 'metro')
                if not got:
                    missing[f'{key}@{line}'] = why
                    continue
                inner = stepped(rdp(got[0], EPS_M / 1000), STEP_M / 1000)
                tracks[f'{key}@{line}'] = [round(c, 5) for q in inner for c in q]
                own.append(f'{key}@{line}')
        # stops that are neighbours because trains pass the stations between them: the hops' tracks joined
        def piece(x, y, line):
            k = '|'.join(sorted((x, y)))
            t = tracks.get(f'{k}@{line}', tracks.get(k))
            if t is None:
                return None
            q = [t[i:i + 2] for i in range(0, len(t), 2)]
            return q if x < y else q[::-1]
        passed = []
        for key, thr in sorted(v.get('through', {}).items()):
            if key in tracks:
                continue
            run, line = thr['run'], thr['line']
            parts = [piece(x, y, line) for x, y in zip(run, run[1:])]
            if all(q is not None for q in parts):
                tracks[key] = [c for q in parts for pt in q for c in pt]
            else:
                # a station passed whose own position gives no track (not built yet, placed roughly): stop to stop
                ks = ['|'.join(sorted(xy)) for xy in zip(run, run[1:])]
                got, why = find(key, at[run[0]], at[run[-1]], 'rail' if line in on_rail else 'metro')
                if not got:
                    missing[key] = why
                    continue
                inner = stepped(rdp(got[0], EPS_M / 1000), STEP_M / 1000)
                tracks[key] = [round(c, 5) for q in inner for c in q]
                for k in ks:
                    if k in missing:
                        missing[k] += f'; not needed: trains pass, see {key}'
            passed.append(key)
        head = ['// Generated by scripts/osm_tracks.py from OpenStreetMap railway ways (© OpenStreetMap contributors, ODbL). Do not edit by hand.', '',
                '/** The track between neighbouring stations (lat, lon, …; ends excluded), from the lower id to the higher. */']
        files = {(f'{city}.tracks.ts', f'{city}Tracks'): dict(tracks)}
        for line in OWN_FILE.get(city, ()):
            mine = {k: files[(f'{city}.tracks.ts', f'{city}Tracks')].pop(k) for k in sorted(tracks) if v['hops'].get(k, {}).get('lines') == [line]}
            files[(f'{city}.{line}.tracks.ts', f'{city}{line.capitalize()}Tracks')] = mine
        for (file, name), t in files.items():
            L = head + [f'export const {name}: Record<string, number[]> = ' + json.dumps(t, separators=(',', ':')) + ';', '']
            open(os.path.join(ROOT, 'src', 'cities', file), 'w').write('\n'.join(L))
        ratio = [r[1] / r[3] for r in rows if r[3]]
        print(f"{city}: {len(tracks) - len(passed) - len(own)}/{len(v['hops'])} hops with track, {sum(len(t) for t in tracks.values()) // 2} points"
              + (f"; track km / app km {min(ratio):.2f}–{max(ratio):.2f}" if ratio else '')
              + (f"; station to track at most {max(max(r[4], r[5]) for r in rows):.0f} m" if rows else ''))
        if building:
            print('  on ways still tagged construction:', ' '.join(building))
        if passed:
            print('  through stations not served yet:', ' '.join(passed))
        if own:
            print('  a line with its own track between two shared stations:', ' '.join(own))
        for k, why in missing.items():
            print('  no track:', k, f"({'/'.join(v['hops'][k]['lines'])})", why)
        report[city] = {'hops': len(v['hops']), 'tracks': len(tracks) - len(passed) - len(own), 'through': passed, 'own': own, 'construction': building, 'missing': missing,
                        'rows': [[r[0]] + [round(x, 3) if x is not None else None for x in r[1:]] for r in rows]}
    return report


if __name__ == '__main__':
    cmd, only = (sys.argv[1] if len(sys.argv) > 1 else ''), sys.argv[2:]
    rep = None
    if '--report' in only:
        k = only.index('--report'); rep = only[k + 1]; only = only[:k] + only[k + 2:]
    if cmd == 'fetch':
        fetch(only)
    elif cmd == 'build':
        r = build(only)
        if rep:
            json.dump(r, open(rep, 'w'), indent=1)
    else:
        sys.exit(__doc__)
