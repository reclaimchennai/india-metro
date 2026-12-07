import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { City, LabelDir, Lang, ServiceState } from '../core/types';
import { prepareCity } from '../core/network';
import { LANG_META, ensureFont, loc } from '../core/i18n';
import { clearTextCache } from '../core/geometry';
import { type OfficialFeed, type OfficialNotice, officialState, stationIndex } from '../core/official';
import { MapView } from '../components/MapView';
import { spritePix } from '../art/sprites';
import { toDataURL } from '../art/pixel';
import { CITIES } from '../cities';
import { chennaiBuses } from '../cities/chennai.buses';
import { chennaiRoads } from '../cities/chennai.roads';
import { withoutProposals } from '../cities/withPlanned';
import { expandForPoster } from './expand';
import { withChennaiRail } from './chennaiRail';
import { PLACES } from '../cities/places';
import './poster.css';
import { Icon } from '../components/Icon';

/**
 * Print posters rendered by the live map code, captured with headless Chrome
 * (scripts/poster.sh). `?poster=<city>-map` is the metro-app style network map;
 * `?poster=delhi-closures` is the closure sheet in the TASMAC Ledger style.
 */

const NONE: ServiceState = { closures: {}, headways: {}, alerts: [] };
const noop = () => {};

/**
 * A poster names every station without one name on another: start at `start` and set the names
 * 6% smaller each time the map reports a forced name, down to `min`.
 */
const useFitLabels = (start: number, min = 0.72) => {
  const [k, setK] = useState(start);
  const onFit = useCallback((forced: number) => {
    document.documentElement.dataset.forced = String(forced);
    if (forced > 0) setK((v) => (v * 0.94 >= min ? Math.round(v * 940) / 1000 : v));
  }, [min]);
  useEffect(() => { document.documentElement.dataset.labelk = String(k); }, [k]);
  return [k, onFit] as const;
};

/**
 * Layout changes for the printed posters only (the app keeps the city's own layout): more room
 * where every name has to fit beside its stop.
 */
const POSTER_LAYOUT: Record<string, { nodes?: Record<string, [number, number]>; runs?: Record<string, [number, number][]>; lineNodes?: Record<string, [number, number]>; labels?: Record<string, LabelDir> }> = {
  chennai: {
    nodes: {
      // the Arcot Road corridor spread out, and Ashok Nagar lower: room for the Yellow Line's names
      porur_junction: [12.5, 14], alapakkam: [14.5, 14], alwarthirunagar: [20.5, 14], ashok_nagar: [27, 17.6],
      // Adambakkam further south, so the MRTS and St. Thomas Mount each have room
      adambakkam: [27, 28.5],
    },
    // Where the MRTS is a separate station a walk from the metro (Park Town at Central, Lighthouse,
    // Thirumayilai, Indira Nagar, Thiruvanmiyur, Adambakkam), each line runs on through its own stop
    // and the passage spans the gap: the MRTS keeps a column of its own east of the Purple Line,
    // crosses it between stations after Thiruvanmiyur, and the Yellow Line ends beside Light House.
    // St. Thomas Mount stays one station.
    lineNodes: {
      'mrts:central': [40.5, 8.5], 'yellow:lighthouse': [38.5, 15.5], 'mrts:thirumayilai': [38.5, 18.5],
      'mrts:indira_nagar': [38.5, 22], 'mrts:thiruvanmiyur': [38.5, 23], 'mrts:adambakkam': [29.5, 26],
    },
    runs: {
      'mrts:chennai_beach>central': [[43, 6]], 'mrts:central>lighthouse': [[40, 9]],
      'mrts:lighthouse>thirumayilai': [[38.5, 16.5]], 'mrts:thirumayilai>indira_nagar': [],
      'mrts:thiruvanmiyur>adambakkam': [[38.5, 24], [36.5, 26]], 'mrts:adambakkam>st_thomas_mount': [[29, 26]],
    },
    labels: { kodambakkam_power_house: 's', kodambakkam: 'ne' },
  },
};
const forPoster = (c: City): City => {
  const t = POSTER_LAYOUT[c.id];
  if (!t || !c.layout) return c;
  const stations = { ...c.stations };
  for (const [id, dir] of Object.entries(t.labels ?? {})) if (stations[id]) stations[id] = { ...stations[id], label: dir };
  return { ...c, stations, layout: { ...c.layout, nodes: { ...c.layout.nodes, ...t.nodes }, runs: { ...c.layout.runs, ...t.runs }, lineNodes: { ...c.layout.lineNodes, ...t.lineNodes } } };
};

const useCity = (id: string, rail = false) => {
  const [city, setCity] = useState<City | null>(null);
  // posters show what is open or being built; the audit's proposals stay in the app
  useEffect(() => {
    CITIES.find((c) => c.id === id)?.load().then((c) => {
      const p = forPoster(withoutProposals(c));
      setCity(expandForPoster(rail ? withChennaiRail(p) : p));
    });
  }, [id, rail]);
  return city;
};

/** Wait for every script the poster prints in, then re-measure text. */
const useFonts = (langs: Lang[]) => {
  const [n, setN] = useState(0);
  useEffect(() => {
    langs.forEach(ensureFont);
    const go = () => document.fonts.ready.then(() => { clearTextCache(); setN((k) => k + 1); });
    go();
    const t = setTimeout(go, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return n;
};

const Sprite: React.FC<{ icon: string; scale: number }> = ({ icon, scale }) => {
  const px = spritePix(icon, false);
  if (!px) return null;
  return <img className="px" src={toDataURL(px)} width={px.w * scale} height={px.h * scale} alt="" />;
};

const lineColour = (city: City, id: string) => city.lines.find((l) => l.id === id)!.color;

// ───────────────────────────── network map ─────────────────────────────

const METRO: Partial<Record<Lang, string>> = {
  hi: 'मेट्रो', ta: 'மெட்ரோ', kn: 'ಮೆಟ್ರೋ', pa: 'ਮੈਟਰੋ', ur: 'میٹرو', mr: 'मेट्रो', bn: 'মেট্রো', te: 'మెట్రో', ml: 'മെട്രോ', gu: 'મેટ્રો',
};
const LANG_EN: Partial<Record<Lang, string>> = {
  hi: 'Hindi', ta: 'Tamil', kn: 'Kannada', pa: 'Punjabi', ur: 'Urdu', mr: 'Marathi', bn: 'Bengali', te: 'Telugu', ml: 'Malayalam', gu: 'Gujarati',
};
/** Local names where the system's own name differs from "<city> Metro". */
const LOCAL_TITLE: Record<string, Partial<Record<Lang, string>>> = {
  delhi: { hi: 'दिल्ली मेट्रो', pa: 'ਦਿੱਲੀ ਮੈਟਰੋ', ur: 'دہلی میٹرو' },
  bengaluru: { kn: 'ನಮ್ಮ ಮೆಟ್ರೋ' },
};
const titleOf = (city: City) => {
  const en = `${loc(city.name, 'en').replace(/ NCR$/, '')} Metro`;
  const scripts = (city.languages ?? []).map((l) => {
    const own = LOCAL_TITLE[city.id]?.[l];
    const name = city.name[l];
    return { lang: l, text: own ?? (name && METRO[l] ? `${name} ${METRO[l]}` : '') };
  }).filter((x, i, all) => x.text && all.findIndex((y) => y.text === x.text) === i); // Marathi and Hindi often spell it alike
  return { en, scripts };
};
const subOf = (city: City): Lang | null => city.languages?.[0] ?? null;
const ALL_SCRIPTS: Lang[] = ['hi', 'pa', 'ur', 'ta', 'kn', 'mr', 'bn', 'te', 'ml', 'gu', 'or', 'as'];

/** "India Metro" in every major Indian language (Hindi and Marathi share भारत मेट्रो). */
const INDIA_METRO: [Lang, string][] = [
  ['hi', 'भारत मेट्रो'], ['bn', 'ভারত মেট্রো'], ['te', 'భారత్ మెట్రో'], ['ta', 'இந்தியா மெட்ரோ'], ['gu', 'ભારત મેટ્રો'],
  ['ur', 'بھارت میٹرو'], ['kn', 'ಭಾರತ ಮೆಟ್ರೋ'], ['or', 'ଭାରତ ମେଟ୍ରୋ'], ['ml', 'ഇന്ത്യ മെട്രോ'], ['pa', 'ਭਾਰਤ ਮੈਟਰੋ'], ['as', 'ভাৰত মেট্ৰো'],
];

const MapPoster: React.FC<{ cityId: string }> = ({ cityId }) => {
  const city = useCity(cityId);
  const [fitK, onFit] = useFitLabels(1.45);
  const fonts = useFonts(ALL_SCRIPTS);
  const prep = useMemo(() => (city ? prepareCity(city) : null), [city, fonts]);
  if (!city || !prep || fonts === 0) return <div className="poster-y" />;
  const T = titleOf(city);
  const sub = subOf(city);
  // One legend row per line colour + number (branches share their trunk's entry).
  const seen = new Set<string>();
  const lines = city.lines.filter((l) => { const k = `${l.short}|${l.color}`; if (seen.has(k)) return false; seen.add(k); return true; });
  // every station is named, so the bigger networks set their names a little smaller
  const nStations = Object.keys(city.stations).length;
  const nOpen = Object.values(prep.stations).filter((s) => s.status === 'open').length;
  const date = new Date(`${city.asOf ?? '2026-10-10'}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="poster-y">
      <div className="poster-map">
        <MapView poster prep={prep} service={NONE} lang="en" subLang={sub} dark={false} view="schematic" showFuture
          fromId={null} toId={null} route={null} onTapStation={noop} onTapEmpty={noop} onGesture={noop}
          insets={{ l: 70, r: 70, t: 400, b: 800 }} labelK={fitK} onLabelFit={onFit} />
      </div>

      <header className="py-head">
        <div className="py-roundel" style={{ ['--c' as string]: lineColour(city, city.lines[0].id) }} />
        <div>
          <h1>{T.en}</h1>
          <div className="py-scripts">{T.scripts.map((s2) => <span key={s2.lang} data-lang={s2.lang}>{s2.text}</span>)}</div>
          <p>Network map · {date} · {nOpen > 0 ? `${nOpen} stations open, ${nStations - nOpen} more under construction or planned` : `no line open yet, ${nStations} stations under construction`}</p>
        </div>
      </header>

      <footer className="py-legend">
        <div className="py-lines">
          {lines.map((l) => (
            <div key={l.id} className={`py-line${l.status && l.status !== 'open' ? ' future' : ''}`}>
              <i style={{ background: l.color }}>{l.short}</i>
              <span>
                <b>{loc(l.name, 'en').replace(/ \(.*\)$/, '')}</b>
                {sub && l.name[sub] && <em>{l.name[sub]!.replace(/ \(.*\)$/, '')}</em>}
                {l.status && l.status !== 'open' && l.opens && <small>opens {l.opens}</small>}
              </span>
            </div>
          ))}
        </div>
        <svg viewBox="0 0 2220 64" className="py-keys">
          <g fontSize="25" fontWeight="600" fill="#17181a">
            <line x1="4" y1="32" x2="84" y2="32" stroke="#1a6dd1" strokeWidth="9" strokeLinecap="round" />
            <circle cx="44" cy="32" r="4.5" fill="#1a6dd1" stroke="#fff" strokeWidth="2" />
            <text x="100" y="41">Station</text>
            <circle cx="314" cy="32" r="11" fill="#fff" stroke="#e6b000" strokeWidth="5.5" strokeDasharray="34.6 34.6" />
            <circle cx="314" cy="32" r="11" fill="none" stroke="#1a6dd1" strokeWidth="5.5" strokeDasharray="34.6 34.6" strokeDashoffset="34.6" />
            <text x="340" y="41">Interchange, lines in equal shares</text>
            <line x1="830" y1="32" x2="910" y2="32" stroke="#b0137a" strokeOpacity="0.3" strokeWidth="7" strokeLinecap="round" />
            <text x="926" y="41">Under construction <tspan fill="#b0137a" fontWeight="750">2027</tspan></text>
            <line x1="1260" y1="32" x2="1340" y2="32" stroke="#7a2fa6" strokeOpacity="0.4" strokeWidth="5" strokeDasharray="2 9" strokeLinecap="round" />
            <text x="1356" y="41">Planned</text>
            <path d="M1520 34 C1550 14 1570 54 1600 30" stroke="#9cc4da" strokeWidth="14" fill="none" strokeLinecap="round" />
            <path d="M1520 34 C1550 14 1570 54 1600 30" stroke="#cfe5f1" strokeWidth="9" fill="none" strokeLinecap="round" transform="translate(1 1.6)" />
            <text x="1620" y="41">Rivers, lakes, forests in schematic form</text>
          </g>
        </svg>
        <div className="py-landmarks">
          {prep.landmarks.map((lm) => (
            <figure key={lm.icon}>
              <Sprite icon={lm.icon} scale={2} />
              <figcaption><b>{loc(lm.name, 'en')}</b>{sub && lm.name[sub] && <em>{lm.name[sub]}</em>}<small>near {loc(city.stations[lm.station].name, 'en')}</small></figcaption>
            </figure>
          ))}
        </div>
        <div className="py-foot">
          metro.reclaimchennai.city/{city.id} · Station names in English{sub ? ` and ${LANG_EN[sub]}` : ''} · Lines and stations: {city.agency}, OpenStreetMap contributors (ODbL) · Geography: OpenStreetMap · Landmarks drawn in pixels for this map · Opening dates are targets and may slip
        </div>
      </footer>
    </div>
  );
};

// ───────────────────────────── bilingual atlas (Lebedev 2030 style) ─────────────────────────────

const ATLAS_KEY: { icon: string; en: string; ta: string }[] = [
  { icon: 'parking', en: 'Parking: cars and two-wheelers', ta: 'வாகன நிறுத்தம்: கார், இருசக்கர வாகனம்' },
  { icon: 'parking2', en: 'Parking: two-wheelers only', ta: 'இருசக்கர வாகனங்கள் மட்டும்' },
  { icon: 'access', en: 'Step-free: lifts from street to platform', ta: 'படியில்லா அணுகல்: தெருவிலிருந்து நடைமேடை வரை மின்தூக்கி' },
  { icon: 'rail', en: 'Suburban and long-distance trains', ta: 'புறநகர் மற்றும் விரைவு ரயில்கள்' },
  { icon: 'plane', en: 'Airport', ta: 'விமான நிலையம்' },
];

const Picto: React.FC<{ id: string; size: number }> = ({ id, size }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" className="pk"><use href={`#pg-${id}`} width="20" height="20" /></svg>
);

const ChennaiAtlas: React.FC<{ light?: boolean; geo?: boolean; rail?: boolean }> = ({ light = false, geo = false, rail = false }) => {
  const city = useCity('chennai', rail);
  const [fitK, onFit] = useFitLabels(1.3);
  const fonts = useFonts(['ta']);
  const prep = useMemo(() => (city ? prepareCity(city) : null), [city, fonts]);
  const theme = light ? 'light' : 'dark';
  if (!city || !prep || fonts === 0) return <div className={`atlas${light ? ' light' : ''}`} data-theme={theme} />;
  const seen = new Set<string>();
  const lines = city.lines.filter((l) => { const k = `${l.short}|${l.color}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const air = chennaiBuses.filter((b) => b.kind === 'airport');
  // drawn on the map: only where the metro does not already take you from the airport
  // (the table below lists every corridor)
  const drawnAir = air.filter((b) => prep.stations[b.to]?.status !== 'open');
  const placeName = (id: string) => {
    const pl = PLACES.chennai.find((p2) => p2.id === id);
    return pl ? pl.name : city.stations[id]?.name;
  };
  return (
    <div className={`atlas${light ? ' light' : ''}`} data-theme={theme}>
      {!light && <div className="atlas-glow" />}
      <div className="poster-map">
        <MapView poster pictos prep={prep} service={NONE} lang="en" subLang="ta" subK={0.92} dark={!light} view={geo ? 'geo' : 'schematic'} showFuture
          fromId={null} toId={null} route={null} onTapStation={noop} onTapEmpty={noop} onGesture={noop}
          extras={{ buses: drawnAir, roads: chennaiRoads }}
          insets={{ l: 70, r: 70, t: 470, b: 900 }} labelK={fitK} onLabelFit={onFit} />
      </div>

      <header className="atlas-head">
        <h1>{rail ? 'Chennai Metro and Rail' : 'Chennai Metro'}</h1>
        <h1 className="ta">{rail ? 'சென்னை மெட்ரோ, ரயில்' : 'சென்னை மெட்ரோ'}</h1>
        <p>{rail ? 'Metro, MRTS and suburban trains, buses and station facilities' : geo ? 'City map: metro, main roads and buses' : 'Network map, buses and station facilities'} · {rail ? '12 November 2026' : '13 October 2026'}</p>
        <p className="ta">{rail ? 'மெட்ரோ, பறக்கும் ரயில், புறநகர் ரயில்கள், பேருந்து இணைப்புகள், நிலைய வசதிகள் · 12 நவம்பர் 2026' : `${geo ? 'நகர வரைபடம்: மெட்ரோ, முக்கியச் சாலைகள், பேருந்துகள்' : 'வலைப்பின்னல் வரைபடம், பேருந்து இணைப்புகள், நிலைய வசதிகள்'} · 13 அக்டோபர் 2026`}</p>
      </header>

      <footer className="atlas-legend">
        <div className="al-lines">
          {lines.map((l) => (
            <div key={l.id} className={`al-line${l.status && l.status !== 'open' ? ' future' : ''}`}>
              <i style={{ background: light ? l.color : l.colorDark ?? l.color }}>{l.short}</i>
              <span><b>{loc(l.name, 'en')}</b><em>{l.name.ta}</em>{l.status && l.status !== 'open' && l.opens && <small>opens {l.opens} · திறப்பு {l.opens}</small>}</span>
            </div>
          ))}
        </div>
        <div className="al-key">
          {ATLAS_KEY.map((k) => (
            <div key={k.icon}><Picto id={k.icon} size={30} /><span><b>{k.en}</b><em>{k.ta}</em></span></div>
          ))}
          {/* interchanges, as on the map */}
          <div><svg width="54" height="30" viewBox="0 0 54 30"><circle cx="27" cy="15" r="11" fill="var(--map-bg, #fff)" /><path d="M27 5.7a9.3 9.3 0 0 1 0 18.6" fill="none" stroke="#2e9e4f" strokeWidth="3.6" /><path d="M27 24.3a9.3 9.3 0 0 1 0-18.6" fill="none" stroke="#1a6dd1" strokeWidth="3.6" /></svg>
            <span><b>Interchange in one station</b><em>ஒரே நிலையத்தில் மாறுதல்</em></span></div>
          <div><svg width="54" height="30" viewBox="0 0 54 30"><line x1="20" y1="15" x2="34" y2="15" stroke="#8d9095" strokeWidth="3.2" /><circle cx="12" cy="15" r="8.6" fill="#fff" stroke="#2e9e4f" strokeWidth="3.4" /><circle cx="42" cy="15" r="8.6" fill="#fff" stroke="#e6b000" strokeWidth="3.4" /></svg>
            <span><b>Stations joined by a passage or skywalk</b><em>நடைபாதை / ஆகாய நடைபாதையால் இணைந்த நிலையங்கள்</em></span></div>
          <div><svg width="54" height="30" viewBox="0 0 54 30"><line x1="21" y1="15" x2="33" y2="15" stroke="#55575c" strokeWidth="2.6" strokeDasharray="0.01 4.6" strokeLinecap="round" /><circle cx="12" cy="15" r="8.6" fill="#fff" stroke="#1a6dd1" strokeWidth="3.4" /><circle cx="42" cy="15" r="8.6" fill="#fff" stroke="#8b9097" strokeWidth="3.4" /></svg>
            <span><b>Separate stations, a walk apart</b><em>தனி நிலையங்கள், நடந்து செல்லும் தூரம்</em></span></div>
          <div><svg width="54" height="30" viewBox="0 0 54 30"><path d="M4 15h46" stroke="#1f8ad6" strokeWidth="3" strokeLinecap="round" strokeDasharray="0.01 6" /></svg>
            <span><b>MTC bus link, route numbers</b><em>மாநகரப் பேருந்து இணைப்பு, வழித்தட எண்கள்</em></span></div>
        </div>
        <div className="al-buses">
          <h3>From the airport by bus <span>விமான நிலையத்திலிருந்து பேருந்து</span></h3>
          {air.map((b) => (
            <div key={b.to} className="al-bus">
              <Picto id="bus" size={28} />
              <span className="to"><b>{loc(placeName(b.to), 'en')}</b><em>{placeName(b.to)?.ta}</em>
                {b.via?.length ? <small>via {b.via.map((v) => loc(placeName(v), 'en')).join(', ')}</small> : null}</span>
              <span className="rt">{b.routes.join(' · ')}</span>
              <span className="tr">{b.trips}<small> trips a day</small></span>
            </div>
          ))}
        </div>
        <div className="al-foot">
          metro.reclaimchennai.city/chennai{rail && ' · Suburban lines and MRTS: Southern Railway timetable from 1 Nov 2026, CUMTA Chennai One suburban GTFS, maps.reclaimchennai.city/suburban'} · Parking: CMRL, parking facilities at stations w.e.f. 11-10-2026 · Step-free access: CMRL, facilities for differently abled people (Sep 2026); some entrances have had reported problems · Buses: MTC timetable (ChennaiGTFS, ODbL), scheduled trips per day, both directions · Lines and geography: CMRL, OpenStreetMap contributors · Opening dates are targets
        </div>
      </footer>
    </div>
  );
};

// ───────────────────────────── all of India, schematic ⇄ geography (5×4 grid) ─────────────────────────────

const SOURCES: [string, string][] = [
  ['OpenStreetMap contributors (ODbL)', 'https://www.openstreetmap.org/copyright'],
  ['OpenFreeMap', 'https://openfreemap.org'],
  ['CMRL', 'https://chennaimetrorail.org'], ['DMRC', 'https://delhimetrorail.com'], ['BMRCL', 'https://english.bmrc.co.in'],
  ['MMRDA · MMRC · MMOPL', 'https://mmrda.maharashtra.gov.in'], ['Maha Metro', 'https://www.mahametro.org'],
  ['Metro Railway Kolkata', 'https://mtp.indianrailways.gov.in'], ['L&T Metro Rail Hyderabad', 'https://www.ltmetro.com'],
  ['KMRL', 'https://kochimetro.org'], ['GMRC', 'https://www.gujaratmetrorail.com'], ['MPMRCL', 'https://mpmetrorail.com'],
  ['UPMRC', 'https://www.upmetrorail.com'], ['JMRC', 'https://transport.rajasthan.gov.in/jmrc'], ['PMRCL', 'https://pmrcl.bihar.gov.in'],
  ['NCRTC', 'https://ncrtc.in'],
];

/** Each city's name in all its official languages (grid captions). */
const CITY_NAMES: Record<string, [Lang, string][]> = {
  chennai: [['ta', 'சென்னை']],
  delhi: [['hi', 'दिल्ली'], ['pa', 'ਦਿੱਲੀ'], ['ur', 'دہلی']],
  bengaluru: [['kn', 'ಬೆಂಗಳೂರು']],
  mumbai: [['mr', 'मुंबई']],
  pune: [['mr', 'पुणे']],
  kolkata: [['bn', 'কলকাতা'], ['hi', 'कोलकाता']],
  hyderabad: [['te', 'హైదరాబాద్'], ['hi', 'हैदराबाद'], ['ur', 'حیدرآباد']],
  kochi: [['ml', 'കൊച്ചി']],
  ahmedabad: [['gu', 'અમદાવાદ'], ['hi', 'अहमदाबाद']],
  surat: [['gu', 'સુરત'], ['hi', 'सूरत']],
  nagpur: [['mr', 'नागपूर'], ['hi', 'नागपुर']],
  bhopal: [['hi', 'भोपाल']],
  indore: [['hi', 'इंदौर']],
  lucknow: [['hi', 'लखनऊ'], ['ur', 'لکھنؤ']],
  kanpur: [['hi', 'कानपुर'], ['ur', 'کانپور']],
  agra: [['hi', 'आगरा'], ['ur', 'آگرہ']],
  jaipur: [['hi', 'जयपुर']],
  patna: [['hi', 'पटना'], ['ur', 'پٹنہ']],
  meerut: [['hi', 'मेरठ'], ['ur', 'میرٹھ']],
};

/** Hold schematic, glide to geography, hold, glide back: one loop. */
const LOOP = { hold: 1600, move: 1900 };
const loopMorph = (ms: number) => {
  const total = 2 * (LOOP.hold + LOOP.move);
  let x = ms % total;
  const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  if (x < LOOP.hold) return 0;
  x -= LOOP.hold;
  if (x < LOOP.move) return ease(x / LOOP.move);
  x -= LOOP.move;
  if (x < LOOP.hold) return 1;
  x -= LOOP.hold;
  return 1 - ease(x / LOOP.move);
};

const IndiaGrid: React.FC = () => {
  const [cities, setCities] = useState<City[] | null>(null);
  const fonts = useFonts(ALL_SCRIPTS);
  useEffect(() => { Promise.all(CITIES.map((c) => c.load())).then(setCities); }, []);
  const preps = useMemo(() => cities?.map((c) => prepareCity(c)) ?? null, [cities, fonts]);
  const q = new URLSearchParams(location.search);
  const fixed = q.get('t');
  // ?tiles=<city>: draw only that city's street basemap, framed as in the grid (scripts/grid_tiles.sh)
  const tilesFor = q.get('tiles');
  const [hasTiles, setHasTiles] = useState(false);
  useEffect(() => {
    if (tilesFor) return;
    const img = new Image();
    img.onload = () => setHasTiles(true);
    img.src = '/posters/india-grid-tiles.png';
  }, [tilesFor]);
  const [m, setM] = useState(tilesFor ? 1 : fixed !== null ? Number(fixed) : 0);
  useEffect(() => {
    if (fixed !== null || tilesFor) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => { setM(loopMorph(now - t0)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fixed]);
  if (!preps || fonts === 0) return <div className="grid-poster" />;
  const T = (c: City) => titleOf(c);
  return (
    <div className={`grid-poster${tilesFor ? ' tiles-mode' : ''}${hasTiles ? ' has-tiles' : ''}`}
      style={{ ['--m' as string]: m, ['--tiles' as string]: Math.max(0, (m - 0.35) / 0.65) }}>
      {hasTiles && <img className="gp-tiles" src="/posters/india-grid-tiles.png" alt="" />}
      <header className="gp-head">
        <div>
          <h1>India's metros, as drawn and as built</h1>
          <p>{preps.length} metro systems · each schematic diagram morphs into its real geography · lines under construction faded · October 2026</p>
        </div>
        <div className="gp-switch" style={{ ['--m' as string]: m }}>
          <span className={m < 0.5 ? 'on' : ''}>Schematic</span>
          <i><b /></i>
          <span className={m >= 0.5 ? 'on' : ''}>Real geography</span>
        </div>
      </header>
      <div className="gp-grid">
        {preps.map((prep) => (
          <figure key={prep.city.id} className="gp-cell">
            <div className="gp-map">
              <MapView outline tiles={tilesFor === prep.city.id} prep={prep} service={NONE} lang="en" dark={false} view="schematic" showFuture morph={m}
                fromId={null} toId={null} route={null} onTapStation={noop} onTapEmpty={noop} onGesture={noop}
                insets={{ l: 14, r: 14, t: 14, b: 14 }} />
            </div>
            <figcaption>
              <b>{T(prep.city).en.replace(/ Metro$/, '')}</b>
              {(CITY_NAMES[prep.city.id] ?? []).map(([l, n]) => (
                <span key={l} data-lang={l} style={{ fontFamily: `'${LANG_META[l].font}', var(--font-display)` }}>{n}</span>
              ))}
            </figcaption>
          </figure>
        ))}
        <figure className="gp-cell gp-key">
          <div className="gp-key-in">
            <div className="py-roundel small" style={{ ['--c' as string]: '#d6262b' }} />
            <p><b>How to read</b></p>
            <p>Every line in its operator's colour. Faded lines are under construction.</p>
            <p>Pale blue: rivers, lakes and sea, bent along with the stations. In real geography the streets appear underneath.</p>
            <p>Each map is framed on its own network, so scales differ city to city.</p>
            <p>Names in each city's official languages.</p>
          </div>
        </figure>
      </div>
      <footer className="gp-foot">
        <div className="gp-by"><b>Made by @reclaimchennai</b> · <a href="https://metro.reclaimchennai.city">metro.reclaimchennai.city</a> · maps, routes and fares for every metro in India</div>
        <div className="gp-src">Sources: {SOURCES.map(([n, u], i) => <React.Fragment key={u}>{i > 0 && ' · '}<a href={u}>{n}</a></React.Fragment>)} · station positions and geography from OpenStreetMap; opening dates are operators' targets</div>
      </footer>
    </div>
  );
};

// ───────────────────────────── share cards (1200×630) ─────────────────────────────

const CityCard: React.FC<{ cityId: string }> = ({ cityId }) => {
  const city = useCity(cityId);
  const fonts = useFonts(ALL_SCRIPTS);
  const prep = useMemo(() => (city ? prepareCity(city) : null), [city, fonts]);
  if (!city || !prep || fonts === 0) return <div className="card" />;
  const T = titleOf(city);
  const open = Object.values(prep.stations).filter((s2) => s2.status === 'open').length;
  const building = Object.keys(city.stations).length - open;
  const runningLines = city.lines.filter((l) => prep.lines.find((pl) => pl.id === l.id)!.pieces.some((pc) => pc.status === 'open'));
  const seen = new Set<string>();
  const chips = city.lines.filter((l) => { const k = `${l.short}|${l.color}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return (
    <div className={`card${chips.length > 7 || T.scripts.length > 2 ? ' many' : ''}`}>
      <div className="card-map">
        <MapView poster prep={prep} service={NONE} lang="en" dark={false} view="schematic" showFuture noNames
          fromId={null} toId={null} route={null} onTapStation={noop} onTapEmpty={noop} onGesture={noop}
          insets={{ l: 24, r: 24, t: 24, b: 24 }} />
      </div>
      <div className="card-text">
        <div className="py-roundel small" style={{ ['--c' as string]: city.lines[0].color }} />
        <h1>{T.en}</h1>
        <div className="card-scripts">{T.scripts.map((s2) => <span key={s2.lang} data-lang={s2.lang}>{s2.text}</span>)}</div>
        <div className="card-chips">{chips.map((l) => <i key={l.id} style={{ background: l.color, opacity: prep.lines.find((pl) => pl.id === l.id)!.pieces.some((pc) => pc.status === 'open') ? 1 : 0.4 }}>{l.short}</i>)}</div>
        {open > 0 ? (() => {
          const n = new Set(runningLines.map((l) => l.short)).size;
          return <p><b>{open}</b> stations on <b>{n}</b> {n === 1 ? 'line' : 'lines'}{building > 0 && <>, <b>{building}</b> more being built</>}</p>;
        })() : <p>No line open yet · <b>{building}</b> stations being built</p>}
        <p className="card-what">Schematic and real-geography maps, routes, fares, which coach to board, live service updates</p>
        <div className="card-url">metro.reclaimchennai.city/<b>{city.id}</b></div>
      </div>
    </div>
  );
};

const IndiaCard: React.FC = () => {
  const fonts = useFonts(ALL_SCRIPTS);
  const [cities, setCities] = useState<City[] | null>(null);
  useEffect(() => { Promise.all(CITIES.map((c) => c.load())).then(setCities); }, []);
  const preps = useMemo(() => cities?.map((c) => prepareCity(c)) ?? null, [cities]);
  if (!preps || fonts === 0) return <div className="card india" />;
  return (
    <div className="card india">
      <div className="card-text wide">
        <div className="py-roundel small" style={{ ['--c' as string]: '#d6262b' }} />
        <h1>India Metro</h1>
        <div className="card-scripts all">
          {INDIA_METRO.map(([l, n]) => <span key={l} data-lang={l} style={{ fontFamily: `'${LANG_META[l].font}', var(--font-display)` }}>{n}</span>)}
        </div>
        <p>All <b>{preps.length}</b> metro systems in one map app: schematic and real geography, routes, fares, which coach to board, live service updates.</p>
        <div className="card-url">metro.reclaimchennai.city</div>
      </div>
      <div className="card-mosaic">
        {preps.map((prep) => (
          <figure key={prep.city.id}>
            <div className="cm-map">
              <MapView outline prep={prep} service={NONE} lang="en" dark={false} view="schematic" showFuture morph={0}
                fromId={null} toId={null} route={null} onTapStation={noop} onTapEmpty={noop} onGesture={noop}
                insets={{ l: 4, r: 4, t: 4, b: 4 }} />
            </div>
            <figcaption>{loc(prep.city.name, 'en').replace(/ NCR$/, '')}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
};

// ───────────────────────────── closure sheet ─────────────────────────────

const fmt = (iso: string) => {
  const d = new Date(iso);
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).replace(':00', '').replace(' ', ' ').toUpperCase();
  const day = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
  return { time, day };
};

const ClosurePoster: React.FC = () => {
  const city = useCity('delhi');
  const fonts = useFonts(['hi']);
  const [feed, setFeed] = useState<OfficialFeed | null>(null);
  useEffect(() => { fetch('/service/delhi.json', { cache: 'no-store' }).then((r) => r.json()).then(setFeed).catch(() => {}); }, []);
  const prep = useMemo(() => (city ? prepareCity(city) : null), [city, fonts]);

  if (!city || !prep || !feed || fonts === 0) return <div className="poster-t" />;
  const notice: OfficialNotice | undefined = feed.notices.find((n) => n.kind === 'closure');
  if (!notice?.from) return <div className="poster-t">No closure notice in the feed.</div>;
  // Evaluate the notice as it stood while it was in force.
  const at = new Date(Date.parse(notice.from) + 60_000);
  const off = officialState(city, feed, at);
  const service: ServiceState = { closures: off.closures, headways: {}, alerts: [] };
  const ids = Object.keys(off.closures);
  const from = fmt(notice.from), until = notice.until ? fmt(notice.until) : null;
  const hours = notice.until ? Math.round((Date.parse(notice.until) - Date.parse(notice.from)) / 3600000) : null;
  const noX = ids.filter((id) => off.closures[id].mode === 'skip');

  // Running lines only; a branch counts with its trunk (same number and colour).
  const groups = new Map<string, { l: City['lines'][number]; ids: Set<string> }>();
  for (const l of city.lines) {
    const key = `${l.short}|${l.color}`;
    if (!groups.has(key)) groups.set(key, { l, ids: new Set() });
    for (const id of l.stations) if (off.closures[id] && prep.stations[id].openLines.includes(l.id)) groups.get(key)!.ids.add(id);
  }
  const byLine = [...groups.values()].map(({ l, ids: s2 }) => ({ l, n: s2.size })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const max = Math.max(...byLine.map((x) => x.n));
  const find = stationIndex(city);
  const nameOf = (published: string) => find(published) ?? undefined;

  return (
    <div className="poster-t">
      <div className="kicker">Delhi Metro · Service update · {notice.date.split('-').reverse().slice(0, 2).join('.')}.{notice.date.slice(0, 4)}</div>
      <h1>{ids.length} stations closed for entry and exit</h1>
      <p className="deck">
        DMRC shut entry and exit at {ids.length} stations from {from.time} on {from.day} for security reasons;
        {until ? <> its revised notice keeps them closed until {until.time} on {until.day}.</> : ' until further notice.'}{' '}
        Trains keep running, and you can still change lines inside every closed station
        {noX.length ? <> except {noX.map((id) => loc(city.stations[id].name, 'en')).join(', ')}</> : null}. You cannot get on or off at any of them.
      </p>

      <div className="stats">
        <div><b>{ids.length}</b><span>stations closed</span></div>
        <div><b>{byLine.length}</b><span>lines affected</span></div>
        {hours && <div><b>{hours} h</b><span>{from.time} {from.day.split(',')[0]} to {until!.time} {until!.day.split(',')[0]}</span></div>}
        <div><b>{noX.length}</b><span>interchange also shut</span></div>
      </div>

      {/* The network-map poster's own drawing (2400 px layout), scaled into the sheet. */}
      <div className="t-map">
        <div className="t-map-inner">
          <MapView poster prep={prep} service={service} lang="en" subLang="hi" dark={false} view="schematic" showFuture
            fromId={null} toId={null} route={null} onTapStation={noop} onTapEmpty={noop} onGesture={noop}
            insets={{ l: 70, r: 70, t: 60, b: 60 }} labelK={1.45} />
        </div>
        <div className="t-map-key"><span className="x"><Icon name="x" /></span> closed for entry and exit · pale lines are under construction</div>
      </div>

      <h2>Closed stations on each line</h2>
      <p className="h2-deck">A station on two lines counts for both.</p>
      <div className="bars">
        {byLine.map(({ l, n }) => (
          <div className="bar" key={l.id}>
            <span className="lbl"><i style={{ background: l.color }} />{loc(l.name, 'en').replace(/ \(.*\)$/, '')}</span>
            <span className="track"><span className="fill" style={{ width: `${(n / max) * 100}%`, background: l.color }} /><span className="val">{n}</span></span>
          </div>
        ))}
      </div>

      <h2>The {ids.length} stations, as DMRC listed them</h2>
      <ol className="list">
        {(notice.stations ?? []).map((name) => {
          const id = nameOf(name);
          const st = id ? city.stations[id] : null;
          const x = id && off.closures[id].mode === 'skip';
          return (
            <li key={name}>
              <span className="nm">{name}</span>
              {st && <span className="dots">{st.lines.filter((l) => prep.stations[id!].openLines.includes(l)).map((l) => <i key={l} style={{ background: lineColour(city, l) }} />)}</span>}
              {x && <span className="flag">no interchange</span>}
            </li>
          );
        })}
      </ol>

      <p className="source">
        Source: DMRC service updates, delhimetrorail.com/view-all — “{notice.title.toLowerCase().replace(/^./, (c) => c.toUpperCase())}”, {notice.date.split('-').reverse().join('.')}.
        Read every five minutes and mapped by metro.reclaimchennai.city. Closures lift on their own when DMRC’s stated time passes; check the operator before you travel.
      </p>
    </div>
  );
};

export const Poster: React.FC<{ kind: string }> = ({ kind }) => {
  useEffect(() => {
    document.documentElement.dataset.theme = 'light';
    document.body.classList.add('poster-mode');
  }, []);
  if (kind === 'delhi-closures') return <ClosurePoster />;
  if (kind === 'chennai-atlas') return <ChennaiAtlas />;
  if (kind === 'chennai-atlas-light') return <ChennaiAtlas light />;
  if (kind === 'chennai-atlas-geo') return <ChennaiAtlas light geo />;
  if (kind === 'chennai-rail') return <ChennaiAtlas light rail />;
  if (kind === 'india-grid') return <IndiaGrid />;
  if (kind === 'india-card') return <IndiaCard />;
  if (kind.endsWith('-card')) return <CityCard cityId={kind.replace(/-card$/, '')} />;
  return <MapPoster cityId={kind.replace(/-map$/, '')} />;
};
