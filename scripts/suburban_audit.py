"""
Check the suburban map's lines against sources independent of the ones they were built from.

For each city and line:
  railradar  each line's longest train in each direction: its own list of halts (RailRadar) against
             the line's station order, its timetable against ours.
  gtfs       every local train in the national Indian Railways GTFS: neighbouring stops that are on
             the map must lie on one line; stations such trains call at between them must be on it.
  osm        each station under the same railway code near the same place; real track between
             neighbouring stations (where a rail extract is available).
  wikipedia  station names on the city's Wikipedia pages against ours, both ways.

usage: python3 scripts/suburban_audit.py <work-dir> [city …]
       work-dir holds wikitext (w_*.json), rail extracts (osm_<city>_rail.json) and a cache of
       RailRadar answers; writes <work-dir>/audit-<city>.json and prints a summary.
"""
import collections, csv, gzip, heapq, json, math, os, re, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = sys.argv[1]
CITIES = sys.argv[2:] or ['chennai', 'mumbai', 'delhi', 'kolkata']
GTFS = os.path.expanduser('~/Desktop/projects/indianrailways-gtfs/gtfs')
PAGES = {
    'chennai': ['Chennai_Suburban_Railway', 'South_Line__Chennai_Suburban', 'West_Line__Chennai_Suburban', 'North_Line__Chennai_Suburban', 'South_West_Line__Chennai_Suburban'],
    'mumbai': ['Mumbai_Suburban_Railway', 'Western_line__Mumbai_Suburban_Railway_', 'Central_line__Mumbai_Suburban_Railway_', 'Harbour_line__Mumbai_Suburban_Railway_', 'Nerul_Uran_line'],
    'delhi': ['Delhi_Ring_Railway'],
    'kolkata': ['Kolkata_Suburban_Railway', 'Sealdah_South_lines', 'Howrah_Bardhaman_main_line', 'Howrah_Bardhaman_chord', 'Kolkata_Circular_Railway', 'Howrah_Kharagpur_line', 'Sealdah_Ranaghat_line'],
}
OSM_STATIONS = {'mumbai': 'scripts/data/osm_rail/mumbai_stations.json', 'delhi': 'scripts/data/osm_rail/delhi_stations.json', 'kolkata': 'scripts/data/osm_rail/kolkata_stations.json'}


def hav(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(h))


def data_of(city):
    t = open(os.path.join(ROOT, 'src', 'suburban', f'{city}.data.ts'), encoding='utf-8').read()
    g = lambda name: json.loads(re.search(name + r'[^=]*= (.*?);\n', t).group(1))
    return {'lines': g('SUBURBAN_LINES'), 'stations': g('SUBURBAN_STATIONS'), 'trips': g('SUBURBAN_TRIPS'), 'codes': g('RAIL_CODES')}


rd = lambda f: csv.DictReader(open(os.path.join(GTFS, f), encoding='utf-8-sig'))
routes = {r['route_id']: r for r in rd('routes.txt')}
gtrips = list(rd('trips.txt'))
gstops = {s['stop_id']: s for s in rd('stops.txt')}
gpos = {k: (float(v['stop_lat']), float(v['stop_lon'])) for k, v in gstops.items() if v['stop_lat']}
times = collections.defaultdict(list)
for r in rd('stop_times.txt'):
    times[r['trip_id']].append((int(r['stop_sequence']), r['stop_id']))
for v in times.values():
    v.sort()
BOX = {'chennai': (12.4, 13.85, 79.45, 80.45), 'mumbai': (18.7, 20.05, 72.65, 73.55), 'delhi': (27.4, 29.6, 76.4, 78.1), 'kolkata': (21.5, 24.4, 87.0, 89.1)}
LOCAL = re.compile(r'LOCAL|EMU|MEMU|SUB|DMU|PASS')


def railradar(no):
    os.makedirs(os.path.join(WORK, 'rr'), exist_ok=True)
    p = os.path.join(WORK, 'rr', f'{no}.json')
    if not os.path.exists(p):
        req = urllib.request.Request(f'https://railradar.in/api/v1/trains/{no}/live', headers={'User-Agent': 'india-metro (metro.reclaimchennai.city; audit)', 'Accept-Encoding': 'identity'})
        try:
            body = urllib.request.urlopen(req, timeout=25).read()
        except Exception as e:
            return None
        open(p, 'wb').write(body)
        time.sleep(1.2)
    try:
        return json.load(open(p))['data']
    except Exception:
        return None


norm = lambda s: re.sub(r'[^a-z]', '', re.sub(r'\b(railway|station|junction|jn|halt|road|rd|terminus|nagar)\b', '', s.lower().replace('sh', 's').replace('oo', 'u').replace('ee', 'i').replace('w', 'v').replace('th', 't')))


def audit(city):
    d = data_of(city)
    st = {s['id']: s for s in d['stations']}
    en = lambda i: st[i]['name']['en'] if i in st else i
    code_of = collections.defaultdict(list)
    for c, i in d['codes'].items():
        code_of[i].append(c)
    id_of = dict(d['codes'])
    # stations the feed spells with another code: the same place
    def to_id(c):
        if c in id_of:
            return id_of[c]
        if c not in gpos:
            return None
        best = min(st, key=lambda i: hav(gpos[c], st[i]['geo']))
        if hav(gpos[c], st[best]['geo']) < 0.25:
            id_of[c] = best
            return best
        return None
    rep = {'railradar': [], 'gtfs': {}, 'osm': {}, 'wikipedia': {}}
    lines = {k: v for k, v in d['lines'].items() if d['trips'].get(k, {}).get('trips')}
    # ── RailRadar: the longest train each way on each line ──
    checked, order_bad, time_diff = 0, [], []
    for k, ids in lines.items():
        tt = d['trips'][k]
        pick = {}
        for tr in tt['trips']:
            pat = tt['patterns'][tr[0]]
            up = pat['stops'][-1] > pat['stops'][0]
            if up not in pick or len(pat['stops']) > len(tt['patterns'][pick[up][0]]['stops']):
                pick[up] = tr
        for up, tr in pick.items():
            no = re.sub(r'\D', '', tr[3])
            r = railradar(no)
            if not r or not r.get('route'):
                rep['railradar'].append({'line': k, 'train': no, 'result': 'no answer'})
                continue
            checked += 1
            halts = [x for x in r['route'] if x.get('isHalt')]
            seq = [(id_of.get(x['stationCode']) or to_id(x['stationCode']), x['stationCode'], x.get('stationName')) for x in halts]
            on = [i for i, _, _ in seq if i in ids]
            # the stations of this train on this line must keep the line's order
            idx = [ids.index(i) for i in on]
            mono = all(a < b for a, b in zip(idx, idx[1:])) or all(a > b for a, b in zip(idx, idx[1:]))
            # halts between neighbouring on-line stops that the map does not have
            extra = []
            pos = [n for n, (i, _, _) in enumerate(seq) if i in ids]
            for a, b in zip(pos, pos[1:]):
                for i, c, name in seq[a + 1:b]:
                    if i is None:
                        extra.append(f'{name} ({c}) between {en(seq[a][0])} and {en(seq[b][0])}')
            ours = [ids[i] for i in tt['patterns'][tr[0]]['stops']]
            # the same train's times: minutes between our timetable and theirs at the stations both list
            pat = tt['patterns'][tr[0]]
            mine = {ids[si]: (tr[1] + pat['at'][n_]) % 1440 for n_, si in enumerate(pat['stops'])}
            for x in halts:
                i = id_of.get(x['stationCode'])
                when = (x.get('scheduledDeparture') or x.get('scheduledArrival') or '')[11:16]
                if i in mine and when:
                    gap = (int(when[:2]) * 60 + int(when[3:]) - mine[i] + 720) % 1440 - 720
                    time_diff.append(abs(gap))
            miss = [en(i) for i in ours if i not in on]
            more = [en(i) for i in on if i not in ours]
            rep['railradar'].append({'line': k, 'train': no, 'name': r.get('trainName'), 'halts': len(halts), 'ordered': mono, 'unmapped_between': extra, 'ours_not_theirs': miss, 'theirs_not_ours': more})
    # ── national GTFS: every local train ──
    pair_ok, pair_bad = 0, collections.Counter()
    missing = collections.Counter()
    lineset = {k: {i: n for n, i in enumerate(v)} for k, v in d['lines'].items()}
    if city == 'chennai':
        mrts = re.search(r"const MRTS = (\[.*?\]);", open(os.path.join(ROOT, 'src', 'suburban', 'chennai.ts'), encoding='utf-8').read()).group(1)
        lineset['mrts'] = {i: n for n, i in enumerate(json.loads(mrts.replace("'", '"')))}
    la0, la1, lo0, lo1 = BOX[city]
    trains = 0
    for t in gtrips:
        n = routes[t['route_id']]['route_long_name']
        if not LOCAL.search(n):
            continue
        cs = [c for _, c in times[t['trip_id']]]
        inside = [c for c in cs if c in gpos and la0 < gpos[c][0] < la1 and lo0 < gpos[c][1] < lo1]
        mapped = [(c, to_id(c)) for c in inside]
        if sum(1 for _, i in mapped if i) < 2:
            continue
        trains += 1
        for x, y in zip(mapped, mapped[1:]):
            if x[1] and y[1] and x[1] != y[1]:
                if any(x[1] in l and y[1] in l for l in lineset.values()):
                    pair_ok += 1
                else:
                    pair_bad[(en(x[1]), en(y[1]))] += 1
        known = [n_ for n_, (_, i) in enumerate(mapped) if i]
        for a, b in zip(known, known[1:]):
            if b - a > 1 and any(mapped[a][1] in l and mapped[b][1] in l for l in lineset.values()):
                for c, _ in mapped[a + 1:b]:
                    missing[f"{gstops[c]['stop_name']} ({c}) between {en(mapped[a][1])} and {en(mapped[b][1])}"] += 1
    rep['gtfs'] = {'trains': trains, 'pairs_on_a_line': pair_ok, 'pairs_on_no_line': [[*k, v] for k, v in pair_bad.most_common(40)], 'stops_not_on_map': missing.most_common(40)}
    # ── OSM ──
    f = OSM_STATIONS.get(city)
    osm = None
    if f:
        osm = json.load(open(os.path.join(ROOT, f)))
    elif os.path.exists(os.path.join(WORK, 'osm_chn_st.json')):
        osm = [{'lat': e['lat'], 'lon': e['lon'], 'tags': e.get('tags', {})} for e in json.load(open(os.path.join(WORK, 'osm_chn_st.json')))['elements'] if e.get('lat')]
    if osm:
        nodes = [e for e in osm if e['tags'].get('railway') in ('station', 'halt') and e['tags'].get('station') != 'subway']
        byref = collections.defaultdict(list)
        for e in nodes:
            for r in re.split(r'[;, ]', (e['tags'].get('railway:ref') or e['tags'].get('ref') or '')):
                if r:
                    byref[r].append(e)
        same, far, none, named = 0, [], [], 0
        for i, s in st.items():
            rs = [e for c in code_of[i] for e in byref.get(c, [])]
            if rs:
                dist = min(hav(s['geo'], (e['lat'], e['lon'])) for e in rs)
                if dist < 1.2:
                    same += 1
                else:
                    far.append([s['name']['en'], round(dist, 1)])
                continue
            near = [e for e in nodes if abs(e['lat'] - s['geo'][0]) < .02 and abs(e['lon'] - s['geo'][1]) < .02 and hav(s['geo'], (e['lat'], e['lon'])) < 1]
            if near and any(norm(e['tags'].get('name:en', e['tags'].get('name', '')))[:4] == norm(s['name']['en'])[:4] for e in near):
                named += 1
            else:
                none.append(s['name']['en'])
        rep['osm']['stations'] = {'same_code_same_place': same, 'same_name_same_place': named, 'code_elsewhere': far, 'not_found': none}
    rail = os.path.join(ROOT, f'scripts/data/osm_rail/{city}_rail.json.gz')
    alt = os.path.join(WORK, f'osm_{"chn" if city == "chennai" else city[:3]}_rail.json')
    ways = None
    if os.path.exists(rail):
        ways = [w['g'] for w in json.load(gzip.open(rail, 'rt'))]
    elif os.path.exists(alt):
        try:
            ways = [[[p['lat'], p['lon']] for p in w.get('geometry', [])] for w in json.load(open(alt))['elements']]
        except Exception:
            ways = None
    if ways:
        key = lambda p: (round(p[0], 4), round(p[1], 4))
        graph = collections.defaultdict(set)
        for w in ways:
            g = [key(p) for p in w]
            for a, b in zip(g, g[1:]):
                graph[a].add(b)
                graph[b].add(a)
        cell = collections.defaultdict(list)
        for n in graph:
            cell[(round(n[0], 2), round(n[1], 2))].append(n)
        near = lambda p, r=0.45: [n for dy in (-.01, 0, .01) for dx in (-.01, 0, .01) for n in cell.get((round(p[0] + dy, 2), round(p[1] + dx, 2)), []) if hav(p, n) < r]
        ok, bad, seen = 0, [], set()
        for k, ids in d['lines'].items():
            for a, b in zip(ids, ids[1:]):
                if frozenset((a, b)) in seen or a not in st or b not in st:
                    continue
                seen.add(frozenset((a, b)))
                src, dst = near(st[a]['geo']), set(near(st[b]['geo']))
                lim = 2.5 * hav(st[a]['geo'], st[b]['geo']) + 2
                dist, pq, hit = {n: 0 for n in src}, [(0, n) for n in src], False
                heapq.heapify(pq)
                while pq:
                    c_, n = heapq.heappop(pq)
                    if n in dst:
                        hit = True
                        break
                    if c_ > lim or c_ > dist.get(n, 1e9):
                        continue
                    for m in graph[n]:
                        w_ = c_ + hav(n, m)
                        if w_ < dist.get(m, 1e9):
                            dist[m] = w_
                            heapq.heappush(pq, (w_, m))
                if hit:
                    ok += 1
                else:
                    bad.append([en(a), en(b), k])
        rep['osm']['track'] = {'connected': ok, 'not_connected': bad}
    # ── Wikipedia ──
    text = ''
    for p in PAGES[city]:
        f = os.path.join(WORK, f'w_{p}.json')
        if os.path.exists(f):
            try:
                text += json.load(open(f))['parse']['wikitext']['*'] + '\n'
            except Exception:
                pass
    wn = norm(text)
    found = [s['name']['en'] for s in st.values() if norm(s['name']['en']) in wn or any(norm(a) in wn for a in s.get('alias', []))]
    links = set(re.findall(r'\[\[([^\]|#]+?) (?:railway )?station', text))
    ours = {norm(s['name']['en']) for s in st.values()} | {norm(a) for s in st.values() for a in s.get('alias', [])}
    not_ours = sorted({l for l in links if norm(l) and not any(norm(l) in o or o in norm(l) for o in ours)})
    rep['wikipedia'] = {'pages_read': len([p for p in PAGES[city] if os.path.exists(os.path.join(WORK, f'w_{p}.json'))]), 'ours_on_pages': len(found), 'ours_total': len(st),
                        'ours_absent': sorted(set(s['name']['en'] for s in st.values()) - set(found)), 'wiki_not_ours': not_ours}
    td = sorted(time_diff)
    rep['times'] = {'stops_compared': len(td), 'within_2_min': sum(1 for x in td if x <= 2), 'within_10_min': sum(1 for x in td if x <= 10), 'median': td[len(td) // 2] if td else None, 'max': td[-1] if td else None}
    json.dump(rep, open(os.path.join(WORK, f'audit-{city}.json'), 'w'), indent=1, ensure_ascii=False)
    return rep


for c in CITIES:
    r = audit(c)
    rr = r['railradar']
    good = [x for x in rr if x.get('ordered')]
    print(f'\n=== {c} ===')
    print(f"railradar: {len(rr)} trains asked, {len(good)} answered with stops in our order; out of order: {[(x['line'], x['train']) for x in rr if x.get('ordered') is False]}; no answer: {[(x['line'], x['train']) for x in rr if x.get('result')]}")
    print('  unmapped halts:', sorted({u for x in rr for u in x.get('unmapped_between', [])})[:30])
    print('  our stops they lack:', [(x['line'], x['train'], x['ours_not_theirs'][:6]) for x in rr if x.get('ours_not_theirs')][:12])
    print('  their stops we lack on that train:', [(x['line'], x['train'], x['theirs_not_ours'][:6]) for x in rr if x.get('theirs_not_ours')][:12])
    print('  timetable against RailRadar:', r['times'])
    g = r['gtfs']
    print(f"gtfs: {g['trains']} trains; {g['pairs_on_a_line']} neighbouring stop pairs on a line; on no line: {g['pairs_on_no_line'][:20]}")
    print('  stops not on map:', g['stops_not_on_map'][:20])
    print('osm:', {k: (v if k == 'track' and len(str(v)) < 700 else v) for k, v in r['osm'].items()})
    w = r['wikipedia']
    print(f"wikipedia: {w['pages_read']} pages, {w['ours_on_pages']}/{w['ours_total']} of ours named; absent: {w['ours_absent'][:40]}")
    print('  on wikipedia, not ours:', w['wiki_not_ours'][:50])
