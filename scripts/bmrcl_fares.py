"""
Official Namma Metro fares for every pair of stations, from the journey fare
calculator on bmrc.co.in (the same API its page calls). Writes
scripts/data/bmrcl_fares.json:
  { "fetched": ISO time, "stations": [{code, name, line, order}],
    "fares": {"FROM-TO": [zone, token, peak card, off-peak card]} }

Run:  python3 scripts/bmrcl_fares.py      (resumes if stopped; ~3,300 requests, ~10 min)
"""
import json, os, re, sys, time, urllib.request
from datetime import datetime, timezone

SITE = 'https://www.bmrc.co.in'
API = SITE + ':8282/api'
OUT = os.path.join(os.path.dirname(__file__), 'data', 'bmrcl_fares.json')
UA = {'User-Agent': 'Mozilla/5.0 (metro.reclaimchennai.city fare check)'}


def get(url, data=None, headers=None):
    req = urllib.request.Request(url, json.dumps(data).encode() if data else None, {**UA, **(headers or {})})
    for t in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except Exception as e:
            print('retry', url, e, file=sys.stderr)
            time.sleep(2 + 3 * t)
    raise SystemExit('gave up on ' + url)


# the page's public key, read from the page's own script
js = get(SITE + '/_next/static/chunks/pages/index.js').decode('utf-8', 'replace')
key = re.search(r'API_KEY = \\?"([0-9a-f]{32})', js).group(1)
H = {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json', 'Accept': 'application/json'}

st = json.loads(get(API + '/users/master/getStations', headers=H))['results']
# the raw list (interchanges repeated under each of their lines) for scripts/bmrcl_fares_ts.py
json.dump(st, open(os.path.join(os.path.dirname(OUT), 'bmrcl_stations_raw.json'), 'w'), ensure_ascii=False)
stations, seen = [], set()
for x in st:
    if x['vStationCode'] in seen:
        continue
    seen.add(x['vStationCode'])
    stations.append({'code': x['vStationCode'], 'name': x['vStationName'].strip(), 'line': x['eng_linename'], 'order': x['stationOrder']})
line = {s['code']: s['line'] for s in stations}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
data = json.load(open(OUT)) if os.path.exists(OUT) else {}
fares = data.get('fares', {})
codes = [s['code'] for s in stations]
todo = [(a, b) for i, a in enumerate(codes) for b in codes[i + 1:] if f'{a}-{b}' not in fares]
print(len(stations), 'stations,', len(todo), 'pairs to fetch')


def save():
    json.dump({'fetched': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'stations': stations, 'fares': fares}, open(OUT, 'w'), separators=(',', ':'))


for n, (a, b) in enumerate(todo, 1):
    body = {'from': {'value': a, 'groupId': line[a]}, 'to': {'value': b, 'groupId': line[b]}}
    r = json.loads(get(API + '/users/fare/get-fare-details', body, H))
    # a pair the calculator has no fare for (it answers without one) is left out
    if r.get('success') and isinstance(r.get('results'), dict) and 'FareZone' in r['results']:
        x = r['results']
        fares[f'{a}-{b}'] = [x['FareZone'], x['TValue'], x['PeakCSCValue'], x['CSCValue']]
    if n % 100 == 0:
        save()
        print(n, '/', len(todo), flush=True)
    time.sleep(0.15)
save()
print('done:', len(fares), 'pairs ->', OUT)
