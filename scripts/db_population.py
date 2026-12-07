"""Population figures for the analysis dashboard (/db) -> public/db/population.json

usage: ~/Desktop/projects/popdense/venv/bin/python scripts/db_population.py

- Projected population 2021-2031 of each metro city's Census-2011 districts:
  Dhar (2022), IIPS district projections, via ~/Desktop/projects/population
  (web/data/districts.json); district areas from its web/geo/districts.json.
- Residents within 800 m of stations (open / all): WorldPop 2020 1 km
  (~/Desktop/projects/popdense/data/raw/worldpop), scaled to 2026 by the
  districts' projected growth 2020->2026; cells split into 125 m sub-cells.
- Chennai also from GHSL 2025 100 m (builder-data/chennai/pop.bin.gz).
"""
import gzip, json, math, os
import numpy as np, rasterio
from rasterio.windows import from_bounds

HOME = os.path.expanduser('~/Desktop/projects')
net = json.load(open('public/db/network.json'))
dist = json.load(open(f'{HOME}/population/web/data/districts.json'))
Y0 = dist['y0']
geo = json.load(open(f'{HOME}/population/web/geo/districts.json'))

DISTRICTS = {
    'chennai': [603, 602, 604], 'delhi': [90, 91, 92, 93, 94, 95, 96, 97, 98, 86, 88, 140, 141],
    'bengaluru': [572], 'mumbai': [519, 518, 517], 'pune': [521], 'kolkata': [342, 341, 337, 343],
    'hyderabad': [536, 537], 'ahmedabad': [474, 473], 'lucknow': [157], 'kochi': [595], 'jaipur': [110],
    'nagpur': [505], 'kanpur': [164], 'agra': [146], 'meerut': [138], 'patna': [230], 'bhopal': [444],
    'indore': [439], 'surat': [492],
}

def area_km2(coords):
    tot = 0
    for poly in coords:
        ring = poly[0]
        lat0 = sum(p[1] for p in ring) / len(ring)
        kx, ky = 111.32 * math.cos(math.radians(lat0)), 110.57
        a = sum(ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1] for i in range(len(ring) - 1))
        tot += abs(a) / 2 * kx * ky
    return tot
AREA = {}
for f in geo['features']:
    g = f['geometry']
    AREA[f['properties']['c']] = area_km2([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'])

def pop(code, year):
    d = dist['d'][str(code)]
    i = year - Y0
    return sum(d['m'][i]) + sum(d['f'][i])

wp = rasterio.open(f'{HOME}/popdense/data/raw/worldpop/ind_ppp_2020_1km_Aggregated.tif')
F = 8  # sub-cells per cell side

def catchment(stations, r_m=800):
    """People (WorldPop 2020) within r of any of the stations, and of each one."""
    if not stations:
        return 0.0, {}
    lats = [s[1] for s in stations]; lons = [s[2] for s in stations]
    pad = 0.02
    win = from_bounds(min(lons) - pad, min(lats) - pad, max(lons) + pad, max(lats) + pad, wp.transform)
    arr = wp.read(1, window=win, boundless=True, fill_value=0).astype('float64')
    arr[arr < 0] = 0
    t = wp.window_transform(win)
    h, w = arr.shape
    sub = np.repeat(np.repeat(arr / (F * F), F, axis=0), F, axis=1)
    xs = t.c + (np.arange(w * F) + 0.5) * t.a / F
    ys = t.f + (np.arange(h * F) + 0.5) * t.e / F
    X, Y = np.meshgrid(xs, ys)
    union = np.zeros(sub.shape, bool)
    each = {}
    for sid, la, lo in stations:
        kx = 111320 * math.cos(math.radians(la))
        m = ((X - lo) * kx) ** 2 + ((Y - la) * 110570) ** 2 <= r_m * r_m
        union |= m
        each[sid] = float(sub[m].sum())
    return float(sub[union].sum()), each

out = {'source': {
    'projection': 'Dhar M. (2022), Projection of district-level annual population by age and sex 2012-2031, IIPS (via the District Demographics of India project)',
    'catchment': 'WorldPop 2020 1 km (unconstrained), scaled to 2026 by projected district growth; residents within 800 m of a station',
    'chennai_ghsl': 'GHSL GHS-POP-E2025 100 m (European Commission JRC)',
}, 'cities': {}}

for c in net['cities']:
    cid = c['id']; codes = DISTRICTS[cid]
    years = {y: sum(pop(k, y) for k in codes) for y in range(2021, 2032)}
    area = sum(AREA[k] for k in codes)
    growth = years[2026] / sum(pop(k, 2020) for k in codes)
    # station status: open if any open edge touches it
    status = {}
    for l in c['lines']:
        for e in l['edges']:
            for s in (e['a'], e['b']):
                if e['status'] == 'open' or s not in status: status[s] = 'open' if e['status'] == 'open' else status.get(s, e['status'])
    st_all = [(sid, s['geo'][0], s['geo'][1]) for sid, s in c['stations'].items() if s['geo']]
    st_open = [x for x in st_all if status.get(x[0]) == 'open']
    cov_open, _ = catchment(st_open)
    cov_all, each = catchment(st_all)
    out['cities'][cid] = {
        'districts': [dist['d'][str(k)]['n'] for k in codes],
        'districtAreaKm2': round(area, 1),
        'pop': {str(y): round(v) for y, v in years.items()},
        'growth2020to2026': round(growth, 4),
        'within800': {'open': round(cov_open * growth), 'all': round(cov_all * growth)},
        'stationCatchment': {k: round(v * growth) for k, v in each.items()},
    }
    print(cid, years[2026], round(area), round(cov_open * growth), round(cov_all * growth))

# Chennai at 100 m (GHSL 2025)
man = json.load(open('builder-data/chennai/manifest.json'))['grid']
g = np.frombuffer(gzip.decompress(open('builder-data/chennai/pop.bin.gz', 'rb').read()), dtype='<u2').reshape(man['height'], man['width']).astype('float64')
W, S, E, N = man['bbox']; cd = man['cellDeg']
xs = W + (np.arange(man['width']) + 0.5) * cd; ys = N - (np.arange(man['height']) + 0.5) * cd
X, Y = np.meshgrid(xs, ys)
chn = next(c for c in net['cities'] if c['id'] == 'chennai')
def ghsl(stations):
    m = np.zeros(g.shape, bool)
    for _, la, lo in stations:
        m |= ((X - lo) * 111320 * math.cos(math.radians(la))) ** 2 + ((Y - la) * 110570) ** 2 <= 800 ** 2
    return float(g[m].sum())
status = {}
for l in chn['lines']:
    for e in l['edges']:
        for s in (e['a'], e['b']):
            if e['status'] == 'open': status[s] = 'open'
st = [(sid, s['geo'][0], s['geo'][1]) for sid, s in chn['stations'].items() if s['geo']]
out['chennaiGhsl'] = {'metroAreaBox': round(float(g.sum())), 'within800Open': round(ghsl([x for x in st if status.get(x[0]) == 'open'])), 'within800All': round(ghsl(st))}
print('chennai ghsl', out['chennaiGhsl'])
json.dump(out, open('public/db/population.json', 'w'), separators=(',', ':'))
