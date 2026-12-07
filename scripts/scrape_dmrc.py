#!/usr/bin/env python3
"""Track DMRC service notices (https://delhimetrorail.com/view-all).

Reads the notices list from DMRC's public API, opens every recent
service-related notice, and extracts station closures: the station list, the
kind of closure (entry/exit only vs. no stopping), stations where interchange
is withdrawn, and the time window (later revisions extend or end it).

Writes a JSON feed the app reads at /service/delhi.json. Station *names* are
emitted as published; the app resolves them against its own names/aliases.

usage: python3 scripts/scrape_dmrc.py OUT.json [--days 14] [--loop SECONDS]
Standard library only.
"""
import argparse, html, json, re, sys, time, urllib.request
from datetime import datetime, timedelta, timezone

API = 'https://backend.delhimetrorail.com/api/v2/en'
SITE = 'https://delhimetrorail.com'
IST = timezone(timedelta(hours=5, minutes=30))
HEADERS = {
    'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 india-metro-service-tracker',
    'Origin': SITE, 'Referer': SITE + '/', 'Accept': 'application/json',
}
SERVICE_WORDS = re.compile(r'service|advisory|closure|closed|alert|update|disruption|suspend', re.I)
MONTHS = {m: i for i, m in enumerate(['january', 'february', 'march', 'april', 'may', 'june', 'july',
                                      'august', 'september', 'october', 'november', 'december'], 1)}


def get(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode('utf-8'))


def plain(htm):
    t = re.sub(r'<(br|/p|/li|/h\d|/div)\s*/?>', '\n', htm, flags=re.I)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', t))
    return re.sub(r'[ \t\xa0]+', ' ', t).strip()


def when(clock, day, month, year):
    """'09:00 PM', '9', 'October', 2026 → ISO datetime in IST."""
    m = MONTHS.get(month.lower().strip('.,'))
    if not m:
        return None
    hh, mm, ap = re.match(r'(\d{1,2}):(\d{2})\s*([AP]M)', clock, re.I).groups()
    h = int(hh) % 12 + (12 if ap.upper() == 'PM' else 0)
    return datetime(int(year), m, int(day), h, int(mm), tzinfo=IST).isoformat()


def numbered_list(text):
    """Station names from a '1. A 2. B 3. C' list, keeping only a 1..n run."""
    flat = re.sub(r'\s+', ' ', text)
    hits = list(re.finditer(r'(?:(?<=\s)|^)(\d{1,3})\.\s+(?=[A-Z])', flat))
    names, expect = [], 1
    for i, m in enumerate(hits):
        if int(m.group(1)) != expect:
            continue
        end = hits[i + 1].start() if i + 1 < len(hits) else len(flat)
        name = flat[m.end():end]
        name = re.split(r'\s+(?:Note|However|Further|\*)\b|[.;]\s', name)[0].strip(' .,*')
        if 1 <= len(name) <= 60:
            names.append(name)
            expect += 1
    return names


def parse(notice, text):
    year = int(notice['date'][:4])
    out = {'stations': numbered_list(text)}
    low = text.lower()
    # "Entry and exit gates of all Metro Stations … are now open" (DMRC, 10.10.2026)
    reopened = re.search(r'\b(re-?opened|resumed|restored|normal services?|(?:are|is|have been|has been) (?:now )?(?:re-?)?open(?:ed)?)\b', low)
    closing = re.search(r'\b(closed|closure|will not stop|skip|remain shut|not be available)\b', low)
    if reopened and not closing and not out['stations']:
        out['kind'] = 'reopen'
        return out
    if not closing:
        out['kind'] = 'info'
        return out
    out['kind'] = 'closure'
    out['mode'] = 'entry' if 'entry and exit' in low or 'entry/exit' in low else 'skip'
    m = re.search(r'from (\d{1,2}:\d{2}\s*[AP]M) on (\d{1,2})(?:st|nd|rd|th)? (\w+),? (\d{4})', text, re.I)
    if m:
        out['from'] = when(*m.groups())
    untils = [when(*g) for g in re.findall(r'till (\d{1,2}:\d{2}\s*[AP]M) on (\d{1,2})(?:st|nd|rd|th)? (\w+),? (\d{4})', text, re.I)]
    untils += [when(c, d, mo, year) for c, d, mo in re.findall(r'till (\d{1,2}:\d{2}\s*[AP]M) tonight \((\d{1,2})(?:st|nd|rd|th)? (\w+)\)', text, re.I)]
    untils = [u for u in untils if u]
    if untils:
        out['until'] = max(untils)  # later notes in the same notice extend the window
    elif 'further notice' in low:
        out['until'] = None
    ex = re.search(r'interchange facility will remain available at all the concerned metro stations except ([^.]+?)(?: metro station| stations?)?\.', text, re.I)
    if ex:
        out['noInterchange'] = [s.strip() for s in re.split(r',| and ', re.sub(r'\bmetro stations?\b', '', ex.group(1), flags=re.I)) if s.strip()]
    n = re.search(r'\bthe (\d+) metro stations\b', low)
    if n:
        out['count'] = int(n.group(1))
    return out


def scrape(days, previous=None):
    notices = get(API + '/passengers/notification/')
    # when each (notice, text) was first seen: DMRC edits notices in place
    seen = {f"{p['id']}|{hash_text(p.get('text', ''))}": p.get('seenAt') for p in (previous or {}).get('notices', []) if p.get('seenAt')}
    now = datetime.now(IST).isoformat(timespec='seconds')
    cutoff = (datetime.now(IST) - timedelta(days=days)).date().isoformat()
    feed = []
    for n in sorted(notices, key=lambda x: (x.get('date') or '', x.get('id') or 0)):
        if (n.get('date') or '') < cutoff or not SERVICE_WORDS.search(n.get('title', '')):
            continue
        url = n.get('link_to_outside_url') or ''
        item = {'id': n['id'], 'title': n['title'].strip(), 'date': n['date'], 'url': url}
        slug = re.search(r'/pages/en/(?!pressrelease)([\w-]+)/?$', url)
        if slug:
            try:
                pages = get(f"{API}/corporate/{slug.group(1)}")
                page = pages[0] if isinstance(pages, list) else pages
                text = plain(page.get('content', ''))
                item['text'] = text[:4000]
                item.update(parse(n, text))
            except Exception as e:  # keep the notice even if its page fails
                item['error'] = str(e)[:200]
        item['seenAt'] = seen.get(f"{item['id']}|{hash_text(item.get('text', ''))}", now)
        feed.append(item)

    # A notice that only refers to "the N Metro stations" revises the latest
    # earlier closure: inherit its station list, keep its own window.
    for i, it in enumerate(feed):
        if it.get('kind') == 'closure' and not it.get('stations'):
            prev = next((p for p in reversed(feed[:i]) if p.get('kind') == 'closure' and p.get('stations')), None)
            if prev:
                it['stations'] = prev['stations']
                it['mode'] = prev.get('mode')  # a revision changes the window, not the kind
                it.setdefault('from', prev.get('from'))
                it.setdefault('noInterchange', prev.get('noInterchange'))
                it['revises'] = prev['id']
        if it.get('kind') == 'reopen':
            # Reopen notices carry no time: they take effect when first published,
            # which is when this scraper first saw them (kept across runs in seenAt).
            at = it['seenAt']
            for p in feed[:i] + feed[i + 1:]:
                if p.get('kind') == 'closure' and p['date'] <= it['date'] and (p.get('until') is None or p['until'] > at):
                    p['until'] = at
                    p['endedBy'] = it['id']
    return {
        'operator': 'DMRC',
        'source': SITE + '/view-all',
        'fetchedAt': datetime.now(IST).isoformat(timespec='seconds'),
        'notices': list(reversed(feed)),
    }


def hash_text(t):
    import hashlib
    return hashlib.sha1(t.encode('utf-8')).hexdigest()[:12]


def write(path, days):
    try:
        with open(path, encoding='utf-8') as f:
            previous = json.load(f)
    except Exception:
        previous = None
    feed = scrape(days, previous)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(feed, f, ensure_ascii=False, indent=1)
    import os
    os.replace(tmp, path)  # atomic: the web server never sees a half-written file
    closures = [(n['id'], len(n.get('stations', [])), n.get('until')) for n in feed['notices'] if n.get('kind') == 'closure']
    print(f"{feed['fetchedAt']} {len(feed['notices'])} notices, closures {closures}", flush=True)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('out')
    ap.add_argument('--days', type=int, default=14)
    ap.add_argument('--loop', type=int, default=0, help='re-scrape every N seconds')
    a = ap.parse_args()
    while True:
        try:
            write(a.out, a.days)
        except Exception as e:
            print('scrape failed:', e, file=sys.stderr, flush=True)
        if not a.loop:
            break
        time.sleep(a.loop)
