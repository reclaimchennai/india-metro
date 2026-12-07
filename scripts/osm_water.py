"""Build simplified water features (coast/sea, rivers, lakes) for a city's
geographic view from OpenStreetMap, written as a small TypeScript module.

usage: python3 -I scripts/osm_water.py <city> <south> <west> <north> <east> <out.ts>
         [--rivers "Adyar|Cooum"] [--canals "Buckingham Canal"] [--lakes "Ulsoor|Hebbal"]
         [--sea east|none] [--min-lake-km2 0.4] [--greens "Asola|Sanjay Van"]
Data © OpenStreetMap contributors, ODbL.
"""
import argparse, json, math, subprocess, sys, urllib.parse

ap = argparse.ArgumentParser()
ap.add_argument('city'); ap.add_argument('s', type=float); ap.add_argument('w', type=float)
ap.add_argument('n', type=float); ap.add_argument('e', type=float); ap.add_argument('out')
ap.add_argument('--rivers', default=''); ap.add_argument('--canals', default='')
ap.add_argument('--lakes', default=''); ap.add_argument('--sea', default='none')
ap.add_argument('--greens', default='')
ap.add_argument('--min-lake-km2', type=float, default=0.4)
ap.add_argument('--tol', type=float, default=0.0005)
a = ap.parse_args()
bb = f'({a.s},{a.w},{a.n},{a.e})'

parts = []
if a.sea != 'none':
    parts.append(f'way["natural"="coastline"]{bb};')
if a.rivers:
    # Stretches are often named only in the local script, with the English in name:en.
    parts.append(f'way["waterway"="river"]["name"~"{a.rivers}",i]{bb};')
    parts.append(f'way["waterway"="river"]["name:en"~"{a.rivers}",i]{bb};')
if a.canals:
    parts.append(f'way["waterway"="canal"]["name"~"{a.canals}",i]{bb};')
if a.lakes:
    parts.append(f'way["natural"="water"]["name"~"{a.lakes}",i]{bb};')
    parts.append(f'relation["natural"="water"]["name"~"{a.lakes}",i]{bb};')
if a.greens:
    for sel in ('["leisure"~"park|nature_reserve|garden"]', '["landuse"="forest"]', '["natural"="wood"]', '["boundary"="protected_area"]'):
        parts.append(f'way{sel}["name"~"{a.greens}",i]{bb};')
        parts.append(f'relation{sel}["name"~"{a.greens}",i]{bb};')
q = f'[out:json][timeout:120];({"".join(parts)});out geom;'

UA = 'india-metro-map-dev/0.2 (offline transit map build script)'
raw = None
for m in ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
          'https://overpass.kumi.systems/api/interpreter']:
    r = subprocess.run(['curl', '-sf', '-m', '150', '-A', UA, '-X', 'POST', m, '--data-urlencode', f'data={q}'],
                       capture_output=True, text=True)
    if r.returncode == 0 and r.stdout.lstrip().startswith('{'):
        raw = json.loads(r.stdout); print('ok via', m, file=sys.stderr); break
    print('mirror failed', m, file=sys.stderr)
if raw is None:
    sys.exit('all Overpass mirrors failed')

def rdp(pts, tol):
    if len(pts) < 3:
        return pts
    (x0, y0), (x1, y1) = pts[0], pts[-1]
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1e-12
    best, bi = 0, 0
    for i in range(1, len(pts) - 1):
        d = abs(dy * pts[i][0] - dx * pts[i][1] + x1 * y0 - y1 * x0) / L
        if d > best:
            best, bi = d, i
    if best > tol:
        return rdp(pts[:bi + 1], tol)[:-1] + rdp(pts[bi:], tol)
    return [pts[0], pts[-1]]

def rdp_ring(ring, tol):
    """Closed rings: split at the vertex farthest from the start, simplify halves."""
    if len(ring) < 4:
        return ring
    k = max(range(len(ring)), key=lambda i: (ring[i][0] - ring[0][0]) ** 2 + (ring[i][1] - ring[0][1]) ** 2)
    out = rdp(ring[:k + 1], tol)[:-1] + rdp(ring[k:], tol)
    return out if len(out) >= 4 else ring

def merge(lines):
    """Join polylines that share endpoints into maximal chains."""
    lines = [l[:] for l in lines if len(l) > 1]
    out = []
    while lines:
        cur = lines.pop()
        changed = True
        while changed:
            changed = False
            for i, l in enumerate(lines):
                if l[0] == cur[-1]: cur += l[1:]
                elif l[-1] == cur[0]: cur = l[:-1] + cur
                elif l[-1] == cur[-1]: cur += l[::-1][1:]
                elif l[0] == cur[0]: cur = l[::-1][:-1] + cur
                else: continue
                lines.pop(i); changed = True; break
        out.append(cur)
    return out

def area_km2(ring):
    lat0 = math.radians(sum(p[0] for p in ring) / len(ring))
    s = 0
    for (a1, o1), (a2, o2) in zip(ring, ring[1:] + ring[:1]):
        s += (o1 * math.cos(lat0)) * a2 - (o2 * math.cos(lat0)) * a1
    return abs(s) / 2 * 111.32 ** 2

import re
def canon(t):
    """One name per river: the --rivers/--canals alternative that matches name or name:en."""
    for alt in (a.rivers + '|' + a.canals).split('|'):
        if alt and any(re.search(alt, t.get(k, ''), re.I) for k in ('name', 'name:en')):
            return alt
    return t.get('name:en') or t.get('name', 'river')

GREEN = lambda t: (t.get('leisure') in ('park', 'nature_reserve', 'garden') or t.get('landuse') == 'forest'
                   or t.get('natural') == 'wood' or t.get('boundary') == 'protected_area')
coast, rivers, lakes, greens = [], {}, [], []
for el in raw['elements']:
    t = el.get('tags', {})
    if el['type'] == 'way':
        g = [(round(p['lat'], 5), round(p['lon'], 5)) for p in el.get('geometry', [])]
        if t.get('natural') == 'coastline': coast.append(g)
        elif t.get('waterway') in ('river', 'canal'): rivers.setdefault(canon(t), []).append(g)
        elif t.get('natural') == 'water' and len(g) > 3 and area_km2(g) >= a.min_lake_km2:
            lakes.append((t.get('name', ''), g))
        elif GREEN(t) and len(g) > 3 and g[0] == g[-1] and area_km2(g) >= a.min_lake_km2:
            greens.append((t.get('name', ''), g))
    elif el['type'] == 'relation' and GREEN(t) and t.get('natural') != 'water':
        outers = [[(round(p['lat'], 5), round(p['lon'], 5)) for p in m.get('geometry', [])]
                  for m in el.get('members', []) if m.get('role') == 'outer']
        for ring in merge(outers):
            if len(ring) > 3 and ring[0] == ring[-1] and area_km2(ring) >= a.min_lake_km2:
                greens.append((t.get('name', ''), ring))
    elif el['type'] == 'relation' and t.get('natural') == 'water':
        outers = [[(round(p['lat'], 5), round(p['lon'], 5)) for p in m.get('geometry', [])]
                  for m in el.get('members', []) if m.get('role') == 'outer']
        for ring in merge(outers):
            if len(ring) > 3 and area_km2(ring) >= a.min_lake_km2:
                lakes.append((t.get('name', ''), ring))

features = []
if coast:
    chains = sorted(merge(coast), key=len, reverse=True)
    main = chains[0]
    # orient north → south
    if main[0][0] < main[-1][0]: main = main[::-1]
    main = [p for p in main if a.s - 0.05 <= p[0] <= a.n + 0.05]
    main = rdp(main, a.tol)
    if a.sea == 'east':
        far = max(p[1] for p in main) + 0.6
        ring = main + [(main[-1][0] - 0.05, far), (main[0][0] + 0.05, far)]
        features.append({'kind': 'sea', 'name': 'Bay of Bengal', 'pts': ring})
    features.append({'kind': 'coast', 'pts': main})
for name, ls in rivers.items():
    for chain in merge(ls):
        s = rdp(chain, a.tol)
        if len(s) >= 2: features.append({'kind': 'river', 'name': name, 'pts': s})
seen = set()
for name, ring in sorted(greens, key=lambda g: -area_km2(g[1])):
    key = (name, round(area_km2(ring), 1))
    if key in seen: continue
    seen.add(key)
    features.append({'kind': 'green', 'name': name, 'pts': rdp_ring(ring, a.tol)})
for name, ring in lakes:
    features.append({'kind': 'lake', 'name': name, 'pts': rdp_ring(ring, a.tol / 2)})

n = sum(len(f['pts']) for f in features)
with open(a.out, 'w') as f:
    f.write("import type { GeoFeature } from '../core/types';\n\n")
    f.write(f"// Generated by scripts/osm_water.py — © OpenStreetMap contributors (ODbL). {len(features)} features, {n} points.\n")
    f.write(f"export const {a.city}Water: GeoFeature[] = ")
    f.write(json.dumps([{'kind': x['kind'], **({'name': x['name']} if x.get('name') else {}), 'pts': [list(p) for p in x['pts']]} for x in features], separators=(',', ':')))
    f.write(';\n')
print(f'{len(features)} features, {n} points ->', a.out, file=sys.stderr)
