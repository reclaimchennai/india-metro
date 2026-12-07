"""
OpenStreetMap station detail for every city (entrances, platforms, lifts, station halls),
fetched from Overpass in two small queries per city, into scripts/data/osm_stations/<city>.json.
usage: python3 scripts/osm_station_detail.py [city …]      Data © OpenStreetMap contributors, ODbL.
"""
import json, os, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ours = json.load(open(os.path.join(ROOT, 'scripts/data/fares/stations.json')))
OUT = os.path.join(ROOT, 'scripts/data/osm_stations')
HOSTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']


def run(q):
    for attempt in range(8):
        host = HOSTS[attempt % len(HOSTS)]
        try:
            req = urllib.request.Request(host, urllib.parse.urlencode({'data': q}).encode(), {'User-Agent': 'india-metro-map-dev/0.2 (metro.reclaimchennai.city)'})
            return json.load(urllib.request.urlopen(req, timeout=150))['elements']
        except Exception as e:
            print('  retry', host, e, file=sys.stderr); time.sleep(10 + attempt * 10)
    raise RuntimeError('overpass failed')


for city in sys.argv[1:] or [c for c in ours if c != 'chennai']:
    pts = [s['geo'] for s in ours[city].values() if s.get('geo')]
    if not pts or os.path.exists(os.path.join(OUT, f'{city}.json')): continue
    # small tiles around the stations only (Overpass struggles with whole-city boxes)
    tiles = sorted({(round(p[0] / 0.08), round(p[1] / 0.08)) for p in pts})
    els, ok = {}, True
    for ty, tx in tiles:
        bb = f'{ty * 0.08 - 0.05},{tx * 0.08 - 0.05},{ty * 0.08 + 0.05},{tx * 0.08 + 0.05}'
        try:
            for q in (f'[out:json][timeout:90];(node["railway"="subway_entrance"]({bb});node["railway"="train_station_entrance"]({bb});way["railway"="platform"]({bb});node["highway"="elevator"]({bb}););out geom tags;',
                      f'[out:json][timeout:90];(way["building"="train_station"]({bb});way["public_transport"="station"]({bb});way["railway"="station"]({bb}););out geom tags;'):
                for e in run(q): els[(e['type'], e['id'])] = e
                time.sleep(3)
        except RuntimeError:
            ok = False; break
    if not ok:
        print(city, 'FAILED', flush=True); continue
    json.dump({'elements': list(els.values())}, open(os.path.join(OUT, f'{city}.json'), 'w'))
    print(city, len(tiles), 'tiles', len(els), 'elements', flush=True)
