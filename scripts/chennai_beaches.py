"""
Chennai's beaches (OSM natural=beach: Marina, Santhome, Elliot's, Kottivakkam,
Neelangarai, Tiruvottiyur …) into src/cities/chennai.water.ts as `beach` features.
Inputs are Overpass / OSM API downloads (ways with geometry; Elliot's relation full.json).
usage: python3 scripts/chennai_beaches.py <overpass.json> <elliots_full.json>
Data © OpenStreetMap contributors, ODbL.
"""
import json, sys

ov, rel = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))


def rdp(pts, eps=0.00008):
    if len(pts) < 3: return pts
    (y1, x1), (y2, x2) = pts[0], pts[-1]
    def d(p):
        num = abs((y2 - y1) * p[1] - (x2 - x1) * p[0] + x2 * y1 - y2 * x1)
        return num / max(((y2 - y1) ** 2 + (x2 - x1) ** 2) ** 0.5, 1e-12)
    i, m = max(((i, d(p)) for i, p in enumerate(pts[1:-1], 1)), key=lambda t: t[1])
    return rdp(pts[:i + 1], eps)[:-1] + rdp(pts[i:], eps) if m > eps else [pts[0], pts[-1]]


def ring(pts):
    pts = [[round(a, 5), round(b, 5)] for a, b in pts]
    k = max(range(len(pts)), key=lambda i: (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2)
    return rdp(pts[:k + 1])[:-1] + rdp(pts[k:])  # split so a closed ring doesn't collapse


feats = []
for e in ov['elements']:
    g = e.get('geometry') or []
    if e['type'] == 'way' and len(g) > 3:
        feats.append({'kind': 'beach', **({'name': e['tags']['name']} if e['tags'].get('name') else {}), 'pts': ring([(p['lat'], p['lon']) for p in g])})
nodes = {n['id']: (n['lat'], n['lon']) for n in rel['elements'] if n['type'] == 'node'}
r = next(e for e in rel['elements'] if e['type'] == 'relation')
ways = {w['id']: [nodes[n] for n in w['nodes']] for w in rel['elements'] if w['type'] == 'way'}
outer = [ways[m['ref']] for m in r['members'] if m['role'] == 'outer']
chain = outer[0][:]
rest = outer[1:]
while rest:  # join outer ways end to end
    for i, w in enumerate(rest):
        if w[0] == chain[-1]: chain += w[1:]; rest.pop(i); break
        if w[-1] == chain[-1]: chain += w[::-1][1:]; rest.pop(i); break
    else: break
feats.append({'kind': 'beach', 'name': r['tags']['name'], 'pts': ring(chain)})

p = 'src/cities/chennai.water.ts'
src = open(p).read()
i = src.index('= [') + 2
arr = [x for x in json.loads(src[i:src.rindex(']') + 1]) if x['kind'] != 'beach'] + feats
open(p, 'w').write(src[:i] + json.dumps(arr, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(feats), 'beaches', sum(len(f['pts']) for f in feats), 'points')
