"""
Official station-to-station fare matrices (from the operators' fare charts and
fare calculators, collected in scripts/data/fares/audit_*.json) → exact pair
fares in src/cities/fares.official.ts, keyed by our station ids.

Each table: city, operator, the lines it covers, the matrix and the card
discount. Operator station names are matched to ours by name; a printed review
lists every match so wrong ones can be pinned in OVERRIDES.

Run:  npx tsx scripts/station_names.ts > scripts/data/fares/stations.json
      python3 scripts/fare_matrices.py
"""
import difflib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, 'scripts', 'data', 'fares')
STATIONS = json.load(open(os.path.join(D, 'stations.json')))

# operator station name (lower case) → our id, where names differ too much to match
OVERRIDES = json.load(open(os.path.join(D, 'overrides.json'))) if os.path.exists(os.path.join(D, 'overrides.json')) else {}

STOP = {'metro', 'station', 'stn', 'road', 'rd', 'the', 'of', 'nagar', 'chowk', 'square', 'sq'}


def norm(s):
    s = s.lower().replace('&', ' and ')
    s = re.sub(r'\(([^)]*)\)', r' \1 ', s)
    s = re.sub(r'[^a-z0-9 ]+', ' ', s)
    s = s.replace(' east', ' e').replace(' west', ' w')
    return ' '.join(s.split())


def match(city, lines, names):
    pool = {i: s for i, s in STATIONS[city].items() if not lines or set(s['lines']) & set(lines)}
    keys = []
    for i, s in pool.items():
        for n in [s['en'], *(s.get('alias') or [])]:
            keys.append((norm(n), i))
    out, review = [], []
    for n in names:
        o = OVERRIDES.get(city, {}).get(n.lower())
        if o:
            out.append(o); review.append((n, o, 'pinned')); continue
        nn = norm(n)
        best = max(keys, key=lambda k: (difflib.SequenceMatcher(None, nn, k[0]).ratio()
                                        + 0.3 * (nn in k[0] or k[0] in nn)
                                        + 0.2 * len(set(nn.split()) - STOP & set(k[0].split()) - STOP)))
        r = difflib.SequenceMatcher(None, nn, best[0]).ratio()
        out.append(best[1]); review.append((n, best[1], f'{r:.2f}'))
    return out, review


def table(city, operator, lines, stations, fares, discount, source, as_of, symmetric_note=''):
    ids, review = match(city, lines, stations)
    # an interchange printed once per line is one station: keep its first row
    keep = [k for k, i in enumerate(ids) if ids.index(i) == k]
    same = {i for k, i in enumerate(ids) if ids.index(i) != k and (stations[k].strip().lower() == stations[ids.index(i)].strip().lower()
                                                                  or review[k][2] == review[ids.index(i)][2] == 'pinned')}
    dup = {i for k, i in enumerate(ids) if ids.index(i) != k} - same
    review = [r for k, r in enumerate(review) if k in keep]
    ids, stations = [ids[k] for k in keep], [stations[k] for k in keep]
    fares = [[fares[a][b] for b in keep] for a in keep]
    print(f'\n== {city} / {operator}: {len(ids)} stations')
    for n, i, r in review:
        flag = '  <-- DUPLICATE' if i in dup else ('  <-- check' if r not in ('pinned',) and float(r) < 0.75 else '')
        print(f'   {n:42s} -> {i:32s} {r}{flag}')
    if dup:
        sys.exit(f'duplicate matches in {city}/{operator}: {dup}; pin them in overrides.json')
    vals = sorted({f for row in fares for f in row if f})
    zi = {v: k + 1 for k, v in enumerate(vals)}
    n = len(ids)
    chars = []
    for a in range(n):
        for b in range(a + 1, n):
            f = fares[a][b] or fares[b][a]  # charts printed per direction; they agree but for rare typos
            chars.append('0123456789abcdefghijklmnopqrstuvwxyz'[zi[f]] if f else '0')
    zones = [{'name': f'₹{v}', 'token': v, 'card': round(v * (1 - discount), 2)} for v in vals]
    return {'source': source, 'asOf': as_of, 'ids': ids, 'zone': ''.join(chars), 'zones': zones, 'operator': operator, 'lines': lines}


def g(name):
    return json.load(open(os.path.join(D, name)))


T = {}  # city -> list of tables
def add(city, t):
    T.setdefault(city, []).append(t)

g2 = g('audit_g2.json')
for key, city, disc in (('mumbai:mmopl', 'mumbai', 0), ('mumbai:mmmocl', 'mumbai', 0.05), ('mumbai:mmrc', 'mumbai', 0),
                        ('pune', 'pune', 0.10), ('nagpur', 'nagpur', 0.10)):
    f = next(v for k, v in g2.items() if k == key or k.startswith(key + ' '))['fares']
    m = f['matrix']
    lines = f.get('appliesToLines') or []
    add(city, table(city, key.split(':')[-1], lines, m['stations'], m['fares'], disc,
                    (f.get('sources') or [''])[0], f.get('effective') or ''))

g4 = g('audit_g4.json')
for city, disc in (('bhopal', 0), ('jaipur', 0.10)):
    f = g4[city]['fares']
    m = f.get('matrix')
    if m:
        add(city, table(city, city, [], m['stations'], m['fares'], disc, (f.get('sources') or [''])[0], f.get('effective') or ''))


def from_ids(city, operator, lines, ids, fares, discount, source, as_of, merge=()):
    """A matrix already keyed by our station ids; `merge` adds more (ids, fares) tables, earlier ones winning."""
    pair = {}
    for tid, tf in [(ids, fares), *merge]:
        for a in range(len(tid)):
            for b in range(len(tid)):
                if a == b or tid[a] == tid[b]:
                    continue
                f = tf[a][b] or tf[b][a]
                key = tuple(sorted((tid[a], tid[b])))
                if f and key not in pair:
                    pair[key] = f
    allids = list(dict.fromkeys([i for t, _ in [(ids, fares), *merge] for i in t]))
    unknown = [i for i in allids if i not in STATIONS[city]]
    assert not unknown, (city, operator, unknown)
    vals = sorted(set(pair.values()))
    zi = {v: k + 1 for k, v in enumerate(vals)}
    chars = ['0123456789abcdefghijklmnopqrstuvwxyz'[zi[pair[tuple(sorted((allids[a], allids[b])))]]] if tuple(sorted((allids[a], allids[b]))) in pair else '0'
             for a in range(len(allids)) for b in range(a + 1, len(allids))]
    print(f'\n== {city} / {operator}: {len(allids)} stations, {len(pair)} pairs (by id)')
    return {'source': source, 'asOf': as_of, 'ids': allids, 'zone': ''.join(chars),
            'zones': [{'name': f'₹{v}', 'token': v, 'card': round(v * (1 - discount), 2)} for v in vals], 'operator': operator, 'lines': lines}


g3 = g('audit_g3.json')
for city, disc in (('hyderabad', 0), ('kochi', 0.2), ('ahmedabad', 0.1)):
    f = g3[city]['fares']
    m = f['matrix']
    add(city, from_ids(city, city, [], m['stations'], m['fares'], disc, (f.get('sources') or [''])[0], f.get('effective') or ''))
k = g3['kolkata']['fares']['perLine']
src = (g3['kolkata']['fares'].get('sources') or [''])[0]
disc = 0  # smart card: 5% bonus when recharging, not a per-ride discount
# Blue, Green and Orange share one ticket: same-line fares from each line's table, cross-line from the combined one
add('kolkata', from_ids('kolkata', 'kolkata', ['blue', 'green', 'orange'], k['blue']['stations'], k['blue']['fares'], disc, src, '2026',
                        merge=[(k['green']['stations'], k['green']['fares']), (k['orange']['stations'], k['orange']['fares']),
                               (k['integrated_blue_green_orange']['stations'], k['integrated_blue_green_orange']['fares'])]))
for lid in ('purple', 'yellow'):
    add('kolkata', from_ids('kolkata', lid, [lid], k[lid]['stations'], k[lid]['fares'], disc, src, '2026'))

ts = ['// Generated by scripts/fare_matrices.py from operators\' official fare charts and', '// fare calculators. Do not edit by hand.',
      "import type { FareTable } from '../core/types';", '',
      'type Pairs = NonNullable<FareTable[\'pairs\']> & { operator: string; lines: string[] };', '',
      'export const OFFICIAL_FARES: Record<string, Pairs[]> = ' + json.dumps(T, ensure_ascii=False, indent=1) + ';', '']
open(os.path.join(ROOT, 'src', 'cities', 'fares.official.ts'), 'w').write('\n'.join(ts))
print('\nwrote src/cities/fares.official.ts:', {c: [t['operator'] for t in ts_] for c, ts_ in T.items()})
