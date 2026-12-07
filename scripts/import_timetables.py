"""
Timetables from the fares-and-timetables audit (scripts/data/fares/audit_g3.json:
Bengaluru, Hyderabad, Kochi, Ahmedabad, Kolkata) into the city files.
Needs scripts/data/fares/lines.json (npx tsx scripts/line_orders.ts).
"""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from set_timetable import set_tt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = json.load(open(os.path.join(ROOT, 'scripts/data/fares/audit_g3.json')))
L = json.load(open(os.path.join(ROOT, 'scripts/data/fares/lines.json')))
DAYS = ('weekday', 'saturday', 'sunday')


def convert(city, lid, l):
    order = L[city][lid]
    terms = list((l.get('first') or {}).keys())
    if not terms:
        return None
    side = {t: ('up' if order.index(t) < len(order) / 2 else 'down') for t in terms if t in order}
    out = {}
    deps = l.get('departures') or {}
    if deps and not any(k in deps for k in DAYS):
        deps = {d: deps for d in DAYS}  # one list for every day
    for d in DAYS:
        sch = {}
        first = {side[t]: v.get(d) for t, v in (l.get('first') or {}).items() if t in side and v and v.get(d)}
        last = {side[t]: v.get(d) for t, v in (l.get('last') or {}).items() if t in side and v and v.get(d)}
        if d != 'weekday' and not first and not deps.get(d):
            if any((v or {}).get(d, 'x') is None for v in (l.get('first') or {}).values()):
                out[d] = {'closed': True}
            continue
        if first: sch['first'] = first
        if last: sch['last'] = last
        b = (l.get('bands') or {}).get(d)
        if isinstance(b, dict):  # per direction: take the up direction's
            up = next((t for t, s_ in side.items() if s_ == 'up'), None)
            b = next((v for k, v in b.items() if k.upper() == 'UP' or (up and k.endswith(up))), next(iter(b.values()), None))
        if isinstance(b, list) and b and all(isinstance(x, dict) for x in b):
            sch['bands'] = [{'from': x['from'], 'to': x['to'], 'every': x['every']} for x in b if x.get('from') and x.get('to') and x.get('every')]
        dd = deps.get(d) or {}
        for origin, times in dd.items():
            if not times or origin not in order:
                continue
            if origin in side:
                sch.setdefault('departures', {})[side[origin]] = times
            else:
                dirn = 'up' if order.index(origin) < len(order) / 2 else 'down'
                sch.setdefault('startsAt', {}).setdefault(origin, {})[dirn] = times
        if 'bands' not in sch and 'departures' not in sch and out.get('weekday', {}).get('bands'):
            sch['bands'] = out['weekday']['bands']  # same intervals as weekdays unless published
        if sch:
            out[d] = sch
    if 'weekday' not in out:
        return None
    srcs = l.get('sources') or []
    out['source'] = (srcs[0] if srcs else 'operator timetable')[:160]
    out['asOf'] = str(l.get('effective') or '2026')[:10]
    if l.get('estimated') or not (l.get('departures') or l.get('bands')):
        out['estimated'] = True
    return out


for city in ('bengaluru', 'hyderabad', 'kochi', 'ahmedabad', 'kolkata'):
    for lid, l in A[city]['lines'].items():
        if lid not in L[city]:
            continue
        tt = convert(city, lid, l)
        if not tt:
            print('skip', city, lid); continue
        firsts = [v for d in DAYS for v in (tt.get(d, {}).get('first') or {}).values()]
        lasts = [v for d in DAYS for v in (tt.get(d, {}).get('last') or {}).values()]
        set_tt(city, lid, tt, (min(firsts), max(lasts)) if firsts and lasts else None)
        print('ok', city, lid, {d: sorted(tt[d].keys()) for d in DAYS if d in tt})
