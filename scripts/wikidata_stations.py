"""
Every metro station in India on Wikidata (instance of metro station, country India):
labels in Indian languages, coordinates, opening date, lines, image, OpenStreetMap ids.
Writes scripts/data/wikidata/stations.json.  Data: Wikidata, CC0.
"""
import json, os, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LANGS = ['en', 'ta', 'hi', 'kn', 'ml', 'te', 'bn', 'mr', 'gu', 'pa', 'ur', 'or', 'as']
q = """
SELECT ?s ?coord ?opened ?line ?lineLabel ?system ?systemLabel ?image ?osmNode ?osmWay ?osmRel ?code %s WHERE {
  ?s wdt:P31/wdt:P279* wd:Q928830; wdt:P17 wd:Q668.
  OPTIONAL { ?s wdt:P625 ?coord }
  OPTIONAL { ?s wdt:P1619 ?opened }
  OPTIONAL { ?s wdt:P81 ?line. OPTIONAL { ?line wdt:P361|wdt:P16 ?system } }
  OPTIONAL { ?s wdt:P18 ?image }
  OPTIONAL { ?s wdt:P11693 ?osmNode }
  OPTIONAL { ?s wdt:P10689 ?osmWay }
  OPTIONAL { ?s wdt:P402 ?osmRel }
  OPTIONAL { ?s wdt:P296 ?code }
  %s
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". ?line rdfs:label ?lineLabel. ?system rdfs:label ?systemLabel. }
}""" % (' '.join(f'?l_{l}' for l in LANGS), '\n  '.join(f'OPTIONAL {{ ?s rdfs:label ?l_{l} FILTER(LANG(?l_{l}) = "{l}") }}' for l in LANGS))
url = 'https://query.wikidata.org/sparql?' + urllib.parse.urlencode({'query': q, 'format': 'json'})
req = urllib.request.Request(url, headers={'User-Agent': 'india-metro-map-dev/0.2 (metro.reclaimchennai.city; data build)', 'Accept': 'application/sparql-results+json'})
rows = json.load(urllib.request.urlopen(req, timeout=180))['results']['bindings']
out = {}
for r in rows:
    v = lambda k: r.get(k, {}).get('value')
    qid = v('s').rsplit('/', 1)[-1]
    st = out.setdefault(qid, {'qid': qid, 'labels': {}, 'lines': {}, 'systems': {}})
    for l in LANGS:
        if v(f'l_{l}'): st['labels'][l] = v(f'l_{l}')
    if v('coord'):
        lon, lat = v('coord').replace('Point(', '').rstrip(')').split()
        st['geo'] = [round(float(lat), 6), round(float(lon), 6)]
    if v('opened'): st['opened'] = min(st.get('opened', '9999'), v('opened')[:10])
    if v('line'): st['lines'][v('line').rsplit('/', 1)[-1]] = v('lineLabel')
    if v('system'): st['systems'][v('system').rsplit('/', 1)[-1]] = v('systemLabel')
    if v('image'): st['image'] = v('image')
    for k in ('osmNode', 'osmWay', 'osmRel', 'code'):
        if v(k): st[k] = v(k)
os.makedirs(os.path.join(ROOT, 'scripts/data/wikidata'), exist_ok=True)
json.dump(sorted(out.values(), key=lambda x: x['qid']), open(os.path.join(ROOT, 'scripts/data/wikidata/stations.json'), 'w'), ensure_ascii=False, indent=0)
print(len(out), 'stations;', sum('osmNode' in s for s in out.values()), 'with OSM node;', sum('opened' in s for s in out.values()), 'with opening date')
