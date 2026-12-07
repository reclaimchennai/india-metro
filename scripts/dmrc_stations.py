"""
Delhi Metro station details from DMRC's own open data (Delhi Transport Stack,
delhi.transportstack.in): every gate with its number, the place it opens onto and its position;
toilets and parking per station; and the lifts that join each gate to each platform (GTFS Pathways).
Merged into public/stations/delhi.json as the station's operator block (the same fields CMRL's
pages fill for Chennai), which the station sheet shows.

usage: python3 scripts/dmrc_stations.py <dir with dmrc_station_and_gate_locations.xlsx,
       dmrc_station_details_with_parking.xlsx and pathways/>
"""
import json, math, os, re, sys
from collections import defaultdict
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
OUT = os.path.join(ROOT, 'public', 'stations', 'delhi.json')
APP = json.load(open(os.path.join(ROOT, 'scripts', 'data', 'fares', 'stations.json')))['delhi']
DATASET = 'https://delhi.transportstack.in/data-services/datadetails/3'


def coord(v):
    if v is None:
        return None
    if isinstance(v, (int, float)):
        return float(v)
    m = re.match(r'\s*(\d+\.\d+)', str(v))
    try:
        x = float(m.group(1)) if m else None
    except ValueError:
        return None
    # the sheet has a few typos (77.9.657): only Delhi NCR positions are kept
    return x if x and (27.5 < x < 29.5 or 76.5 < x < 78.0) else None


def km(a, b):
    return math.hypot((a[0] - b[0]) * 110.6, (a[1] - b[1]) * 111.3 * math.cos(math.radians(a[0])))


# DMRC names that differ from the app's
ALIAS = {'Phase 1': 'DLF Phase 1', 'Phase 2': 'DLF Phase 2', 'Phase 3': 'Phase 3', 'Sector 55-56': 'Sector 55–56', 'Sector 53-54': 'Sector 53–54',
         'Sector 42-43': 'Sector 42–43', 'East Vinod Nagar-Mayur Vihar -II': 'East Vinod Nagar', 'Supreme Court': 'Supreme Court', 'Rohini West': 'Dr. Baba Saheb Ambedkar Hospital'}
norm = lambda s: re.sub(r'[^a-z0-9]', '', re.sub(r'\b(metro|station|sector|sec|noida|the)\b', '', (s or '').lower().replace('–', '-')))


KEEP_UPPER = {'Iit', 'Dda', 'Mcd', 'Ndmc', 'Dlf', 'Pvr', 'Ito', 'Aiims', 'Ina', 'Isbt', 'Gtb', 'Fob', 'Nh', 'Ip', 'Jnu', 'Bsnl', 'Dps', 'Sbi', 'Pnb', 'Gt', 'Bse', 'Ncr', 'Nsic', 'Lic', 'Cgo', 'Esi', 'Csir'}


def tidy(s):
    s = re.sub(r'\s+', ' ', str(s or '')).strip(' .,-')
    if s.isupper() or s.islower():
        s = s.title()
        s = ' '.join(w.upper() if w.strip('()') in KEEP_UPPER else w for w in s.split(' '))
        s = re.sub(r"'S\b", "'s", s)
    return s


# ── stations: DMRC code → app id, by name first, then by position ──
wb = openpyxl.load_workbook(os.path.join(SRC, 'dmrc_station_and_gate_locations.xlsx'), read_only=True)
rows = list(wb['stations'].iter_rows(values_only=True))[1:]
dm = {}
for line, code, name, kind, ich, lat, lon, comm in rows:
    if not code:
        continue
    g = (coord(lat), coord(lon))
    dm.setdefault(code, {'name': name, 'kind': kind, 'geo': g, 'lines': set(), 'commercial': comm})['lines'].add(line)
by_norm = defaultdict(list)
for aid, a in APP.items():
    for n in [a['en'], *(a.get('alias') or [])]:
        by_norm[norm(n)].append(aid)
code_to_app = {}
for code, d in dm.items():
    named = by_norm.get(norm(ALIAS.get(d['name'], d['name'])), [])
    ok = lambda x: not (d['geo'][0] and d['geo'][1]) or km(APP[x]['geo'], d['geo']) < 2
    # a unique name is trusted even where DMRC's sheet has the position wrong
    cand = [x for x in named if ok(x)] or (named if len(named) == 1 else [])
    if not cand and d['geo'][0] and d['geo'][1]:
        near = min(APP, key=lambda x: km(APP[x]['geo'], d['geo']))
        if km(APP[near]['geo'], d['geo']) < 0.45:
            cand = [near]
    if cand:
        code_to_app[code] = cand[0]
print(f'stations: {len(code_to_app)} of {len(dm)} DMRC codes matched')
unmatched = sorted(f"{c} {d['name']}" for c, d in dm.items() if c not in code_to_app)

# ── gates ──
gates = defaultdict(list)
for code, gname, loc, lat, lon in list(wb['gates'].iter_rows(values_only=True))[1:]:
    if code not in code_to_app or not gname:
        continue
    no = re.sub(r'(?i)gate\s*(no\.?)?\s*', '', str(gname)).strip() or str(gname)
    g = (coord(lat), coord(lon))
    gates[code_to_app[code]].append({'id': no, 'to': [tidy(x) for x in re.split(r'\s*[,/]\s*|\s+&\s+', str(loc or '')) if x.strip()][:4],
                                     'geo': [round(g[0], 6), round(g[1], 6)] if g[0] and g[1] else None})

# ── facilities and parking ──
wb2 = openpyxl.load_workbook(os.path.join(SRC, 'dmrc_station_details_with_parking.xlsx'), read_only=True)
fac = {}
for r in list(wb2.active.iter_rows(values_only=True))[1:]:
    name, code, elevated, toilet, park, cyc, moto, car = r[:8]
    if code not in code_to_app:
        continue
    kinds = [k for k, v in (('cars', car), ('two-wheelers', moto), ('cycles', cyc)) if v]
    fac[code_to_app[code]] = {
        'toilet': bool(toilet),
        'parking': ('Parking: ' + ', '.join(kinds)) if kinds else ('Parking available' if park else None),
        'elevated': elevated,
    }

# ── lifts (GTFS Pathways): gate → lift → platform ──
P = os.path.join(SRC, 'pathways')
pstops = {}
import csv
for r in csv.DictReader(open(os.path.join(P, 'stops.txt'))):
    pstops[r['stop_id']] = r
lifts = defaultdict(list)
parent_app = {}
for sid, r in pstops.items():
    if r['location_type'] == '1':
        g = (coord(r['stop_lat']) or 0, coord(r['stop_lon']) or 0)
        cand = by_norm.get(norm(r['stop_name']), [])
        if not cand and g[0]:
            near = min(APP, key=lambda x: km(APP[x]['geo'], g))
            cand = [near] if km(APP[near]['geo'], g) < 0.45 else []
        if cand:
            parent_app[sid] = cand[0]
adj = defaultdict(set)
for r in csv.DictReader(open(os.path.join(P, 'pathways.txt'))):
    if r['pathway_mode'] == '5':
        adj[r['from_stop_id']].add(r['to_stop_id'])
        adj[r['to_stop_id']].add(r['from_stop_id'])
label = lambda s: re.sub(r'(?i)^(gate|lift|platform)\s*(no\.?)?\s*', '', pstops[s]['stop_name']).strip()
for sid, r in pstops.items():
    if 'lift' not in r['stop_name'].lower() or r['parent_station'] not in parent_app:
        continue
    ends = adj.get(sid, set())
    g = sorted(label(x) for x in ends if 'gate' in pstops[x]['stop_name'].lower())
    p = sorted(label(x) for x in ends if 'platform' in pstops[x]['stop_name'].lower())
    # a lift either rises from a gate to the concourse, or from the concourse to platforms
    floors = (f"Street to concourse (gate {', '.join(g)})" if g and not p else f"Concourse to platform {', '.join(p)}" if p and not g
              else f"Gate {', '.join(g)} to platform {', '.join(p)}" if g and p else 'Concourse')
    lifts[parent_app[r['parent_station']]].append({'kind': 'lift', 'no': label(sid), 'floors': floors, 'at': ''})

# ── merge ──
out = json.load(open(OUT)) if os.path.exists(OUT) else {}
n = 0
for aid in set(gates) | set(fac) | set(lifts):
    d = out.setdefault(aid, {})
    f = fac.get(aid, {})
    lift_gates = {x for l in lifts.get(aid, []) for x in re.findall(r'gate ([\w, ]+?)\)|Gate ([\w, ]+?) to', l['floors']) for x in ''.join(x).split(', ')}
    # the same gate number in two halls of one station (lines numbered apart): one entry, both destinations
    merged = {}
    for gt in gates.get(aid, []):
        e = merged.setdefault(gt['id'], {'id': gt['id'], 'to': [], 'access': ['lift'] if gt['id'] in lift_gates else []})
        e['to'] += [x for x in gt['to'] if x not in e['to']]
    ents = list(merged.values())
    block = {'url': DATASET, 'source': 'DMRC open data (Delhi Transport Stack)'}
    if ents:
        block['entrances'] = sorted(ents, key=lambda e: (len(e['id']), e['id']))
    if lifts.get(aid):
        block['lifts'] = lifts[aid]
    if f:
        block['facilities'] = [{'name': 'Toilet', 'available': f['toilet']}]
        if f.get('parking'):
            block['parking'] = f['parking']
    d['cmrl'] = block
    # gate positions for the little station map
    pts = [{'geo': gt['geo'], 'ref': gt['id'], 'name': ', '.join(gt['to'])} for gt in gates.get(aid, []) if gt['geo']]
    if pts:
        d.setdefault('osm', {})['entrances'] = pts
    n += 1
json.dump(out, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print(f'{n} stations given DMRC details; gates at {len(gates)}, parking/toilets at {len(fac)}, lifts at {len(lifts)}')
print('unmatched DMRC codes:', len(unmatched), unmatched[:40])
