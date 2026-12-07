"""
Every Chennai Metro station's information page (chennaimetrorail.org/station-information/…):
entrances with the places they lead to and their access (wheelchair, stairs, lift,
escalator), platforms and where they go, every lift and escalator with the floors it
joins and where it is, station facilities, last-mile links, parking and the nearest
hospital, police and fire station. Writes scripts/data/cmrl_stations.json.

Run:  python3 scripts/cmrl_stations.py      (one page a second; pages are cached in scripts/data/cmrl_pages/)
"""
import html, json, os, re, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'scripts', 'data', 'cmrl_pages')
OUT = os.path.join(ROOT, 'scripts', 'data', 'cmrl_stations.json')
UA = {'User-Agent': 'Mozilla/5.0 (metro.reclaimchennai.city station data)'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        return r.read().decode('utf-8', 'replace')


def text(s):
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', s)).split())


def section(page, sid):
    m = re.search(rf'id="{sid}"(.*?)(?=<div class="[a-z-]+" id="|<footer|$)', page, re.S)
    return m.group(1) if m else ''


def parse(page, url):
    st = {'url': url}
    t = re.search(r'<title>([^<]*?) - Chennai Metro', page)
    if t: st['name'] = html.unescape(t.group(1)).strip()
    cd = re.search(r'-\s*([A-Z]{3})\s*(?:<|\|)', re.sub(r'<[^>]+>', '|', page[max(0, page.find('Station No :') - 600):page.find('Station No :')]))
    if cd: st['code'] = cd.group(1)
    ph = re.search(r'Station No :\s*</[^>]+>\s*(?:<[^>]+>\s*)*([0-9 ]{8,})', page)
    if ph: st['phone'] = ph.group(1).strip()
    mp = re.search(r'!2d([0-9.]+)!3d([0-9.]+)', page)
    if mp: st['geo'] = [float(mp.group(2)), float(mp.group(1))]

    ent = section(page, 'entrances')
    st['entrances'] = []
    for blk in re.split(r'<div class="row separator">', ent)[1:]:
        b = re.search(r'<h4 class="badge">\s*([A-Z])\s*<span>\s*([0-9A-Za-z]*)\s*</span>', blk)
        if not b: continue
        places = [text(x) for x in re.findall(r'<li>(.*?)</li>', blk.split('accessibilities')[0], re.S) if text(x) and text(x) != '-']
        icons = re.findall(r'uploads/[0-9/]+/([a-z-]+)\.png', blk.split('accessibilities')[-1])
        st['entrances'].append({'id': b.group(1) + b.group(2), 'to': places,
                                'access': sorted({{'wheel-chair': 'wheelchair'}.get(i, i) for i in icons})})

    pl = section(page, 'platforms')
    st['platforms'] = [{'no': text(a).replace('Platform No', '').strip(), 'towards': text(b).replace('Towards', '').strip()}
                       for a, b in re.findall(r'<h5>(Platform[^<]*)</h5>\s*<p>(.*?)</p>', pl, re.S)]

    le = page[page.find('Lift &amp; Escalators') if 'Lift &amp; Escalators</h3>' in page else page.find('Lift & Escalators'):]
    le = le[:le.find('id="facilities"')]
    st['lifts'] = []
    for row in re.findall(r'<tr>(.*?)</tr>', le, re.S):
        cells = [text(c) for c in re.findall(r'<td[^>]*>(.*?)</td>', row, re.S)]
        if len(cells) >= 3 and re.match(r'(Lift|Escalator)', cells[0]):
            kind, no = cells[0].split(' No ')[0].lower(), cells[0].split('No')[-1].strip()
            st['lifts'].append({'kind': kind, 'no': no, 'floors': cells[1], 'at': '' if cells[2] == '-' else cells[2]})

    fa = section(page, 'facilities')
    st['facilities'] = []
    for icon, name, where in re.findall(r'icons/([a-z]+)\.png"></div>\s*<h5>(.*?)</h5>\s*<p>(.*?)</p>', fa, re.S):
        st['facilities'].append({'name': text(name), 'available': icon == 'yes', **({'where': text(where)} if text(where) else {})})

    lm = section(page, 'lmc')
    st['lastMile'] = {text(a): text(b) == 'Yes' for a, b in re.findall(r'<h5>(.*?)</h5>\s*<p>(.*?)</p>', lm, re.S)}

    pk = section(page, 'parking')
    st['parking'] = text(pk).replace('Parking Location & Capacity', '').replace('View Realtime Data', '').strip()

    em = section(page, 'emergency')
    st['emergency'] = {}
    for lab, body in re.findall(r'<div class="left">\s*<h5>(.*?)</h5>.*?<div class="right">(.*?)</li>', em, re.S):
        items = [{'name': text(n), 'distance': text(d)} for n, d in re.findall(r'<h5>(.*?)</h5>\s*<p>(.*?)</p>', body, re.S)]
        st['emergency'][text(lab).rstrip(' :').lower()] = items
    return st


os.makedirs(CACHE, exist_ok=True)
index = get('https://chennaimetrorail.org/sitemap_index.xml')
urls = []
for sm in re.findall(r'<loc>(https://[^<]*station[^<]*)</loc>', index):
    urls += re.findall(r'<loc>([^<]+/station-information/[^<]+)</loc>', get(sm))
urls = sorted(set(urls))
out = []
for u in urls:
    slug = u.rstrip('/').split('/')[-1]
    f = os.path.join(CACHE, slug + '.html')
    if not os.path.exists(f):
        open(f, 'w').write(get(u)); time.sleep(1)
    st = {'slug': slug, **parse(open(f).read(), u)}
    if any(o.get('code') == st.get('code') and o['name'] == st['name'] for o in out):
        continue  # the site has a few pages twice ('…-2')
    out.append(st)
json.dump(out, open(OUT, 'w'), ensure_ascii=False, indent=1)
print(len(out), 'stations ->', OUT)
