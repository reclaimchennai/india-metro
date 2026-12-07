"""
Delhi and Kolkata suburban railways → src/suburban/<city>.data.ts (the suburban map,
maps.reclaimchennai.city/suburban), in the same shape as Chennai's and Mumbai's.

Sources:
- Timetable: the national Indian Railways GTFS (github.com/Neo2308/indianrailways-gtfs, feed of
  2026-08-30), unpacked in ~/Desktop/projects/indianrailways-gtfs/gtfs. Every EMU, MEMU, DMU and
  passenger train on the lines, stop by stop, with its days.
- Kolkata's lines, station order and track: Brian95's "Kolkata Public Transit Map (Geographically
  Accurate)" on MetroDreamin (9 Jun 2026), scripts/data/suburban/kolkata_metrodreamin.json, matched to
  the railway's station codes by place and name. Delhi's lines are listed below, from the feed's
  all-stops trains; its track is the shortest path over OpenStreetMap's rail ways.
- Station names in Hindi and Bengali: © OpenStreetMap contributors (scripts/data/osm_rail).

Lines that share track are cut so that a stretch belongs to one line of its group; the branches are
drawn as the line they leave, and a train across them is the same train running on.

usage: python3 scripts/suburban_national.py delhi|kolkata
"""
import collections, csv, gzip, heapq, json, math, os, re, statistics, sys

CITY = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GTFS = os.path.expanduser('~/Desktop/projects/indianrailways-gtfs/gtfs')
OSM = os.path.join(ROOT, 'scripts', 'data', 'osm_rail')
OUT = os.path.join(ROOT, 'src', 'suburban', f'{CITY}.data.ts')
TODAY = '20261030'

# Delhi: line id → (stations in order, the line it branches from). Stretches shared with an earlier
# line of the same colour are drawn once; Beach-style links from New Delhi are their own short pieces.
DELHI = {
    'ghaziabad': ('DLI DSA VVB SBB GZB', None),
    'ghaziabad_anvr': ('NDLS CSB TKJ MWC ANVR CNJ SBB', 'ghaziabad'),
    'ghaziabad_dli': ('NDLS DSB DLI', 'ghaziabad'),
    'palwal': ('TKJ PGMD NZM OKA TKD FDB FDN BVH AST PWL RDE SHLK BNCR HDL KSV CHJ AJH VRBD BTSR MTJ', None),
    'panipat': ('DLI SZM DAZ ANDI BHD KHKN HUK NUR RDDE HNN SNP SLKN RUG GNU BDMJ SMK DWNA PNP', None),
    'panipat_nd': ('DSB SZM', 'panipat'),
    'rohtak': ('DLI DKZ DEE VVKP DBSI SSB MGLP NNO MQC GHE BGZ ASE ROHN SPZ ISM KRZ ABO ROK', None),
    'rohtak_nd': ('DSB DKZ', 'rohtak'),
    'rewari': ('DLI DKZ DEE VVKP DBSI PTNR DEC PM SMDP BWSN GGN BDXT GHH PT TNJR JSKA PTRD IHP KIP KWMD RE', None),
    'shamli': ('DSA GPSL BHHZ NOLI NTG GTRA FAP KEX SFA AHQ BPM SUJR AIH BADK BTU BAOL KPKI BDHP ASAR AILM KQL KZI GLBN SMQL', None),
    'khurja': ('GZB MIU DER BRKY AJR DKDE FPMP WAIR CHL GNRL SKQ KRJ', None),
    'meerut': ('GZB GZN GUH DXH MUD MDNR MUZ PRTP MTC', None),
    'hapur': ('GZB MFH AKNR DS PKW KKMB HPU', None),
    # the Ring (Wikipedia's 21 stations): its own arc, and the stretches it shares with other lines,
    # drawn as the Ring but carrying no trains of their own (DRAW_ONLY)
    'ring': ('NZM LPNR SWNR LDCY SOJ DSJ CNKP SDPR BRSQ DLPI NRVR KRTN PTNR', None),
    'ring_north': ('PTNR DBSI VVKP DEE DKZ DSB NDLS', 'ring'),
    'ring_east': ('NDLS CSB TKJ PGMD NZM', 'ring'),
}
DRAW_ONLY = {'ring_north', 'ring_east'}
EN_FIX = {'DLI': 'Old Delhi', 'NDLS': 'New Delhi', 'NZM': 'Hazrat Nizamuddin', 'ANVR': 'Anand Vihar', 'DSA': 'Delhi Shahdara', 'SSB': 'Shakur Basti',
          'DEC': 'Delhi Cantt', 'DEE': 'Delhi Sarai Rohilla', 'GZB': 'Ghaziabad', 'PWL': 'Palwal', 'RE': 'Rewari', 'ROK': 'Rohtak', 'PNP': 'Panipat',
          'SNP': 'Sonipat', 'GGN': 'Gurugram', 'FDB': 'Faridabad', 'BVH': 'Ballabhgarh', 'MTC': 'Meerut City', 'MTJ': 'Mathura', 'SMQL': 'Shamli',
          'KRJ': 'Khurja', 'HPU': 'Hapur', 'BGZ': 'Bahadurgarh', 'SZM': 'Subzi Mandi', 'DSB': 'Sadar Bazar', 'TKJ': 'Tilak Bridge', 'CSB': 'Shivaji Bridge',
          'PTNR': 'Patel Nagar', 'KRTN': 'Kirti Nagar', 'SOJ': 'Sarojini Nagar', 'LDCY': 'Lodi Colony', 'DSJ': 'Safdarjung', 'CNKP': 'Chanakyapuri'}

# the feed's names are cut to 20 letters
NAME_FIX = {'Delhi Kishangnj': 'Kishanganj', 'Viveka Vihar': 'Vivek Vihar', 'Behta Hazipur': 'Behta Hajipur', 'Delhi Azadpur': 'Azadpur', 'Delhi Indrapuri': 'Inderpuri', 'Faridabad Nw Tn': 'Faridabad New Town',
            'Sardar Patel Rd': 'Sardar Patel Marg', 'Tuglakabad': 'Tughlakabad', 'Dayabasti': 'Daya Basti', 'Adarsh Nagar Delhi': 'Adarsh Nagar',
            'Shahabad Md.Pur': 'Shahbad Mohammadpur', 'Naya Ghaziabad': 'New Ghaziabad', 'Jataula Jauri Sampka': 'Jataula Samphka',
            'Kumbhawas Mundalia D': 'Kumbhawas Mundalia', 'Alawalpur I Pur': 'Alawalpur', 'Nursratabad Kharkhar': 'Nusratabad Kharkhara'}

# ── the national feed ──
rd = lambda f: csv.DictReader(open(os.path.join(GTFS, f), encoding='utf-8-sig'))
routes = {r['route_id']: r for r in rd('routes.txt')}
trips = list(rd('trips.txt'))
stops = {s['stop_id']: s for s in rd('stops.txt')}
cal = {c['service_id']: c for c in rd('calendar.txt')}
times = collections.defaultdict(list)
for r in rd('stop_times.txt'):
    times[r['trip_id']].append((int(r['stop_sequence']), r['stop_id'], r['arrival_time'], r['departure_time']))
gpos = {k: (float(v['stop_lat']), float(v['stop_lon'])) for k, v in stops.items() if v['stop_lat']}


def hav(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(h))


hm = lambda t: int(t.split(':')[0]) * 60 + int(t.split(':')[1])
title = lambda s: re.sub(r"\b([A-Za-z])([A-Za-z']*)", lambda m: m.group(1).upper() + m.group(2).lower(), s)
DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
clean_en = lambda s: re.sub(r'\s+', ' ', re.sub(r'\b(Jn|Junction|Jn\.|Halt|Stn|Station|Rly)\b\.?', '', s)).strip(' .')

# ── lines ──
tracks_given = {}   # frozenset(code pair) → [(lat, lon), …] from a to b, with its first code
names = {}          # code → English name
extra_pos = {}      # code → position, for stations the feed does not place
if CITY == 'delhi':
    defs = {k: (v[0].split(), v[1]) for k, v in DELHI.items()}
    wanted_name = r'EMU|MEMU|DMU|PASS|PGR|LOCAL'
    numbers = None
    for cs, _ in defs.values():
        for c in cs:
            names[c] = EN_FIX.get(c) or NAME_FIX.get(clean_en(title(stops[c]['stop_name'])), clean_en(title(stops[c]['stop_name'])))
    groups = None
else:
    md = json.load(open(os.path.join(ROOT, 'scripts', 'data', 'suburban', 'kolkata_metrodreamin.json')))
    S, L, G = md['stations'], md['lines'], md['lineGroups']
    numbers = set(json.load(open(os.path.join(ROOT, 'scripts', 'data', 'suburban', 'kolkata_locals.json')))['data'])
    wanted_name = r'LOCAL|EMU|MEMU|SUB'
    local = set()
    for t in trips:
        n = routes[t['route_id']]['route_long_name']
        if t['route_id'] in numbers or re.search(wanted_name, n):
            local |= {x[1] for x in times[t['trip_id']]}
    nm = lambda s: re.sub(r'[^a-z]', '', re.sub(r'\b(station|junction|jn|halt|road|rd|main|city|east|south)\b\.?', '', s.lower()))
    def match(st):
        p = (st['lat'], st['lng'])
        cand = [(hav(p, gpos[c]), c) for c in local if c in gpos and abs(gpos[c][0] - p[0]) < .05 and abs(gpos[c][1] - p[1]) < .05]
        same = [x for x in cand if nm(st['name'])[:5] and (nm(stops[x[1]]['stop_name']).startswith(nm(st['name'])[:5]) or nm(st['name']).startswith(nm(stops[x[1]]['stop_name'])[:5]))]
        cand.sort(); same.sort()
        if same and same[0][0] < 3.5:
            return same[0][1]
        return cand[0][1] if cand and cand[0][0] < 1.2 else None
    code_of = {}
    for sid, st in S.items():
        if st.get('isWaypoint') or st.get('name', 'Station Name') == 'Station Name':
            continue
        code_of[sid] = match(st) or 'X' + re.sub(r'[^A-Z]', '', st['name'].upper())[:8]
    # two stops the MetroDreamin map left unnamed: Hind Motor, and the end of the Belur Math branch
    for sid, st in S.items():
        if st.get('name') == 'Station Name' and not st.get('isWaypoint'):
            code_of[sid] = 'BRMH' if st['lat'] < 22.65 else 'HMZ'
            st['name'] = title(stops[code_of[sid]]['stop_name'])
    # stations the MetroDreamin map places too far off to match, by the railway's code
    CODE_FIX = {'Bibhuti Bhushan Halt': 'BNAA', 'Laban Satyagraha Smarak': 'LSGS', 'Dignagar': 'DTG', 'Belur': 'BEQ'}
    for sid, st in S.items():
        if st.get('name') in CODE_FIX and sid in code_of:
            code_of[sid] = CODE_FIX[st['name']]
    fix = lambda n: re.sub(r'\s*\((South|East|Main|North)\)', '', clean_en(n.replace(' Jn.', '')))
    for sid, c in code_of.items():
        names.setdefault(c, {'Howrah Railway': 'Howrah'}.get(fix(S[sid]['name']), fix(S[sid]['name'])))
        if c.startswith('X'):
            extra_pos[c] = (S[sid]['lat'], S[sid]['lng'])
    # halts on the timetable, RailRadar and OpenStreetMap that the MetroDreamin map lacks: (neighbours) → code, name
    INSERT = {('Bahirkhanda', 'Tarakeshwar'): ('LOK', 'Loknath'), ('Madhyampur', 'Taki Road'): ('NMDR', 'Nimdanri'), ('Hooghly Ghat', 'Naihati'): ('GFAE', 'Garifa'),
              ('Beldanga', 'Siraj Nagar'): ('REJ', 'Rejinagar'), ('Barda', 'Satish Samanta'): ('MSDL', 'Mahisadal'), ('Nachinda', 'Henria'): ('GHDA', 'Gholbagda')}
    defs, groups = {}, {}
    covered = collections.defaultdict(set)
    gid_of = {'2': 'sealdah_south', '4': 'howrah', '5': 'south_eastern', '7': 'sealdah_east'}
    order = sorted((k for k, l in L.items() if l['lineGroupId'] != '1'), key=lambda k: (L[k]['lineGroupId'], -len(L[k]['stationIds'])))
    for k in order:
        l = L[k]
        g = gid_of.get(l['lineGroupId']) or ('circular' if 'Circular' in l['name'] else 'chord')
        seq, between, last = [], {}, None
        for sid in l['stationIds']:
            st = S.get(sid)
            if not st:
                continue
            if not st.get('isWaypoint') and sid in code_of:
                c = code_of[sid]
                if seq and seq[-1] == c:
                    continue
                if last is not None:
                    between[(last, c)] = between.pop('cur', [])
                seq.append(c)
                last = c
                between['cur'] = []
            elif last is not None:
                between['cur'].append((st['lat'], st['lng']))
        between.pop('cur', None)
        for (a, b), (c, name) in ((k_, v) for k_, v in ((((x, y)), INSERT.get((names[x], names[y])) or INSERT.get((names[y], names[x]))) for x, y in list(zip(seq, seq[1:]))) if v):
            names[c] = name
            seq.insert(seq.index(b) if seq.index(a) < seq.index(b) else seq.index(a), c)
            pts = between.pop((a, b), [])
            cut = min(range(len(pts) + 1), key=lambda i: hav(gpos[c], pts[i]) if i < len(pts) else 1e9) if pts else 0
            between[(a, c)], between[(c, b)] = pts[:cut], pts[cut:]
        for (a, b), pts in between.items():
            tracks_given.setdefault(frozenset((a, b)), (a, pts))
        # stretches this group has not drawn yet
        run = [seq[0]]
        pieces = []
        for a, b in zip(seq, seq[1:]):
            if frozenset((a, b)) in covered[g]:
                if len(run) > 1:
                    pieces.append(run)
                run = [b]
            else:
                covered[g].add(frozenset((a, b)))
                run.append(b)
        if len(run) > 1:
            pieces.append(run)
        for pc in pieces:
            pid = f"{g}_{slug}" if (slug := re.sub(r'[^a-z0-9]+', '_', f'{names[pc[0]]}_{names[pc[-1]]}'.lower())) else g
            parent = next((p for p, (cs, _) in defs.items() if groups[p] == g and (pc[0] in cs or pc[-1] in cs)), None)
            defs[pid] = (pc, parent)
            groups[pid] = g

line_codes = {k: v[0] for k, v in defs.items()}
on_map = {c for cs in line_codes.values() for c in cs}
geo = {c: gpos.get(c) or extra_pos.get(c) for c in on_map}
missing_geo = [c for c in on_map if not geo[c]]
assert not missing_geo, missing_geo
# the feed's positions can be kilometres out: OpenStreetMap's station of the same code, where it has one
osm_nodes = json.load(open(os.path.join(OSM, f'{CITY}_stations.json')))
moved = []
for e in osm_nodes:
    if e['tags'].get('station') == 'subway' or e['tags'].get('railway') not in ('station', 'halt'):
        continue
    for r_ in re.split(r'[;, ]', e['tags'].get('railway:ref') or e['tags'].get('ref') or ''):
        same_name = r_ in names and names[r_].lower()[:5] == e['tags'].get('name', '').lower()[:5]
        if r_ in geo and (same_name or hav(geo[r_], (e['lat'], e['lon'])) < 8):
            if hav(geo[r_], (e['lat'], e['lon'])) > 1:
                moved.append(r_)
            geo[r_] = (e['lat'], e['lon'])
print('moved to OpenStreetMap position:', moved)
adj = {frozenset((a, b)) for cs in line_codes.values() for a, b in zip(cs, cs[1:])}
slug = lambda s: re.sub(r'[^a-z0-9]+', '_', s.lower().replace("'", '')).strip('_')
ids, used = {}, collections.Counter()
for c in sorted(on_map):
    s_ = slug(names[c])
    used[s_] += 1
    ids[c] = s_ if used[s_] == 1 else f'{s_}_{used[s_]}'
ID = ids.__getitem__

# ── Hindi and Bengali names ──
lang = {}
osm_file = os.path.join(OSM, f'{CITY}_stations.json')
if os.path.exists(osm_file):
    osm = [e for e in json.load(open(osm_file)) if e['tags'].get('railway') in ('station', 'halt') and e['tags'].get('station') != 'subway']
    for c in on_map:
        cand = sorted(((hav(geo[c], (e['lat'], e['lon'])), i) for i, e in enumerate(osm) if abs(e['lat'] - geo[c][0]) < .02 and abs(e['lon'] - geo[c][1]) < .02))
        if cand and cand[0][0] < 1:
            t = osm[cand[0][1]]['tags']
            lang[c] = {k[5:]: re.sub(r'\s*\(.*?\)', '', v) for k, v in t.items() if k in ('name:hi', 'name:bn', 'name:pa', 'name:ur')}

# ── trains ──
best = {}
for t in trips:
    no, n = t['route_id'], routes[t['route_id']]['route_long_name']
    if numbers is not None and no not in numbers and not re.search(wanted_name, n):
        continue
    if numbers is None and not re.search(wanted_name, n):
        continue
    c_ = cal.get(t['service_id'])
    if not c_ or c_['end_date'] < '20260930':
        continue
    mask = sum(1 << i for i, d in enumerate(DAYS) if c_[d] == '1')
    k = (no, mask)
    if k not in best or c_['end_date'] > best[k][0]:
        best[k] = (c_['end_date'], t['trip_id'])
hop = collections.defaultdict(list)
trains = []
for (no, mask), (_, tid) in best.items():
    rs = sorted(times[tid])
    seq = [(c, hm(d or a), hm(a or d)) for _, c, a, d in rs if c in on_map]
    if len(seq) < 2:
        continue
    for (a, da, _), (b, _, ab) in zip(seq, seq[1:]):
        if frozenset((a, b)) in adj and 0 < ab - da < 90:
            hop[frozenset((a, b))].append(ab - da)
    trains.append((no, mask, seq))


def split(seq):
    out, i = [], 0
    while i < len(seq) - 1:
        top = None
        for k, cs in line_codes.items():
            if seq[i][0] not in cs or (CITY == 'delhi' and k in DRAW_ONLY):
                continue
            j, last, d = i, cs.index(seq[i][0]), 0
            while j + 1 < len(seq) and seq[j + 1][0] in cs:
                n = cs.index(seq[j + 1][0])
                if n == last or (d and (n - last) * d < 0):
                    break
                d = d or (1 if n > last else -1)
                j, last = j + 1, n
            if j > i and (not top or j > top[1]):
                top = (k, j)
        if not top:
            i += 1
            continue
        out.append((top[0], seq[i:top[1] + 1]))
        i = top[1]
    return out


pieces = collections.defaultdict(list)
joins = collections.Counter()
placed = 0
for no, mask, seq in trains:
    parts = split(seq)
    if not parts:
        continue
    placed += 1
    last_code = parts[-1][1][-1][0]
    end = ID(last_code)
    for (k1, p1), (k2, _) in zip(parts, parts[1:]):
        joins[(ID(p1[-1][0]), *sorted((k1, k2)))] += 1
    for k, part in parts:
        cs = line_codes[k]
        pieces[k].append((no, mask, [(cs.index(c), d, a) for c, d, a in part], end if part[-1][0] != last_code else None))
trip_tables = {}
for k, ps in pieces.items():
    pats, index, trs = [], {}, []
    for no, mask, st, end in sorted(ps, key=lambda p: p[2][0][1]):
        t0 = st[0][1]
        at = [s[1] - t0 for s in st[:-1]] + [st[-1][2] - t0]
        key = (tuple(s[0] for s in st), tuple(at))
        if key not in index:
            index[key] = len(pats)
            pats.append({'stops': list(key[0]), 'at': list(key[1])})
        trs.append([index[key], t0, mask, no] + ([end] if end else []))
    trip_tables[k] = {'patterns': pats, 'trips': trs}

# ── track ──


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    kx, ky = math.cos(math.radians(a[0])) * 111.32, 110.57
    ax, ay, bx, by = a[1] * kx, a[0] * ky, b[1] * kx, b[0] * ky
    L_ = math.hypot(bx - ax, by - ay) or 1e-9
    dm, im = 0, 0
    for i, p in enumerate(pts[1:-1], 1):
        d = abs((bx - ax) * (ay - p[0] * ky) - (ax - p[1] * kx) * (by - ay)) / L_
        if d > dm:
            dm, im = d, i
    return [a, b] if dm <= eps else rdp(pts[:im + 1], eps)[:-1] + rdp(pts[im:], eps)


tracks, track_km = {}, {}
if tracks_given:
    for e, (a, pts) in tracks_given.items():
        if e in adj:
            b = next(iter(e - {a}))
            path = [geo[a]] + pts + [geo[b]]
            tracks[e] = (a, path)
            track_km[e] = sum(hav(p, q) for p, q in zip(path, path[1:]))
else:
    ways = json.load(gzip.open(os.path.join(OSM, f'{CITY}_rail.json.gz'), 'rt'))
    key = lambda p: (round(p[0], 5), round(p[1], 5))
    graph = collections.defaultdict(list)
    for w in ways:
        g = [key(p) for p in w['g']]
        for a, b in zip(g, g[1:]):
            d = hav(a, b)
            graph[a].append((b, d))
            graph[b].append((a, d))
    cell = collections.defaultdict(list)
    for n in graph:
        cell[(round(n[0], 2), round(n[1], 2))].append(n)
    near = lambda p, r=0.35: [n for dy in (-.01, 0, .01) for dx in (-.01, 0, .01) for n in cell.get((round(p[0] + dy, 2), round(p[1] + dx, 2)), []) if hav(p, n) < r]
    for e in adj:
        a, b = sorted(e)
        src, dst = near(geo[a]), set(near(geo[b]))
        straight = hav(geo[a], geo[b])
        if not src or not dst:
            continue
        dist, prev, pq = {n: hav(geo[a], n) for n in src}, {}, [(hav(geo[a], n), n) for n in src]
        heapq.heapify(pq)
        sb = None
        while pq:
            d, n = heapq.heappop(pq)
            if n in dst:
                sb = n
                break
            if d > dist.get(n, 1e9) or d > 2.2 * straight + 2:
                continue
            for m, w in graph[n]:
                if d + w < dist.get(m, 1e9):
                    dist[m], prev[m] = d + w, n
                    heapq.heappush(pq, (d + w, m))
        if sb is None:
            continue
        p = [sb]
        while p[-1] in prev:
            p.append(prev[p[-1]])
        pts = [geo[a]] + p[::-1] + [geo[b]]
        tracks[e] = (a, rdp(pts, 0.012))
        track_km[e] = sum(hav(x, y) for x, y in zip(pts, pts[1:]))

# ── output ──
lines_out = {k: [ID(c) for c in cs] for k, cs in line_codes.items()}
ALIAS = {'DLI': ['Delhi Junction', 'Chandni Chowk'], 'ANDI': ['Naya Azadpur'], 'BRSQ': ['Barar Square'], 'DLPI': ['Indrapuri'], 'DSJ': ['Delhi Safdarjung'], 'LDCY': ['Lodhi Colony'], 'DAZ': ['Delhi Azadpur']} if CITY == 'delhi' else {}
stations = [{'id': ID(c), 'name': {'en': names[c], **lang.get(c, {})}, 'geo': [round(geo[c][0], 5), round(geo[c][1], 5)], **({'alias': ALIAS[c]} if c in ALIAS else {})} for c in sorted(on_map, key=ID)]
run = {}
for e in adj:
    x, y = tuple(e)
    km = track_km.get(e) or hav(geo[x], geo[y]) * 1.12
    a, b = sorted((ID(x), ID(y)))
    run[f'{a}|{b}'] = {'time': max(1, round(statistics.median(hop[e]))) if hop.get(e) else max(2, round(km * 1.6)), 'distance': round(km, 2)}
trk = {}
for e, (a, pts) in tracks.items():
    x, y = ID(a), ID(next(iter(e - {a})))
    if x > y:
        x, y, pts = y, x, pts[::-1]
    trk[f'{x}|{y}'] = [round(v, 5) for p in pts[1:-1] for v in p]
hhmm = lambda m: f'{m // 60 % 24:02d}:{m % 60:02d}'
service = {k: {'first': hhmm(min(t[1] for t in v['trips'])), 'last': hhmm(max(t[1] + v['patterns'][t[0]]['at'][-2] for t in v['trips']))} for k, v in trip_tables.items()}
for k in line_codes:
    service.setdefault(k, {'first': '05:00', 'last': '22:00'})
    trip_tables.setdefault(k, {'patterns': [], 'trips': []})
meta = {k: {'parent': v[1], **({'group': groups[k]} if groups else {})} for k, v in defs.items()}
ts = [
    f'// Generated by scripts/suburban_national.py ({CITY}) from the national Indian Railways GTFS. Do not edit by hand.',
    "import type { StationDef, TripTable } from '../core/types';",
    '',
    'export const SUBURBAN_LINES: Record<string, string[]> = ' + json.dumps(lines_out) + ';',
    '',
    '/** Which line each line branches from (drawn as it), and its group. */',
    'export const LINE_META: Record<string, { parent: string | null; group?: string }> = ' + json.dumps(meta) + ';',
    '',
    "export const SUBURBAN_STATIONS: Omit<StationDef, 'lines'>[] = " + json.dumps(stations, ensure_ascii=False) + ';',
    '',
    '/** Every train, stop by stop: [pattern, minutes after midnight at the first stop, days (bit 0 = Monday), train number, the station it ends at on another line]. */',
    'export const SUBURBAN_TRIPS: Record<string, TripTable> = ' + json.dumps(trip_tables, separators=(',', ':')) + ';',
    '',
    'export const SUBURBAN_SERVICE: Record<string, { first: string; last: string }> = ' + json.dumps(service) + ';',
    '',
    '/** Where trains run on from one line to another: [station, line, line]. */',
    'export const RAIL_JOINS: [string, string, string][] = ' + json.dumps(sorted(joins), separators=(',', ':')) + ';',
    '',
    '/** Indian Railways station code → station id, for the live train feed. */',
    'export const RAIL_CODES: Record<string, string> = ' + json.dumps({c: ID(c) for c in on_map if not c.startswith('X')}, separators=(',', ':')) + ';',
    '',
    '/** Minutes (median over the timetable, else from distance) and track km between neighbouring stations. */',
    'export const SUBURBAN_RUN: Record<string, { time: number; distance: number }> = ' + json.dumps(run, separators=(',', ':')) + ';',
    '',
    '/** Track between neighbouring stations, lat,lon pairs flattened, ends excluded; key "a|b" with a < b. */',
    'export const RAIL_TRACKS: Record<string, number[]> = ' + json.dumps(trk, separators=(',', ':')) + ';',
    '',
]
open(OUT, 'w').write('\n'.join(ts))
print(CITY, len(line_codes), 'lines;', len(stations), 'stations;', len(trains), 'trains on the map,', placed, 'placed;', sum(len(v['trips']) for v in trip_tables.values()), 'pieces;', len(trk), 'tracks of', len(adj), 'edges; no hop time:', sum(1 for e in adj if not hop.get(e)))
print('no trains:', [k for k, v in trip_tables.items() if not v['trips']])
if CITY == 'kolkata':
    print('not matched to a code:', sorted(names[c] for c in on_map if c.startswith('X')))
    for k, v in defs.items():
        print(' ', groups[k], k, len(v[0]), 'parent', v[1], len(trip_tables[k]['trips']))
else:
    print({k: len(v['trips']) for k, v in trip_tables.items()})
print('names:', [names[c] for c in sorted(on_map)][:400])
print('no local name:', sum(1 for c in on_map if not lang.get(c)))
