#!/usr/bin/env python3
"""GTFS-Realtime service alerts for the metros, from the operators' own notices.

    gtfs_rt.py SERVICE_DIR [--loop SECONDS] [--index rt_index.json]

Reads each city's notice feeds (SERVICE_DIR/<feed>.json: DMRC's website, the operators' posts on X; which feeds a city
has is in rt_index.json, written by scripts/rt_index.ts) and writes, per city, every run:

    SERVICE_DIR/rt/<city>/service_alerts.pb     GTFS-Realtime 2.0 FeedMessage of Alerts (FULL_DATASET)
    SERVICE_DIR/rt/<city>/service_alerts.json   the same message in protobuf's JSON mapping
    SERVICE_DIR/rt/<city>/status.json           when it was generated, each source's state, what was left out

The message is built with the bindings protoc generates from gtfs-realtime.proto (scripts/rt/, the proto's commit is in
scripts/rt/PROTO_VERSION); needs the `protobuf` package (scripts/rt/requirements.txt).

Ids are those of the city's GTFS Schedule feed (scripts/gtfs_export.ts): route_id = line id, stop_id = station id,
agency_id = the operator. rt_index.json is read back from an export of that feed, so only routes, stations and agencies
the feed has can be named. Every selector is checked against it before it is written: one that does not resolve (a
line not open yet, a station name two stations answer to) is left out and counted in status.json, never published.

Which notices are alerts, and for how long (the app's rules, src/core/official.ts officialState, plus stated dates):
  closure      a station shut: affects service for its stated period; told from when it is posted.
  disruption   while it lasts: until its all-clear, else to a date the text states, else 3 h after it was posted.
  notice       a planned change: for the dates its text states ("4–13 December 2026", "from 5 to 7 Dec", "till
               13.12.2026"); with only a start ("with effect from …") until a day after it; with no date, for a day.
  reopen       an all-clear is not an alert: the disruption it ends leaves the feed, which is how GTFS-Realtime says
               "over" (the spec advises against NO_EFFECT alerts). status.json counts them.
  info         never.
communication_period is when to tell riders (from the post to the end), impact_period when service is affected;
active_period (deprecated in the proto since June 2026, still what older readers use) repeats communication_period.
When two of a city's feeds tell the same event (DMRC's website and its post on X) it is one alert (sameEvent, as in the
app) under the id of whichever was seen first, so the id does not change when the second arrives.
Text is tagged with the language it is written in, by script: a post in Kannada and English becomes a `kn` and an
`en` translation.
"""
import datetime as dt, json, os, re, sys, time, unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'rt'))
import gtfs_realtime_pb2 as pb                                  # noqa: E402  (generated; scripts/rt/)
from google.protobuf import json_format                         # noqa: E402

IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
OPEN_DISRUPTION = 3 * 3600
DAY = 24 * 3600
HEADER_MAX, TEXT_MAX = 140, 1000

# ── time ──
def ts(s):
    if not s: return None
    d = dt.datetime.fromisoformat(s.replace('Z', '+00:00')) if 'T' in s else dt.datetime.fromisoformat(s + 'T00:00:00')
    return (d if d.tzinfo else d.replace(tzinfo=IST)).timestamp()

def posted(n): return ts(n.get('seenAt') or n.get('date'))

_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
_MON = r'(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b\.?'
_D = r'(?<!\d)(\d{1,2})(?:st|nd|rd|th)?'
_Y = r'(?:,?\s*(\d{4}))?'
_NUM = r'(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?!\d)'
_TO = r'\s*(?:[-–—]|to|till|until|through|upto|up\s+to)\s*'
_DAYNAME = r'(?:\(?\w+day\)?,?\s+)?'
_I = re.I
# a first and a last day (group layout in _range_of)
_RANGES = [
    ('num', re.compile(_NUM + r'(?:\s*\(\w+day\))?' + _TO + _DAYNAME + _NUM, _I)),               # 04.12.2026 to 13.12.2026
    ('dmdm', re.compile(_D + r'\s+' + _MON + _Y + _TO + _DAYNAME + _D + r'\s+' + _MON + _Y, _I)),   # 28 Dec 2026 – 2 Jan 2027
    ('mdmd', re.compile(_MON + r'\s+' + _D + _Y + _TO + _MON + r'\s+' + _D + _Y, _I)),              # Dec 28 – Jan 2, 2027
    ('ddm', re.compile(_D + _TO + _D + r'\s+' + _MON + _Y, _I)),                                    # 4–13 December 2026, 5 to 7 Dec
    ('mdd', re.compile(_MON + r'\s+' + _D + _TO + _D + _Y, _I)),                                    # December 4 to 13, 2026
]
_ONE = r'(?:' + _NUM + r'|' + _D + r'\s+' + _MON + _Y + r'|' + _MON + r'\s+' + _D + _Y + r')'
# only a last day; only one day
_UNTIL = re.compile(r'\b(?:till|until|upto|up\s+to|through|ends?\s+on|valid\s+(?:till|until|upto))\s+' + _DAYNAME + _ONE, _I)
_ON = re.compile(r'\bon\s+' + _DAYNAME + _ONE, _I)

def _day(y, m, d):
    try: return dt.datetime(int(y), int(m), int(d), tzinfo=IST)
    except (ValueError, TypeError): return None

def _mon(s): return _MONTHS.index(s[:3].lower()) + 1

def _one(g, near):
    """A date from the groups of _ONE: (d, m, y) | (d, month, y?) | (month, d, y?); a missing year is the one that puts it nearest after `near`."""
    if g[0]: return _day(g[2], g[1], g[0])
    d, m, y = (g[3], _mon(g[4]), g[5]) if g[3] else (g[7], _mon(g[6]), g[8])
    if y: return _day(y, m, d)
    c = _day(near.year, m, d)
    return _day(near.year + 1, m, d) if c and c < near - dt.timedelta(days=31) else c

def _range_of(kind, g, near):
    if kind == 'num': return _day(g[2], g[1], g[0]), _day(g[5], g[4], g[3])
    if kind == 'dmdm': d1, m1, y1, d2, m2, y2 = g[0], _mon(g[1]), g[2], g[3], _mon(g[4]), g[5]
    elif kind == 'mdmd': m1, d1, y1, m2, d2, y2 = _mon(g[0]), g[1], g[2], _mon(g[3]), g[4], g[5]
    elif kind == 'ddm': d1, d2, m1, y1 = g[0], g[1], _mon(g[2]), g[3]; m2, y2 = m1, y1
    else: m1, d1, d2, y1 = _mon(g[0]), g[1], g[2], g[3]; m2, y2 = m1, y1
    if not y2:
        end = _one((None, None, None, d2, _MONTHS[m2 - 1], y1), near)
        if not end: return None, None
        y2 = end.year
    if not y1: y1 = int(y2) - 1 if m1 > m2 else y2
    return _day(y1, m1, d1), _day(y2, m2, d2)

def stated_period(text, at, single_day=False):
    """The days a notice says it covers, as (start, end) epoch seconds: start at 00:00 IST of the first day (None when
    only a last day is given), end at 00:00 after the last. None when the text states no dates, or they make no sense
    for a notice posted at `at` (already over, more than half a year long, or starting long before it)."""
    near = dt.datetime.fromtimestamp(at, IST)
    def ok(a, b):
        if not b or (a and a > b): return None
        end = b + dt.timedelta(days=1)
        if end.timestamp() <= at or b > near + dt.timedelta(days=366): return None
        if a and (b - a > dt.timedelta(days=183) or a < near - dt.timedelta(days=45)): return None
        return (a.timestamp() if a else None, end.timestamp())
    for kind, rx in _RANGES:
        for m in rx.finditer(text):
            r = ok(*_range_of(kind, m.groups(), near))
            if r: return r
    for m in _UNTIL.finditer(text):
        r = ok(None, _one(m.groups(), near))
        if r: return r
    if single_day:
        for m in _ON.finditer(text):
            d = _one(m.groups(), near)
            r = ok(d, d) if d and d >= near.replace(hour=0, minute=0, second=0, microsecond=0) else None
            if r: return r
    return None

# ── text and language ──
_SCRIPTS = [(0x0900, 0x097F, 'deva'), (0x0980, 0x09FF, 'bn'), (0x0A00, 0x0A7F, 'pa'), (0x0A80, 0x0AFF, 'gu'), (0x0B00, 0x0B7F, 'or'),
            (0x0B80, 0x0BFF, 'ta'), (0x0C00, 0x0C7F, 'te'), (0x0C80, 0x0CFF, 'kn'), (0x0D00, 0x0D7F, 'ml'), (0x0600, 0x06FF, 'ur')]
_NEUTRAL = re.compile(r'https?://\S+|[#@]\w+')
MIN_LETTERS, MIN_SHARE = 30, 0.2   # less of a second language than this is a name or a heading, not a translation

def _letters(text, deva):
    """Letters of `text` by language (script); hashtags, handles and links count for none."""
    out = {}
    for ch in _NEUTRAL.sub(' ', text):
        if not unicodedata.category(ch).startswith('L'): continue
        c = ord(ch)
        lang = 'en' if c < 0x0250 else next((l for lo, hi, l in _SCRIPTS if lo <= c <= hi), None)
        if lang: lang = deva if lang == 'deva' else lang; out[lang] = out.get(lang, 0) + 1
    return out

def clean(text):
    """One line break between paragraphs, single spaces."""
    return '\n'.join(l for l in (re.sub(r'[ \t\r\f\v ]+', ' ', x).strip() for x in (text or '').split('\n')) if l)

def split_langs(text, deva='hi', hint=None):
    """{language: text}: the text split where it changes language. Units are lines and the halves of "… / …" (how the
    operators write one post in two languages); each goes to the language most of its letters are in. A unit with no
    letters of its own (a date, hashtags) stays with the one before it. English first when there is any."""
    units = []                                                # [lang, text, joined to the one before by]
    for line in clean(text).split('\n'):
        for k, piece in enumerate(re.split(r'\s+/\s+', line)):
            if piece.strip(): units.append([None, piece.strip(), '\n' if k == 0 else ' / '])
    total = {}
    for u in units:
        c = _letters(u[1], deva)
        if c: u[0] = max(c, key=c.get)
        if u[0]: total[u[0]] = total.get(u[0], 0) + c[u[0]]
    if not total: return {hint or 'en': clean(text)} if clean(text) else {}
    main = max(total, key=total.get)
    for u in units:
        if u[0] and u[0] != main and (total[u[0]] < MIN_LETTERS or total[u[0]] < MIN_SHARE * sum(total.values())): u[0] = None
    last = next(u[0] for u in units if u[0])
    out, prev = {}, None
    for u in units:
        last = u[0] or last
        out[last] = (out[last] + (u[2] if prev == last else '\n') if last in out else '') + u[1]
        prev = last
    return dict(sorted(out.items(), key=lambda kv: kv[0] != 'en'))

_HEADER = re.compile(r"^[\W_]*(?:service|travel) update\b[^\n]{0,40}?\n", re.I)

def cut(s, n):
    return s if len(s) <= n else s[:n - 3].rsplit(' ', 1)[0].rstrip(' ,;:') + '…'

def headline(text):
    """The first sentence, as the notice reader titles a post (twtrx pipeline.cmrl title_of)."""
    rest = _HEADER.sub('', text.strip() + '\n', count=1)
    if len(rest.strip()) > 20: text = rest
    t = re.sub(r'\s+', ' ', _NEUTRAL.sub('', text)).strip()
    parts = re.split(r'(?<=[.!?।])\s', t)
    first = parts[0] if parts else ''
    if len(first) < 30 and len(parts) > 1: first += ' ' + parts[1]
    return cut(first.strip(), HEADER_MAX)

def texts(n, deva):
    """(header, description) of a notice, each {language: text} over the same languages."""
    title = clean(n.get('title') or '')
    body = clean(n.get('text') or '')
    hint = n.get('lang')
    desc = split_langs(body, deva, hint)
    head = split_langs(title, deva, hint)
    if len(desc) > 1 or len(head) > 1:
        # a post in two languages: each one's first sentence, unless the title already has it whole
        for l, t in desc.items():
            if l not in head or head[l].endswith('…'): head[l] = headline(t)
    for l in ('ta', 'kn', 'hi', 'te', 'mr', 'bn', 'ml', 'gu', 'ur', 'pa'):        # the operator's own post in its other language
        t = clean(n.get(f'text_{l}') or '')
        if t and l not in desc: desc[l] = t; head[l] = headline(t)
    stations = n.get('stations') or []
    for l in list(head):
        if l not in desc or desc[l] == head[l]:
            # nothing beyond the title: say it again in full, with the stations a closure lists
            desc[l] = head[l] + (('\nStations: ' + ', '.join(stations) + '.') if stations and l == 'en' else '')
    for l in list(desc):
        if not head.get(l): head[l] = headline(desc[l])
    if not head:
        head = {'en': 'Service notice'}; desc = {'en': 'Service notice'}
    also = [u for u in n.get('also') or [] if u]
    out_d = {}
    for l, t in desc.items():
        more = ''.join(f"\n{'Also published at: ' if l == 'en' else ''}{u}" for u in also)
        out_d[l] = cut(t, TEXT_MAX - len(more)) + more
    order = sorted(head, key=lambda l: l != 'en')
    return {l: cut(head[l], HEADER_MAX) for l in order}, {l: out_d[l] for l in order}

# ── the same event in two feeds ──
STOP = {'metro', 'delhi', 'station', 'stations', 'line', 'lines', 'service', 'services', 'will', 'remain', 'from', 'with',
        'that', 'this', 'dmrc', 'have', 'been', 'today'}

def norm(s): return re.sub(r'[^a-z0-9]+', '', re.sub(r'\bmetro( station)?\b', '', s.lower().replace('&', 'and')))
def flat(s): return re.sub(r'[^a-z0-9]+', '', s.lower())
def words(n): return {w for w in re.split(r'[^a-z0-9]+', f"{n.get('title', '')} {n.get('text') or ''}".lower()) if len(w) >= 4 and w not in STOP}
def at(n): return ts(n.get('from') or n.get('seenAt') or n.get('date'))

def same_event(a, b):
    """Mirrors sameEvent in src/core/official.ts."""
    if abs(at(a) - at(b)) > 36 * 3600: return False
    if (a.get('kind') == 'reopen') != (b.get('kind') == 'reopen'): return False
    wa, wb = words(a), words(b)
    common = len(wa & wb)
    if wa and wb and common / (len(wa) + len(wb) - common) >= 0.5: return True
    web, post = (a, b) if a.get('stations') else (b, a)
    if not web.get('stations'): return False
    txt = flat(f"{post.get('title', '')} {post.get('text') or ''}")
    named = sum(1 for s in web['stations'] if len(k := flat(re.sub(r'\bmetro station\b', '', s, flags=re.I))) > 3 and k in txt)
    return named >= min(2, len(web['stations']))

def merge(feeds):
    """Several feeds' notices as one list (as the app's merge): an event two feeds tell keeps the fuller notice, with
    the other's link in `also`. Each notice gets `_eid`, the id its alert is published under: of the notices telling
    the event, the one first seen, so the id is the same before and after the second feed catches up, and whichever of
    them is kept. A notice that revises an earlier one keeps the earlier one's."""
    allx = [(k, dict(n)) for k, f in enumerate(feeds) for n in f.get('notices', [])]
    for k, n in allx: n['_group'] = [(posted(n) or 0, k, str(n.get('id')))]
    drop = set()
    for i, (kx, x) in enumerate(allx):
        for j, (ky, y) in enumerate(allx):
            if kx >= ky or i in drop or j in drop or not same_event(x, y): continue
            sx, sy = len(x.get('stations') or []), len(y.get('stations') or [])
            keep_x = sx > sy or (sx == sy and at(x) <= at(y))
            keep, gone = (x, j) if keep_x else (y, i)
            g = allx[gone][1]
            keep['also'] = (keep.get('also') or []) + [g['url']] + (g.get('also') or [])
            keep['_group'] += g['_group']; drop.add(gone)
            keep['lines'] = list(dict.fromkeys((keep.get('lines') or []) + (g.get('lines') or [])))
    out = [n for i, (_, n) in enumerate(allx) if i not in drop]
    eid = {str(n.get('id')): min(n['_group'])[2] for n in out}
    for n in sorted(out, key=lambda n: posted(n) or 0):
        first = eid[str(n.get('id'))]
        if n.get('revises') is not None and str(n['revises']) in eid: first = eid[str(n['revises'])]
        eid[str(n.get('id'))] = n['_eid'] = first
    return out

# ── ids of the static feed ──
class Feed:
    """What the city's GTFS Schedule feed holds (one city of rt_index.json), and how notices name it."""
    def __init__(self, ix):
        self.ix = ix
        self.agencies, self.lines, self.stops, self.names = ix['agencies'], ix['lines'], ix['stops'], ix['names']
        self._tok = {a: set(re.findall(r'[a-z0-9]+', name.lower().replace('&', ' '))) for a, name in self.agencies.items()}

    def agency_of(self, operator):
        """The agency_id of the operator a notice names ("CMRL", "Mumbai Metro One", "L&T Metro Hyderabad"): the agency
        with that id, else the only agency whose name has all its words. None when no agency or several fit."""
        if not operator: return None
        key = re.sub(r'[^a-z0-9]+', '', operator.lower())
        for a in self.agencies:
            if re.sub(r'[^a-z0-9]+', '', a.lower()) == key: return a
        tok = set(re.findall(r'[a-z0-9]+', operator.lower().replace('&', ' ')))
        hit = [a for a, t in self._tok.items() if tok and tok <= t]
        return hit[0] if len(hit) == 1 else None

    def station(self, name, lines=(), agency=None):
        """(stop_id, None) for the station a notice names, or (None, why). Several stations can answer to a name: those
        on the notice's lines come first, then an official name before a former name or alias, then the operator's own."""
        cands = self.names.get(norm(name)) or []
        if not cands: return None, 'unknown_name'
        on = [c for c in cands if set(self.stops[c[0]]['lines']) & set(lines)]
        cands = on or cands
        best = min(c[1] for c in cands)
        cands = [c for c in cands if c[1] == best]
        if len(cands) > 1 and agency:
            mine = [c for c in cands if agency in self.stops[c[0]]['agencies']]
            cands = mine or cands
        return (cands[0][0], None) if len(cands) == 1 else (None, 'ambiguous_name')

    def fallback(self, operator):
        """Who an alert that names no line or station is for: the operator that posted it, else the city's own
        operator; a city with neither (Mumbai, a notice with no operator) gets every operator of its metro lines."""
        a = self.agency_of(operator) or self.ix.get('agency')
        if a in self.agencies: return [a]
        return sorted({v['agency'] for v in self.lines.values() if v['type'] == 1} or self.agencies)

    def valid(self, sel):
        """Every id of the selector is in the feed, and a route belongs to the agency and type it is given with."""
        if 'stop_id' in sel and sel['stop_id'] not in self.stops: return False
        if 'agency_id' in sel and sel['agency_id'] not in self.agencies: return False
        if 'route_id' in sel:
            r = self.lines.get(sel['route_id'])
            if not r or sel.get('agency_id', r['agency']) != r['agency'] or sel.get('route_type', r['type']) != r['type']: return False
        return bool(sel)

# ── notices → alerts ──
_CAUSES = (
    (r'signal|technical|glitch|fault|snag|power|traction|breakdown|ohe|failure', 'TECHNICAL_PROBLEM'),
    (r'maintenance|repair|upgrad|track work|engineering', 'MAINTENANCE'),
    (r'construction|civil work', 'CONSTRUCTION'),
    (r'security|police|vvip|law and order', 'POLICE_ACTIVITY'),
    (r'medical|unwell|fell ill', 'MEDICAL_EMERGENCY'),
    (r'passenger on track|on the track|accident|collision|fire\b', 'ACCIDENT'),
    (r'rain|flood|waterlog|storm|weather|fog|cyclone', 'WEATHER'),
    (r'protest|agitation|bandh|rally', 'DEMONSTRATION'), (r'strike', 'STRIKE'),
    (r'holiday|diwali|deepavali|holi\b|republic day|independence day|pongal|sankranti|dussehra|dasara|eid\b|christmas|new year|ugadi|onam|ganesh chaturthi|durga puja', 'HOLIDAY'),
    (r'festival|jatre|jaatre|jathre|jatra|utsava?\b|habba|mela\b|carnival|concert|marathon|parade|procession|exhibition|expo\b|air show|'
     r'flower show|book fair|trade fair|ipl\b|cricket|(?:football|kabaddi|hockey|t20|odi|test) match|match day', 'SPECIAL_EVENT'),
)

def cause_of(text):
    t = text.lower()
    for pat, c in _CAUSES:
        if re.search(rf'\b(?:{pat})', t): return c
    return 'UNKNOWN_CAUSE'

def effect_of(n, text):
    kind, affects = n.get('kind'), n.get('affects')
    if kind == 'closure': return 'NO_SERVICE', 'SEVERE'
    if kind == 'disruption' and affects in (None, 'trains'):
        return ('NO_SERVICE' if re.search(r'suspend|halted|no service|not running', text, re.I) else 'SIGNIFICANT_DELAYS'), 'WARNING'
    if kind == 'disruption':
        return ('ACCESSIBILITY_ISSUE' if re.search(r'lift|elevator|escalator', text, re.I) else 'OTHER_EFFECT'), 'WARNING'
    if kind == 'notice' and re.search(r'additional (train|service|trip)|extra (train|service|trip)', text, re.I): return 'ADDITIONAL_SERVICE', 'INFO'
    if kind == 'notice':
        return ('MODIFIED_SERVICE' if re.search(r'timing|timetable|first train|last train|frequency|service hours', text, re.I) else 'OTHER_EFFECT'), 'INFO'
    return 'OTHER_EFFECT', 'INFO'

def periods(n, text):
    """(communication, impact), each (start, end) with end None while open; None for a notice that is never an alert."""
    kind = n.get('kind')
    if kind in ('info', 'reopen') or not kind: return None
    since = posted(n)
    frm, until = ts(n.get('from')), ts(n.get('until'))
    said = stated_period(text, since, single_day=kind == 'notice')
    if kind == 'closure':
        start = frm or ts(n.get('date')) or since
        end = until or (said[1] if said and said[1] > start else None)
    elif kind == 'disruption':
        start = frm or since
        end = until or (start if n.get('endedBy') else said[1] if said and said[1] > start else start + OPEN_DISRUPTION)
    elif kind == 'notice':
        start = (said and said[0]) or frm or since
        end = said[1] if said else max(since + DAY, (frm or since) + DAY)
    else:
        start, end = since, since + DAY
    return (min(since, start), end), (start, end)

def alerts(city, ix, notices, now):
    """([FeedEntity], report) for a city's merged notices; report lists what was left out and why."""
    feed = Feed(ix)
    deva = ix.get('lang') if ix.get('lang') in ('hi', 'mr') else 'hi'
    out, dropped, cleared = [], [], 0
    revised = {str(n['revises']) for n in notices if n.get('revises') is not None}
    for n in notices:
        if str(n.get('id')) in revised: continue
        if n.get('kind') == 'reopen':
            if (posted(n) or 0) > now - 12 * 3600: cleared += 1
            continue
        text = f"{n.get('title', '')} {n.get('text') or ''}"
        p = periods(n, text)
        if not p: continue
        (c0, c1), (i0, i1) = p
        if c1 is not None and c1 <= now: continue
        eid = f"{city}-{n.get('_eid', n.get('id'))}"
        op = feed.agency_of(n.get('operator'))
        lines = [l for l in n.get('lines') or []]
        sels = []
        for name in dict.fromkeys(n.get('stations') or []):
            sid, why = feed.station(name, lines, op)
            if sid: sels.append({'stop_id': sid})
            else: dropped.append({'alert': eid, 'selector': 'stop', 'value': name, 'reason': why})
        for l in dict.fromkeys(lines):
            if l in feed.lines: sels.append({'agency_id': feed.lines[l]['agency'], 'route_id': l, 'route_type': feed.lines[l]['type']})
            else: dropped.append({'alert': eid, 'selector': 'route', 'value': l, 'reason': 'not_in_feed'})
        seen, good = set(), []
        for s in sels:
            k = json.dumps(s, sort_keys=True)
            if k in seen: continue
            seen.add(k)
            if feed.valid(s): good.append(s)
            else: dropped.append({'alert': eid, 'selector': 'entity', 'value': s, 'reason': 'not_in_feed'})
        if not good:
            good = [{'agency_id': a} for a in feed.fallback(n.get('operator')) if feed.valid({'agency_id': a})]
        if not good:
            dropped.append({'alert': eid, 'selector': 'alert', 'value': n.get('operator'), 'reason': 'no_entity'}); continue
        head, desc = texts(n, deva)
        effect, sev = effect_of(n, text)
        e = pb.FeedEntity(id=eid)
        a = e.alert
        rng = lambda r, s, t: r.add(**{k: int(v) for k, v in (('start', s), ('end', t)) if v})
        rng(a.active_period, c0, c1); rng(a.communication_period, c0, c1); rng(a.impact_period, i0, i1)
        for s in good: a.informed_entity.add(**s)
        a.cause = pb.Alert.Cause.Value(cause_of(text)); a.effect = pb.Alert.Effect.Value(effect)
        a.severity_level = pb.Alert.SeverityLevel.Value(sev)
        for l in head:
            if n.get('url'): a.url.translation.add(text=n['url'], language=l)
            a.header_text.translation.add(text=head[l], language=l)
            a.description_text.translation.add(text=desc[l], language=l)
        out.append(e)
    return out, {'dropped': dropped, 'cleared': cleared}

def message(entities, now):
    m = pb.FeedMessage()
    m.header.gtfs_realtime_version = '2.0'
    m.header.incrementality = pb.FeedHeader.FULL_DATASET
    m.header.timestamp = int(now)
    m.entity.extend(entities)
    return m

# ── files ──
def write(path, data):
    tmp = path + '.tmp'
    with open(tmp, 'wb') as f: f.write(data)
    os.replace(tmp, path)

def dumps(o): return json.dumps(o, ensure_ascii=False, separators=(',', ':')).encode('utf-8')

def read_json(path):
    with open(path, encoding='utf-8') as f: return json.load(f)

LAST = {}        # (city, feed file) → the last copy read well, and when: a source that fails keeps its notices until it is back
LOGGED = {}      # city → what was last reported as left out, so the log says it once

def run(service, index, now=None):
    """One round: every city's feed and status.json. A source that is missing or unreadable is reported in status.json
    and, while the process has a good copy of it from an earlier round, keeps its notices. A city none of whose sources
    has ever been read keeps the feed files it had (their header timestamp then shows their age) and gets status.json."""
    now = now or time.time()
    for city, ix in index.items():
        d = os.path.join(service, 'rt', city); os.makedirs(d, exist_ok=True)
        try: before = {s['file']: s for s in read_json(os.path.join(d, 'status.json')).get('sources', []) if isinstance(s, dict)}
        except (OSError, ValueError, AttributeError, TypeError): before = {}
        feeds, sources = [], []
        for name in ix['feeds']:
            src = {'file': name, 'ok': False}
            try:
                f = read_json(os.path.join(service, name))
                if not isinstance(f.get('notices'), list): raise ValueError('no notices list')
                LAST[city, name] = (f, now)
                src.update(ok=True, last_ok=int(now), fetched_at=int(ts(f.get('fetchedAt')) or 0) or None, notices=len(f['notices']))
            except (OSError, ValueError, AttributeError) as e:
                src.update(error=f'{type(e).__name__}: {e}'[:200], last_ok=(int(LAST[city, name][1]) if (city, name) in LAST else before.get(name, {}).get('last_ok')),
                           fetched_at=before.get(name, {}).get('fetched_at'))
            if (city, name) in LAST: feeds.append(LAST[city, name][0])
            sources.append(src)
        status = {'network': city, 'generated': int(now), 'generated_iso': dt.datetime.fromtimestamp(now, IST).isoformat(timespec='seconds'),
                  'ok': all(s['ok'] for s in sources), 'sources': sources, 'static_feed_version': ix.get('built') or None}
        if feeds:
            ents, rep = alerts(city, ix, merge(feeds), now)
            msg = message(ents, now)
            write(os.path.join(d, 'service_alerts.pb'), msg.SerializeToString())
            write(os.path.join(d, 'service_alerts.json'), dumps(json_format.MessageToDict(msg)))
            status.update(feed_written=True, alerts=len(ents), all_clears=rep['cleared'], dropped_selectors=len(rep['dropped']), dropped=rep['dropped'][:50])
            sig = json.dumps(rep['dropped'], sort_keys=True, ensure_ascii=False)
            if LOGGED.get(city) != sig:
                LOGGED[city] = sig
                for x in rep['dropped']: print(f"gtfs_rt: {city}: left out {x['selector']} {x['value']!r} of {x['alert']} ({x['reason']})", flush=True)
        else:
            status.update(feed_written=False, alerts=None, dropped_selectors=0, dropped=[])
        # older readers of status.json: when the feed was written
        status.update(written=int(now), feed_time=int(now) if feeds else None)
        write(os.path.join(d, 'status.json'), dumps(status))

def main():
    args = sys.argv[1:]
    service = args[0]
    opt = lambda k, d: args[args.index(k) + 1] if k in args else d
    loop = int(opt('--loop', 0))
    index = opt('--index', os.path.join(HERE, 'rt_index.json'))
    while True:
        try:
            run(service, read_json(index))
        except Exception as e:                        # keep the last good feeds; try again next round
            print('gtfs_rt:', type(e).__name__, e, flush=True)
        if not loop: break
        time.sleep(loop)

if __name__ == '__main__':
    main()
