import React, { useEffect, useRef, useState } from 'react';
import type { Lang } from '../core/types';
import { CITIES } from '../cities';
import { LANG_META, loc } from '../core/i18n';
import { deleteSaved, loadSaved, openDoc, savedMaps, toast, type SavedMeta } from './store';
import { docFromCity, emptyDoc, uid, type BuilderDoc } from './doc';
import { Ico } from './icons';
import { docFromHash } from './exporter';
import { cityAt } from './cityboxes';

/**
 * Start: carry on with a saved map, redesign one of India's networks, or
 * start a new one anywhere.
 */

const STATE_LANGS: Record<string, Lang[]> = {
  'Tamil Nadu': ['ta'], Puducherry: ['ta'], Kerala: ['ml'], Karnataka: ['kn'], 'Andhra Pradesh': ['te'], Telangana: ['te', 'ur'],
  Maharashtra: ['mr', 'hi'], Goa: ['mr'], Gujarat: ['gu', 'hi'], 'West Bengal': ['bn', 'hi'], Odisha: ['or'], Assam: ['as', 'bn'],
  Punjab: ['pa'], Haryana: ['hi', 'pa'], Delhi: ['hi', 'pa', 'ur'], Chandigarh: ['hi', 'pa'], 'Uttar Pradesh': ['hi', 'ur'], Bihar: ['hi', 'ur'],
  'Madhya Pradesh': ['hi'], Rajasthan: ['hi'], Jharkhand: ['hi', 'bn'], Chhattisgarh: ['hi'], Uttarakhand: ['hi'], 'Himachal Pradesh': ['hi'],
  'Jammu and Kashmir': ['ur', 'hi'], Tripura: ['bn'], Meghalaya: [], Manipur: [], Mizoram: [], Nagaland: [], Sikkim: [], 'Arunachal Pradesh': [],
};

const PICKS: { name: string; lat: number; lon: number; langs: Lang[]; local?: string }[] = [
  { name: 'Coimbatore', lat: 11.0168, lon: 76.9558, langs: ['ta'], local: 'கோயம்புத்தூர்' },
  { name: 'Madurai', lat: 9.9252, lon: 78.1198, langs: ['ta'], local: 'மதுரை' },
  { name: 'Tiruchirappalli', lat: 10.7905, lon: 78.7047, langs: ['ta'], local: 'திருச்சிராப்பள்ளி' },
  { name: 'Thiruvananthapuram', lat: 8.5241, lon: 76.9366, langs: ['ml'], local: 'തിരുവനന്തപുരം' },
  { name: 'Kozhikode', lat: 11.2588, lon: 75.7804, langs: ['ml'], local: 'കോഴിക്കോട്' },
  { name: 'Visakhapatnam', lat: 17.6868, lon: 83.2185, langs: ['te'], local: 'విశాఖపట్నం' },
  { name: 'Vijayawada', lat: 16.5062, lon: 80.648, langs: ['te'], local: 'విజయవాడ' },
  { name: 'Mysuru', lat: 12.2958, lon: 76.6394, langs: ['kn'], local: 'ಮೈಸೂರು' },
  { name: 'Guwahati', lat: 26.1445, lon: 91.7362, langs: ['as', 'bn'], local: 'গুৱাহাটী' },
  { name: 'Bhubaneswar', lat: 20.2961, lon: 85.8245, langs: ['or'], local: 'ଭୁବନେଶ୍ୱର' },
  { name: 'Chandigarh', lat: 30.7333, lon: 76.7794, langs: ['hi', 'pa'], local: 'चंडीगढ़' },
  { name: 'Ludhiana', lat: 30.901, lon: 75.8573, langs: ['pa'], local: 'ਲੁਧਿਆਣਾ' },
  { name: 'Dehradun', lat: 30.3165, lon: 78.0322, langs: ['hi'], local: 'देहरादून' },
  { name: 'Varanasi', lat: 25.3176, lon: 82.9739, langs: ['hi', 'ur'], local: 'वाराणसी' },
  { name: 'Prayagraj', lat: 25.4358, lon: 81.8463, langs: ['hi', 'ur'], local: 'प्रयागराज' },
  { name: 'Nashik', lat: 19.9975, lon: 73.7898, langs: ['mr', 'hi'], local: 'नाशिक' },
  { name: 'Vadodara', lat: 22.3072, lon: 73.1812, langs: ['gu', 'hi'], local: 'વડોદરા' },
  { name: 'Rajkot', lat: 22.3039, lon: 70.8022, langs: ['gu', 'hi'], local: 'રાજકોટ' },
  { name: 'Raipur', lat: 21.2514, lon: 81.6296, langs: ['hi'], local: 'रायपुर' },
  { name: 'Srinagar', lat: 34.0837, lon: 74.7973, langs: ['ur', 'hi'], local: 'سرینگر' },
];

interface Place { name: string; detail: string; lat: number; lon: number; langs: Lang[] }

const ago = (t: number) => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

const startNew = async (p: { name: string; lat: number; lon: number; langs: Lang[] }) => {
  const doc = emptyDoc(p.name, p.lat, p.lon, p.langs);
  // inside one of the app's cities: borrow its water, parks and landmarks for the diagram
  const near = cityAt(p.lat, p.lon);
  if (near) {
    try {
      const src = await CITIES.find((c) => c.id === near)!.load();
      doc.city.geoFeatures = structuredClone(src.geoFeatures ?? []);
      doc.city.landmarks = structuredClone(src.landmarks ?? []);
      if (!p.langs.length) doc.city.languages = [...(src.languages ?? [])];
    } catch { /* the street map still shows them */ }
  }
  openDoc(doc, { view: 'geo', tool: 'line' });
  toast('Tap the map to place your first station');
};

export const Home: React.FC = () => {
  const [saved, setSaved] = useState<SavedMeta[]>(savedMaps);
  const [loading, setLoading] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // /builder/?city=delhi opens that network straight away (links from the app)
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const id = q.get('city');
    if (q.get('tour') === '0') { try { localStorage.setItem('builder.tour', '1'); } catch { /* private */ } }
    const i = CITIES.findIndex((c) => c.id === id);
    if (i < 0) return;
    const view = q.get('view') === 'geo' ? 'geo' : 'schem';
    history.replaceState(null, '', location.pathname);
    CITIES[i].load().then((city) => openDoc(docFromCity(city), { view, panel: (q.get('panel') as never) ?? null })).catch(() => toast('Could not load that network'));
  }, []);

  // a shared link opens straight into its map (as a copy of its own)
  useEffect(() => {
    if (!location.hash.includes('m=')) return;
    docFromHash(location.hash).then((d) => {
      history.replaceState(null, '', location.pathname);
      if (d) { openDoc({ ...d, id: uid('m'), title: d.title }, { view: 'schem' }); toast('Opened from a link — it is your copy now'); }
      else toast('That link could not be opened');
    });
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return; }
    const ctl = new AbortController();
    setSearching(true);
    const id = window.setTimeout(async () => {
      try {
        const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(term)}&limit=8&lang=en`, { signal: ctl.signal });
        const j = await r.json() as { features: { properties: Record<string, string>; geometry: { coordinates: [number, number] } }[] };
        const keep = /city|town|municipality|borough|suburb|village|district|county|locality|state_district/;
        setResults(j.features.filter((f) => keep.test(f.properties.osm_value ?? '') || keep.test(f.properties.type ?? '')).map((f) => {
          const p = f.properties;
          return {
            name: p.name, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
            detail: [p.state, p.country].filter(Boolean).join(', '),
            langs: p.country === 'India' ? (STATE_LANGS[p.state] ?? ['hi']) : [],
          };
        }));
      } catch { /* aborted or offline */ }
      setSearching(false);
    }, 280);
    return () => { ctl.abort(); clearTimeout(id); };
  }, [q]);

  const openCity = async (i: number) => {
    const meta = CITIES[i];
    setLoading(meta.id);
    try {
      const city = await meta.load();
      openDoc(docFromCity(city), { view: 'schem' });
    } catch { toast('Could not load that network'); }
    setLoading(null);
  };
  const openFile = async (f: File) => {
    try {
      const d = JSON.parse(await f.text()) as BuilderDoc;
      if (d?.v !== 1 || !d.city) throw new Error('not a map');
      openDoc({ ...d, id: d.id ?? uid('m') }, { view: 'schem' });
    } catch { toast('That file is not a Metro Builder map'); }
  };

  return (
    <div className="home">
      <header className="home-head">
        <a className="home-back" href="/"><Ico name="chevron-left" size={18} />India Metro</a>
        <h1>Metro Builder</h1>
        <p>Draw a metro for any city, or redesign one of India's nineteen. Real streets underneath, a diagram generated by the rules of the great maps, and every station, line, name and colour yours to change.</p>
      </header>

      {saved.length > 0 && (
        <section>
          <h2>Your maps</h2>
          <div className="cards saved">
            {saved.map((m) => (
              <div key={m.id} className="card saved-card">
                <button type="button" className="card-main" onClick={() => { const d = loadSaved(m.id); if (d) openDoc(d, { view: 'schem' }); else toast('That map is gone from this browser'); }}>
                  <b>{m.title}</b>
                  <span>{m.lines} lines · {m.stations} stations</span>
                  <small>Edited {ago(m.updatedAt)}</small>
                </button>
                <button type="button" className="card-del" aria-label={`Delete ${m.title}`} data-tip="Delete" onClick={() => { if (confirm(`Delete “${m.title}” from this browser?`)) { deleteSaved(m.id); setSaved(savedMaps()); } }}><Ico name="trash" size={16} /></button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2>New map</h2>
        <div className="search">
          <Ico name="search" size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Any city, town or district" aria-label="Search for a city" />
          {searching && <i className="spinner" />}
        </div>
        {results.length > 0 && (
          <ul className="results">
            {results.map((r, i) => (
              <li key={i}><button type="button" onClick={() => startNew(r)}><Ico name="map-pin" size={18} /><span><b>{r.name}</b><small>{r.detail}</small></span><Ico name="chevron-right" size={16} /></button></li>
            ))}
          </ul>
        )}
        <div className="picks">
          {PICKS.map((p) => (
            <button key={p.name} type="button" className="pick" onClick={() => startNew(p)}>
              <b lang={p.langs[0]}>{p.local ?? p.name}</b><span>{p.name}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2>Redesign a real network</h2>
        <div className="cards cities">
          {CITIES.map((c, i) => {
            const local = Object.entries(c.name).find(([k]) => k !== 'en' && k !== 'hi')?.[1] ?? c.name.hi;
            const lang = Object.entries(c.name).find(([k]) => k !== 'en' && k !== 'hi')?.[0] ?? 'hi';
            return (
              <button key={c.id} type="button" className="card city" onClick={() => openCity(i)} disabled={!!loading}>
                <b>{loc(c.name, 'en')}</b>
                {local && <span lang={lang} dir={LANG_META[lang as Lang]?.rtl ? 'rtl' : undefined}>{local}</span>}
                <small>{c.agency} · {c.linesCount} lines · {c.stationsCount} stations</small>
                {loading === c.id && <i className="spinner" />}
              </button>
            );
          })}
        </div>
      </section>

      <section className="home-foot">
        <button type="button" className="btn gray" onClick={() => fileRef.current?.click()}><Ico name="folder" size={18} /><span>Open a map file</span></button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) openFile(f); e.target.value = ''; }} />
        <p className="muted small">Maps save in this browser as you work. Street map © OpenStreetMap contributors, OpenFreeMap. Satellite imagery © Esri, Maxar, Earthstar Geographics. Chennai planning data: GHSL (European Commission JRC), CMDA, MTC, Overture Maps. Made by <a href="https://x.com/reclaimchennai">@reclaimchennai</a>.</p>
      </section>
    </div>
  );
};
