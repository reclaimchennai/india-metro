"""
Planned / proposed / sanctioned lines from the planned-lines audit (scratch JSON written by the
research pass, copied to scripts/data/planned/*.json) → src/cities/planned.ts, merged into each
city at load (src/cities/withPlanned.ts).

Each audit line: {name, short, status, approval, opens, km, extends, stations: [{en, local, lat, lon,
approx, app_id}], sources}. A station with an app_id that exists in the city is shared (an
interchange); others become new stations. Lines already in a city file are skipped (SKIP).
usage: python3 scripts/import_planned.py
"""
import glob, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D = os.path.join(ROOT, 'scripts', 'data', 'planned')
ours = json.load(open(os.path.join(ROOT, 'scripts', 'data', 'fares', 'stations.json')))
# the dump includes the planned stations merged in at load: only the city's own stations count here
ours = {c: {k: v for k, v in st.items() if any(not l.startswith('p_') for l in v.get('lines', []))} for c, st in ours.items()}
existing_lines = json.load(open(os.path.join(ROOT, 'scripts', 'data', 'fares', 'lines.json')))
existing_lines = {c: {k: v for k, v in ls.items() if not k.startswith('p_')} for c, ls in existing_lines.items()}
LANG = {'chennai': 'ta', 'bengaluru': 'kn', 'hyderabad': 'te', 'kochi': 'ml', 'kolkata': 'bn', 'ahmedabad': 'gu', 'surat': 'gu',
        'mumbai': 'mr', 'pune': 'mr', 'nagpur': 'mr'}
PALETTE = ['#0f8b8d', '#b5446e', '#6a4c93', '#d17a22', '#3d7f3a', '#2b6cb0', '#a0522d', '#8e44ad', '#c0392b', '#16a085', '#7f8c3a', '#5d6d7e']
SKIP = json.load(open(os.path.join(D, 'skip.json'))) if os.path.exists(os.path.join(D, 'skip.json')) else {}

slug = lambda s: re.sub(r'[^a-z0-9]+', '_', s.lower()).strip('_')
out = {}
for f in sorted(glob.glob(os.path.join(D, 'planned_*.json'))):
    for city, lines in json.load(open(f)).items():
        if city not in ours or not isinstance(lines, list):
            continue
        sts, lns = {}, []
        used_ids = set(existing_lines.get(city, {}))
        for k, l in enumerate(lines):
            if l.get('name') in SKIP.get(city, []) or len(l.get('stations') or []) < 2:
                continue
            # id from the corridor's ends, e.g. p_airport_kilambakkam
            ends = [slug(l['stations'][0]['en']).split('_')[0], slug(l['stations'][-1]['en']).split('_')[0]]
            lid = 'p_' + '_'.join(ends)
            while lid in used_ids:
                lid += '_'
            used_ids.add(lid)
            ids = []
            for s in l['stations']:
                aid = s.get('app_id')
                near_same = slug(s['en']) in ours[city] and ours[city][slug(s['en'])].get('geo') and \
                    abs(ours[city][slug(s['en'])]['geo'][0] - s['lat']) < 0.006 and abs(ours[city][slug(s['en'])]['geo'][1] - s['lon']) < 0.006
                if aid and aid in ours[city]:
                    sid = aid
                elif near_same:
                    # the same station under the same name, a few hundred metres off: it is that station
                    sid = slug(s['en'])
                else:
                    sid = slug(s['en'])
                    if sid in ours[city] or (sid in sts and (abs(sts[sid]['geo'][0] - s['lat']) > 0.004 or abs(sts[sid]['geo'][1] - s['lon']) > 0.004)):
                        sid = f"{sid}_{lid[2:]}"
                    if sid not in sts:
                        name = {'en': s['en']}
                        if s.get('local'):
                            name[LANG.get(city, 'hi')] = s['local']
                        sts[sid] = {'id': sid, 'name': name, 'geo': [round(s['lat'], 5), round(s['lon'], 5)], 'lines': [],
                                    **({'geoApprox': True} if s.get('approx') else {})}
                    sts[sid]['lines'].append(lid) if lid not in sts[sid]['lines'] else None
                if not ids or ids[-1] != sid:
                    ids.append(sid)
            # a ring ends where it began
            if l.get('loop') and ids[-1] != ids[0]:
                ids.append(ids[0])
            parent = l.get('extends')
            color = l.get('color') or PALETTE[k % len(PALETTE)]
            # a corridor whose works have begun is drawn as under construction (the line stays 'planned' so it may go unpinned)
            sec_status = 'construction' if l.get('construction') else 'planned'
            approval = (l.get('approval') or l.get('status') or '').strip()
            line = {
                # a line number or letter for the roundels at its ends; a description ('Phase 3 loop') is none
                'id': lid, 'short': short if re.fullmatch(r'[0-9A-Za-z]{1,3}', short := (l.get('short') or '').strip()) else '', 'color': color,
                'name': {'en': l['name']}, 'stations': ids, 'status': 'planned',
                **({'opens': str(l['opens'])} if l.get('opens') else {}),
                'sections': [{'from': ids[0], 'to': ids[-1], 'status': sec_status, **({'opens': str(l['opens'])} if l.get('opens') else {}),
                              'note': {'en': f"{l.get('status', 'planned').capitalize()}: {approval}"[:160]}}],
                **({'km': l['km']} if isinstance(l.get('km'), (int, float)) else {}),
                **({'extends': parent} if parent else {}),
                **({'loop': True} if l.get('loop') else {}),
                # a regional railway (the Namo Bharat's planned corridors): drawn hollow, as two rails
                **({'style': 'rail'} if l.get('style') == 'rail' else {}),
            }
            lns.append(line)
        if lns:
            out[city] = {'stations': list(sts.values()), 'lines': lns}

ts = ["// Generated by scripts/import_planned.py from the planned-lines audit. Do not edit by hand.",
      "import type { Planned } from './withPlanned';", "",
      "export const PLANNED: Record<string, Planned> = " + json.dumps(out, ensure_ascii=False, indent=1) + ";", ""]
open(os.path.join(ROOT, 'src', 'cities', 'planned.ts'), 'w').write('\n'.join(ts))
for c, v in out.items():
    print(f"{c:10s} {len(v['lines'])} lines, {len(v['stations'])} new stations: " + '; '.join(f"{l['name']['en']} ({len(l['stations'])})" for l in v['lines']))
