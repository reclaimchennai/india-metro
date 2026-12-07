"""
Per-city station details for the station sheet, written to public/stations/<city>.json:
  CMRL station pages (scripts/data/cmrl_stations.json; Chennai): entrances and where they
    lead, platforms, lifts and escalators, facilities, last-mile links, parking, emergency;
  Wikidata (scripts/data/wikidata/*.json): id, opening date, image;
  OpenStreetMap (scripts/data/osm_stations/<city>.json): station footprint, platforms,
    entrances (ref, name, wheelchair) and lifts, for the little station map.
Run after: cmrl_stations.py, wikidata_stations.py, wikidata_match.py, osm_station_detail.py.
"""
import difflib, json, math, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, 'scripts', 'data')
ours = json.load(open(os.path.join(D, 'fares', 'stations.json')))
wd = {w['qid']: w for w in json.load(open(os.path.join(D, 'wikidata', 'stations.json')))}
wmatch = json.load(open(os.path.join(D, 'wikidata', 'match.json')))
cmrl = json.load(open(os.path.join(D, 'cmrl_stations.json')))


def km(a, b):
    return math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * math.cos(math.radians(a[0])))


norm = lambda s: ' '.join(re.sub(r'\b(metro|station|dr|puratchi|thalaivar|thalaivi|arignar|anna)\b|[^a-z0-9 ]', ' ', s.lower()).split())


# pages whose names or map pins are too far off to match on their own
CMRL_SLUG = {'airport': 'chennai-international-airport', 'washermenpet': 'washermenpet-metro'}


def cmrl_for(sid, s):
    if sid in CMRL_SLUG:
        return next((c for c in cmrl if c['url'].rstrip('/').split('/')[-1] == CMRL_SLUG[sid]), None)
    if not set(s['lines']) & {'blue', 'green'}:
        return None  # CMRL's pages cover Phase 1 (Blue and Green) only
    names = [norm(n) for n in [s['en'], *(s.get('alias') or [])]]
    best, bs = None, 0.0
    for c in cmrl:
        sim = max(difflib.SequenceMatcher(None, n, norm(c['name'])).ratio() for n in names)
        d = km(s['geo'], c['geo']) if c.get('geo') and s.get('geo') else 1
        score = sim - min(d, 3) * 0.15
        if score > bs: best, bs = c, score
    return best if bs > 0.62 else None


def ring(g):
    return [[round(p['lat'], 6), round(p['lon'], 6)] for p in g]


def osm_for(city):
    p = os.path.join(D, 'osm_stations', f'{city}.json')
    return json.load(open(p))['elements'] if os.path.exists(p) else []


def centroid(g):
    return [sum(p['lat'] for p in g) / len(g), sum(p['lon'] for p in g) / len(g)]


for city, sts in ours.items():
    els = osm_for(city)
    ents = [e for e in els if e['type'] == 'node' and (e['tags'].get('railway') in ('subway_entrance', 'train_station_entrance') or 'entrance' in e['tags'])]
    lifts = [e for e in els if e['type'] == 'node' and e['tags'].get('highway') == 'elevator']
    plats = [e for e in els if e['type'] == 'way' and e['tags'].get('railway') == 'platform' and e.get('geometry')]
    halls = [e for e in els if e['type'] == 'way' and (e['tags'].get('building') == 'train_station' or e['tags'].get('public_transport') == 'station' or e['tags'].get('railway') == 'station') and e.get('geometry')]
    is_metro_hall = lambda t: t.get('subway') == 'yes' or t.get('light_rail') == 'yes' or t.get('station') in ('subway', 'light_rail', 'monorail') or re.search(r'metro', ' '.join(str(t.get(k, '')) for k in ('network', 'operator', 'name')), re.I)
    halls = [h for h in halls if is_metro_hall(h['tags'])] or []
    out = {}
    for sid, s in sts.items():
        if not s.get('geo'): continue
        rec = {}
        q = wmatch.get(city, {}).get(sid)
        if q and q in wd:
            w = wd[q]
            rec['wikidata'] = {k: v for k, v in {'qid': q, 'opened': w.get('opened'), 'image': w.get('image'),
                                                   'osm': w.get('osmNode') or w.get('osmWay') or w.get('osmRel')}.items() if v}
        if city == 'chennai':
            c = cmrl_for(sid, s)
            if c:
                rec['cmrl'] = {k: c[k] for k in ('url', 'code', 'phone', 'entrances', 'platforms', 'lifts', 'facilities', 'lastMile', 'parking', 'emergency') if c.get(k)}
        # OSM: the station hall nearest the station, and what lies in or around it
        near = [h for h in halls if km(s['geo'], centroid(h['geometry'])) < 0.25]
        hall = min(near, key=lambda h: km(s['geo'], centroid(h['geometry'])), default=None)
        if hall:
            lats = [p['lat'] for p in hall['geometry']]; lons = [p['lon'] for p in hall['geometry']]
            box = (min(lats) - 0.0012, min(lons) - 0.0012, max(lats) + 0.0012, max(lons) + 0.0012)
        else:
            box = (s['geo'][0] - 0.0018, s['geo'][1] - 0.0018, s['geo'][0] + 0.0018, s['geo'][1] + 0.0018)
        inb = lambda la, lo: box[0] <= la <= box[2] and box[1] <= lo <= box[3]
        o = {}
        if hall: o['hall'] = ring(hall['geometry'])
        metroish = lambda t: t.get('subway') == 'yes' or t.get('light_rail') == 'yes' or t.get('monorail') == 'yes' or re.search(r'metro|mrt|rapid', ' '.join(str(t.get(k, '')) for k in ('network', 'operator', 'name')), re.I)
        def inside(pt, poly):
            x, y, ins = pt[1], pt[0], False
            for i in range(len(poly)):
                a, b = poly[i], poly[i - 1]
                if (a['lat'] > y) != (b['lat'] > y) and x < (b['lon'] - a['lon']) * (y - a['lat']) / ((b['lat'] - a['lat']) or 1e-12) + a['lon']: ins = not ins
            return ins
        # metro platforms only: tagged as such, or inside the metro station hall (not the railway next door)
        pl = [{'pts': ring(p['geometry']), **({'ref': p['tags'].get('ref') or p['tags'].get('name')} if p['tags'].get('ref') or p['tags'].get('name') else {})}
              for p in plats if inb(*centroid(p['geometry'])) and p['tags'].get('train') != 'yes'
              and (metroish(p['tags']) or (hall and inside(centroid(p['geometry']), hall['geometry'])))]
        if pl: o['platforms'] = pl
        en = []
        for e in ents:
            if not inb(e['lat'], e['lon']): continue
            # an entrance belongs to the station it is nearest to
            if any(km([e['lat'], e['lon']], o2['geo']) < km([e['lat'], e['lon']], s['geo']) - 0.02 for o2 in sts.values() if o2.get('geo') and o2 is not s):
                continue
            t = e['tags']
            known = {x['id'] for x in (rec.get('cmrl') or {}).get('entrances', [])}
            if known and not (t.get('ref') in known or metroish(t)):
                continue  # not one of the operator's entrances (e.g. the railway station's)
            en.append({k: v for k, v in {'geo': [round(e['lat'], 6), round(e['lon'], 6)], 'ref': t.get('ref'), 'name': t.get('name'),
                                         'wheelchair': t.get('wheelchair'), 'kind': t.get('entrance')}.items() if v})
        if en: o['entrances'] = en
        lf = [[round(e['lat'], 6), round(e['lon'], 6)] for e in lifts if inb(e['lat'], e['lon'])]
        if lf: o['lifts'] = lf
        if o: rec['osm'] = o
        if rec: out[sid] = rec
    os.makedirs(os.path.join(ROOT, 'public', 'stations'), exist_ok=True)
    json.dump(out, open(os.path.join(ROOT, 'public', 'stations', f'{city}.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    print(f"{city:10s} {len(out):4d} stations: cmrl {sum('cmrl' in r for r in out.values())}, wikidata {sum('wikidata' in r for r in out.values())}, osm {sum('osm' in r for r in out.values())} (entrances {sum(len(r.get('osm', {}).get('entrances', [])) for r in out.values())})")
