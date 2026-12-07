"""
Road geometry for the Chennai poster's bus links: each link in src/cities/chennai.buses.ts is
redrawn along the actual road shape its bus takes (shapes.txt of the Chennai One MTC GTFS,
~/Desktop/projects/chennai_one/dataset/gtfs_clean/mtc), cut between the link's two ends, instead
of straight hops between stops. Only the links named in KEEP stay: the airport corridors and
the busiest metro shortcuts.

usage: python3 -I scripts/bus_shapes.py
"""
import csv, json, math, os, re
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
G = os.path.expanduser('~/Desktop/projects/chennai_one/dataset/gtfs_clean/mtc')
TS = os.path.join(ROOT, 'src', 'cities', 'chennai.buses.ts')
# the important links: every airport corridor, and the metro shortcuts most buses run
KEEP = {('airport', 'kilambakkam_bus'), ('airport', 'central'), ('airport', 'cmbt'), ('airport', 'siruseri_sipcot_2'),
        ('egmore', 'high_court'), ('ekkattuthangal', 'guindy'), ('kilpauk', 'washermenpet'), ('thousand_lights', 'vadapalani')}

def dkm(a, b):
    return math.hypot((a[0] - b[0]) * 110.6, (a[1] - b[1]) * 111.3 * math.cos(math.radians(a[0])))

def rdp(pts, tol):
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    best, bi = 0, 0
    for i in range(1, len(pts) - 1):
        p = pts[i]
        num = abs((b[1] - a[1]) * (a[0] - p[0]) - (a[1] - p[1]) * (b[0] - a[0]))
        den = math.hypot(b[0] - a[0], b[1] - a[1]) or 1e-9
        if num / den > best:
            best, bi = num / den, i
    return rdp(pts[:bi + 1], tol)[:-1] + rdp(pts[bi:], tol) if best > tol else [a, b]

# where the ends are: metro stations (the /db export) and places
pos = {k: tuple(v['geo']) for c in json.load(open(os.path.join(ROOT, 'public', 'db', 'network.json')))['cities'] if c['id'] == 'chennai'
       for k, v in c['stations'].items() if v.get('geo')}
for m in re.finditer(r"id: '(\w+)'.*?geo: \[([\d.]+), ([\d.]+)\]", open(os.path.join(ROOT, 'src', 'cities', 'places.ts')).read()):
    pos.setdefault(m.group(1), (float(m.group(2)), float(m.group(3))))
pos.setdefault('cmbt', pos.get('cmbt_bus'))

links = []
for line in open(TS):
    m = re.search(r"\{ kind: '(\w+)', from: '(\w+)', to: '(\w+)'(?:, via: (\[[^\]]*\]))?.*routes: (\[[^\]]*\]), trips: (\d+) \}", line)
    if m and (m.group(2), m.group(3)) in KEEP:
        links.append({'kind': m.group(1), 'from': m.group(2), 'to': m.group(3), 'via': json.loads(m.group(4)) if m.group(4) else [],
                      'routes': json.loads(m.group(5)), 'trips': int(m.group(6))})

route_id = defaultdict(set)
for r in csv.DictReader(open(os.path.join(G, 'routes.txt'))):
    route_id[r['route_short_name'].strip()].add(r['route_id'])
want = {rid for l in links for r in l['routes'] for rid in route_id.get(r, ())}
shape_of = defaultdict(set)
for t in csv.DictReader(open(os.path.join(G, 'trips.txt'))):
    if t['route_id'] in want:
        shape_of[t['route_id']].add(t['shape_id'])
need = {s for v in shape_of.values() for s in v}
shapes = defaultdict(list)
for r in csv.DictReader(open(os.path.join(G, 'shapes.txt'))):
    if r['shape_id'] in need:
        shapes[r['shape_id']].append((int(r['shape_pt_sequence']), float(r['shape_pt_lat']), float(r['shape_pt_lon'])))
shapes = {k: [(la, lo) for _, la, lo in sorted(v)] for k, v in shapes.items()}

def unloop(pts, r=0.15):
    """Cut out loops (a flyover's turn, a terminal's circuit): where the road comes back within r km
    of where it already was, skip straight from there."""
    out = []
    for p in pts:
        hit = next((i for i in range(len(out) - 3) if dkm(out[i], p) < r), None)
        if hit is not None:
            out = out[:hit + 1]
        out.append(p)
    return out

def cut(pts, ends):
    """The stretch of a shape from the first end to the last, through the others in order, or None."""
    idx = []
    for e in ends:
        k = min(range(len(pts)), key=lambda i: dkm(pts[i], e))
        if dkm(pts[k], e) > 0.8:
            return None
        idx.append(k)
    if idx != sorted(idx) and idx != sorted(idx, reverse=True):
        return None
    a, b = idx[0], idx[-1]
    return pts[a:b + 1] if a <= b else pts[b:a + 1][::-1]

out = []
for l in links:
    ends = [pos[x] for x in [l['from'], *l['via'], l['to']]]
    best = None
    for r in l['routes']:
        for rid in route_id.get(r, ()):
            for sid in shape_of.get(rid, ()):
                seg = cut(shapes[sid], ends)
                if seg and (best is None or len(seg) and sum(dkm(seg[i], seg[i + 1]) for i in range(len(seg) - 1)) < best[0]):
                    best = (sum(dkm(seg[i], seg[i + 1]) for i in range(len(seg) - 1)), r, seg)
        if best:
            break  # the busiest route that makes the trip draws it
    path = [[round(a, 5), round(b, 5)] for a, b in rdp(unloop(best[2]), 0.00022)] if best else None
    print(f"{l['from']:>16} → {l['to']:<18} {'via ' + best[1] + f' {best[0]:.1f} km, {len(path)} pts' if best else 'NO SHAPE'}")
    out.append({**l, 'path': path})

L = ["import type { BusLink } from '../core/types';", "",
     "/**",
     " * Bus links for the chennai poster: the airport corridors and the busiest metro shortcuts",
     " * (scripts/bus_select.py, from the MTC timetable), each drawn along its bus's actual roads",
     " * (scripts/bus_shapes.py, from the route shapes of the Chennai One MTC GTFS). Trips are",
     " * scheduled trips per day, both directions. Ends are metro station ids or place ids from",
     " * src/cities/places.ts.",
     " */",
     "export const chennaiBuses: BusLink[] = ["]
for b in out:
    via = f", via: {json.dumps(b['via'])}" if b['via'] else ''
    via += f", path: {json.dumps(b['path'])}" if b['path'] else ''
    L.append(f"  {{ kind: '{b['kind']}', from: '{b['from']}', to: '{b['to']}'{via}, routes: {json.dumps(b['routes'])}, trips: {b['trips']} }},")
L.append("];")
open(TS, 'w').write('\n'.join(L) + '\n')
