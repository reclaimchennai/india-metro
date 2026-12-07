"""
Bengaluru Metro (BMRCL) ridership, day by day: the figures BMRCL's ridership page
(english.bmrc.co.in/ridership/) shows for the previous day — total passengers and the split by
ticket kind — read from the same API the page calls. Each day is kept once (a later reading of a
day replaces the earlier one); the page only ever shows one day, so the history builds up here.

The API key is the one the page itself ships in its script; if BMRCL changes it, it is read again
from the page.

usage: python3 -u scripts/bmrcl_ridership.py <out.json> [--loop SECONDS]
"""
import json, os, re, sys, time, urllib.request
from datetime import datetime, timezone, timedelta

PAGE = 'https://english.bmrc.co.in/ridership/'
API = 'https://english.bmrc.co.in:8282/api/users/getridership'
IST = timezone(timedelta(hours=5, minutes=30))
UA = {'User-Agent': 'india-metro (metro.reclaimchennai.city)'}
key = '7a3ac55ef3482d34682eb75d52b44f44'

# API field → our name (all counts of passengers that day)
FIELDS = {
    'TotalPassengers': 'total', 'Tokens': 'tokens', 'TotalSmartCards': 'smartCards', 'StoredValueCard': 'storedValueCard',
    'OneDayPass': 'pass1Day', 'ThreeDayPass': 'pass3Day', 'FiveDayPass': 'pass5Day', 'TotalNCMC': 'ncmc', 'GroupTicket': 'group',
    'TotalQR': 'qr', 'QRNammaMetro': 'qrNammaMetro', 'QRWhatsApp': 'qrWhatsApp', 'QRPaytm': 'qrPaytm', 'ONDC': 'qrOndc',
}


def get(url, headers=None):
    req = urllib.request.Request(url, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def refresh_key():
    """The page's own script carries the key (API_KEY = "…")."""
    global key
    html = get(PAGE).decode('utf-8', 'ignore')
    js = re.search(r'/_next/static/chunks/pages/ridership\.js[^"]*', html)
    if not js:
        raise RuntimeError('ridership script not found on the page')
    m = re.search(r'API_KEY\s*=\s*\\?"([0-9a-f]{32})', get('https://english.bmrc.co.in' + js.group(0)).decode('utf-8', 'ignore'))
    if not m:
        raise RuntimeError('API key not found in the page script')
    key = m.group(1)


def reading():
    for attempt in (0, 1):
        try:
            doc = json.loads(get(API, {'Accept': 'application/json', 'Authorization': f'Bearer {key}'}))
            return doc['results'][0]
        except urllib.error.HTTPError as e:
            if e.code in (401, 403) and attempt == 0:
                refresh_key()
                continue
            raise


def round_once(out):
    r = reading()
    d = datetime.strptime(r['RidershipDate'], '%d-%m-%Y').date().isoformat()
    day = {'date': d, **{ours: int(r[theirs]) for theirs, ours in FIELDS.items() if r.get(theirs) is not None}}
    days = {}
    if os.path.exists(out):
        try:
            days = {x['date']: x for x in json.load(open(out)).get('days', [])}
        except Exception:
            days = {}
    days[d] = day
    doc = {
        'fetchedAt': datetime.now(IST).isoformat(timespec='seconds'),
        'source': 'BMRCL ridership page (english.bmrc.co.in/ridership/), previous day\'s figures',
        'url': PAGE,
        'note': 'Passengers by ticket kind as BMRCL publishes them each day; total = all ticket kinds.',
        'days': [days[k] for k in sorted(days)],
    }
    tmp = out + '.tmp'
    json.dump(doc, open(tmp, 'w'), separators=(',', ':'))
    os.replace(tmp, out)
    print(doc['fetchedAt'], len(doc['days']), 'days; latest', d, day.get('total'), flush=True)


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
