#!/usr/bin/env python3
"""Delhi Metro ridership, boiled down for the crowding estimate (scripts/delhi_crowding.ts).

    PYTHONPATH=<openpyxl> python3 scripts/delhi_ridership.py HOURLY.xlsx

Reads DMRC's station-wise hourly entries and exits (Delhi transport stack, "Metro Hourly Footfall Data",
https://delhi.transportstack.in/data-services/datadetails/4: one sheet of entries and one of exits a month,
a row a station a day, hours 4 to 0) and writes scripts/data/delhi_ridership/hourly.json:
  {"source", "months": [...], "names": {code: name}, "days": {"weekday"|"weekend": {code: {"entry": [24], "exit": [24]}}}}
the average per hour of the day (index = hour, 0..23) over the months given, weekdays and weekends apart.
The origin-destination flows (od_flow_2023-04.csv, DMRC, April 2023, trips a month) sit beside it as they came.
"""
import datetime as dt, json, os, sys
import openpyxl

src = sys.argv[1]
wb = openpyxl.load_workbook(src, read_only=True)
names, sums, ndays, months = {}, {}, {}, []
for ws in wb.worksheets:
    rows = ws.iter_rows(values_only=True)
    head = next(rows)
    if ws.title.lower() == 'index':
        for r in rows:
            if r and r[3]: names[str(r[3]).strip()] = str(r[2] or r[1]).strip()
        continue
    kind = 'entry' if ws.title.lower().endswith('entry') else 'exit'
    if kind == 'entry': months.append(ws.title.rsplit('_', 1)[0])
    hcols = [i for i, h in enumerate(head) if h and str(h).startswith('HR')]
    hours = [int(str(head[i])[2:]) % 24 for i in hcols]
    for r in rows:
        if not r or not r[0]: continue
        day = r[0] if isinstance(r[0], dt.date) else dt.date.fromisoformat(str(r[0])[:10])
        dk = 'weekend' if day.weekday() >= 5 else 'weekday'
        code = str(r[4]).strip()
        names.setdefault(code, str(r[3]).strip())
        acc = sums.setdefault(dk, {}).setdefault(code, {'entry': [0] * 24, 'exit': [0] * 24})
        for i, h in zip(hcols, hours):
            acc[kind][h] += r[i] or 0
        if kind == 'entry': ndays.setdefault(dk, {}).setdefault(code, set()).add(day)
out = {'source': 'DMRC station-wise hourly entry and exit, Delhi transport stack (delhi.transportstack.in), ' + ', '.join(months),
       'months': months, 'names': names, 'days': {}}
for dk, by in sums.items():
    out['days'][dk] = {c: {k: [round(x / max(1, len(ndays[dk].get(c, ())))) for x in v] for k, v in a.items()}
                       for c, a in by.items() if ndays[dk].get(c)}
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'delhi_ridership', 'hourly.json')
json.dump(out, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
print(len(names), 'codes;', {k: len(v) for k, v in out['days'].items()}, 'stations;', months, '->', p)
