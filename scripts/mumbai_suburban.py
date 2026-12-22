"""
Mumbai suburban railway (Western and Central Railway EMUs) → src/suburban/mumbai.data.ts (the suburban map, maps.reclaimchennai.city/suburban): the lines'
station orders, the stations not already on the metro map, every train stop by stop, running times
and distances, and the track between each pair of stations (for the geographic view).

Sources:
- Timetable and station positions: India_GTFS maharashtra/mumbai/suburban-rail.zip, which is TracksideTransport's community
  feed (github.com/TracksideTransport/Mumbai-Suburban-Rail-GTFS, ODbL): the railways' public time tables (Western Sep 2026,
  Harbour May 2026, Central main line Oct 2024, Trans-Harbour Jan 2024, Port line Dec 2025) and OpenStreetMap, with Central
  Railway's Sunday running corrected. Until 22 Dec 2026 this read Rush Hour's timetable.db, which is an export of the
  m-Indicator app: do not go back to it (reclaimchennai/India_GTFS#5).
- Station names (Marathi, Hindi) and the track: © OpenStreetMap contributors (ODbL), cached in
  scripts/data/osm_rail/ (mumbai_stations.json: railway stations; mumbai_rail.json.gz: railway=rail
  ways). The track between two stations is the shortest path over those ways.

Lines (ids in mumbai.ts):
  wr        Churchgate – Dadar – Andheri – Borivali – Virar – Dahanu Road
  cr        CSMT – Dadar – Kurla – Thane – Kalyan – Kasara;  cr_khopoli  Kalyan – Karjat – Khopoli
  hb        CSMT – Wadala Road – Kurla – Vashi – Panvel;      hb_goregaon Wadala Road – Bandra – Andheri – Goregaon
  th        Thane – Turbhe – Nerul – Panvel;                  th_vashi    Turbhe – Sanpada – Vashi
  uran      Nerul – Uran;                                     uran_belapur Belapur CBD – Targhar
The branches are drawn as the line they run on from. A train crossing lines (Goregaon–Panvel) is cut
into a piece on each line; at the junction the change is the same train running on.

usage: python3 scripts/mumbai_suburban.py [suburban-rail.zip]
"""
import collections, csv, gzip, heapq, io, json, math, os, re, statistics, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GTFS = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/Desktop/projects/India_GTFS/maharashtra/mumbai/suburban-rail.zip')
OSM = os.path.join(ROOT, 'scripts', 'data', 'osm_rail')
OUT = os.path.join(ROOT, 'src', 'suburban', 'mumbai.data.ts')

LINES = {
    'wr': 'CCG MEL CYR GTR BCT MX PL PBHD DR MRU MM BA KHAR STC VLP ADH JOS RMMD GMN MDD KILE BVI DIC MIRA BYR NIG BSR NSP VR VTN SAH KLV PLG UOI BOR VGN DRD',
    'cr': 'CSTM MSD SNRD BY CHG CRD PR DR MTN SIN CLA VVH GC VK KJMG BND NHU MLND TNA KLVA MBQ DIVA KOPR DI THK KYN SHAD ABY TLA KDV VSD ASO ATG THST KE UMBL KSRA',
    'cr_khopoli': 'KYN VLDI ULNR ABH BUD VGI SHLU NRL BVS KJT PDI KVL DVL LWJ KHPI',
    'hb': 'CSTM MSD SNRD DKRD RRD CTGN SVE VDLR GTBN CHF CLA TKNG CMBR GV MNKD VSH SNCR JNJ NEU SWDV BEPR KHAG MANR KNDS PNVL',
    'hb_goregaon': 'VDLR KCE MM BA KHAR STC VLP ADH JOS RMMD GMN',
    'th': 'TNA DGHA AIRL RABE GNSL KPHN TUH JNJ NEU SWDV BEPR KHAG MANR KNDS PNVL',
    'th_vashi': 'TUH SNCR VSH',
    'uran': 'NEU SWDV TRGR BMDG KRKP GVHN SMTK NHVS DRNG URAN',
    'uran_belapur': 'BEPR TRGR',
}
# English names where OSM's or the timetable's spelling is not the one on the station boards
EN = {
    'CCG': 'Churchgate', 'MEL': 'Marine Lines', 'CYR': 'Charni Road', 'GTR': 'Grant Road', 'BCT': 'Mumbai Central', 'MX': 'Mahalaxmi',
    'DR': 'Dadar', 'BA': 'Bandra', 'ADH': 'Andheri', 'JOS': 'Jogeshwari', 'NIG': 'Naigaon', 'BSR': 'Vasai Road', 'NSP': 'Nalasopara',
    'VR': 'Virar', 'CSTM': 'CSMT', 'BY': 'Byculla', 'SIN': 'Sion', 'CLA': 'Kurla', 'GC': 'Ghatkopar', 'VK': 'Vikhroli', 'TNA': 'Thane',
    'ULNR': 'Ulhasnagar', 'ABH': 'Ambernath', 'BUD': 'Badlapur', 'SVE': 'Sewri', 'VDLR': 'Wadala Road', 'CHF': 'Chunabhatti',
    'CMBR': 'Chembur', 'MNKD': 'Mankhurd', 'VSH': 'Vashi', 'SNCR': 'Sanpada', 'JNJ': 'Juinagar', 'NEU': 'Nerul', 'SWDV': 'Seawoods–Darave',
    'BEPR': 'CBD Belapur', 'KNDS': 'Khandeshwar', 'GNSL': 'Ghansoli', 'TRGR': 'Targhar',
    'STC': 'Santacruz', 'KJMG': 'Kanjurmarg', 'BND': 'Bhandup', 'PL': 'Lower Parel', 'MRU': 'Matunga Road', 'MM': 'Mahim', 'KHAR': 'Khar Road', 'VLP': 'Vile Parle', 'RMMD': 'Ram Mandir',
    'GMN': 'Goregaon', 'MDD': 'Malad', 'KILE': 'Kandivali', 'BVI': 'Borivali', 'DIC': 'Dahisar', 'MIRA': 'Mira Road',
    'BYR': 'Bhayandar', 'VTN': 'Vaitarna', 'SAH': 'Saphale', 'KLV': 'Kelve Road', 'PLG': 'Palghar', 'UOI': 'Umroli',
    'BOR': 'Boisar', 'VGN': 'Vangaon', 'DRD': 'Dahanu Road', 'PBHD': 'Prabhadevi', 'MSD': 'Masjid', 'SNRD': 'Sandhurst Road',
    'CHG': 'Chinchpokli', 'CRD': 'Currey Road', 'PR': 'Parel', 'MTN': 'Matunga', 'VVH': 'Vidyavihar', 'NHU': 'Nahur',
    'MLND': 'Mulund', 'KLVA': 'Kalwa', 'MBQ': 'Mumbra', 'DIVA': 'Diva', 'KOPR': 'Kopar', 'DI': 'Dombivli',
    'THK': 'Thakurli', 'KYN': 'Kalyan', 'SHAD': 'Shahad', 'ABY': 'Ambivli', 'TLA': 'Titwala', 'KDV': 'Khadavli',
    'VSD': 'Vasind', 'ASO': 'Asangaon', 'ATG': 'Atgaon', 'THST': 'Thansit', 'KE': 'Khardi', 'UMBL': 'Umbermali', 'KSRA': 'Kasara',
    'VLDI': 'Vithalwadi', 'VGI': 'Vangani', 'SHLU': 'Shelu', 'NRL': 'Neral', 'BVS': 'Bhivpuri Road', 'KJT': 'Karjat',
    'PDI': 'Palasdhari', 'KVL': 'Kelavli', 'DVL': 'Dolavli', 'LWJ': 'Lowjee', 'KHPI': 'Khopoli', 'DKRD': 'Dockyard Road',
    'RRD': 'Reay Road', 'CTGN': 'Cotton Green', 'GTBN': 'GTB Nagar', 'KCE': "King's Circle", 'TKNG': 'Tilak Nagar',
    'GV': 'Govandi', 'KHAG': 'Kharghar', 'MANR': 'Mansarovar', 'PNVL': 'Panvel', 'DGHA': 'Digha Gaon', 'AIRL': 'Airoli',
    'RABE': 'Rabale', 'KPHN': 'Kopar Khairane', 'TUH': 'Turbhe', 'BMDG': 'Bamandongri', 'KRKP': 'Kharkopar', 'GVHN': 'Gavhan',
    'SMTK': 'Shemtikhar', 'NHVS': 'Nhava Sheva', 'DRNG': 'Dronagiri', 'URAN': 'Uran',
}
# Marathi where OpenStreetMap has none (Hindi follows the Marathi spelling)
MR = {
    'CMBR': 'चेंबूर', 'GNSL': 'घणसोली', 'JNJ': 'जुईनगर', 'KNDS': 'खांदेश्वर', 'MNKD': 'मानखुर्द', 'NEU': 'नेरूळ', 'SNCR': 'सानपाडा',
    'SVE': 'शिवडी', 'SWDV': 'सीवूड्स–दारावे', 'TRGR': 'तरघर', 'VDLR': 'वडाळा रोड', 'VSH': 'वाशी', 'BEPR': 'सीबीडी बेलापूर',
    'DRD': 'डहाणू रोड', 'KVL': 'केळवली', 'DVL': 'डोलवली', 'LWJ': 'लौजी', 'KHPI': 'खोपोली', 'DKRD': 'डॉकयार्ड रोड', 'RRD': 'रे रोड',
    'CTGN': 'कॉटन ग्रीन', 'GTBN': 'जी.टी.बी. नगर', 'GV': 'गोवंडी', 'KHAG': 'खारघर', 'MANR': 'मानसरोवर', 'DGHA': 'दिघा गाव',
    'AIRL': 'ऐरोली', 'RABE': 'रबाळे', 'KPHN': 'कोपरखैरणे', 'TUH': 'तुर्भे', 'BMDG': 'बामणडोंगरी', 'KRKP': 'खारकोपर', 'GVHN': 'गव्हाण',
    'SMTK': 'शेमटीखार', 'NHVS': 'न्हावा शेवा', 'DRNG': 'द्रोणागिरी', 'URAN': 'उरण', 'NRL': 'नेरळ', 'SHLU': 'शेलू', 'KYN': 'कल्याण',
    'MM': 'माहीम', 'DIVA': 'दिवा',
}
slug = lambda s: re.sub(r'[^a-z0-9]+', '_', s.lower().replace("'", '')).strip('_')
norm = lambda s: re.sub(r'(railway station|station|junction|jn|road|rd|[^a-z])', '', s.lower())


def hav(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (*a, *b))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 6371.0 * 2 * math.asin(math.sqrt(h))


def table(name):
    with zipfile.ZipFile(GTFS) as z, z.open(name) as fh:
        return list(csv.DictReader(io.TextIOWrapper(fh, encoding='utf-8-sig')))


# the feed's station codes where this map's differ
CODE = {'GAVN': 'GVHN', 'MMCT': 'BCT', 'BMDR': 'BMDG', 'CSMT': 'CSTM', 'DDR': 'DR', 'DIGH': 'DGHA', 'DRGI': 'DRNG', 'DLV': 'DVL', 'KJRD': 'KJMG', 'KARP': 'KRKP', 'KLY': 'KVL', 'NESA': 'NHVS', 'RMAR': 'RMMD', 'SION': 'SIN', 'SEMK': 'SMTK', 'THS': 'THST', 'OMB': 'UMBL'}
stn = {x['stop_id']: {'code': CODE.get(x['stop_id'], x['stop_id']), 'name': x['stop_name'], 'geo': (float(x['stop_lat']), float(x['stop_lon']))} for x in table('stops.txt')}
by_code = {s['code']: s for s in stn.values()}
line_codes = {k: v.split() for k, v in LINES.items()}
on_map = {c for cs in line_codes.values() for c in cs}

# ── names from OpenStreetMap: the nearest railway station node of a matching name ──
osm = [e for e in json.load(open(os.path.join(OSM, 'mumbai_stations.json'))) if e['tags'].get('railway') in ('station', 'halt')
       and e['tags'].get('station') not in ('subway', 'monorail', 'light_rail') and 'Metro' not in e['tags'].get('name', '')]
names, missing = {}, []
for c in sorted(on_map):
    s = by_code[c]
    cand = sorted((hav(s['geo'], (e['lat'], e['lon'])), e) for e in osm if hav(s['geo'], (e['lat'], e['lon'])) < 0.8 for _ in [0])
    cand = [x for x in cand if norm(x[1]['tags'].get('name:en', x[1]['tags'].get('name', ''))) in norm(s['name']) or norm(s['name']) in norm(x[1]['tags'].get('name:en', x[1]['tags'].get('name', '')))] or cand[:1]
    t = cand[0][1]['tags'] if cand else {}
    en = EN.get(c) or re.sub(r'\s*(Railway Station|Station)$', '', t.get('name:en') or t.get('name') or s['name'].title())
    mr = MR.get(c) or t.get('name:mr')
    hi = (mr if c in MR else re.sub(r'\s*\(.*?\)', '', t.get('name:hi') or '')) or mr
    if not mr:
        missing.append(c)
    names[c] = {'en': en, **({'mr': mr} if mr else {}), **({'hi': hi} if hi else {})}

ID = lambda c: slug(names[c]['en'] if c in names else by_code[c]['name'])

# ── trains ──
code_of = {i: s['code'] for i, s in stn.items()}
DAYS = 'monday tuesday wednesday thursday friday saturday sunday'.split()
mask_of = {c['service_id']: sum(1 << i for i, d in enumerate(DAYS) if c[d] == '1') for c in table('calendar.txt')}
stops_of = collections.defaultdict(list)
for x in table('stop_times.txt'):
    h, m, _ = x['departure_time'].split(':')
    stops_of[x['trip_id']].append((int(x['stop_sequence']), x['stop_id'], int(h) * 60 + int(m)))
hop = collections.defaultdict(list)
adj = {frozenset((a, b)) for cs in line_codes.values() for a, b in zip(cs, cs[1:])}
trains = []
for t in table('trips.txt'):
    no, ac = t['trip_short_name'], t['route_id'].endswith('_AC')
    seq = [(code_of[x], d) for _, x, d in sorted(stops_of[t['trip_id']])]
    seq = [(c, d) for c, d in seq if c in on_map]
    # times run on past midnight within a train
    for k in range(1, len(seq)):
        while seq[k][1] < seq[k - 1][1]:
            seq[k] = (seq[k][0], seq[k][1] + 1440)
    if len(seq) < 2:
        continue
    for (a, da), (b, db_) in zip(seq, seq[1:]):
        if frozenset((a, b)) in adj:
            hop[frozenset((a, b))].append(db_ - da)
    trains.append((no + (' AC' if ac else ''), mask_of[t['service_id']], seq))


def split(seq):
    out, i = [], 0
    while i < len(seq) - 1:
        best = None
        for k, cs in line_codes.items():
            if seq[i][0] not in cs:
                continue
            j, last, d = i, cs.index(seq[i][0]), 0
            while j + 1 < len(seq) and seq[j + 1][0] in cs:
                n = cs.index(seq[j + 1][0])
                if n == last or (d and (n - last) * d < 0):
                    break
                d = d or (1 if n > last else -1)
                j, last = j + 1, n
            if j > i and (not best or j > best[1]):
                best = (k, j)
        if not best:
            i += 1
            continue
        out.append((best[0], seq[i:best[1] + 1]))
        i = best[1]
    return out


pieces = collections.defaultdict(list)
unplaced = 0
for no, mask, seq in trains:
    parts = split(seq)
    if not parts:
        unplaced += 1
        continue
    end = ID(parts[-1][1][-1][0])
    for k, part in parts:
        cs = line_codes[k]
        pieces[k].append((no, mask, [(cs.index(c), d) for c, d in part], end if part[-1][0] != parts[-1][1][-1][0] else None))
trip_tables = {}
for k, ps in pieces.items():
    pats, index, trs = [], {}, []
    for no, mask, stops, end in sorted(ps, key=lambda p: p[2][0][1]):
        t0 = stops[0][1]
        key = (tuple(s[0] for s in stops), tuple(s[1] - t0 for s in stops))
        if key not in index:
            index[key] = len(pats)
            pats.append({'stops': list(key[0]), 'at': list(key[1])})
        trs.append([index[key], t0, mask, no] + ([end] if end else []))
    trip_tables[k] = {'patterns': pats, 'trips': trs}

# ── track: shortest paths over the OSM rail ways ──
ways = json.load(gzip.open(os.path.join(OSM, 'mumbai_rail.json.gz'), 'rt'))
key = lambda p: (round(p[0], 5), round(p[1], 5))
graph = collections.defaultdict(list)
for w in ways:
    g = [key(p) for p in w['g']]
    for a, b in zip(g, g[1:]):
        d = hav(a, b)
        graph[a].append((b, d))
        graph[b].append((a, d))
nodes = list(graph)
cell = collections.defaultdict(list)
for n in nodes:
    cell[(round(n[0], 2), round(n[1], 2))].append(n)


def near_all(p, r=0.3):
    return [n for dy in (-0.01, 0, 0.01) for dx in (-0.01, 0, 0.01)
            for n in cell.get((round(p[0] + dy, 2), round(p[1] + dx, 2)), []) if hav(p, n) < r]


def path(a, b, limit):
    # from every track node near a to the first one near b (stations sit beside several tracks and sidings)
    src, dst = near_all(a), set(near_all(b))
    if not src or not dst:
        return None
    dist, prev, pq = {n: hav(a, n) for n in src}, {}, [(hav(a, n), n) for n in src]
    heapq.heapify(pq)
    sb = None
    while pq:
        d, n = heapq.heappop(pq)
        if n in dst:
            sb = n
            break
        if d > dist.get(n, 1e9) or d > limit:
            continue
        for m, w in graph[n]:
            nd = d + w
            if nd < dist.get(m, 1e9):
                dist[m], prev[m] = nd, n
                heapq.heappush(pq, (nd, m))
    if sb is None:
        return None
    out = [sb]
    while out[-1] in prev:
        out.append(prev[out[-1]])
    return out[::-1], dist[sb] + hav(sb, b)


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    kx, ky = math.cos(math.radians(a[0])) * 111.32, 110.57
    ax, ay, bx, by = a[1] * kx, a[0] * ky, b[1] * kx, b[0] * ky
    L = math.hypot(bx - ax, by - ay) or 1e-9
    dm, im = 0, 0
    for i, p in enumerate(pts[1:-1], 1):
        d = abs((bx - ax) * (ay - p[0] * ky) - (ax - p[1] * kx) * (by - ay)) / L
        if d > dm:
            dm, im = d, i
    return [a, b] if dm <= eps else rdp(pts[:im + 1], eps)[:-1] + rdp(pts[im:], eps)


geo = {c: by_code[c]['geo'] for c in on_map}
tracks, track_km = {}, {}
for e in adj:
    a, b = sorted(e)
    straight = hav(geo[a], geo[b])
    r = path(geo[a], geo[b], 2.2 * straight + 2)
    if not r or r[1] > 2.2 * straight + 1.5:
        continue
    pts = [geo[a]] + r[0] + [geo[b]]
    track_km[e] = sum(hav(p, q) for p, q in zip(pts, pts[1:]))
    tracks[e] = (a, rdp(pts, 0.012))

# ── output ──
lines_out = {k: [ID(c) for c in cs] for k, cs in line_codes.items()}
new_stations = []
seen = set()
for c in sorted(on_map, key=lambda c: (min(i for i, cs in enumerate(line_codes.values()) if c in cs), next(cs.index(c) for cs in line_codes.values() if c in cs))):
    if ID(c) in seen:
        continue
    seen.add(ID(c))
    new_stations.append({'id': ID(c), 'name': names[c], 'geo': [round(geo[c][0], 5), round(geo[c][1], 5)]})
run = {}
for e, m in hop.items():
    a, b = sorted(ID(c) for c in e)
    x, y = tuple(e)
    run[f'{a}|{b}'] = {'time': max(1, round(statistics.median(m))), 'distance': round(track_km.get(e) or hav(geo[x], geo[y]) * 1.12, 2)}
trk = {}
for e, (a, pts) in tracks.items():
    x, y = ID(a), ID(next(iter(e - {a})))
    if x > y:
        x, y, pts = y, x, pts[::-1]
    trk[f'{x}|{y}'] = [round(v, 5) for p in pts[1:-1] for v in p]
hhmm = lambda m: f'{m // 60 % 24:02d}:{m % 60:02d}'
service = {k: {'first': hhmm(min(t[1] for t in v['trips'])), 'last': hhmm(max(t[1] + v['patterns'][t[0]]['at'][-2] for t in v['trips']))} for k, v in trip_tables.items()}
# Indian Railways codes the live feed uses where the timetable spells the station otherwise
LIVE_CODES = {'CSMT': 'CSTM', 'DDR': 'DR', 'DDCL': 'DR', 'MMCT': 'BCT', 'RMAR': 'RMMD', 'KJRD': 'KJMG', 'DIGH': 'DGHA',
              'THS': 'THST', 'SEMK': 'SMTK', 'GAVN': 'GVHN', 'KARD': 'KRKP', 'RVJ': 'VDLR',
              'BMDR': 'BMDG', 'KARP': 'KRKP', 'DRGI': 'DRNG', 'NESA': 'NHVS', 'DLV': 'DVL', 'KLY': 'KVL', 'BCL': 'BCT'}
codes = {**{c: ID(c) for c in on_map}, **{k: ID(v) for k, v in LIVE_CODES.items()}}

ts = [
    '// Generated by scripts/mumbai_suburban.py from the Mumbai suburban GTFS (the railways\' public time tables, via TracksideTransport) and OpenStreetMap. Do not edit by hand.',
    "import type { StationDef, TripTable } from '../core/types';",
    '',
    '/** Station order of each suburban line. */',
    'export const SUBURBAN_LINES: Record<string, string[]> = ' + json.dumps(lines_out) + ';',
    '',
    '/** Every station of the suburban map (lines are filled in by mumbai.ts). Names: OpenStreetMap, the stations\' boards. */',
    "export const SUBURBAN_STATIONS: Omit<StationDef, 'lines'>[] = " + json.dumps(new_stations, ensure_ascii=False) + ';',
    '',
    '/** Every train, stop by stop: [pattern, minutes after midnight at the first stop, days (bit 0 = Monday), train number, the station it ends at on another line]. */',
    'export const SUBURBAN_TRIPS: Record<string, TripTable> = ' + json.dumps(trip_tables, separators=(',', ':')) + ';',
    '',
    '/** First and last departure of each line (any station). */',
    'export const SUBURBAN_SERVICE: Record<string, { first: string; last: string }> = ' + json.dumps(service) + ';',
    '',
    '/** Indian Railways station code → station id, for the live train feed. */',
    'export const RAIL_CODES: Record<string, string> = ' + json.dumps(codes, separators=(',', ':')) + ';',
    '',
    '/** Minutes (median over the timetable) and track km between neighbouring stations. */',
    'export const SUBURBAN_RUN: Record<string, { time: number; distance: number }> = ' + json.dumps(run, separators=(',', ':')) + ';',
    '',
    '/** Track between neighbouring stations, lat,lon pairs flattened, ends excluded; key "a|b" with a < b. */',
    'export const RAIL_TRACKS: Record<string, number[]> = ' + json.dumps(trk, separators=(',', ':')) + ';',
    '',
]
open(OUT, 'w').write('\n'.join(ts))
print({k: (len(v['trips']), len(v['patterns'])) for k, v in trip_tables.items()}, 'pieces/patterns;', len(new_stations), 'new stations;',
      len(run), 'hops;', len(trk), 'tracks of', len(adj), 'edges;', unplaced, 'trains unplaced')
print('no Marathi name:', missing)
print('no track:', sorted('-'.join(sorted(e)) for e in adj - set(tracks)))
