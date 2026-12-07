#!/usr/bin/env python3
"""Import a metro network from OpenStreetMap route relations.

For each route=subway/light_rail/monorail relation in the bounding box, takes
its ordered stop members, maps stop positions onto station nodes, keeps the
longest variant per line, and writes a JSON skeleton:

  {"lines": [{"key", "ref", "name", "colour", "osm", "stations": [ids]}],
   "stations": {id: {"geo": [lat, lon], "names": {"en": .., "hi": .., ...}}}}

usage: python3 -I scripts/osm_import.py S W N E OUT.json [--network REGEX]
       [--routes subway,light_rail,monorail] [--include-construction]
Data © OpenStreetMap contributors (ODbL). Review the output: OSM line orders
and names are good but not authoritative.
"""
import argparse, json, math, re, subprocess, sys, unicodedata

ap = argparse.ArgumentParser()
for k in ('s', 'w', 'n', 'e'):
    ap.add_argument(k, type=float)
ap.add_argument('out')
ap.add_argument('--network', default='')
ap.add_argument('--routes', default='subway,light_rail,monorail')
ap.add_argument('--include-construction', action='store_true')
a = ap.parse_args()
bb = f'({a.s},{a.w},{a.n},{a.e})'
routes = '|'.join(a.routes.split(','))
net = f'["network"~"{a.network}",i]' if a.network else ''
cons = (f'relation["type"="route"]["construction:route"~"^({routes})$"]{bb};'
        f'relation["type"="route"]["route"="construction"]{bb};') if a.include_construction else ''
q = (f'[out:json][timeout:180];(relation["type"="route"]["route"~"^({routes})$"]{net}{bb};{cons})->.r;'
     f'.r out body;node(r.r);out body;'
     f'(node["railway"="station"]{bb};node["public_transport"="station"]{bb};'
     f'node["construction:railway"="station"]{bb};node["railway"="construction"]["construction"="station"]{bb};);out body;')

UA = 'india-metro-map-dev/0.2 (offline transit map build script)'
raw = None
for m in ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
          'https://overpass.kumi.systems/api/interpreter']:
    for _ in range(3):
        r = subprocess.run(['curl', '-sf', '-m', '200', '-A', UA, '-X', 'POST', m, '--data-urlencode', f'data={q}'],
                           capture_output=True, text=True)
        if r.returncode == 0 and r.stdout.lstrip().startswith('{'):
            raw = json.loads(r.stdout); break
    if raw: print('ok via', m, file=sys.stderr); break
    print('mirror failed', m, file=sys.stderr)
if raw is None:
    sys.exit('all Overpass mirrors failed')

nodes = {e['id']: e for e in raw['elements'] if e['type'] == 'node'}
rels = [e for e in raw['elements'] if e['type'] == 'relation']
stations = [n for n in nodes.values() if n.get('tags', {}).get('railway') in ('station', 'halt', 'construction')
            or n.get('tags', {}).get('public_transport') == 'station' or 'construction:railway' in n.get('tags', {})]

def km(a1, o1, a2, o2):
    return math.hypot((a1 - a2) * 110.57, (o1 - o2) * 111.32 * math.cos(math.radians(a1)))

def latin(s):
    return all(ord(c) < 0x250 or c in '–—’' for c in s)

SCRIPT = [(0x0900, 'hi'), (0x0980, 'bn'), (0x0A00, 'pa'), (0x0A80, 'gu'), (0x0B80, 'ta'), (0x0C00, 'te'),
          (0x0C80, 'kn'), (0x0D00, 'ml'), (0x0600, 'ur')]
def script_lang(s):
    for ch in s:
        c = ord(ch)
        for base, lang in SCRIPT:
            if base <= c < base + 0x80 or (lang == 'ur' and 0x0600 <= c < 0x0700):
                return lang
    return None

STRIP = re.compile(r'\s*(metro station|metro|station|railway station)\s*$', re.I)
def clean(s):
    return STRIP.sub('', s.strip()).strip(' -–,')

def names_of(tags):
    out = {}
    base = tags.get('name', '')
    en = tags.get('name:en') or (base if latin(base) else '')
    if en: out['en'] = clean(en)
    if base and not latin(base):
        l = script_lang(base)
        if l: out[l] = clean(base)
    for k, v in tags.items():
        m = re.fullmatch(r'name:(hi|ta|kn|pa|ur|mr|bn|te|ml|gu)', k)
        if m and v.strip(): out[m.group(1)] = clean(v)
    return out

def slug(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_') or 'station'

def station_for(node):
    """The station node a stop belongs to: itself, or the nearest station
    within 400 m (same name preferred)."""
    t = node.get('tags', {})
    if t.get('railway') in ('station', 'halt') or t.get('public_transport') == 'station':
        return node
    nm = clean(t.get('name', ''))
    best, bd = None, 0.4
    for s in stations:
        d = km(node['lat'], node['lon'], s['lat'], s['lon'])
        same = clean(s.get('tags', {}).get('name', '')) == nm and nm
        if d < bd or (same and d < 0.6):
            best, bd = s, d if not same else min(d, bd)
    return best or node

def line_key(t):
    name = t.get('name', '')
    stem = re.split(r'[:→>]|\s-\s|\s–\s|\bto\b', name)[0].strip()
    return (t.get('ref') or t.get('colour') or stem or name).lower()

variants = {}
for r in rels:
    t = r.get('tags', {})
    stops = [m['ref'] for m in r.get('members', []) if m['type'] == 'node' and m['ref'] in nodes
             and (m['role'].startswith('stop') or m['role'] in ('station', 'platform_stop'))]
    if not stops:
        stops = [m['ref'] for m in r.get('members', []) if m['type'] == 'node' and m['ref'] in nodes
                 and nodes[m['ref']].get('tags', {}).get('railway') == 'station']
    seq = []
    for sid in stops:
        st = station_for(nodes[sid])
        if not seq or seq[-1]['id'] != st['id']:
            seq.append(st)
    if len(seq) < 2:
        continue
    variants.setdefault(line_key(t), []).append((len(seq), r, seq))

out_st, out_lines, ids = {}, [], {}
for key, vs in variants.items():
    vs.sort(key=lambda v: -v[0])
    _, r, seq = vs[0]
    t = r.get('tags', {})
    order = []
    for st in seq:
        nm = names_of(st.get('tags', {}))
        if st['id'] not in ids:
            base = slug(nm.get('en') or str(st['id']))
            sid, k = base, 2
            while sid in out_st:
                sid, k = f'{base}_{k}', k + 1
            ids[st['id']] = sid
            out_st[sid] = {'geo': [round(st['lat'], 5), round(st['lon'], 5)], 'names': nm,
                           'osm': st['id'], 'construction': 'construction' in json.dumps(st.get('tags', {}))}
        order.append(ids[st['id']])
    out_lines.append({'key': key, 'ref': t.get('ref', ''), 'name': t.get('name', ''), 'colour': t.get('colour', ''),
                      'osm': r['id'], 'variants': len(vs), 'stations': order})

json.dump({'lines': out_lines, 'stations': out_st}, open(a.out, 'w'), ensure_ascii=False, indent=1)
print(f'{len(out_lines)} lines, {len(out_st)} stations -> {a.out}', file=sys.stderr)
for l in out_lines:
    print(f"  {l['key']:<22} {len(l['stations']):>3} stops  {l['name'][:60]}", file=sys.stderr)
