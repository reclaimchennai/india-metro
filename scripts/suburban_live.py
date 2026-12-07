"""
Live suburban trains (Chennai, Mumbai, Delhi and Kolkata; the suburban map, maps.reclaimchennai.city/suburban), their running history, and where they lose
time.

Every round (default 60 s):
- RailRadar's live map (railradar.in/api/v1/live-map, the call its own map makes: every running train
  in India, with position, delay and the last and next station) → <service>/live-<city>.json, the
  suburban trains (category 6) inside each city's box. Rows: [train, lat, lon, bearing, delay min,
  1 if between stations, 1 if reported live (else projected from the timetable), last station code,
  next station code, speed km/h].
- The running history: a row whenever a train's last station, next station or delay changes →
  <data>/<city>/YYYY-MM-DD.jsonl ([epoch s, train, start date, last, next, delay, live, lat, lon]).
- Passages (a train's last station changing from A to B, live reports only) feed the statistics,
  rewritten every 10 minutes → <service>/live-<city>-stats.json: for each stretch A>B, how many
  minutes trains gain or lose on it, by time of day (choke points), each station's typical delay,
  each train's typical delay, and NTES's official arrivals.
- NTES (enquiry.indianrail.gov.in/mntes, the official running status; no captcha, a session and a
  token per request): one Chennai train every few minutes, each train every 3 days. For EMUs only
  the end stations report, so it gives the official arrival delay at the terminus for the last
  four run dates → <data>/chennai/ntes.jsonl. Mumbai locals are not on NTES. Only trains in the
  suburban timetables are asked.
- A summary of each service day → <data>/<city>/rollup/YYYY-MM-DD.json, against the timetable in
  force (scripts/suburban-expected.json, from scripts/suburban_expected.ts): the trains expected, how
  many were reported running, only projected, or never seen; delays by hour, line, station and train.
  Rewritten every 10 minutes → <service>/live-<city>-history.json for the delay dashboard. A day
  closes at 04:00 the next morning, when its last trains have finished.

On start the last 7 days of history are replayed, so the statistics survive restarts.

usage: python3 -u scripts/suburban_live.py <service-dir> <data-dir> [--loop SECONDS]
"""
import collections, gzip, http.cookiejar, json, os, re, statistics, sys, time, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))
LIVE_MAP = 'https://railradar.in/api/v1/live-map'
NTES = 'https://enquiry.indianrail.gov.in/mntes'
UA = 'india-metro (metro.reclaimchennai.city; suburban live map)'
# lat0, lat1, lon0, lon1 — suburban networks with a margin
BOXES = {'chennai': (12.40, 13.85, 79.45, 80.45), 'mumbai': (18.70, 20.05, 72.65, 73.55),
         'delhi': (27.40, 29.60, 76.40, 78.10), 'kolkata': (21.50, 24.40, 87.00, 89.10)}
# the live map's train categories: 6 locals (EMU, MEMU), 7 passenger trains (Delhi's run the same lines)
CATEGORIES = (6, 7)
KEEP_DAYS = 7
STATS_EVERY = 600
NTES_EVERY = 300
NTES_AGAIN = 3 * 86400
EXPECTED = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'suburban-expected.json')
ON_TIME = 5               # minutes: a run ending later than this counts as late
CLOSE_HOUR = 4            # a service day is final at this hour the next morning
RECENT_DAYS = 30          # the worst stations and trains are over this many days
MIN_COVERAGE = 0.9        # with less of the day logged, absent trains are not counted
SANE_DELAY = (-60, 600)
BANDS = [(0, 7, 'early'), (7, 11, 'am_peak'), (11, 16, 'midday'), (16, 21, 'pm_peak'), (21, 24, 'late')]
band_of = lambda h: next(b for a, z, b in BANDS if a <= h < z)


def http_get(url, headers=None, opener=None, data=None, timeout=40):
    req = urllib.request.Request(url, data=data, headers={'User-Agent': UA, 'Accept-Encoding': 'gzip', **(headers or {})})
    with (opener.open(req, timeout=timeout) if opener else urllib.request.urlopen(req, timeout=timeout)) as r:
        body = r.read()
        if r.headers.get('Content-Encoding') == 'gzip':
            body = gzip.decompress(body)
        return body


def write_json(path, doc):
    tmp = path + '.tmp'
    with open(tmp, 'w') as f:
        json.dump(doc, f, separators=(',', ':'))
    os.replace(tmp, path)


class City:
    def __init__(self, cid, data_dir, expected=None):
        self.id = cid
        self.expected = expected or {}
        self.details = {}         # date → a closed day's full summary, the last RECENT_DAYS
        self.summaries = {}       # date → a closed day's summary row
        self.dir = os.path.join(data_dir, cid)
        os.makedirs(self.dir, exist_ok=True)
        self.state = {}           # (train, start) → (last, next, delay, ts of reaching last, delay on reaching last)
        self.seen = {}            # (train, start) → (last, next, delay) as last logged
        self.seg = collections.defaultdict(lambda: {b: collections.deque(maxlen=150) for _, _, b in BANDS})
        self.run = collections.defaultdict(lambda: collections.deque(maxlen=150))
        self.station = collections.defaultdict(lambda: collections.deque(maxlen=300))
        self.train = collections.defaultdict(lambda: collections.deque(maxlen=30))
        self.ntes = {}            # (train, start) → arrival record
        self.trains_seen = set()

    # a live report of a train being past `last`: a passage when `last` changed
    def observe(self, ts, no, start, last, nxt, delay, live):
        k = (no, start)
        prev = self.state.get(k)
        if prev and prev[0] == last:
            self.state[k] = (last, nxt, delay, prev[3], prev[4])
            return
        self.state[k] = (last, nxt, delay, ts, delay)
        if not prev or not live or delay is None or prev[4] is None or not last or not prev[0]:
            return
        minutes = (ts - prev[3]) / 60
        if minutes <= 0 or minutes > 90:
            return
        h = datetime.fromtimestamp(ts, IST).hour
        key = f'{prev[0]}>{last}'
        self.seg[key][band_of(h)].append(delay - prev[4])
        self.run[key].append(round(minutes, 1))
        self.station[last].append(delay)
        self.train[no].append(delay)

    def log(self, ts, rows):
        path = os.path.join(self.dir, datetime.fromtimestamp(ts, IST).strftime('%Y-%m-%d') + '.jsonl')
        with open(path, 'a') as f:
            for r in rows:
                f.write(json.dumps(r, separators=(',', ':')) + '\n')

    def replay(self):
        cut = datetime.now(IST).date() - timedelta(days=KEEP_DAYS)
        for name in sorted(os.listdir(self.dir)):
            m = re.match(r'(\d{4}-\d\d-\d\d)\.jsonl(\.gz)?$', name)
            if not m or m.group(1) < cut.isoformat():
                continue
            op = gzip.open if m.group(2) else open
            with op(os.path.join(self.dir, name), 'rt') as f:
                for line in f:
                    try:
                        ts, no, start, last, nxt, delay, live = json.loads(line)[:7]
                    except Exception:
                        continue
                    self.trains_seen.add(no)
                    self.observe(ts, no, start, last, nxt, delay, live)
        p = os.path.join(self.dir, 'ntes.jsonl')
        if os.path.exists(p):
            for line in open(p):
                try:
                    r = json.loads(line)
                    self.ntes[(r['train'], r['start'])] = r
                except Exception:
                    pass
        self.state.clear()

    def rotate(self):
        """Compress finished days; drop history older than a year."""
        today = datetime.now(IST).strftime('%Y-%m-%d')
        for name in os.listdir(self.dir):
            m = re.match(r'(\d{4}-\d\d-\d\d)\.jsonl$', name)
            if m and m.group(1) < today:
                src = os.path.join(self.dir, name)
                with open(src, 'rb') as a, gzip.open(src + '.gz', 'wb') as b:
                    b.write(a.read())
                os.remove(src)

    def read_day(self, date):
        path = os.path.join(self.dir, date + '.jsonl')
        if not os.path.exists(path):
            path += '.gz'
        if not os.path.exists(path):
            return
        with (gzip.open if path.endswith('.gz') else open)(path, 'rt') as f:
            for line in f:
                try:
                    yield json.loads(line)
                except Exception:
                    pass

    def summarise(self, date):
        """One service day from its log (and the next day's, for trains running past midnight)."""
        day = datetime.strptime(date, '%Y-%m-%d').date()
        next_day = (day + timedelta(days=1)).isoformat()
        minutes, runs = set(), {}
        for r in self.read_day(date):
            minutes.add(r[0] // 60)
        for d in (date, next_day):
            for ts, no, start, last, _, delay, live, *_ in self.read_day(d):
                if start != date:
                    continue
                run = runs.setdefault(str(no).split()[0], {'live': False, 'passed': {}, 'end': None, 'peak': None})
                if not live or delay is None or not SANE_DELAY[0] <= delay <= SANE_DELAY[1]:
                    continue
                run['live'] = True
                run['end'] = delay
                run['peak'] = delay if run['peak'] is None else max(run['peak'], delay)
                if last and last not in run['passed']:
                    run['passed'][last] = (ts, delay)
        # the share of the main service hours (05:00 to 23:00) with anything logged
        t0 = int(datetime(day.year, day.month, day.day, 5, tzinfo=IST).timestamp()) // 60
        coverage = len([m for m in minutes if t0 <= m < t0 + 1080]) / 1080
        late = lambda d: 1 if d > ON_TIME else 0
        hours = [[0, 0, 0] for _ in range(24)]
        stations, lines = {}, {}
        trains_ = {}
        expected = self.expected.get('trains', {})
        all_passes, ends = [], []
        for no, run in runs.items():
            if not run['live']:
                continue
            trains_[no] = [run['end'], run['peak']]
            ends.append(run['end'])
            line = expected.get(no, [0, 'other'])[1]
            ln = lines.setdefault(line, {'runs': 0, 'late': 0, 'sum': 0})
            ln['runs'] += 1
            ln['late'] += late(run['end'])
            ln['sum'] += run['end']
            for code, (ts, delay) in run['passed'].items():
                h = datetime.fromtimestamp(ts, IST).hour
                hours[h][0] += 1
                hours[h][1] += delay
                hours[h][2] += late(delay)
                st = stations.setdefault(code, [0, 0, 0])
                st[0] += 1
                st[1] += delay
                st[2] += late(delay)
                all_passes.append(delay)
        due = [no for no, (days, _) in expected.items() if (days >> day.weekday()) & 1]
        ran = [no for no in due if no in runs and runs[no]['live']]
        projected = [no for no in due if no in runs and not runs[no]['live']]
        in_force = date >= self.expected.get('from', '')
        counted = in_force and coverage >= MIN_COVERAGE
        absent = sorted(no for no in due if no not in runs) if counted else None
        for line in lines.values():
            line['absent'] = 0
        for no in absent or []:
            lines.setdefault(expected[no][1], {'runs': 0, 'late': 0, 'sum': 0, 'absent': 0})['absent'] += 1
        ends.sort()
        all_passes.sort()
        pct = lambda v, q: v[min(len(v) - 1, int(len(v) * q))] if v else None
        return {
            'date': date, 'timetable': self.expected.get('timetable') if in_force else None, 'coverage': round(coverage, 3),
            'expected': len(due), 'ran': len(ran), 'projected': len(projected),
            'absent': None if absent is None else len(absent), 'unlisted': len([n for n in runs if n not in expected]),
            'runs': len(ends), 'late': sum(late(d) for d in ends),
            'median': pct(ends, 0.5), 'p90': pct(ends, 0.9), 'passes': len(all_passes),
            'hours': hours, 'lines': lines,
            # the rest stays in the day's file and the recent lists
            'stations': stations, 'trains': trains_, 'absentTrains': absent or [],
        }

    def roll(self):
        """Write out the service days that have closed; return the summaries of those still open."""
        folder = os.path.join(self.dir, 'rollup')
        os.makedirs(folder, exist_ok=True)
        now = datetime.now(IST)
        cut = (now.date() - timedelta(days=RECENT_DAYS)).isoformat()
        closes_before = (now - timedelta(hours=CLOSE_HOUR)).date().isoformat()
        for name in sorted(os.listdir(folder)):
            date = name[:10]
            if date in self.summaries or not name.endswith('.json'):
                continue
            self.keep(json.load(open(os.path.join(folder, name))), cut)
        dates = sorted({m.group(1) for m in (re.match(r'(\d{4}-\d\d-\d\d)\.jsonl', n) for n in os.listdir(self.dir)) if m})
        open_days = []
        for date in dates:
            if date in self.summaries:
                continue
            doc = self.summarise(date)
            if date < closes_before:
                write_json(os.path.join(folder, date + '.json'), doc)
                self.keep(doc, cut)
            else:
                open_days.append(doc)
        return open_days

    def keep(self, doc, cut):
        self.summaries[doc['date']] = {k: v for k, v in doc.items() if k not in ('stations', 'trains', 'absentTrains')}
        if doc['date'] >= cut:
            self.details[doc['date']] = doc
        for date in [d for d in self.details if d < cut]:
            del self.details[date]

    def history(self, open_days):
        """The dashboard's document: every day's summary, and the worst of the last RECENT_DAYS."""
        days = [self.summaries[d] for d in sorted(self.summaries)]
        rows = [{**{k: v for k, v in d.items() if k not in ('stations', 'trains', 'absentTrains')}, 'open': True} for d in open_days]
        ntes = collections.defaultdict(list)
        for r in self.ntes.values():
            if r.get('delay') is not None:
                ntes[r['start']].append(r['delay'])
        days = [{**d, 'ntes': [len(ntes[d['date']]), statistics.median(ntes[d['date']])] if ntes[d['date']] else None} for d in days + rows]
        recent = list(self.details.values()) + list(open_days)
        names = self.expected.get('stations', {})
        st = collections.defaultdict(lambda: [0, 0, 0])
        tr = collections.defaultdict(lambda: [0, 0, 0])
        gone = collections.Counter()
        for d in recent:
            for code, v in d['stations'].items():
                if code in names:  # the rest lie beyond the suburban network
                    st[names[code]] = [a + b for a, b in zip(st[names[code]], v)]
            for no, (end, _) in d['trains'].items():
                tr[no] = [tr[no][0] + 1, tr[no][1] + end, tr[no][2] + (1 if end > ON_TIME else 0)]
            gone.update(d['absentTrains'])
        expected = self.expected.get('trains', {})
        order = lambda v: (-v[1] / v[0], -v[0])
        return {
            'city': self.id, 'updatedAt': datetime.now(IST).isoformat(timespec='seconds'),
            'timetable': self.expected.get('timetable'), 'timetableFrom': self.expected.get('from'),
            'onTimeMinutes': ON_TIME, 'lines': self.expected.get('lines', {}), 'days': days,
            'recentDays': len(recent),
            'stations': [[n, n] + v for n, v in sorted(st.items(), key=lambda x: order(x[1])) if v[0] >= 10][:40],
            'trains': [[n, expected.get(n, [0, 'other'])[1]] + v for n, v in sorted(tr.items(), key=lambda x: order(x[1])) if v[0] >= 2][:40],
            'absent': [[n, expected[n][1], c] for n, c in gone.most_common(40) if n in expected],
        }

    def stats(self):
        def summ(v):
            v = sorted(v)
            return {'n': len(v), 'median': statistics.median(v), 'p90': v[min(len(v) - 1, int(len(v) * 0.9))]}
        segs = {}
        for k, bands in self.seg.items():
            all_ = [x for d in bands.values() for x in d]
            if len(all_) < 3:
                continue
            segs[k] = {'gain': summ(all_), 'minutes': summ(self.run[k]) if self.run[k] else None,
                       'bands': {b: summ(d) for b, d in bands.items() if len(d) >= 3}}
        choke = sorted(((k, v['gain']['median'], v['gain']['n']) for k, v in segs.items() if v['gain']['n'] >= 10), key=lambda x: -x[1])[:25]
        arrivals = sorted(self.ntes.values(), key=lambda r: (r['start'], r['train']))[-400:]
        return {
            'city': self.id, 'updatedAt': datetime.now(IST).isoformat(timespec='seconds'), 'days': KEEP_DAYS,
            'bands': {b: [a, z] for a, z, b in BANDS},
            'segments': segs,
            'choke': [{'segment': k, 'gain': g, 'n': n} for k, g, n in choke],
            'stations': {k: summ(v) for k, v in self.station.items() if len(v) >= 3},
            'trains': {k: summ(v) for k, v in self.train.items() if len(v) >= 3},
            'arrivals': arrivals,
        }


# ── NTES ──
MON = {m: i for i, m in enumerate(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], 1)}


def ntes_running(train):
    """Official arrival at the terminus for each run date NTES shows: [{start, station, at, status, delay}]."""
    cj = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    ref = {'Referer': NTES + '/', 'Accept': 'text/html'}
    http_get(NTES + '/', ref, op)
    tok = http_get(f'{NTES}/GetCSRFToken?t={int(time.time() * 1000)}', ref, op).decode('utf-8', 'replace')
    m = re.search(r"name=['\"]?([^'\" >]+)['\"]?\s+value=['\"]?([^'\" >]+)", tok)
    if not m:
        raise RuntimeError('no NTES token')
    body = urllib.parse.urlencode({'trainNo': train, m.group(1): m.group(2)}).encode()
    html = http_get(f'{NTES}/tr?opt=TrainRunning&subOpt=FindRunningInstance', {**ref, 'Content-Type': 'application/x-www-form-urlencoded'}, op, body, 60)
    text = re.sub(r'<script.*?</script>|<style.*?</style>', ' ', html.decode('utf-8', 'replace'), flags=re.S)
    text = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', text)).replace('&nbsp;', ' ')
    out = {}
    for m in re.finditer(r'Start Date : (\d\d)-(\w{3})-(\d{4})\s+Reached Destination\s+Arrived at (.+?)\((\w+)\) at (\d\d:\d\d) (\d\d)-(\w{3}) \(([^)]*)\)', text):
        d, mo, y, name, code, hm, _, _, status = m.groups()
        start = f'{y}-{MON.get(mo, 1):02d}-{d}'
        hm_late = re.search(r'(\d+):(\d+)', status)
        num = re.search(r'\d+', status)
        delay = 0 if 'On Time' in status else (int(hm_late.group(1)) * 60 + int(hm_late.group(2))) if hm_late else int(num.group()) if num else None
        if delay and re.search(r'before|early', status, re.I):
            delay = -delay
        out[start] = {'train': train, 'start': start, 'station': code, 'name': name.strip(), 'at': hm, 'status': status.strip(), 'delay': delay}
    return list(out.values())


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    service, data = args[0], args[1]
    loop = int(sys.argv[sys.argv.index('--loop') + 1]) if '--loop' in sys.argv else 0
    os.makedirs(service, exist_ok=True)
    expected = json.load(open(EXPECTED)) if os.path.exists(EXPECTED) else {}
    cities = {c: City(c, data, expected.get(c)) for c in BOXES}
    for c in cities.values():
        c.replay()
        print(c.id, 'replayed:', len(c.seg), 'stretches,', len(c.trains_seen), 'trains', flush=True)
    checked_path = os.path.join(data, 'chennai', 'ntes-checked.json')
    checked = json.load(open(checked_path)) if os.path.exists(checked_path) else {}
    last_data, last_stats, last_ntes, backoff = None, 0, 0, 0
    while True:
        now = time.time()
        try:
            doc = json.loads(http_get(LIVE_MAP, {'Accept': 'application/json'}))
            backoff = 0
            meta = doc.get('meta', {})
            if meta.get('dataId') != last_data:
                last_data = meta.get('dataId')
                rows = {c: [] for c in BOXES}
                for row in doc.get('data', []):
                    row = list(row) + [None] * (15 - len(row))
                    no, cat, day, lat, lon, bearing, delay, moving, live, last, _, nxt, _, speed = row[:14]
                    if cat not in CATEGORIES or lat is None or lon is None:
                        continue
                    for cid, (la0, la1, lo0, lo1) in BOXES.items():
                        if la0 < lat < la1 and lo0 < lon < lo1:
                            rows[cid].append((no, day or 0, lat, lon, bearing, delay, moving, live, last, nxt, speed))
                for cid, rs in rows.items():
                    c = cities[cid]
                    feed, changed = [], []
                    for no, day, lat, lon, bearing, delay, moving, live, last, nxt, speed in rs:
                        start = (datetime.now(IST) - timedelta(days=day)).date().isoformat()
                        feed.append([no, round(lat, 5), round(lon, 5), round(bearing or 0), delay, 1 if moving == 1 else 0, 1 if live == 1 else 0, last, nxt, speed])
                        c.trains_seen.add(no)
                        k = (no, start)
                        if c.seen.get(k) != (last, nxt, delay):
                            c.seen[k] = (last, nxt, delay)
                            changed.append([int(now), no, start, last, nxt, delay, 1 if live == 1 else 0, round(lat, 5), round(lon, 5)])
                        c.observe(int(now), no, start, last, nxt, delay, live == 1)
                    if changed:
                        c.log(now, changed)
                    write_json(os.path.join(service, f'live-{cid}.json'), {
                        'city': cid, 'fetchedAt': datetime.now(IST).isoformat(timespec='seconds'), 'sourceTs': meta.get('timestamp'),
                        'source': 'RailRadar live map (railradar.in)', 'fields': ['train', 'lat', 'lon', 'bearing', 'delay', 'moving', 'live', 'last', 'next', 'speed'],
                        'trains': feed})
                    if len(c.seen) > 20000:
                        c.seen = dict(list(c.seen.items())[-5000:])
                print(datetime.now(IST).strftime('%H:%M'), {k: len(v) for k, v in rows.items()}, flush=True)
        except Exception as e:
            backoff = min(900, max(120, backoff * 2))
            print('live map failed:', e, f'(waiting {backoff}s)', flush=True)
        # NTES: the Chennai train checked longest ago
        if now - last_ntes > NTES_EVERY:
            last_ntes = now
            listed = cities['chennai'].expected.get('trains') or cities['chennai'].trains_seen
            due = sorted((checked.get(t, 0), t) for t in cities['chennai'].trains_seen if t.isdigit() and t in listed)
            if due and now - due[0][0] > NTES_AGAIN:
                t = due[0][1]
                try:
                    recs = ntes_running(t)
                    c = cities['chennai']
                    with open(os.path.join(c.dir, 'ntes.jsonl'), 'a') as f:
                        for r in recs:
                            if (t, r['start']) not in c.ntes:
                                f.write(json.dumps(r) + '\n')
                            c.ntes[(t, r['start'])] = r
                    print('ntes', t, [(r['start'], r['station'], r['status']) for r in recs], flush=True)
                except Exception as e:
                    print('ntes', t, 'failed:', e, flush=True)
                checked[t] = int(now)
                write_json(checked_path, checked)
        if now - last_stats > STATS_EVERY:
            last_stats = now
            for c in cities.values():
                c.rotate()
                write_json(os.path.join(service, f'live-{c.id}-stats.json'), c.stats())
                try:
                    write_json(os.path.join(service, f'live-{c.id}-history.json'), c.history(c.roll()))
                except Exception as e:
                    print('history', c.id, 'failed:', e, flush=True)
        if not loop:
            break
        time.sleep(max(loop, backoff))


if __name__ == '__main__':
    main()
