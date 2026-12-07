"""
Sea polygons for a city whose shore is islands and creeks (Mumbai), from the
OpenStreetMap coastline: the map box is cut along every coastline way and the
pieces holding the given sea points are kept. Writes the result into the city's
water module as `sea` features (replacing old ones).

usage: ~/Desktop/projects/popdense/venv/bin/python scripts/osm_sea.py <city> <s> <w> <n> <e> "<lat,lon;lat,lon…>" [name]
Data © OpenStreetMap contributors, ODbL.
"""
import json, re, sys, urllib.parse, urllib.request
from shapely.geometry import LineString, Point, box
from shapely.ops import polygonize, unary_union

city, s, w, n, e, seeds = sys.argv[1], *map(float, sys.argv[2:6]), sys.argv[6]
name = sys.argv[7] if len(sys.argv) > 7 else 'Arabian Sea'
seeds = [tuple(map(float, p.split(','))) for p in seeds.split(';')]
pad = 0.05
q = f'[out:json][timeout:120];way["natural"="coastline"]({s - pad},{w - pad},{n + pad},{e + pad});out geom;'
req = urllib.request.Request('https://overpass-api.de/api/interpreter', urllib.parse.urlencode({'data': q}).encode(),
                             {'User-Agent': 'india-metro-map-dev/0.2 (offline transit map build script)'})
ways = json.load(urllib.request.urlopen(req, timeout=180))['elements']
lines = [LineString([(p['lon'], p['lat']) for p in wy['geometry']]) for wy in ways if len(wy.get('geometry', [])) > 1]
frame = box(w, s, e, n)
noded = unary_union([frame.boundary, *[l.intersection(frame.buffer(1e-9)) for l in lines]])
faces = list(polygonize(noded))
sea = [f for f in faces if any(f.contains(Point(lon, lat)) for lat, lon in seeds)]
print(len(ways), 'coastline ways,', len(faces), 'faces,', len(sea), 'sea faces', file=sys.stderr)
feats = []
for f in sea:
    g = f.simplify(0.0004, preserve_topology=True)
    for poly in getattr(g, 'geoms', [g]):
        ring = [[round(y, 5), round(x, 5)] for x, y in poly.exterior.coords]
        feats.append({'kind': 'sea', 'name': name, 'pts': ring})
        print(' sea face', len(ring), 'points, area', round(poly.area * 111 * 105, 1), 'km2', file=sys.stderr)

path = f'src/cities/{city}.water.ts'
src = open(path).read()
i = src.index('= [') + 2
arr = json.loads(src[i:src.rindex(']') + 1])
arr = feats + [x for x in arr if x['kind'] != 'sea']
src = src[:i] + json.dumps(arr, separators=(',', ':')) + ';\n'
src = re.sub(r'// Coast only \(no sea fill\)[^\n]*\n', '// Sea: scripts/osm_sea.py (map box cut along the OSM coastline).\n', src)
open(path, 'w').write(src)
