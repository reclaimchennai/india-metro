"""
Chennai Metro departures from CMRL's own travel planner (the API the CMRL app
uses), for a weekday, a Saturday and a Sunday. Raw answers are saved to
scripts/data/cmrl_raw/, one JSON per query, so they can be parsed into
timetables later (scripts/cmrl_timetable_ts.py).

Run:  python3 scripts/cmrl_timetable.py        (resumes; ~900 requests, ~10 min)
The key is read from ../metro_app/project.md (the CMRL API reference there).
"""
import json, os, re, sys, time, urllib.request
from datetime import date, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'scripts', 'data', 'cmrl_raw')
API = 'https://apiprod.chennaimetrorail.org/v4/api/TravelPlannerWithRoute/TravelPlanner'
KEY = re.search(r'"SecretKey":\s*"([^"]+)"', open(os.path.join(ROOT, '..', 'metro_app', 'project.md')).read()).group(1)

# origin → a destination far along the same service, both directions of each corridor
QUERIES = [
    ('117', '141'),  # Airport → Wimco Nagar Depot (Blue)
    ('141', '117'),  # Wimco Nagar Depot → Airport (Blue)
    ('217', '104'),  # St. Thomas Mount → Central (Green)
    ('104', '217'),  # Central → St. Thomas Mount (Green)
    ('104', '117'),  # Central → Airport (inter-corridor via CMBT)
    ('117', '202'),  # Airport → Egmore (inter-corridor)
]

today = date.today()
def next_day(wd):  # 0 = Monday
    return today + timedelta(days=(wd - today.weekday()) % 7 or 7)
DAYS = {'weekday': next_day(1), 'saturday': next_day(5), 'sunday': next_day(6)}  # a Tuesday, Saturday, Sunday

os.makedirs(OUT, exist_ok=True)
times = [f'{h:02d}:{m:02d}' for h in range(4, 24) for m in (0, 15, 30, 45) if (h, m) >= (4, 30)]
todo = [(k, d, a, b, t) for k, d in DAYS.items() for a, b in QUERIES for t in times
        if not os.path.exists(os.path.join(OUT, f'{k}_{a}_{b}_{t.replace(":", "")}.json'))]
print(len(todo), 'queries to make; days', {k: str(v) for k, v in DAYS.items()})

for n, (k, d, a, b, t) in enumerate(todo, 1):
    body = json.dumps({'FromStationId': a, 'ToStationCode': b, 'strDate': d.isoformat(), 'strTime': t, 'SecretKey': KEY}).encode()
    req = urllib.request.Request(API, body, {'Content-Type': 'application/json', 'User-Agent': 'metro.reclaimchennai.city timetable check'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            break
        except Exception as e:
            print('retry', a, b, t, e, file=sys.stderr)
            time.sleep(2 + 3 * attempt)
    else:
        continue
    open(os.path.join(OUT, f'{k}_{a}_{b}_{t.replace(":", "")}.json'), 'wb').write(data)
    if n % 50 == 0:
        print(n, '/', len(todo), flush=True)
    time.sleep(0.4)
print('done ->', OUT)
