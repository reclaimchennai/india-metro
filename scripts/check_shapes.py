#!/usr/bin/env python3
"""Checks that the shapes of an exported GTFS feed are real track, not station-to-station chords.

    python3 scripts/check_shapes.py FEED_DIR [FEED_DIR ...] [--json OUT.json]

FEED_DIR is one city's folder as scripts/gtfs_export.ts writes it (its name is the city id). Fails (exit 1) when
- a shape has a hop between consecutive points longer than HOP_M. Neighbouring stations are never closer than about
  410 m (Mumbai Monorail, GTB Nagar–Wadala Depot) and scripts/osm_tracks.py leaves no gap over 200 m along a track, so
  a hop over 400 m can only be a chord drawn between two stations (or a hole in the track);
- a shape has no more points than its trip has stops (nothing but chords);
- a stop is more than STOP_M from the shape of a trip that calls there, or from the track either side of it (the
  export puts each station on the shape as a point of its own, which would hide a track that runs somewhere else:
  the stop is measured against the line between the shape points before and after it);
- a shape is shorter than the straight lines between its stops, or more than CHORD_HI times as long;
- a shape's length is outside LEN_LO–LEN_HI of the app's own distance along the same stations (City.segments; mostly
  estimates of 1.12 × the straight line, so the band is wide; every shape outside 0.9–1.15 is printed). Where the
  app's distances are themselves known to be off, APP_KM_OFF gives the route its own band and says why, on every run.
Trips without a shape are counted per route and printed, not failed: a pattern over a hop OpenStreetMap has no track
for gets no shape at all.
"""
import collections, csv, heapq, json, math, os, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOP_M, STOP_M, LEN_LO, LEN_HI, CHORD_HI = 400, 150, 0.8, 1.3, 1.6
# (city, route) → (low, high, why): routes whose distances in the app are off, not the track
APP_KM_OFF = {
    ('chennai', 'green'): (0.8, 1.55, "the app's distances add up to 15.97 km from Central to St. Thomas Mount, a line of 22 km (CMRL); the shape is 21.2 km"),
}


def hav(a, b):
    p = math.pi / 180
    h = math.sin((b[0] - a[0]) * p / 2) ** 2 + math.cos(a[0] * p) * math.cos(b[0] * p) * math.sin((b[1] - a[1]) * p / 2) ** 2
    return 12742000 * math.asin(math.sqrt(h))


def to_line(p, pts):
    """Metres from p to the polyline pts."""
    if not pts:
        return float('inf')
    kx, ky = math.cos(math.radians(p[0])) * 111320, 110570
    px, py = p[1] * kx, p[0] * ky
    best = float('inf')
    xy = [(q[1] * kx, q[0] * ky) for q in pts]
    if len(xy) == 1:
        return math.hypot(px - xy[0][0], py - xy[0][1])
    for (ax, ay), (bx, by) in zip(xy, xy[1:]):
        dx, dy = bx - ax, by - ay
        L = dx * dx + dy * dy
        t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L)) if L else 0
        best = min(best, math.hypot(px - ax - t * dx, py - ay - t * dy))
    return best


def beside(p, pts):
    """Metres from a stop to the track either side of it. The export puts each station on its shape as a point of its
    own, so the shape always passes through the stop; what tells whether the track does is how far that point stands
    off the line between the shape points before and after it (at an end of the shape: off the line the last two
    track points run along)."""
    k = min(range(len(pts)), key=lambda i: hav(p, pts[i]))
    if hav(p, pts[k]) > 1:
        return to_line(p, pts)
    before = [q for q in pts[:k] if hav(q, p) > 1]
    after = [q for q in pts[k + 1:] if hav(q, p) > 1]
    if before and after:
        return to_line(p, [before[-1], after[0]])
    side = before[::-1] if before else after
    if len(side) < 2:
        return hav(p, side[0]) if side else 0
    # the line through the two nearest track points, carried on past them
    (ay, ax), (by, bx) = side[1], side[0]
    kx, ky = math.cos(math.radians(p[0])) * 111320, 110570
    dx, dy = (bx - ax) * kx, (by - ay) * ky
    L = math.hypot(dx, dy)
    if not L:
        return hav(p, side[0])
    t = ((p[1] - ax) * kx * dx + (p[0] - ay) * ky * dy) / (L * L)
    if t < 1:
        return hav(p, side[0])                                   # the stop lies back along the track it should be past
    return abs((p[1] - ax) * kx * dy - (p[0] - ay) * ky * dx) / L


def rows(d, name):
    f = os.path.join(d, name)
    return list(csv.DictReader(open(f, encoding='utf-8'))) if os.path.exists(f) else []


def app_km():
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'hops.json')
        subprocess.run(['npx', 'tsx', 'scripts/track_hops.ts', f], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
        return json.load(open(f))


def between(adj, a, b):
    """App km from station a to b along the lines (a pattern may run through a station it does not call at)."""
    dist, heap = {a: 0}, [(0, a)]
    while heap:
        d, n = heapq.heappop(heap)
        if n == b:
            return d
        if d > dist.get(n, 1e9):
            continue
        for m, w in adj.get(n, {}).items():
            if d + w < dist.get(m, 1e9):
                dist[m] = d + w
                heapq.heappush(heap, (d + w, m))
    return None


def check(d, hops):
    city = os.path.basename(os.path.normpath(d))
    if not os.path.exists(os.path.join(d, 'trips.txt')):
        sys.exit(f'{d}: no feed there')
    stops = {r['stop_id']: r for r in rows(d, 'stops.txt')}
    geo = {k: (float(r['stop_lat']), float(r['stop_lon'])) for k, r in stops.items() if r.get('stop_lat')}
    # a line's platforms at an interchange are a stop of their own, 'station:line', with or without a parent
    station = lambda s: stops[s].get('parent_station') or s.split(':')[0]
    shapes = collections.defaultdict(list)
    for r in rows(d, 'shapes.txt'):
        shapes[r['shape_id']].append((int(r['shape_pt_sequence']), float(r['shape_pt_lat']), float(r['shape_pt_lon'])))
    shapes = {k: [(la, lo) for _, la, lo in sorted(v)] for k, v in shapes.items()}
    trips = rows(d, 'trips.txt')
    calls = collections.defaultdict(list)
    for r in rows(d, 'stop_times.txt'):
        calls[r['trip_id']].append((int(r['stop_sequence']), r['stop_id']))
    adj = collections.defaultdict(dict)
    for k, h in hops.get(city, {}).get('hops', {}).items():
        a, b = k.split('|')
        if h['km']:
            adj[a][b] = adj[b][a] = h['km']
    errs, notes = [], []
    bare = collections.Counter()
    seen = {}                                                    # shape → its stop pattern, checked once
    for t in trips:
        if not t.get('shape_id'):
            bare[t['route_id']] += 1
            continue
        pat = tuple(s for _, s in sorted(calls[t['trip_id']]))
        seen.setdefault(t['shape_id'], (t['route_id'], pat))
    out = {'city': city, 'shapes': len(seen), 'trips': len(trips), 'no_shape': dict(bare), 'max_hop': 0, 'max_stop': 0, 'max_track': 0, 'ratio': []}
    for sid, (route, pat) in sorted(seen.items()):
        pts = shapes.get(sid)
        if not pts:
            errs.append(f'{sid}: trips name a shape that shapes.txt lacks')
            continue
        hop = max(hav(p, q) for p, q in zip(pts, pts[1:]))
        out['max_hop'] = max(out['max_hop'], hop)
        if hop > HOP_M:
            errs.append(f'{sid} ({route}): a hop of {hop:.0f} m between consecutive points')
        if len(pts) <= len(pat):
            errs.append(f'{sid} ({route}): {len(pts)} points for {len(pat)} stops, chords only')
        for s in pat:
            if s not in geo:
                continue
            a, b = to_line(geo[s], pts), beside(geo[s], pts)
            out['max_stop'], out['max_track'] = max(out['max_stop'], a), max(out['max_track'], b)
            if a > STOP_M:
                errs.append(f'{sid} ({route}): stop {s} is {a:.0f} m from the shape')
            elif b > STOP_M:
                errs.append(f'{sid} ({route}): stop {s} is {b:.0f} m from the track')
        km = sum(hav(p, q) for p, q in zip(pts, pts[1:])) / 1000
        chord = sum(hav(geo[x], geo[y]) for x, y in zip(pat, pat[1:]) if x in geo and y in geo) / 1000
        if chord and not 0.995 <= km / chord <= CHORD_HI:
            errs.append(f'{sid} ({route}): {km:.2f} km of shape for {chord:.2f} km in straight lines between its stops ({km / chord:.2f})')
        lo, hi, why = APP_KM_OFF.get((city, route), (LEN_LO, LEN_HI, None))
        legs = [between(adj, station(a), station(b)) for a, b in zip(pat, pat[1:])]
        if adj and all(x is not None for x in legs) and sum(legs) > 0:
            r = km / sum(legs)
            out['ratio'].append(r)
            if not lo <= r <= hi:
                errs.append(f'{sid} ({route}): {km:.2f} km of shape for {sum(legs):.2f} km in the app ({r:.2f})')
            elif not 0.9 <= r <= 1.15:
                notes.append(f'{sid} ({route}): {km:.2f} km of shape for {sum(legs):.2f} km in the app ({r:.2f})' + (f'; {why}' if why and not LEN_LO <= r <= LEN_HI else ''))
        elif adj:
            notes.append(f'{sid} ({route}): no app distance for this pattern')
    r = out['ratio']
    print(f"{city}: {out['shapes']} shapes; longest hop {out['max_hop']:.0f} m; stop to shape ≤ {out['max_stop']:.0f} m, to track ≤ {out['max_track']:.0f} m"
          + (f"; shape km / app km {min(r):.2f}–{max(r):.2f}" if r else '')
          + (f"; trips without a shape: {sum(bare.values())} of {len(trips)} ({', '.join(f'{k} {v}' for k, v in sorted(bare.items()))})" if bare else ''))
    for n in notes:
        print('  note:', n)
    for e in errs[:12]:
        print('  FAIL:', e)
    if len(errs) > 12:
        print(f'  … and {len(errs) - 12} more')
    out['ratio'] = [round(min(r), 3), round(max(r), 3)] if r else None
    out['errors'], out['notes'] = errs, notes
    return out


if __name__ == '__main__':
    args = sys.argv[1:]
    js = None
    if '--json' in args:
        k = args.index('--json'); js = args[k + 1]; args = args[:k] + args[k + 2:]
    if not args:
        sys.exit(__doc__)
    hops = app_km()
    res = [check(d, hops) for d in args]
    if js:
        json.dump(res, open(js, 'w'), indent=1)
    bad = sum(len(r['errors']) for r in res)
    print(f"{'FAIL' if bad else 'OK'}: {len(res)} feeds, {sum(r['shapes'] for r in res)} shapes, {bad} failures, {sum(sum(r['no_shape'].values()) for r in res)} trips without a shape")
    sys.exit(1 if bad else 0)
