"""
Chennai Metro ridership, day by day, from the CMRL Commuter Archive (cmrl.reclaimchennai.city, which
samples CMRL's public passenger feeds): each day's total tickets and the same split by line, so
Phase 2 (Line 04, the Yellow Line) can be counted apart from Phase 1 (Lines 01 Blue and 02 Green).
Days already counted are kept; the last two (still changing) are read again each round.

usage: python3 -u scripts/cmrl_ridership.py <out.json> [--loop SECONDS]
"""
import json, os, sys, time, urllib.request
from datetime import datetime, timezone, timedelta

API = 'https://cmrl.reclaimchennai.city/api'
IST = timezone(timedelta(hours=5, minutes=30))
PHASE2_LINES = {'04'}  # Line 4: Lighthouse–Poonamallee (Phase 2 Corridor 4)


def get(path):
    req = urllib.request.Request(API + path, headers={'Accept': 'application/json', 'User-Agent': 'india-metro (metro.reclaimchennai.city)'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def round_once(out):
    old = {}
    if os.path.exists(out):
        try:
            old = {d['date']: d for d in json.load(open(out)).get('days', [])}
        except Exception:
            old = {}
    totals = {}
    for r in get('/ridership/daily?days=400'):
        if r['metric'] == 'totalTickets':
            totals[r['service_date']] = r['value']
    today = datetime.now(IST).date().isoformat()
    dates = sorted(totals)
    days = []
    for i, d in enumerate(dates):
        fresh = i >= len(dates) - 2
        if d in old and not fresh and old[d].get('byLine'):
            days.append(old[d])
            continue
        by = {}
        try:
            for s in get(f'/ridership/stations?date={d}'):
                by[s['line']] = by.get(s['line'], 0) + int(s['value'] or 0)
        except Exception as e:
            print(d, 'stations failed:', e, flush=True)
            if d in old:
                days.append(old[d])
                continue
        p2 = sum(v for k, v in by.items() if k in PHASE2_LINES)
        days.append({'date': d, 'total': totals[d], 'byLine': by, 'phase2': p2, 'phase1': max(0, totals[d] - p2),
                     **({'partial': True} if d == today else {})})
        time.sleep(0.3)
    doc = {
        'fetchedAt': datetime.now(IST).isoformat(timespec='seconds'),
        'source': 'CMRL Commuter Archive (cmrl.reclaimchennai.city), sampling CMRL passenger feeds',
        'url': 'https://cmrl.reclaimchennai.city/',
        'note': 'Daily total tickets (all media). Phase 2 = entries at Line 04 (Yellow Line) stations. '
                'CMRL\'s monthly release can differ by a few thousand; monthly figures are replaced by the official ones when published.',
        'days': days,
    }
    tmp = out + '.tmp'
    json.dump(doc, open(tmp, 'w'), separators=(',', ':'))
    os.replace(tmp, out)
    print(doc['fetchedAt'], len(days), 'days; latest', days[-1]['date'], days[-1]['total'], 'phase 2', days[-1]['phase2'], flush=True)


if __name__ == '__main__':
    out = sys.argv[1]
    loop = int(sys.argv[sys.argv.index('--loop') + 1]) if '--loop' in sys.argv else 0
    while True:
        try:
            round_once(out)
        except Exception as e:
            print('round failed:', e, flush=True)
        if not loop:
            break
        time.sleep(loop)
