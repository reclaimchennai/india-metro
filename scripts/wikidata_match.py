"""
Match Wikidata metro stations (scripts/data/wikidata/stations.json) to our stations by
distance and name; writes scripts/data/wikidata/match.json {city: {station id: qid}}.
"""
import difflib, json, math, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
wd = json.load(open(os.path.join(ROOT, 'scripts/data/wikidata/stations.json')))
ours = json.load(open(os.path.join(ROOT, 'scripts/data/fares/stations.json')))
norm = lambda s: re.sub(r'\b(metro|station|stn|rapid|namo bharat|rrts)\b|[^a-z0-9 ]', ' ', s.lower()).split()


def km(a, b):
    return math.hypot((a[0] - b[0]) * 111, (a[1] - b[1]) * 111 * math.cos(math.radians(a[0])))


out, unmatched = {}, {}
for city, sts in ours.items():
    cands = [w for w in wd if w.get('geo')]
    used = {}
    for sid, s in sts.items():
        if not s.get('geo'): continue
        names = [' '.join(norm(n)) for n in [s['en'], *(s.get('alias') or [])]]
        best, bscore = None, 0
        for w in cands:
            d = km(s['geo'], w['geo'])
            if d > 1.2: continue
            nm = ' '.join(norm(w['labels'].get('en', '')))
            sim = max(max(difflib.SequenceMatcher(None, n, nm).ratio(), 0.8 if n and nm and (n in nm or nm in n) else 0) for n in names)
            score = sim - d * 0.35
            if score > bscore: best, bscore = w, score
        if best and bscore > 0.45:
            if best['qid'] in used and used[best['qid']][1] >= bscore: continue
            if best['qid'] in used: out[city].pop(used[best['qid']][0], None)
            out.setdefault(city, {})[sid] = best['qid']; used[best['qid']] = (sid, bscore)
    unmatched[city] = [sid for sid in sts if sid not in out.get(city, {})]
json.dump(out, open(os.path.join(ROOT, 'scripts/data/wikidata/match.json'), 'w'), indent=1)
for c in ours:
    print(f'{c:10s} {len(out.get(c, {})):4d}/{len(ours[c]):4d} matched; unmatched e.g. {unmatched[c][:6]}')
