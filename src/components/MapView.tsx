import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { perf, perfOn } from '../core/perf';
import type { BusLink, L10n, Lang, LabelDir, Route, ServiceState, StationDef } from '../core/types';
import { mercator, unproject, type Prepared } from '../core/network';
import type { Cam3D } from '../geo3d/Metro3DView';
import { spritePix } from '../art/sprites';
import { toDataURL } from '../art/pixel';
import type { P } from '../core/layout';
import { loc, formatOpens } from '../core/i18n';
import { type Rect, lerp, offsetPolyline, pathD, segHitsRect, textWidth100 } from '../core/geometry';
import { type LabelItem, placeLabels, sidesFor } from '../core/labels';
import type { GeoBasemap } from './GeoBasemap';
import { type LiveTrain, LiveTrainMarks, placeTrains } from './LiveTrains';

/** Experimental 3D geographic view: its own chunk, loaded the first time it is opened. */
/** The Android app's bundle exporter is driving this page (scripts/app_bundle.mjs). */
const APP_EXPORT = typeof location !== 'undefined' && new URLSearchParams(location.search).has('appexport');

const Metro3DView = lazy(() => import('../geo3d/Metro3DView'));

/** A 3D view that throws (or whose chunk fails to load) closes itself instead of taking the page down. */
class Fail3D extends React.Component<{ onError: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

/**
 * Metro map renderer. Every vertex carries a schematic and a geographic
 * position; `t` (0 = schematic, 1 = geographic) interpolates between them so
 * toggling the view morphs the map in place. Pan/zoom is applied imperatively
 * to a <g> transform so gestures never re-render React.
 */

export type MapViewMode = 'schematic' | 'geo';

interface Props {
  prep: Prepared;
  service: ServiceState;
  lang: Lang;
  dark: boolean;
  /** Suburban trains running now (LiveTrains.tsx), drawn on their lines. */
  live?: LiveTrain[];
  view: MapViewMode;
  showFuture: boolean;
  fromId: string | null;
  toId: string | null;
  route: Route | null;
  onTapStation: (id: string, clientX: number, clientY: number) => void;
  /** Press and hold on a station: its information sheet. */
  onLongPressStation?: (id: string) => void;
  onTapEmpty: () => void;
  onGesture: () => void;
  /** Second language printed under station names (local + English). */
  subLang?: Lang | null;
  /** Screen insets kept clear when fitting (defaults leave room for the app's floating UI). */
  insets?: { l: number; r: number; t: number; b: number };
  /** Extra top inset (px) for banners over the map. */
  topExtra?: number;
  /** Label size multiplier (posters print bigger). */
  labelK?: number;
  /** Lines, geography and pictures only (share cards). */
  noNames?: boolean;
  /** Print styling: embossed geography and full-colour landmark art. The app is flat, like a metro app. */
  poster?: boolean;
  /** Pictograms after station names: parking, step-free access, rail, airport (Lebedev's Moscow 2030). */
  pictos?: boolean;
  /** Size of the second-language line relative to the name. */
  subK?: number;
  /** Bus links drawn as dotted lines between stations and places. */
  extras?: { buses: BusLink[]; roads?: { name: L10n; paths: [number, number][][] }[] };
  /** Drive the schematic↔geography blend from outside (0..1); the camera follows. */
  morph?: number;
  /** Lines and water only: no stations, names, pictures or street tiles. */
  outline?: boolean;
  /** Street tiles even in outline mode (rendering the grid's basemap layer). */
  tiles?: boolean;
  /** Bump to fly in from the whole network to the current view (the Android app's welcome hand-off). */
  intro?: number;
  /** Experimental tilted 3D map (geographic view only). */
  threeD?: boolean;
  /** Posters: how many names had to be laid on another (the poster then sets its names smaller). */
  onLabelFit?: (forced: number) => void;
  /** The 3D view could not run (no WebGL, or the GPU took it back): turn it off. */
  on3dFail?: () => void;
}

/**
 * Pictograms after a station's name. Always: airport, and the major railway
 * station / bus stand next door (cities/places.ts). Posters (`full`) add every
 * rail connection, parking and step-free access.
 */
const pictosFor = (st: StationDef, open: boolean, full: boolean, near: Set<string> | undefined): string[] => {
  const out: string[] = [];
  if (st.connects?.includes('flight')) out.push('plane');
  if (near?.has('rail') || (full && st.connects?.includes('train'))) out.push('rail');
  if (near?.has('bus')) out.push('bus');
  if (!full) return out;
  if (st.facilities?.parking === 'car') out.push('parking');
  else if (st.facilities?.parking === 'two-wheeler') out.push('parking2');
  if (open && st.facilities?.stepFree) out.push('access');
  return out;
};

/** Pictogram symbols (20×20). */
/** The app's pictograms (tiles). */
const PICTO_DEFS_APP = (
  <defs>
    <symbol id="pg-parking" viewBox="0 0 20 20"><rect width="20" height="20" rx="4" fill="#2f6fd6" /><text x="10" y="15.2" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff" fontFamily="sans-serif">P</text></symbol>
    <symbol id="pg-parking2" viewBox="0 0 20 20"><rect x="1" y="1" width="18" height="18" rx="3.5" fill="#fff" stroke="#2f6fd6" strokeWidth="2" /><text x="10" y="15" textAnchor="middle" fontSize="14" fontWeight="800" fill="#2f6fd6" fontFamily="sans-serif">P</text></symbol>
    <symbol id="pg-access" viewBox="0 0 20 20"><rect width="20" height="20" rx="4" fill="#2f6fd6" /><g fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="3.8" r="1.5" fill="#fff" stroke="none" /><path d="M8.6 6.6v5.2h4.6l2.2 4.2" /><path d="M8.6 9.2h3.6" /><path d="M6.6 9.6a4.6 4.6 0 1 0 6.3 6.1" /></g></symbol>
    <symbol id="pg-rail" viewBox="0 0 20 20"><rect width="20" height="20" rx="4" fill="#5b6068" /><g fill="#fff"><rect x="5" y="3.5" width="10" height="10" rx="2.2" /><rect x="6.6" y="5.2" width="6.8" height="3.4" rx="0.6" fill="#5b6068" /><circle cx="7.4" cy="11.2" r="1" fill="#5b6068" /><circle cx="12.6" cy="11.2" r="1" fill="#5b6068" /><path d="M6.5 13.5 4.6 16.6h1.8l1.3-1.6h4.6l1.3 1.6h1.8l-1.9-3.1z" /></g></symbol>
    <symbol id="pg-plane" viewBox="0 0 20 20"><rect width="20" height="20" rx="4" fill="#17181a" /><path fill="#fff" d="M9.2 2.8c0-.6.4-1 .8-1s.8.4.8 1V8l6 3.6v1.6l-6-1.9v3.6l1.7 1.3v1.3l-2.5-.7-2.5.7v-1.3l1.7-1.3v-3.6l-6 1.9v-1.6l6-3.6z" /></symbol>
    <symbol id="pg-bus" viewBox="0 0 20 20"><rect width="20" height="20" rx="4" fill="#1f8ad6" /><g fill="#fff"><rect x="4.5" y="3.5" width="11" height="11" rx="2" /><rect x="6" y="5.2" width="8" height="4.2" rx="0.6" fill="#1f8ad6" /><circle cx="7.2" cy="12" r="1" fill="#1f8ad6" /><circle cx="12.8" cy="12" r="1" fill="#1f8ad6" /><rect x="5.4" y="14.5" width="2" height="2" rx="0.5" /><rect x="12.6" y="14.5" width="2" height="2" rx="0.5" /></g></symbol>
  </defs>
);

/** Posters' pictograms: plain glyphs, no tiles. */
const PICTO_DEFS = (
  <defs>
    <symbol id="pg-parking" viewBox="0 0 20 20"><rect width="20" height="20" rx="4" fill="#2f6fd6" /><text x="10" y="15.2" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff" fontFamily="sans-serif">P</text></symbol>
    <symbol id="pg-parking2" viewBox="0 0 20 20"><rect x="1" y="1" width="18" height="18" rx="3.5" fill="#fff" stroke="#2f6fd6" strokeWidth="2" /><text x="10" y="15" textAnchor="middle" fontSize="14" fontWeight="800" fill="#2f6fd6" fontFamily="sans-serif">P</text></symbol>
    <symbol id="pg-access" viewBox="0 0 20 20"><g fill="none" stroke="#0e7c9e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="8.4" cy="2.9" r="1.9" fill="#0e7c9e" stroke="none" /><path d="M8 6.4v5.8h5.2l2.6 5" /><path d="M8 9.3h4.2" /><path d="M5.6 9.8a5 5 0 1 0 7.1 6.6" /></g></symbol>
    <symbol id="pg-rail" viewBox="0 0 20 20"><path d="M1.5 4.5h12.2l4.8 8.6v1.6H1.5z" fill="#ece09c" stroke="#1e5b3b" strokeWidth="0.9" strokeLinejoin="round" /><path d="M1.5 10.6h15.6l1.4 2.5v1.6H1.5z" fill="#1e5b3b" /><g fill="#1e5b3b"><rect x="3.1" y="6.2" width="3" height="3" rx="0.4" /><rect x="7.5" y="6.2" width="3" height="3" rx="0.4" /><path d="M12.3 6.2h2l1.4 3h-3.4z" /></g><rect x="1.5" y="16.1" width="17" height="1.5" rx="0.4" fill="#61656c" /></symbol>
    <symbol id="pg-plane" viewBox="0 0 20 20"><rect width="20" height="20" rx="4" fill="#17181a" /><path fill="#fff" d="M9.2 2.8c0-.6.4-1 .8-1s.8.4.8 1V8l6 3.6v1.6l-6-1.9v3.6l1.7 1.3v1.3l-2.5-.7-2.5.7v-1.3l1.7-1.3v-3.6l-6 1.9v-1.6l6-3.6z" /></symbol>
    <symbol id="pg-walk" viewBox="0 0 20 20"><g fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><circle cx="11.2" cy="2.8" r="2" fill="currentColor" stroke="none" /><path d="M10.4 6.6 9 12l2.9 2.5 1 4" /><path d="M9 12l-1.6 3.4-2.5 2.4" /><path d="M10.4 6.6 7.2 8.4 6 11.2" /><path d="M10.4 6.6l1.9 2.9 2.9.9" /></g></symbol>
    <symbol id="pg-bus" viewBox="0 0 20 20"><rect width="20" height="20" rx="4" fill="#1f8ad6" /><g fill="#fff"><rect x="4.5" y="3.5" width="11" height="11" rx="2" /><rect x="6" y="5.2" width="8" height="4.2" rx="0.6" fill="#1f8ad6" /><circle cx="7.2" cy="12" r="1" fill="#1f8ad6" /><circle cx="12.8" cy="12" r="1" fill="#1f8ad6" /><rect x="5.4" y="14.5" width="2" height="2" rx="0.5" /><rect x="12.6" y="14.5" width="2" height="2" rx="0.5" /></g></symbol>
  </defs>
);

interface Cam { x: number; y: number; s: number }

const LINE_W = 7;
const GAP = 7.5;
const BEND_R = 18;
/** How far a bus link runs beside a metro line it would otherwise lie on. */
const BUS_BESIDE = 11;

/** Douglas–Peucker in map units. */
const simplify = (pts: P[], tol: number): P[] => {
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts[pts.length - 1];
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1e-9;
  let best = 0, bi = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs((b.x - a.x) * (a.y - pts[i].y) - (a.x - pts[i].x) * (b.y - a.y)) / L;
    if (d > best) { best = d; bi = i; }
  }
  return best > tol ? [...simplify(pts.slice(0, bi + 1), tol).slice(0, -1), ...simplify(pts.slice(bi), tol)] : [a, b];
};

const segDist = (q: P, u: P, v: P) => {
  const dx = v.x - u.x, dy = v.y - u.y, L = dx * dx + dy * dy || 1;
  const tt = Math.max(0, Math.min(1, ((q.x - u.x) * dx + (q.y - u.y) * dy) / L));
  return Math.hypot(q.x - u.x - tt * dx, q.y - u.y - tt * dy);
};
/** How much of the leg a→b lies on a metro line (0–1). */
const onLines = (a: P, b: P, segs: [P, P][]) => {
  let hit = 0;
  const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6));
  for (let i = 0; i <= n; i++) {
    const q = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
    if (segs.some(([u, v]) => segDist(q, u, v) < LINE_W)) hit++;
  }
  return hit / (n + 1);
};

/**
 * A road's course redrawn by the schematic's rules: its main turns kept, every leg straight or
 * at 45°, each corner put on whichever side the road went and the metro lines are not,
 * short wiggles dropped.
 */
const octilinear = (road: P[], segs: [P, P][] = []): P[] => {
  const key = simplify(road, 26);
  const out: P[] = [key[0]];
  const nearRoad = (q: P) => Math.min(...road.map((r) => Math.hypot(r.x - q.x, r.y - q.y)));
  const cost = (a: P, c: P, b: P) => nearRoad(c) + 60 * (onLines(a, c, segs) + onLines(c, b, segs));
  for (let k = 1; k < key.length; k++) {
    const a = out[out.length - 1], b = key[k];
    const dx = b.x - a.x, dy = b.y - a.y, adx = Math.abs(dx), ady = Math.abs(dy);
    if (adx > 0.5 && ady > 0.5 && Math.abs(adx - ady) > 0.5) {
      const m = Math.min(adx, ady);
      const c1 = { x: a.x + Math.sign(dx) * m, y: a.y + Math.sign(dy) * m }; // diagonal first
      const c2 = { x: b.x - Math.sign(dx) * m, y: b.y - Math.sign(dy) * m }; // diagonal last
      out.push(cost(a, c1, b) <= cost(a, c2, b) ? c1 : c2);
    }
    out.push(b);
  }
  // drop vertices where the direction does not change
  return out.filter((p, i) => {
    if (i === 0 || i === out.length - 1) return true;
    const a = out[i - 1], c = out[i + 1];
    return Math.abs((p.x - a.x) * (c.y - p.y) - (p.y - a.y) * (c.x - p.x)) > 1e-3 && Math.hypot(p.x - a.x, p.y - a.y) > 0.5;
  });
};

/**
 * Where a bus leg would lie on a metro line, it runs alongside instead, a line's width away, on
 * whichever side has more room (links go beside the track, never on it).
 */
const besideLines = (pts: P[], segs: [P, P][]): P[] => {
  if (pts.length < 2 || !segs.length) return pts;
  const off = pts.slice(1).map((b, i) => {
    const a = pts[i];
    if (onLines(a, b, segs) < 0.35) return 0;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
    const shift = (k: number) => onLines({ x: a.x + nx * k, y: a.y + ny * k }, { x: b.x + nx * k, y: b.y + ny * k }, segs);
    return shift(BUS_BESIDE) <= shift(-BUS_BESIDE) ? 1 : -1;
  });
  return off.some((o) => o) ? offsetPolyline(pts, off, BUS_BESIDE).out : pts;
};
/** Ordinary station: a disc in the line colour, wider than the line, in a ring of background. */
/** Width of the strip of land kept along every line where the sea would cover it (schematic units). */
const SEA_CLEAR = 52;
/** Width of the sand band along beaches (schematic units; half of it shows). */
const BEACH_W = 13;
const R_STOP = 4.3;
const STOP_RING = 1.9;
/** Interchange geometry: line dot, white padding round the dots, black outline. */
const DOT = 4.4;
const HUB_PAD = 3.2;
const HUB_OUT = 1.7;
const R_HUB = DOT + HUB_PAD + HUB_OUT + 2;
/** A station's tick: how far it stands out of the line, and how wide it is (a small square). */
const TICK_LEN = 3.4;
const TICK_W = 3.8;
/** `a` laid over `bg` at `alpha`, as one solid colour (#rrggbb). */
const mixColour = (a: string, bg: string, alpha: number) => {
  const h = (c: string, k: number) => parseInt(c.length === 4 ? c[k / 2 + 1].repeat(2) : c.slice(k + 1, k + 3), 16);
  return '#' + [0, 2, 4].map((k) => Math.round(h(a, k) * alpha + h(bg, k) * (1 - alpha)).toString(16).padStart(2, '0')).join('');
};
/** Interchange rings (Moscow map): radius of a one-line ring, and ring width. */
const RING_R = 8.6;
const RING_W = 4.6;
interface HubCircle { c: P; r: number; lines: string[]; plain?: boolean }
interface HubGeo { circles: HubCircle[]; links: { a: number; b: number; kind: 'passage' | 'walk' }[] }

/** Convex hull (monotone chain) of a few points. */
const convexHull = (pts: P[]): P[] => {
  const ps = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (ps.length < 3) return ps;
  const cross = (o: P, a: P, b: P) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: P[] = [], hi: P[] = [];
  for (const p of ps) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...ps].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
};
const MORPH_MS = 700;
/** Sets of names are this far apart in zoom; a settle changes set past SET_UP / SET_DOWN of a set's own scale. */
const SET_STEP = 2.5;
const SET_UP = 1.9;
const SET_DOWN = 0.65;

const clampScale = (s: number) => Math.min(7, Math.max(0.02, s));

const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

export const MapView: React.FC<Props> = ({
  prep, service, lang, dark, live, view, showFuture, fromId, toId, route, onTapStation, onLongPressStation, onTapEmpty, onGesture, subLang, insets, topExtra = 0, labelK = 1, noNames = false, poster = false, pictos = false, subK, extras, morph, outline = false, tiles = false, intro = 0, threeD = false, onLabelFit, on3dFail,
}) => {
  const renderT0 = perfOn ? performance.now() : 0;
  const { city } = prep;
  // the lines drawn at a station: with future lines hidden, only the ones open there (an interchange
  // with a planned line is an ordinary stop until that line is shown)
  // (the one-way pieces of a loop, and a planned extension, are the same line as the line they run on
  // from: no interchange there)
  const sameLine = (a: string, b: string, at: string) => {
    const la = city.lines.find((l) => l.id === a), lb = city.lines.find((l) => l.id === b);
    if (!la || !lb) return false;
    const ext = la.extendsLine === b ? la : lb.extendsLine === a ? lb : undefined;
    if (ext) return !ext.extendsAt || ext.extendsAt === at;
    return (la.oneWay || lb.oneWay) && la.short === lb.short && la.color === lb.color;
  };
  const shownLines = (id: string) => {
    const ls = showFuture ? city.stations[id].lines : city.stations[id].lines.filter((l) => prep.stations[id].openLines.includes(l));
    return ls.filter((l, i) => !ls.slice(0, i).some((m) => sameLine(l, m, id)));
  };
  const wrapRef = useRef<HTMLDivElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const cam = useRef<Cam>({ x: 0, y: 0, s: 1 });
  const [tState, setT] = useState(view === 'geo' ? 1 : 0);
  const t = morph ?? tState;
  const tRef = useRef(t);
  tRef.current = t;
  const [labelScale, setLabelScale] = useState(1);
  const animRef = useRef(0);
  const userMovedRef = useRef(false);

  const tilesRef = useRef<HTMLDivElement>(null);
  const basemap = useRef<GeoBasemap | null>(null);
  const [tilesReady, setTilesReady] = useState(false);
  /** Hard zoom-out floor (a little below the whole-network fit) and pan bounds. */
  const minScale = useRef(0.2);
  const panBox = useRef<{ minX: number; minY: number; maxX: number; maxY: number } | null>(null);
  const clampCam = () => {
    const c = cam.current, el = wrapRef.current, b = panBox.current;
    if (!el || !b) return;
    const W = el.clientWidth, H = el.clientHeight;
    // keep some of the network on screen: its box may not leave the middle half of the view
    const x0 = b.minX * c.s + c.x, x1 = b.maxX * c.s + c.x, y0 = b.minY * c.s + c.y, y1 = b.maxY * c.s + c.y;
    if (x1 < W * 0.3) c.x += W * 0.3 - x1;
    if (x0 > W * 0.7) c.x -= x0 - W * 0.7;
    if (y1 < H * 0.3) c.y += H * 0.3 - y1;
    if (y0 > H * 0.7) c.y -= y0 - H * 0.7;
  };
  /** Deepest zoom, per layout (schematic, geographic): names at most about twice their size (2.4x the opening view). */
  const maxScale = useRef<[number, number]>([7, 7]);
  const zoomClamp = (s: number) => Math.min(maxScale.current[tRef.current >= 0.5 ? 1 : 0], 7, Math.max(minScale.current, s));
  /** Names keep their on-screen size while a gesture is in flight (placement catches up when it settles). */
  const labelsG = useRef<SVGGElement>(null);
  const labelScaleRef = useRef(1);
  // Names are part of the map: drawn in map units, they zoom with it and never move.
  const syncLabelSize = () => labelsG.current?.style.setProperty('--k', '1');
  /** The camera the SVG is actually drawn at (the rest of a gesture is a GPU transform on top). */
  const drawn = useRef<{ x: number; y: number; s: number } | null>(null);
  const liveFrame = useRef(0);
  const sharpAt = useRef(0);
  /** Redraw the map at the camera: sharp, but repaints every shape. */
  const apply = () => {
    cancelAnimationFrame(liveFrame.current); liveFrame.current = 0;
    clampCam();
    syncLabelSize();
    const { x, y, s } = cam.current;
    gRef.current?.setAttribute('transform', `translate(${x} ${y}) scale(${s})`);
    drawn.current = { x, y, s };
    const svg = gRef.current?.ownerSVGElement;
    if (svg && svg.style.transform) svg.style.transform = '';
    if (tRef.current > 0) basemap.current?.sync(cam.current, prep.geoXform);
  };
  /**
   * During a pan or pinch: move and scale the map as it is already drawn, as one
   * composited layer, at most once a frame; `settle` redraws it sharp at the end.
   */
  const applyLive = () => {
    clampCam();
    if (liveFrame.current) return;
    liveFrame.current = requestAnimationFrame(() => {
      liveFrame.current = 0;
      const b = drawn.current, svg = gRef.current?.ownerSVGElement;
      if (!b || !svg) { apply(); return; }
      const c = cam.current, k = c.s / b.s;
      // Zoomed well past what was drawn: redraw sharp now rather than magnify the old picture
      // until release (text would blur); at most every 400 ms so the pinch stays fluid.
      const now = performance.now();
      if (k > 1.6 && now - sharpAt.current > 400) { sharpAt.current = now; perf.redraw('sharp'); apply(); return; }
      if (k !== 1) scaledLayer.current = true;
      if (svg.style.willChange) svg.style.willChange = '';
      svg.style.transform = `translate3d(${c.x - k * b.x}px, ${c.y - k * b.y}px, 0) scale(${k})`;
      if (tRef.current > 0) basemap.current?.sync(cam.current, prep.geoXform);
    });
  };
  /**
   * Names are part of the picture, as in a metro app: laid out once for a set, they grow and shrink
   * with the map. A city has a few sets, 2.5x apart: the one for the view it opens on, one further
   * out (towards the whole network) and one closer in (room for more names). A zoom that settles
   * changes the set only once the names have grown to 1.9x or shrunk to 0.75x their usual size.
   * (Posters keep one layout for the whole-network view and 2x, 4x, 8x closer.)
   */
  const fitScale = useRef<[number, number]>([1, 1]);
  /** Scale of the view each layout opens on: its set of names is drawn at the usual size there. */
  const openScale = useRef<[number, number]>([1, 1]);
  /** The set of names in use (index into the layout's sets, see relabel), and for which layout. */
  const nameSet = useRef<{ k: number; geo: number } | null>(null);
  /** The view a city opens on (set by the initial fit; the fly-in lands here). */
  const startCam = useRef<{ x: number; y: number; s: number } | null>(null);
  /**
   * The map's GPU layer was shown scaled (pinch, zoom, flight). Chrome on Android then keeps drawing
   * the layer at the resolution it had while scaled, even once it is redrawn at the new zoom: a
   * pinch in left the whole map blurred (S25, Chrome 158). Dropping the layer hint for two frames
   * after the redraw makes Chrome raster it afresh at the screen's resolution.
   */
  const scaledLayer = useRef(false);
  const sharpenLayer = () => {
    const svg = gRef.current?.ownerSVGElement;
    if (!scaledLayer.current || !svg) return;
    scaledLayer.current = false;
    svg.style.willChange = 'auto';
    requestAnimationFrame(() => requestAnimationFrame(() => { if (svg.style.willChange === 'auto') svg.style.willChange = ''; }));
  };
  const settle = () => {
    if (perf.end()) perf.redraw('settle');
    apply();
    relabel();
    sharpenLayer();
  };
  /** Pick the names' zoom level for the camera (lays the names out again when it changes). */
  const relabel = () => {
    const geo = tRef.current >= 0.5 ? 1 : 0;
    const fit = fitScale.current[geo] || cam.current.s;
    const s = cam.current.s;
    let ls: number;
    if (poster) {
      const level = Math.max(0, Math.min(6, Math.round(Math.log2(s / fit))));
      ls = fit * 2 ** level;
    } else {
      const open = openScale.current[geo] || fit;
      // out from the opening view: a set at the whole network (and one between, for a city opening far in)
      const sets = [...(open / SET_STEP > fit * 1.3 ? [fit, open / SET_STEP] : open > fit * 1.3 ? [fit] : []), open, open * SET_STEP];
      const home = sets.indexOf(open);
      let k = nameSet.current?.geo === geo ? nameSet.current.k
        : sets.reduce((b, r, i) => (Math.abs(Math.log(s / r)) < Math.abs(Math.log(s / sets[b])) ? i : b), home);
      k = Math.max(0, Math.min(sets.length - 1, k));
      while (k < sets.length - 1 && s / sets[k] > SET_UP) k++;
      while (k > 0 && s / sets[k] < SET_DOWN) k--;
      nameSet.current = { k, geo };
      ls = sets[k];
    }
    ls = Math.round(ls * 1e4) / 1e4;
    setLabelScale((old) => (old === ls ? old : ls));
  };

  const lineColor = useCallback((id: string) => {
    const l = city.lines.find((ln) => ln.id === id)!;
    return dark && l.colorDark ? l.colorDark : l.color;
  }, [city, dark]);

  // ---------- camera ----------
  /**
   * Camera that fits `box` inside the viewport minus screen-space insets for
   * the floating UI (top bar, side controls, bottom bar or trip sheet).
   */
  /**
   * The part of the map not covered by floating controls, measured from the
   * page: top bar and notice card above, side buttons on the right, the
   * From/To bar and the hint below.
   */
  const safeInsets = (W: number, H: number, bottomPad: number) => {
    const el = wrapRef.current!;
    const wr = el.getBoundingClientRect();
    const rects = (sel: string) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    const gap = 12;
    let t = 70 + topExtra, r = W >= 720 ? 70 : 58, b = Math.max(bottomPad, W >= 720 ? 24 : 96);
    const tops = rects('.topbar, .ribbon').filter((q) => q.bottom - wr.top < H / 2);
    if (tops.length) t = Math.max(...tops.map((q) => q.bottom - wr.top)) + gap;
    const side = rects('.mapctl');
    if (side.length) r = Math.max(r, wr.right - Math.min(...side.map((q) => q.left)) + gap);
    const bottoms = rects('.odbar, .hint').filter((q) => q.top - wr.top > H / 2);
    if (bottoms.length) b = Math.max(bottomPad, wr.bottom - Math.min(...bottoms.map((q) => q.top)) + gap);
    return { l: 14, r, t, b };
  };

  /** Screen room the names of the outermost stations need beyond the station box. */
  const labelRoom = (box: { minX: number; minY: number; maxX: number; maxY: number }, tt: number) => {
    const bw = box.maxX - box.minX || 1, bh = box.maxY - box.minY || 1;
    let l = 0, r = 0;
    for (const st of Object.values(city.stations)) {
      if (!showFuture && prep.stations[st.id].status !== 'open') continue;
      const p = lerp(prep.schem[st.id], prep.geo[st.id], tt);
      const px = shownLines(st.id).length > 1 ? 12.5 * labelK : 11.5 * labelK;
      const wpx = Math.max((textWidth100(loc(st.name, lang), 560) / 100) * px,
        subLang && subLang !== lang ? (textWidth100(loc(st.name, subLang), 500) / 100) * px * 0.84 : 0) + 14;
      if ((p.x - box.minX) / bw < 0.1) l = Math.max(l, wpx);
      if ((box.maxX - p.x) / bw < 0.1) r = Math.max(r, wpx);
    }
    void bh;
    const v = (subLang && subLang !== lang ? 34 : 20) * labelK;
    return { l: Math.min(l, 220), r: Math.min(r, 220), t: v, b: v };
  };

  const camFor = (box: { minX: number; minY: number; maxX: number; maxY: number }, pad: number, bottomPad = 0, tt = tRef.current): Cam | null => {
    const el = wrapRef.current;
    if (!el || el.clientWidth === 0) return null;
    const W = el.clientWidth, H = el.clientHeight;
    const ins = insets ?? safeInsets(W, H, bottomPad);
    // Posters and route fits keep their own padding; whole-network fits leave room for names instead.
    const room = insets || pad > 40 ? { l: 0, r: 0, t: 0, b: 0 } : labelRoom(box, tt);
    // on a phone the names may not eat the screen: cap their room to a share of it
    const kx = Math.min(1, (W * 0.3) / Math.max(1, room.l + room.r)), ky = Math.min(1, (H * 0.2) / Math.max(1, room.t + room.b));
    room.l *= kx; room.r *= kx; room.t *= ky; room.b *= ky;
    const w = W - ins.l - ins.r - room.l - room.r, h = H - ins.t - ins.b - room.t - room.b;
    const pd = insets || pad > 40 ? pad : 6;
    const s = clampScale(Math.min(w / (box.maxX - box.minX + pd * 2), h / (box.maxY - box.minY + pd * 2)));
    return {
      s,
      x: ins.l + room.l + w / 2 - ((box.minX + box.maxX) / 2) * s,
      y: ins.t + room.t + h / 2 - ((box.minY + box.maxY) / 2) * s,
    };
  };

  /**
   * Fly the camera to `target` on the compositor: the map is drawn sharp at the destination once,
   * then the browser animates only the layer's transform (Web Animations), so the flight stays
   * smooth while the main thread is busy laying out the new route, its sheet and names.
   */
  const flyRef = useRef<Animation | null>(null);
  const flyId = useRef(0);
  /** The old view is held on screen while the destination is drawn, before a flight starts. */
  const flyHeld = useRef(false);
  const FLY_MS = 520;
  const fly = (target: Cam) => {
    const svg = gRef.current?.ownerSVGElement, b = drawn.current;
    if (!svg || !b || !svg.animate || tRef.current > 0) { animate(target, null, 450); return; }
    stopCam();
    cam.current = { ...target };
    clampCam();
    const c = cam.current;
    // where the old view sits in the new drawing: scale k about the origin, then shift
    const k = b.s / c.s;
    const from = `translate3d(${b.x - k * c.x}px, ${b.y - k * c.y}px, 0) scale(${k})`;
    // Draw at the destination with its names laid out, holding the old view on screen meanwhile;
    // the flight starts once that work is done, so nothing repaints the layer while it moves.
    apply();
    relabel();
    svg.style.transform = from;
    const id = ++flyId.current;
    flyHeld.current = true;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (id !== flyId.current) return;
      flyHeld.current = false;
      perf.begin('fly');
      scaledLayer.current = true;
      const a = svg.animate([{ transform: from }, { transform: 'translate3d(0, 0, 0) scale(1)' }],
        { duration: FLY_MS, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' });
      svg.style.transform = '';
      flyRef.current = a;
      a.onfinish = () => { if (flyRef.current === a) { flyRef.current = null; settle(); } };
    }));
  };
  /** Stop any camera animation; a compositor flight jumps to where it was going. */
  function stopCam() {
    cancelAnimationFrame(animRef.current);
    const a = flyRef.current, held = flyHeld.current;
    flyId.current++;
    flyHeld.current = false;
    if (a || held) { flyRef.current = null; a?.cancel(); settle(); }
  }

  /** Animate camera and/or morph together. */
  const animate = (target: Cam | null, tTarget: number | null, ms: number) => {
    stopCam();
    const c0 = { ...cam.current };
    const m0 = tRef.current;
    const t0 = performance.now();
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / ms);
      const e = easeInOut(u);
      if (target) {
        cam.current = { x: c0.x + (target.x - c0.x) * e, y: c0.y + (target.y - c0.y) * e, s: c0.s + (target.s - c0.s) * e };
        apply();
      }
      if (tTarget !== null) {
        const v = m0 + (tTarget - m0) * e;
        tRef.current = v;
        setT(u < 1 ? v : tTarget);
      }
      if (u < 1) animRef.current = requestAnimationFrame(step);
      else settle();
    };
    animRef.current = requestAnimationFrame(step);
  };

  const boxAt = (tt: number) => {
    const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const id of Object.keys(city.stations)) {
      if (!showFuture && prep.stations[id].status !== 'open') continue;
      const p = lerp(prep.schem[id], prep.geo[id], tt);
      b.minX = Math.min(b.minX, p.x); b.minY = Math.min(b.minY, p.y);
      b.maxX = Math.max(b.maxX, p.x); b.maxY = Math.max(b.maxY, p.y);
    }
    return b;
  };

  /**
   * The view a city opens on, for the schematic (0) or geographic (1) layout:
   * the whole network, or on a phone closer in, on its interchanges.
   */
  const startFor = (tt: number): Cam | null => {
    const box = boxAt(tt);
    const c = camFor(box, 36, 0, tt);
    const el = wrapRef.current;
    if (!c || !el || insets || el.clientWidth >= 720) return c;
    // Phones start closer in, framing today's interchanges (two or more lines open: the city's core);
    // pinch out for the whole map. 2.2x-6x the whole-network view, so future lines don't push it out.
    const open = Object.values(city.stations).filter((st) => prep.stations[st.id].status === 'open');
    const hubs = open.filter((st) => prep.stations[st.id].openLines.length > 1);
    const core = (hubs.length >= 2 ? hubs : open.length ? open : Object.values(city.stations)).map((st) => lerp(prep.schem[st.id], prep.geo[st.id], tt));
    const hb = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const p of core) { hb.minX = Math.min(hb.minX, p.x); hb.minY = Math.min(hb.minY, p.y); hb.maxX = Math.max(hb.maxX, p.x); hb.maxY = Math.max(hb.maxY, p.y); }
    const hubCam = camFor(hb, 36, 0, tt);
    const s2 = Math.min(c.s * 6, Math.max(c.s * 2.2, (hubCam?.s ?? c.s * 2.2) * 0.85));
    const cx = (hb.minX + hb.maxX) / 2, cy = (hb.minY + hb.maxY) / 2;
    const midX = c.x + ((box.minX + box.maxX) / 2) * c.s, midY = c.y + ((box.minY + box.maxY) / 2) * c.s;
    return { s: s2, x: midX - cx * s2, y: midY - cy * s2 };
  };

  // Initial fit per city; refit on resize until the user takes over.
  useEffect(() => {
    userMovedRef.current = false;
    const fit = () => {
      const c = camFor(boxAt(tRef.current), 36, 0, tRef.current);
      if (c) {
        fitScale.current = [camFor(boxAt(0), 36, 0, 0)?.s ?? c.s, camFor(boxAt(1), 36, 0, 1)?.s ?? c.s];
        openScale.current = [startFor(0)?.s ?? fitScale.current[0], startFor(1)?.s ?? fitScale.current[1]];
        maxScale.current = poster ? [7, 7] : [openScale.current[0] * SET_STEP * SET_UP, openScale.current[1] * SET_STEP * SET_UP];
        nameSet.current = null;
        minScale.current = c.s * 0.8;
        panBox.current = { minX: Math.min(boxAt(0).minX, boxAt(1).minX), minY: Math.min(boxAt(0).minY, boxAt(1).minY),
          maxX: Math.max(boxAt(0).maxX, boxAt(1).maxX), maxY: Math.max(boxAt(0).maxY, boxAt(1).maxY) };
        cam.current = startFor(tRef.current) ?? c;
        startCam.current = { ...cam.current };
        apply(); settle();
      }
    };
    fit();
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { if (!userMovedRef.current) fit(); });
    ro.observe(el);
    refit.current = () => { if (!userMovedRef.current && !route) fit(); };
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prep]);
  // Fly in: from a little further out around the screen centre into the view the city opens on.
  // Its own loop (re-renders that cancel other camera animations don't stop it) on the
  // composited layer: drawn sharp at the destination first, then only moved by the GPU.
  const introRaf = useRef(0);
  useEffect(() => {
    const el = wrapRef.current;
    if (!intro || !el) return;
    // Land in the layout the map is heading for (a view change may still be morphing).
    const tt = morph ?? (view === 'geo' ? 1 : 0);
    stopCam();
    cancelAnimationFrame(introRaf.current);
    if (tRef.current !== tt) { tRef.current = tt; setT(tt); }
    const target = { ...(startFor(tt) ?? startCam.current ?? cam.current) };
    cam.current = { ...target };
    apply();
    const k = 0.55, cx = el.clientWidth / 2, cy = el.clientHeight / 2;
    const from = { s: target.s * k, x: cx - (cx - target.x) * k, y: cy - (cy - target.y) * k };
    cam.current = { ...from };
    applyLive();
    perf.begin('intro');
    const t0 = performance.now(), ms = 900;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / ms);
      const e = 1 - (1 - u) ** 3;
      cam.current = { s: from.s + (target.s - from.s) * e, x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e };
      if (u < 1) { applyLive(); introRaf.current = requestAnimationFrame(step); } else settle();
    };
    introRaf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(introRaf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro]);
  // Names change width with the language; the notice card comes and goes: reframe.
  const refit = useRef<() => void>(() => {});
  useEffect(() => { const id = setTimeout(() => refit.current(), 60); return () => clearTimeout(id); }, [lang, subLang, topExtra, showFuture]);

  // Externally driven morph: frame each end, and glide between them.
  useEffect(() => {
    if (morph === undefined) return;
    const a = camFor(boxAt(0), 36, 0, 0), b = camFor(boxAt(1), 36, 0, 1);
    if (!a || !b) return;
    cam.current = { x: a.x + (b.x - a.x) * morph, y: a.y + (b.y - a.y) * morph, s: a.s + (b.s - a.s) * morph };
    apply();
    if (morph === 0 || morph === 1) settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [morph, prep]);

  // View toggle: morph and reframe together.
  useEffect(() => {
    if (morph !== undefined) return;
    const target = view === 'geo' ? 1 : 0;
    if (target === tRef.current) return;
    animate(route ? null : camFor(boxAt(target), 36, 0, target), target, MORPH_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  // Street basemap: created the first time the geographic view is shown.
  useEffect(() => {
    if (t === 0 || (outline && !tiles) || basemap.current || !tilesRef.current) return;
    let alive = true;
    import('./GeoBasemap').then(async ({ GeoBasemap: GB }) => {
      if (!alive || !tilesRef.current) return;
      const b = new GB(tilesRef.current, dark, lang);
      basemap.current = b;
      await b.init();
      if (!alive) return;
      if (!b.failed) setTilesReady(true);
      b.sync(cam.current, prep.geoXform);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t > 0]);
  useEffect(() => { basemap.current?.setTheme(dark, lang); }, [dark, lang]);
  useEffect(() => { if (t > 0) basemap.current?.sync(cam.current, prep.geoXform); }, [t, prep]);
  useEffect(() => () => { basemap.current?.destroy(); basemap.current = null; }, []);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { basemap.current?.resize(); if (tRef.current > 0) basemap.current?.sync(cam.current, prep.geoXform); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [prep]);

  // ---------- experimental 3D view ----------
  /** The 3D view is mounted from opening until its closing animation ends; it starts from, and hands back, this camera. */
  const [view3d, setView3d] = useState<Cam3D | null>(null);
  /** The flat map stops drawing while 3D covers it (two WebGL maps and the SVG layer are a lot for a phone's GPU). */
  const [hide2d, setHide2d] = useState(false);
  useEffect(() => { if (!threeD) setHide2d(false); }, [threeD]);
  const fail3d = useCallback(() => { setHide2d(false); setView3d(null); on3dFail?.(); }, [on3dFail]);
  useEffect(() => {
    const el = wrapRef.current;
    if (!threeD || view3d || !el) return;
    // Opened while the flat map is still on (or morphing to) the schematic: start where the geographic view opens.
    const c = tRef.current === 1 ? cam.current : (startFor(1) ?? cam.current), xf = prep.geoXform;
    const w = el.clientWidth, h = el.clientHeight;
    setView3d({
      center: unproject(xf, { x: (w / 2 - c.x) / c.s, y: (h / 2 - c.y) / c.s }),
      zoom: Math.log2((c.s * xf.scale) / 512),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threeD]);
  const closed3d = useCallback((c3: Cam3D) => {
    const el = wrapRef.current, xf = prep.geoXform;
    if (el) {
      const s = zoomClamp((512 * Math.pow(2, c3.zoom)) / xf.scale);
      const m = mercator(c3.center[1], c3.center[0]);
      const px = xf.cxS + (m.x - xf.cxG) * xf.scale, py = xf.cyS + (m.y - xf.cyG) * xf.scale;
      cam.current = { x: el.clientWidth / 2 - px * s, y: el.clientHeight / 2 - py * s, s };
      userMovedRef.current = true;
      apply();
    }
    setView3d(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prep]);

  // ---------- geometry for the current morph state ----------
  const frame = useMemo(() => {
    const pos = (id: string) => lerp(prep.schem[id], prep.geo[id], t);
    const r = BEND_R * (1 - t);
    const marks = new Map<string, { p: P; line: string }[]>();
    const segments: [P, P][] = [];
    const lines = prep.lines.map((pl) => {
      const pieces = pl.pieces
        .filter((pc) => showFuture || pc.status === 'open')
        .map((pc) => {
          const pts = pc.verts.map((v) => lerp(v.s, v.g, t));
          const { out, at } = offsetPolyline(pts, showFuture ? pc.off : pc.offOpen ?? pc.off, GAP);
          const isStation = new Set<number>();
          pc.verts.forEach((v, i) => {
            if (!v.station) return;
            isStation.add(at[i]);
            const next = i < pc.verts.length - 1 ? at[i + 1] : out.length;
            const pts2 = out.slice(at[i], Math.max(at[i] + 1, next));
            const p = pts2.length > 1 ? lerp(pts2[0], pts2[pts2.length - 1], 0.5) : pts2[0];
            if (!marks.has(v.station)) marks.set(v.station, []);
            marks.get(v.station)!.push({ p, line: pl.id });
          });
          for (let i = 0; i < out.length - 1; i++) segments.push([out[i], out[i + 1]]);
          const stationAt = new Map<string, number>();
          pc.verts.forEach((v, i) => { if (v.station) stationAt.set(v.station, at[i]); });
          return {
            status: pc.status,
            opens: pc.opens,
            pts: out,
            stationAt,
            d: pathD(out, (i) => (isStation.has(i) ? 0 : r)),
          };
        });
      return { id: pl.id, pieces };
    });
    return { pos, lines, marks, segments };
  }, [prep, t, showFuture]);

  const liveTrains = useMemo(() => (live?.length ? placeTrains(prep, frame, live) : []), [prep, frame, live]);

  // ---------- extras: places and bus links ----------
  /** Railway stations and bus stands: where each one is now, and which metro stations host one. */
  const sprites = useMemo(() => {
    const m = new Map<string, string>();
    for (const lm of prep.landmarks) {
      if (m.has(lm.icon)) continue;
      const px = spritePix(lm.icon, dark);
      if (px) m.set(lm.icon, toDataURL(px));
    }
    return m;
  }, [prep, dark, poster]);
  /** Landmark footprints at the current morph, for drawing and for labels to steer around. */
  const lmNow = useMemo(() => prep.landmarks.filter((lm) => !outline && sprites.has(lm.icon)).map((lm) => {
    const p = lerp(lm.s, lm.g, t);
    return { lm, p, rect: { x0: p.x - lm.w / 2, y0: p.y - lm.h, x1: p.x + lm.w / 2, y1: p.y } };
  }), [prep, sprites, t]);
  const placePos = useMemo(() => {
    const m = new Map<string, P>();
    const half = (7 * labelK) / labelScale + 1;          // marker half-size in map units
    const marks = [...frame.marks.values()].flatMap((mk) => mk.map((k) => k.p));
    /** Icons already set: two railway stations close together (KSR and the bus stand at Majestic) keep apart. */
    const icons: P[] = [];
    const clear = (q: P) => {
      const r = { x0: q.x - half - LINE_W / 2, y0: q.y - half - LINE_W / 2, x1: q.x + half + LINE_W / 2, y1: q.y + half + LINE_W / 2 };
      return !marks.some((k) => Math.abs(k.x - q.x) < half + R_HUB && Math.abs(k.y - q.y) < half + R_HUB)
        && !icons.some((k) => Math.abs(k.x - q.x) < half * 2 + 1 && Math.abs(k.y - q.y) < half * 2 + 1)
        && !lmNow.some(({ rect: lr }) => q.x + half > lr.x0 && q.x - half < lr.x1 && q.y + half > lr.y0 && q.y - half < lr.y1)
        && !frame.segments.some(([a, b]) => segHitsRect(a, b, r));
    };
    for (const pp of prep.places) {
      if (pp.at) { m.set(pp.place.id, lerp(prep.schem[pp.at], prep.geo[pp.at], t)); continue; }
      const base = lerp(pp.s, pp.g, t);
      let q = base;
      // a railway station or bus stand hidden under a line, an interchange or a landmark's picture steps to the nearest clear spot
      if (!clear(base)) {
        search: for (let rr = half; rr <= half * 8; rr += half / 2) {
          for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2;
            const c = { x: base.x + rr * Math.cos(a), y: base.y + rr * Math.sin(a) };
            if (clear(c)) { q = c; break search; }
          }
        }
      }
      m.set(pp.place.id, q);
      icons.push(q);
    }
    return m;
  }, [prep, t, frame, labelK, labelScale, lmNow]);
  const nearKinds = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const pp of prep.places) if (pp.at) { if (!m.has(pp.at)) m.set(pp.at, new Set()); m.get(pp.at)!.add(pp.place.kind); }
    return m;
  }, [prep]);
  const busPaths = useMemo(() => (extras?.buses ?? []).map((b, i) => {
    const at = (id: string) => placePos.get(id) ?? (city.stations[id] ? lerp(prep.schem[id], prep.geo[id], t) : null);
    const pts = [b.from, ...(b.via ?? []), b.to].map(at).filter((q): q is P => !!q);
    if (pts.length < 2) return null;
    if (b.path && b.path.length > 1) {
      // The route's real roads, warped like the rest of the geography, joined to its two ends.
      // On the real map the link is the bus's own road shape; on the schematic it is drawn by the
      // metro's rules — straight and 45° runs with rounded corners — along the way the road goes.
      const raw: P[] = [pts[0], ...b.path.map(([la, lo]) => { const q = prep.place(la, lo); return lerp(q.s, q.g, t); }), pts[pts.length - 1]];
      const road = t >= 0.5 ? raw : besideLines(octilinear(raw, frame.segments), frame.segments);
      // route numbers where the bus sets out (at the airport, beside its dotted line)
      const along = (pts2: P[], dist: number): P => {
        let acc = 0;
        for (let k = 1; k < pts2.length; k++) {
          const sl = Math.hypot(pts2[k].x - pts2[k - 1].x, pts2[k].y - pts2[k - 1].y);
          if (acc + sl >= dist) { const u = (dist - acc) / (sl || 1); return { x: pts2[k - 1].x + (pts2[k].x - pts2[k - 1].x) * u, y: pts2[k - 1].y + (pts2[k].y - pts2[k - 1].y) * u }; }
          acc += sl;
        }
        return pts2[pts2.length - 1];
      };
      let total = 0;
      for (let k = 1; k < road.length; k++) total += Math.hypot(road[k].x - road[k - 1].x, road[k].y - road[k - 1].y);
      const start = along(road, Math.min(70, total * 0.3));
      if (t < 0.5) return { b, d: pathD(road, () => BEND_R * 0.8), mid: start, pts: road };
      return { b, d: pathD(road, () => 0), mid: start, pts: road };
    }
    // gentle arcs, alternating sides, so a link never lies on top of a metro line
    let d = `M${pts[0].x} ${pts[0].y}`, mid = pts[0], longest = 0;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], c = pts[k];
      const len = Math.hypot(c.x - a.x, c.y - a.y);
      const side = (i + k) % 2 ? 1 : -1;
      const ctrl = { x: (a.x + c.x) / 2 - ((c.y - a.y) / len) * len * 0.16 * side, y: (a.y + c.y) / 2 + ((c.x - a.x) / len) * len * 0.16 * side };
      d += `Q${ctrl.x} ${ctrl.y} ${c.x} ${c.y}`;
      if (len > longest) { longest = len; mid = { x: 0.25 * a.x + 0.5 * ctrl.x + 0.25 * c.x, y: 0.25 * a.y + 0.5 * ctrl.y + 0.25 * c.y }; }
    }
    return { b, d, mid, pts };
  }).filter((x) => !!x).map((bp, _i, all) => {
    // posters: a link's route numbers come after the first place it crosses another link, not in the tangle
    if (!poster || !bp.b.path) return bp;
    const cross = (p1: P, p2: P, q1: P, q2: P) => {
      const d = (p2.x - p1.x) * (q2.y - q1.y) - (p2.y - p1.y) * (q2.x - q1.x);
      if (Math.abs(d) < 1e-9) return null;
      const u = ((q1.x - p1.x) * (q2.y - q1.y) - (q1.y - p1.y) * (q2.x - q1.x)) / d, v = ((q1.x - p1.x) * (p2.y - p1.y) - (q1.y - p1.y) * (p2.x - p1.x)) / d;
      return u > 0 && u < 1 && v > 0 && v < 1 ? u : null;
    };
    let acc = 0;
    for (let k = 1; k < bp.pts.length; k++) {
      const a = bp.pts[k - 1], c = bp.pts[k], sl = Math.hypot(c.x - a.x, c.y - a.y);
      for (const o of all) if (o !== bp) for (let m = 1; m < o.pts.length; m++) {
        const u = cross(a, c, o.pts[m - 1], o.pts[m]);
        if (u === null || acc + u * sl < 20) continue;
        // a little past the crossing, along the link
        let dist = acc + u * sl + 45, run = 0;
        for (let j = 1; j < bp.pts.length; j++) {
          const p = bp.pts[j - 1], q = bp.pts[j], l2 = Math.hypot(q.x - p.x, q.y - p.y);
          if (run + l2 >= dist) { const w = (dist - run) / (l2 || 1); return { ...bp, mid: { x: p.x + (q.x - p.x) * w, y: p.y + (q.y - p.y) * w } }; }
          run += l2;
        }
        dist = 0;
      }
      acc += sl;
    }
    return bp;
  }), [extras, placePos, prep, t, city, frame, poster]);

  /** Major roads (posters): warped like the rest of the geography, one path for all. */
  const roads = useMemo(() => {
    const warp = (r: [number, number][]) => r.map(([la, lo]) => { const q = prep.place(la, lo); return lerp(q.s, q.g, t); });
    const dOf = (pts: P[]) => pts.map((p, k) => `${k ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
    const all = (extras?.roads ?? []).map((road) => {
      const paths = road.paths.map(warp);
      // named along its longest stretch, written left to right
      const longest = paths.reduce((a, b) => (b.length > a.length ? b : a), paths[0] ?? []);
      const flip = longest.length > 1 && longest[longest.length - 1].x < longest[0].x;
      return { name: road.name, d: paths.map(dOf).join(''), label: longest.length > 1 ? dOf(flip ? [...longest].reverse() : longest) : '' };
    });
    return { d: all.map((r) => r.d).join(''), named: all.filter((r) => r.label) };
  }, [extras, prep, t]);
  const roadD = roads.d;

  // ---------- map art: relief geography + landmark sprites ----------
  const art = useMemo(() => prep.art.map((f, i) => {
    const pts = f.s.map((p, k) => lerp(p, f.g[k], t));
    return { f, i, pts, d: pathD(pts, () => 0) + (f.closed ? 'Z' : '') };
  }), [prep, t]);
  /**
   * Sand: each beach drawn as a band along the stretch of the sea's edge that
   * lies beside it geographically, so it follows the coast however the
   * schematic has moved it. The sea, drawn on top, covers the seaward half.
   */
  const sand = useMemo(() => {
    const seas = prep.art.filter((f) => f.kind === 'sea');
    const out: string[] = [];
    for (const b of prep.art) {
      if (b.kind !== 'beach' || !b.g.length) continue;
      const xs = b.g.map((p) => p.x), ys = b.g.map((p) => p.y);
      const pad = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 0.15 + 3;
      const box = { x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, y0: Math.min(...ys) - pad, y1: Math.max(...ys) + pad };
      for (const sea of seas) {
        let run: P[] = [];
        const flush = () => { if (run.length > 1) out.push(pathD(run, () => 0)); run = []; };
        sea.g.forEach((g, k) => {
          if (g.x >= box.x0 && g.x <= box.x1 && g.y >= box.y0 && g.y <= box.y1) run.push(lerp(sea.s[k], g, t));
          else flush();
        });
        flush();
      }
    }
    return out;
  }, [prep, t]);
  /** Main river's name, set along its quietest stretch (away from stations). */
  /** The major river with a name, and how far each of its points lies from the nearest station (not zoom-dependent). */
  const river = useMemo(() => {
    if ((t !== 0 && t !== 1) || noNames || outline) return null;
    const riv = art.find((a) => a.f.major && a.f.name);
    if (!riv) return null;
    const pts = riv.pts;
    const cum = [0];
    for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y));
    const stations = Object.keys(city.stations).map((id) => frame.pos(id));
    const near = pts.map((q, j) => {
      if (j % 2) return Infinity; // (every other point is enough)
      let d = Infinity;
      for (const s2 of stations) d = Math.min(d, Math.hypot(s2.x - q.x, s2.y - q.y));
      return d;
    });
    return { name: riv.f.name!, pts, cum, near };
  }, [art, frame, city, t, noNames, outline]);
  /** Its name runs along the stretch furthest from any station, at the names' size for the zoom level. */
  const riverName = useMemo(() => {
    if (!river) return null;
    const { pts, cum, near } = river;
    const size = (12.5 * labelK) / labelScale;
    const len = river.name.length * size * 0.62 + size * 2;
    const total = cum[cum.length - 1];
    if (total < len * 1.2) return null;
    let best = -1, bestScore = -Infinity;
    for (let k = 0; k < pts.length; k++) {
      if (cum[k] < len / 2 || cum[k] > total - len / 2) continue;
      let dmin = Infinity;
      for (let j = 0; j < pts.length; j += 2) if (Math.abs(cum[j] - cum[k]) <= len / 2) dmin = Math.min(dmin, near[j]);
      if (dmin > bestScore) { bestScore = dmin; best = k; }
    }
    if (best < 0) return null;
    let seg = pts.filter((_, k) => Math.abs(cum[k] - cum[best]) <= len / 2 + size);
    if (seg[seg.length - 1].x < seg[0].x) seg = [...seg].reverse();
    return { d: pathD(seg, () => 0), text: river.name, size };
  }, [river, labelK, labelScale]);

  const posRef = useRef(frame.pos);
  posRef.current = frame.pos;

  // ---------- route ----------
  const routeStations = useMemo(() => {
    const s = new Set<string>();
    route?.legs.forEach((l) => { if (l.kind === 'ride') l.stations.forEach((id) => s.add(id)); });
    return s;
  }, [route]);

  /**
   * Route legs, each drawn in its direction of travel. A leg already on screen
   * (same line, same start) keeps its drawing; only what was added draws in,
   * so moving the destination extends the route instead of redrawing it.
   */
  const shownLegs = useRef(new Map<string, number>());
  const routePaths = useMemo(() => {
    if (!route) { shownLegs.current = new Map(); return []; }
    const prev = shownLegs.current;
    const next = new Map<string, number>();
    let order = 0;
    const out = route.legs.flatMap((leg) => {
      if (leg.kind !== 'ride') return [];
      const line = frame.lines.find((l) => l.id === leg.lineId)!;
      const a = leg.stations[0], b = leg.stations[leg.stations.length - 1];
      for (const pc of line.pieces) {
        const ia = pc.stationAt.get(a), ib = pc.stationAt.get(b);
        if (ia === undefined || ib === undefined) continue;
        let pts = pc.pts.slice(Math.min(ia, ib), Math.max(ia, ib) + 1);
        if (ia > ib) pts = [...pts].reverse();
        let len = 0;
        for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
        len += 20;
        const id = `${leg.lineId}|${a}`;
        const had = prev.get(id);
        next.set(id, len);
        const grow = had === undefined ? len : Math.max(0, len - had);
        const delay = had === undefined ? FLY_MS / 1000 + 0.2 + order++ * 0.25 : 0;
        return [{ key: `${id}|${Math.round(len)}`, d: pathD(pts, () => BEND_R * (1 - t)), color: lineColor(leg.lineId), len, from: grow, delay }];
      }
      return [];
    });
    shownLegs.current = next;
    return out;
  }, [route, frame, lineColor, t]);

  // Fit to a new route.
  useEffect(() => {
    if (!route) return;
    const ids = [...routeStations];
    const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const id of ids) {
      const p = frame.pos(id);
      b.minX = Math.min(b.minX, p.x); b.minY = Math.min(b.minY, p.y);
      b.maxX = Math.max(b.maxX, p.x); b.maxY = Math.max(b.maxY, p.y);
    }
    const el = wrapRef.current;
    const phone = el && el.clientWidth < 720;
    const c = camFor(b, 56, phone ? el!.clientHeight * 0.5 : 0);
    if (c) { userMovedRef.current = true; fly(c); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route]);

  /**
   * Interchanges, Moscow-map style. Lines that meet in one station share one circle, its ring
   * split between their colours; a station joined by a passage or skywalk (move 'walk') is its
   * own ring tied on by a short bar (a dumbbell); a separate station down the street (move
   * 'down-up', or `walk`) is its own ring joined by a dotted walking line. A separate ring slides
   * along its own line, towards the side with more room.
   */
  const hubGeo = useMemo(() => {
    const out = new Map<string, HubGeo>();
    const xfers = city.transfers ?? [];
    const kindOf = (st: string, a: string, b: string): 'same' | 'passage' | 'walk' => {
      const defs = xfers.filter((x) => x.station === st && ((x.from === a && x.to === b) || (x.from === b && x.to === a)));
      const set = defs.find((x) => x.mark)?.mark;
      if (set) return set;
      if (defs.some((x) => x.walk || x.move === 'down-up')) return 'walk';
      if (defs.some((x) => x.move === 'walk')) return 'passage';
      return 'same';
    };
    for (const [id, mk] of frame.marks) {
      const lines = shownLines(id).filter((l) => mk.some((k) => k.line === l));
      if (lines.length < 2) continue;
      const parent = new Map(lines.map((l) => [l, l]));
      const root = (l: string): string => (parent.get(l) === l ? l : root(parent.get(l)!));
      for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
        if (kindOf(id, lines[i], lines[j]) === 'same') parent.set(root(lines[j]), root(lines[i]));
      }
      const groups = [...new Set(lines.map(root))].map((r) => lines.filter((l) => root(l) === r));
      const circleOf = (g: string[]): HubCircle => {
        const pts = g.map((l) => mk.find((k) => k.line === l)!.p);
        const c = { x: pts.reduce((a2, q) => a2 + q.x, 0) / pts.length, y: pts.reduce((a2, q) => a2 + q.y, 0) / pts.length };
        const spread = Math.max(0, ...pts.map((q) => Math.hypot(q.x - c.x, q.y - c.y)));
        return { c, r: Math.max(RING_R, spread + LINE_W / 2 + RING_W + 0.6), lines: g };
      };
      // the station with the most (open) lines stays put, the metro's before a railway's; the others step along their own line
      const rail = (g: string[]) => g.filter((l) => city.lines.find((ln) => ln.id === l)?.style === 'rail').length;
      groups.sort((x, y) => y.length - x.length || rail(x) - rail(y));
      const circles = [circleOf(groups[0])];
      const links: HubGeo['links'] = [];
      for (const g of groups.slice(1)) {
        const kind = g.some((l) => groups[0].some((m) => kindOf(id, l, m) === 'walk')) ? 'walk' : 'passage';
        const own = circleOf(g);
        const line = city.lines.find((ln) => ln.id === g[0])!;
        const i = line.stations.indexOf(id);
        // a separate one-line stop that its line already draws apart (a corridor's other track, or a
        // poster's own point for it) stays where it is: a stop is never moved off where its train calls
        const apart = Math.hypot(own.c.x - circles[0].c.x, own.c.y - circles[0].c.y);
        if (kind === 'walk' ? g.length === 1 && apart >= LINE_W * 0.9 : apart >= circles[0].r + own.r + 4) {
          // on the line exactly as drawn (offsets beside other lines included)
          let snap = own.c, sd = Infinity;
          for (const pc of frame.lines.find((x) => x.id === g[0])?.pieces ?? []) for (let k2 = 1; k2 < pc.pts.length; k2++) {
            const u = pc.pts[k2 - 1], v = pc.pts[k2], dx = v.x - u.x, dy = v.y - u.y, L2 = dx * dx + dy * dy || 1;
            const tt = Math.max(0, Math.min(1, ((own.c.x - u.x) * dx + (own.c.y - u.y) * dy) / L2));
            const q = { x: u.x + tt * dx, y: u.y + tt * dy }, d2 = Math.hypot(q.x - own.c.x, q.y - own.c.y);
            if (d2 < sd) { sd = d2; snap = q; }
          }
          // (a stop of several lines keeps its ring centred across them)
          circles.push({ ...own, c: g.length === 1 ? snap : own.c });
          links.push({ a: 0, b: circles.length - 1, kind });
          continue;
        }
        const want = kind === 'walk' && g.length === 1 ? circles[0].r + R_STOP + 9 : circles[0].r + own.r + (kind === 'passage' ? 13 : 16);
        const fl = frame.lines.find((x) => x.id === g[0]);
        let best: P | null = null, room = -Infinity;
        for (const nb of [line.stations[i - 1], line.stations[i + 1]]) {
          if (!nb || !frame.marks.has(nb)) continue;
          // along the line as drawn (its bends and its offset beside other lines), towards the neighbour
          const pc = fl?.pieces.find((x) => x.stationAt.has(id) && x.stationAt.has(nb));
          // (where the line is drawn in two pieces between them, straight towards the neighbour's mark)
          const nbMark = frame.marks.get(nb)?.find((k) => k.line === g[0])?.p ?? frame.pos(nb);
          const path = pc
            ? (() => { const ia = pc.stationAt.get(id)!, ib = pc.stationAt.get(nb)!; return ia <= ib ? pc.pts.slice(ia, ib + 1) : pc.pts.slice(ib, ia + 1).reverse(); })()
            : [own.c, nbMark];
          let len = 0;
          for (let k = 1; k < path.length; k++) len += Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y);
          if (len < 1) continue;
          // stop short of the neighbour: room for its own mark and the walking dots
          // a passage's double bar must show between the two rings, even where the next stop is close
          const dist = Math.min(want, len - RING_R * (kind === 'passage' ? 1.5 : 2.2));
          if (dist < own.r + circles[0].r + (kind === 'passage' ? 8 : 3)) continue;
          let acc = 0, cand = path[path.length - 1];
          for (let k = 1; k < path.length; k++) {
            const sl = Math.hypot(path[k].x - path[k - 1].x, path[k].y - path[k - 1].y);
            if (acc + sl >= dist) { const u = (dist - acc) / (sl || 1); cand = { x: path[k - 1].x + (path[k].x - path[k - 1].x) * u, y: path[k - 1].y + (path[k].y - path[k - 1].y) * u }; break; }
            acc += sl;
          }
          // well clear of the neighbouring stations' marks, and never towards a neighbouring interchange
          let others = Infinity;
          for (const [oid, om] of frame.marks) if (oid !== id) for (const m of om) others = Math.min(others, Math.hypot(m.p.x - cand.x, m.p.y - cand.y));
          const score = len + 4 * Math.min(others, 50) - (shownLines(nb).length > 1 ? 400 : 0);
          if (score > room) { room = score; best = cand; }
        }
        // whatever the slide, the stop stays on its line as drawn
        const onOwn = (q: P) => {
          let snap = q, sd = Infinity;
          for (const pc of frame.lines.find((x) => x.id === g[0])?.pieces ?? []) for (let k2 = 1; k2 < pc.pts.length; k2++) {
            const u = pc.pts[k2 - 1], v = pc.pts[k2], dx = v.x - u.x, dy = v.y - u.y, L2 = dx * dx + dy * dy || 1;
            const tt = Math.max(0, Math.min(1, ((q.x - u.x) * dx + (q.y - u.y) * dy) / L2));
            const r2 = { x: u.x + tt * dx, y: u.y + tt * dy }, d2 = Math.hypot(r2.x - q.x, r2.y - q.y);
            if (d2 < sd) { sd = d2; snap = r2; }
          }
          return snap;
        };
        circles.push({ ...own, c: onOwn(best ?? { x: own.c.x + want, y: own.c.y }) });
        links.push({ a: 0, b: circles.length - 1, kind });
      }
      // a station joined to the others only by a walk is an ordinary stop of its own line (a tick, or
      // the MRTS's round stop), not an interchange ring
      circles.forEach((c, ci) => {
        const ls = links.filter((ln) => ln.a === ci || ln.b === ci);
        if (c.lines.length === 1 && ls.length && ls.every((ln) => ln.kind === 'walk')) { c.plain = true; c.r = R_STOP + STOP_RING + 1; }
      });
      out.set(id, { circles, links });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, frame, showFuture]);

  // ---------- labels (recomputed when zoom settles, not per frame) ----------
  const labels = useMemo(() => {
    if ((t !== 0 && t !== 1) || outline) return [];
    const layoutT0 = perfOn ? performance.now() : 0;
    const items: LabelItem[] = [];
    const termini = new Set(city.lines.flatMap((l) => [l.stations[0], l.stations[l.stations.length - 1]]));
    const prevOf = new Map<string, string>();
    for (const l of city.lines) l.stations.forEach((id, i) => { if (i > 0 && !prevOf.has(id)) prevOf.set(id, l.stations[i - 1]); });
    for (const st of Object.values(city.stations)) {
      if (noNames) break;
      const info = prep.stations[st.id];
      if (!showFuture && info.status !== 'open') continue;
      if (!frame.marks.has(st.id)) continue;
      const hub = shownLines(st.id).length > 1;
      const open = info.status === 'open';
      // Local line direction for perpendicular label sides.
      const line = city.lines.find((l) => l.id === st.lines[0])!;
      const i = line.stations.indexOf(st.id);
      const a = frame.pos(line.stations[Math.max(0, i - 1)]);
      const b = frame.pos(line.stations[Math.min(line.stations.length - 1, i + 1)]);
      const dir = Math.hypot(b.x - a.x, b.y - a.y) > 1 ? { x: b.x - a.x, y: b.y - a.y } : null;
      const hint = t === 0 ? st.label : st.geoLabel;
      items.push({
        id: st.id,
        anchor: frame.pos(st.id),
        text: loc(st.name, lang),
        px: (hub ? 12.5 : 11.5) * labelK,
        // measured at the weight it is drawn in (styles.css: .st-label 560, .hub 600, .future 500, .sel 780):
        // a script with fixed weights draws 560 as bold (Noto Sans Tamil: 700), much wider than 500
        weight: st.id === fromId || st.id === toId ? 780 : !open ? 500 : hub ? 600 : 560,
        prio: (routeStations.has(st.id) ? 0 : 10) + (hub ? 1 : termini.has(st.id) ? 2 : 4) + (open ? 0 : 2),
        clear: hub ? R_HUB + 2 : poster ? LINE_W / 2 + TICK_LEN + 1.6 : R_STOP + STOP_RING + 1,
        prefer: sidesFor(dir, hint),
        ...(poster && t === 0 && st.labelFixed && hint ? { fixed: true } : {}),
        prev: prevOf.get(st.id),
        // a poster names every station, the way printed metro maps do, and never over a line
        must: poster,
        strict: poster,
        sub: subLang && subLang !== lang ? loc(st.name, subLang) : undefined,
        subK,
        icons: (() => { const ic = pictosFor(st, open, pictos, nearKinds.get(st.id)); return ic.length ? ic : undefined; })(),
      });
    }
    // Opening-date tags on unfinished sections.
    if (showFuture && !noNames) {
      frame.lines.forEach((l) => l.pieces.forEach((pc, k) => {
        if (pc.status === 'open' || !pc.opens || pc.pts.length < 3) return;
        const mid = pc.pts[Math.floor(pc.pts.length / 2)];
        items.push({
          id: `opens|${l.id}|${k}`, anchor: mid, text: formatOpens(pc.opens, lang),
          px: 10.5 * labelK, weight: 750, prio: 19, clear: LINE_W, prefer: poster ? ['s', 'e', 'w', 'n'] : ['e', 'w', 'n', 's'],
        });
      }));
    }
    // Places the bus links reach (termini, railway stations), named in both languages.
    for (const { place: pl, at } of prep.places) {
      if (at || noNames) continue;
      const pp = placePos.get(pl.id)!;
      items.push({
        id: `pl|${pl.id}`, anchor: pp, text: loc(pl.name, lang), px: 11 * labelK, weight: 600, prio: 15,
        clear: 9 / labelScale, prefer: ['e', 'w', 's', 'n'],
        sub: subLang && subLang !== lang ? loc(pl.name, subLang) : undefined, subK,
      });
    }
    // Bus route numbers, set beside where their dotted link sets out.
    busPaths.forEach(({ b, mid }, i) => items.push({
      id: `bus|${i}`, anchor: mid, text: b.routes.join(' · '), px: 9.5 * labelK, weight: 750, prio: 16,
      // below and to the right of where the link sets out, clear of every line (its own too)
      clear: 4 / labelScale, prefer: ['se', 'e', 's', 'sw', 'ne', 'w', 'n', 'nw'], icons: ['bus'], yields: !poster, strict: true, must: poster,
    }));
    // Line-number roundels at each end of a line, pointing away from it.
    if (!noNames) {
      const seen = new Set<string>();
      for (const l of city.lines) {
        const short = l.short ?? '';
        // a ring has no ends
        if (!short || l.loop) continue;
        for (const end of [0, 1]) {
          const ids = end ? [...l.stations].reverse() : l.stations;
          const term = ids[0];
          // where an extension joins its line the line runs on: no end there (for either piece)
          const joined = city.lines.some((m) => m !== l && (m.extendsLine === l.id || l.extendsLine === m.id) && m.stations.includes(term)
            && ((m.extendsLine === l.id ? m : l).extendsAt ?? term) === term
            && (showFuture || prep.stations[term].openLines.includes(m.id)));
          if (joined) continue;
          const key = `${short}|${l.color}|${term}`;
          if (seen.has(key) || !frame.marks.has(term)) continue;
          if (!showFuture && prep.stations[term].status !== 'open') continue;
          seen.add(key);
          // (on a poster, where the line stops apart from the others at a shared station, from its own stop)
          const at = (id: string) => (poster ? frame.marks.get(id)?.find((m) => m.line === l.id)?.p : undefined) ?? frame.pos(id);
          const a = at(ids[1] ?? term), b = at(term);
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          const dirs: LabelDir[] = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
          const k = Math.round(((ang + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 4)) % 8;
          const d = 15 + Math.max(0, short.length - 1) * 6;
          items.push({
            id: `rd|${l.id}|${end}`, anchor: b, text: '', px: 12, weight: 400, prio: 12.5,
            clear: R_HUB, prefer: [dirs[k], dirs[(k + 1) % 8], dirs[(k + 7) % 8]], box: { w: d * labelK, h: 15 * labelK }, strict: true,
          });
        }
      }
    }
    const markObs = poster
      ? [...frame.marks.entries()].flatMap(([id, pts]) => hubGeo.get(id)?.circles.map((c) => ({ id, p: c.c, r: c.r + 2 })) ?? [{ id, p: pts[0].p, r: R_STOP + STOP_RING }])
      : [...frame.marks.entries()].map(([id, pts]) => ({ id, p: pts[0].p, r: shownLines(id).length > 1 ? R_HUB : R_STOP + STOP_RING }));
    // nor on a railway station's or bus stand's icon (its own name sits beside it)
    if (!noNames && !outline) {
      const iconR = (7 * labelK) / labelScale + 1;
      for (const pp of prep.places) if (!pp.at) markObs.push({ id: `pl|${pp.place.id}`, p: placePos.get(pp.place.id)!, r: iconR });
    }
    // names keep clear of the dotted bus links too
    const busSegs = busPaths.flatMap((bp) => bp.pts.slice(1).map((q, k) => [bp.pts[k], q] as [P, P]));
    const placed = placeLabels(items, { segments: [...frame.segments, ...busSegs], lineHalf: LINE_W / 2, marks: markObs, soft: lmNow.map((x) => x.rect) }, labelScale);
    if (perfOn) perf.layout(performance.now() - layoutT0);
    return placed;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame, labelScale, lang, subLang, routeStations, showFuture, lmNow, placePos, busPaths, nearKinds, pictos, hubGeo, t === 0 || t === 1, fromId, toId]);
  /**
   * A landmark that a name had to cover steps aside to the nearest clear spot
   * (no name, line or station there), at most about its own width away.
   */
  const lmShown = useMemo(() => {
    if (!lmNow.length) return lmNow;
    const t0 = perfOn ? performance.now() : 0;
    const over = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
    // (railway stations' and bus stands' icons are kept clear too)
    const iconR = (7 * labelK) / labelScale + 1;
    const icons = noNames || outline ? [] : prep.places.filter((pp) => !pp.at).map((pp) => placePos.get(pp.place.id)!)
      .map((q) => ({ x0: q.x - iconR, y0: q.y - iconR, x1: q.x + iconR, y1: q.y + iconR }));
    const rects = [...labels.map((lb) => lb.rect), ...icons];
    const placedLm: Rect[] = [];
    const out = lmNow.map((it) => {
      const w = it.rect.x1 - it.rect.x0, h = it.rect.y1 - it.rect.y0;
      const at = (p: P): Rect => ({ x0: p.x - w / 2, y0: p.y - h, x1: p.x + w / 2, y1: p.y });
      const free = (r: Rect) => !rects.some((q) => over(q, r)) && !placedLm.some((q) => over(q, r))
        && !frame.segments.some(([a, b]) => segHitsRect(a, b, { x0: r.x0 - LINE_W / 2, y0: r.y0 - LINE_W / 2, x1: r.x1 + LINE_W / 2, y1: r.y1 + LINE_W / 2 }));
      let p = it.p, rect = it.rect;
      if (rects.some((q) => over(q, it.rect))) {
        const maxR = Math.max(w, h) * 1.2;
        search: for (let r = 3; r <= maxR; r += 3) {
          const n = Math.max(8, Math.ceil((2 * Math.PI * r) / 5));
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2;
            const q = { x: it.p.x + r * Math.cos(a), y: it.p.y + r * Math.sin(a) };
            if (free(at(q))) { p = q; rect = at(q); break search; }
          }
        }
      }
      placedLm.push(rect);
      return { ...it, p, rect };
    });
    if (perfOn) perf.cost('landmarks aside', performance.now() - t0);
    return out;
  }, [lmNow, labels, frame, placePos, prep, labelK, labelScale, noNames, outline]);

  const labelsRef = useRef(labels);
  labelsRef.current = labels;
  labelScaleRef.current = labelScale;
  useLayoutEffect(syncLabelSize, [labels]);
  // ?perf=1: time each render of the map, and let the benchmark drive the camera
  useLayoutEffect(() => {
    if (!perfOn) return;
    perf.render(performance.now() - renderT0);
    perf.driver = {
      get: () => ({ ...cam.current }),
      live: (c) => { cam.current = { ...c }; applyLive(); },
      settle: () => settle(),
      size: () => ({ w: wrapRef.current?.clientWidth ?? 0, h: wrapRef.current?.clientHeight ?? 0 }),
      info: () => ({ city: city.id, lang, dark: dark ? 1 : 0, svgNodes: wrapRef.current?.getElementsByTagName('*').length ?? 0, zoom: +(cam.current.s / (fitScale.current[0] || 1)).toFixed(2) }),
    };
  });

  // ---------- gestures ----------
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const pointers = new Map<number, { x: number; y: number }>();
    let lastMid = { x: 0, y: 0 };
    let lastDist = 0;
    let moved = 0;
    let vx = 0, vy = 0, lastT = 0;
    let down = { x: 0, y: 0 };
    let notified = false;
    let wheelTimer = 0;
    let lastTap = { t: 0, x: 0, y: 0 };
    let holdTimer = 0, held = false;
    /** The station (or station name) under a screen point, if any. */
    const stationAt = (clientX: number, clientY: number): string | null => {
      const rect = el.getBoundingClientRect();
      const c = cam.current;
      const mx = (clientX - rect.left - c.x) / c.s, my = (clientY - rect.top - c.y) / c.s;
      let best: string | null = null, bestD = Infinity;
      for (const id of Object.keys(city.stations)) {
        if (!showFuture && prep.stations[id].status !== 'open') continue;
        const p = posRef.current(id);
        const d = Math.hypot(p.x - mx, p.y - my);
        if (d < bestD) { bestD = d; best = id; }
      }
      if (best && bestD * c.s <= 22) return best;
      const pad = 4 / c.s;
      const hit = labelsRef.current.find((lb) => !lb.id.includes('|') &&
        mx >= lb.rect.x0 - pad && mx <= lb.rect.x1 + pad && my >= lb.rect.y0 - pad && my <= lb.rect.y1 + pad);
      return hit ? hit.id : bestD * c.s <= 30 ? best : null;
    };

    /** Animated zoom by `k` about a screen point (double tap). */
    const zoomTo = (px: number, py: number, k: number) => {
      const c = cam.current;
      const from = { ...c };
      const target = zoomClamp(c.s * k);
      const t0 = performance.now();
      const step = (now: number) => {
        const u = Math.min(1, (now - t0) / 240);
        const e = 1 - (1 - u) ** 3;
        const s1 = from.s + (target - from.s) * e;
        const r = s1 / from.s;
        c.x = px - (px - from.x) * r; c.y = py - (py - from.y) * r; c.s = s1;
        applyLive();
        if (u < 1) animRef.current = requestAnimationFrame(step);
        else settle();
      };
      stopCam();
      perf.begin('zoom');
      animRef.current = requestAnimationFrame(step);
    };

    const momentum = () => {
      const step = () => {
        vx *= 0.93; vy *= 0.93;
        if (Math.abs(vx) < 0.04 && Math.abs(vy) < 0.04) { settle(); return; }
        cam.current.x += vx * 16; cam.current.y += vy * 16;
        applyLive();
        animRef.current = requestAnimationFrame(step);
      };
      perf.begin('fling');
      animRef.current = requestAnimationFrame(step);
    };
    const gesture = () => { if (!notified) { notified = true; onGesture(); } };

    const onDown = (e: PointerEvent) => {
      userMovedRef.current = true;
      stopCam();
      cancelAnimationFrame(introRaf.current);
      if (tRef.current !== 0 && tRef.current !== 1) { const v = Math.round(tRef.current); tRef.current = v; setT(v); }
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        moved = 0; notified = false; vx = vy = 0; down = { x: e.clientX, y: e.clientY }; lastMid = { ...down }; lastT = performance.now();
        held = false; clearTimeout(holdTimer);
        if (onLongPressStation) holdTimer = window.setTimeout(() => {
          if (moved >= 8 || pointers.size !== 1) return;
          const id = stationAt(down.x, down.y);
          if (id) { held = true; onLongPressStation(id); }
        }, 550);
      } else if (pointers.size === 2) {
        clearTimeout(holdTimer);
        const [a, b] = [...pointers.values()];
        lastMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        lastDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const c = cam.current;
      if (pointers.size === 1) {
        const now = performance.now();
        const dx = e.clientX - lastMid.x, dy = e.clientY - lastMid.y;
        moved += Math.abs(dx) + Math.abs(dy);
        if (moved > 8) { gesture(); perf.begin('pan'); }
        c.x += dx; c.y += dy;
        const dt = Math.max(1, now - lastT);
        vx = dx / dt; vy = dy / dt; lastT = now;
        lastMid = { x: e.clientX, y: e.clientY };
        applyLive();
      } else if (pointers.size === 2) {
        gesture();
        perf.begin('pinch');
        const [a, b] = [...pointers.values()];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        moved += 10;
        const rect = el.getBoundingClientRect();
        const px = mid.x - rect.left, py = mid.y - rect.top;
        const k = zoomClamp(c.s * (dist / (lastDist || dist))) / c.s;
        c.x = px - (px - c.x) * k; c.y = py - (py - c.y) * k; c.s *= k;
        c.x += mid.x - lastMid.x; c.y += mid.y - lastMid.y;
        lastMid = mid; lastDist = dist;
        applyLive();
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size === 1) { const [a] = [...pointers.values()]; lastMid = { ...a }; lastDist = 0; }
      if (pointers.size > 0) return;
      settle();
      clearTimeout(holdTimer);
      if (held) { held = false; return; }
      const tap = moved < 8 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8;
      if (tap) {
        const rect = el.getBoundingClientRect();
        const c = cam.current;
        const mx = (e.clientX - rect.left - c.x) / c.s, my = (e.clientY - rect.top - c.y) / c.s;
        let best: string | null = null, bestD = Infinity;
        for (const id of Object.keys(city.stations)) {
          if (!showFuture && prep.stations[id].status !== 'open') continue;
          const p = posRef.current(id);
          const d = Math.hypot(p.x - mx, p.y - my);
          if (d < bestD) { bestD = d; best = id; }
        }
        if (!(best && bestD * c.s <= 22)) {
          // a station's name (or its landmark picture) is a tap target too
          const pad = 4 / c.s;
          const hit = labelsRef.current.find((lb) => !lb.id.includes('|') &&
            mx >= lb.rect.x0 - pad && mx <= lb.rect.x1 + pad && my >= lb.rect.y0 - pad && my <= lb.rect.y1 + pad);
          if (hit) best = hit.id;
          else best = bestD * c.s <= 30 ? best : null;
        }
        const now = performance.now();
        if (best) { lastTap = { t: 0, x: 0, y: 0 }; onTapStation(best, e.clientX, e.clientY); }
        else if (now - lastTap.t < 330 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 40) {
          // double tap on the map: zoom in where tapped
          lastTap = { t: 0, x: 0, y: 0 };
          gesture(); userMovedRef.current = true;
          zoomTo(e.clientX - rect.left, e.clientY - rect.top, 2);
        } else {
          lastTap = { t: now, x: e.clientX, y: e.clientY };
          onTapEmpty();
        }
      } else if (moved > 20) momentum();
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      gesture(); notified = false;
      userMovedRef.current = true;
      stopCam();
      const c = cam.current;
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      perf.begin('wheel');
      const k = zoomClamp(c.s * Math.exp(-e.deltaY * 0.0016)) / c.s;
      c.x = px - (px - c.x) * k; c.y = py - (py - c.y) * k; c.s *= k;
      applyLive();
      clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(settle, 140);
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
      stopCam();
      clearTimeout(wheelTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prep, onTapStation, onTapEmpty, onGesture, showFuture, onLongPressStation]);

  // ---------- render ----------
  const dimAll = !!route;

  /**
   * Interchange, metro-app style: one dot per line in its own colour, joined by
   * grey dashed walkways, inside a white rounded shape with a black outline
   * (a capsule for two lines, a soft triangle for three…). Lines that meet at
   * one point have their dots spread round it so every line stays visible.
   */
  useEffect(() => { if (poster) onLabelFit?.(labels.filter((lb) => lb.forced).length); }, [labels, poster, onLabelFit]);
  /** Labels by station, for the side a station's tick points to. */
  // Android app bundles (metro2.0 scripts/app_bundle.mjs): with ?appexport the exporter drives the
  // camera to each names level and reads the drawn map back, plus the line geometry for routes.
  if (APP_EXPORT && !noNames && !poster) {
    (window as unknown as { __mapExport?: unknown }).__mapExport = {
      levelScale: () => labelScaleRef.current,
      fit: () => fitScale.current[tRef.current >= 0.5 ? 1 : 0],
      setLevel: (level: number) => {
        const fit = fitScale.current[tRef.current >= 0.5 ? 1 : 0];
        cam.current = { ...cam.current, s: fit * 2 ** level };
        minScale.current = Math.min(minScale.current, cam.current.s);
        settle();
        return Math.round(fit * 2 ** level * 1e4) / 1e4;
      },
      start: () => startCam.current,
      geometry: () => ({
        lines: frame.lines.map((l) => ({
          id: l.id,
          pieces: l.pieces.map((pc) => ({
            status: pc.status,
            pts: pc.pts.map((q) => [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100]),
            stations: Object.fromEntries(pc.stationAt),
          })),
        })),
        stations: Object.fromEntries(Object.keys(city.stations).map((id) => {
          const q = frame.pos(id);
          return [id, [Math.round(q.x * 100) / 100, Math.round(q.y * 100) / 100]];
        })),
      }),
    };
  }

  const labelById = useMemo(() => new Map(labels.map((lb) => [lb.id, lb])), [labels]);
  /**
   * A station on one line: a short square tick growing out of the line towards its name
   * (Moscow map), in the line's own colour so the two read as one shape. Lines not yet open are
   * drawn translucent; their ticks take the same tone, solid, so nothing doubles where they meet.
   */
  const stationTick = (id: string, p: P, only?: string) => {
    const l = only ?? shownLines(id)[0] ?? city.stations[id].lines[0];
    const line = city.lines.find((ln) => ln.id === l)!;
    // the MRTS (a hollow, two-rail line) keeps round stops; only metro lines get ticks
    if (line.style === 'rail') {
      const open = prep.stations[id].openLines.includes(l);
      return <circle cx={p.x} cy={p.y} r={open ? R_STOP : R_STOP - 0.9} className={`stop${open ? '' : ' future-dot'}`} style={{ fill: lineColor(l) }} strokeWidth={STOP_RING * 2} paintOrder="stroke" />;
    }
    const i = line.stations.indexOf(id);
    const at = (sid: string | undefined) => (sid && frame.marks.has(sid) ? frame.marks.get(sid)!.find((k) => k.line === l)?.p ?? frame.pos(sid) : null);
    const a = at(line.stations[i - 1]) ?? p, b = at(line.stations[i + 1]) ?? p;
    let tx = b.x - a.x, ty = b.y - a.y;
    const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    let nx = -ty, ny = tx;
    const lb = labelById.get(id);
    if (lb) {
      const cx = (lb.rect.x0 + lb.rect.x1) / 2 - p.x, cy = (lb.rect.y0 + lb.rect.y1) / 2 - p.y;
      if (cx * nx + cy * ny < 0) { nx = -nx; ny = -ny; }
    }
    const open = prep.stations[id].openLines.includes(l);
    const half = open ? LINE_W / 2 : 2.5;
    // from the line's centre (its own colour hides the join) or, on a hollow or translucent line, its edge
    const from = line.style === 'rail' ? half : open ? 0 : half - 0.15;
    const colour = open ? lineColor(l) : mixColour(lineColor(l), dark ? '#111316' : '#ffffff', 0.3);
    const w = open ? TICK_W : TICK_W * 0.75;
    return (
      <line x1={p.x + nx * from} y1={p.y + ny * from} x2={p.x + nx * (half + TICK_LEN)} y2={p.y + ny * (half + TICK_LEN)}
        className="tick" stroke={colour} strokeWidth={w} />
    );
  };

  /** Walking dots between two stations' marks, bowing out on the side clear of other lines, with a walking figure. */
  const walkLink = (A: { c: P; r: number }, B: { c: P; r: number }, k: React.Key) => {
    const len = Math.hypot(B.c.x - A.c.x, B.c.y - A.c.y) || 1, ux = (B.c.x - A.c.x) / len, uy = (B.c.y - A.c.y) / len;
    const p1 = { x: A.c.x + ux * A.r, y: A.c.y + uy * A.r }, p2 = { x: B.c.x - ux * B.r, y: B.c.y - uy * B.r };
    const len2 = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1, bow = Math.max(7, len2 * 0.55);
    const side = (sg: number) => onLines({ x: (p1.x + p2.x) / 2 - uy * bow * sg, y: (p1.y + p2.y) / 2 + ux * bow * sg }, { x: (p1.x + p2.x) / 2 - uy * bow * sg * 0.5, y: (p1.y + p2.y) / 2 + ux * bow * sg * 0.5 }, frame.segments);
    const sg = side(1) <= side(-1) ? 1 : -1;
    // leave each ring sideways, towards the bow
    const a1 = { x: A.c.x + (ux * 0.5 - uy * sg * 0.87) * A.r, y: A.c.y + (uy * 0.5 + ux * sg * 0.87) * A.r };
    const a2 = { x: B.c.x + (-ux * 0.5 - uy * sg * 0.87) * B.r, y: B.c.y + (-uy * 0.5 + ux * sg * 0.87) * B.r };
    const c = { x: (A.c.x + B.c.x) / 2 - uy * bow * sg, y: (A.c.y + B.c.y) / 2 + ux * bow * sg };
    // a walking figure just outside the middle of the bow, striding along it
    const apex = { x: 0.25 * a1.x + 0.5 * c.x + 0.25 * a2.x, y: 0.25 * a1.y + 0.5 * c.y + 0.25 * a2.y };
    const fig = { x: apex.x - uy * sg * 7, y: apex.y + ux * sg * 7 };
    const flip = ux < 0 ? -1 : 1;
    return (
      <g key={k}>
        <path d={`M${a1.x} ${a1.y}Q${c.x} ${c.y} ${a2.x} ${a2.y}`} className="hub-walkdots" fill="none" />
        <g className="hub-walker" transform={`translate(${fig.x} ${fig.y}) scale(${flip} 1)`}>
          <circle cx={0.6} cy={-4.4} r={1.35} />
          <path d="M0.4 -2.6L-0.2 1.2M-0.2 1.2L-2 4.8M-0.2 1.2L1.6 2.8L1.4 4.9M0.3 -1.9L-1.9 -0.2M0.3 -1.9L2.1 -0.6L2.9 0.8" fill="none" />
        </g>
      </g>
    );
  };

  /** Posters: separate stations under different names a short walk apart (City.walks), joined by walking dots. */
  const walksBetween = () => (city.walks ?? []).map(({ a, b }) => {
    const markOf = (id: string, toward: P): { c: P; r: number } | null => {
      const circles = hubGeo.get(id)?.circles;
      if (circles?.length) return circles.reduce((x, y) => (Math.hypot(y.c.x - toward.x, y.c.y - toward.y) < Math.hypot(x.c.x - toward.x, x.c.y - toward.y) ? y : x));
      const m = frame.marks.get(id);
      return m ? { c: m[0].p, r: R_STOP + STOP_RING + 1 } : null;
    };
    const pa = frame.marks.get(a)?.[0].p, pb = frame.marks.get(b)?.[0].p;
    if (!pa || !pb) return null;
    const A = markOf(a, pb), B = markOf(b, pa);
    return A && B ? <g key={`${a}~${b}`} className="st">{walkLink(A, B, 0)}</g> : null;
  });

  const hubMark = (id: string) => {
    const geo = hubGeo.get(id);
    if (!geo) return null;
    const info = prep.stations[id];
    const faded = (l: string) => !info.openLines.includes(l);
    // the ring split into equal arcs, one per line, starting at the top
    const ring = (c: P, r: number, lines: string[]) => {
      const rr = r - RING_W / 2;
      if (lines.length === 1) return <circle cx={c.x} cy={c.y} r={rr} className={`hub-ring${faded(lines[0]) ? ' future' : ''}`} style={{ stroke: lineColor(lines[0]) }} strokeWidth={RING_W} />;
      return lines.map((l, k) => {
        const a0 = -Math.PI / 2 + (k * 2 * Math.PI) / lines.length, a1 = a0 + (2 * Math.PI) / lines.length;
        const d = `M${c.x + rr * Math.cos(a0)} ${c.y + rr * Math.sin(a0)}A${rr} ${rr} 0 0 1 ${c.x + rr * Math.cos(a1)} ${c.y + rr * Math.sin(a1)}`;
        return <path key={l} d={d} className={`hub-ring${faded(l) ? ' future' : ''}`} style={{ stroke: lineColor(l) }} strokeWidth={RING_W} />;
      });
    };
    return (
      <>
        {geo.links.map((ln, k) => {
          const A = geo.circles[ln.a], B = geo.circles[ln.b];
          const len = Math.hypot(B.c.x - A.c.x, B.c.y - A.c.y) || 1, ux = (B.c.x - A.c.x) / len, uy = (B.c.y - A.c.y) / len;
          const p1 = { x: A.c.x + ux * A.r, y: A.c.y + uy * A.r }, p2 = { x: B.c.x - ux * B.r, y: B.c.y - uy * B.r };
          // a walk: dots bowing out beside the line (which runs on, unbroken)
          if (ln.kind === 'walk') return walkLink(A, B, k);
          // a passage: a hollow bar, each edge in the colour of the station it leaves, meeting halfway (Moscow)
          const e = RING_W * 0.62, nx = -uy * e, ny = ux * e;
          const q1 = { x: p1.x - ux * RING_W * 0.5, y: p1.y - uy * RING_W * 0.5 }, q2 = { x: p2.x + ux * RING_W * 0.5, y: p2.y + uy * RING_W * 0.5 };
          const mid = { x: (q1.x + q2.x) / 2, y: (q1.y + q2.y) / 2 };
          const half = (from: P, to: P, l: string, key: string) => [1, -1].map((sg) => (
            <line key={`${key}${sg}`} x1={from.x + nx * sg} y1={from.y + ny * sg} x2={to.x + nx * sg} y2={to.y + ny * sg}
              className={`hub-ring${faded(l) ? ' future' : ''}`} style={{ stroke: lineColor(l) }} strokeWidth={RING_W * 0.5} />
          ));
          return (
            <g key={k}>
              <line x1={q1.x} y1={q1.y} x2={q2.x} y2={q2.y} className="hub-fill-bar" strokeWidth={Math.max(e * 2, LINE_W + 3)} />
              {half(q1, mid, A.lines[0], 'a')}
              {half(mid, q2, B.lines[0], 'b')}
            </g>
          );
        })}
        {geo.circles.map((c, k) => (
          <g key={k}>
            {c.plain ? stationTick(id, c.c, c.lines[0]) : (
              <>
                <circle cx={c.c.x} cy={c.c.y} r={c.r} className="hub-fill" />
                {ring(c.c, c.r, c.lines)}
              </>
            )}
          </g>
        ))}
      </>
    );
  };

  const hubMarkApp = (id: string, mk: { p: P; line: string }[]) => {
    const info = prep.stations[id];
    const lines = shownLines(id).filter((l) => mk.some((k) => k.line === l));
    const faded = (l: string) => !info.openLines.includes(l);
    const dots = lines.map((l) => ({ l, p: { ...mk.find((k) => k.line === l)!.p } }));
    // spread dots that sit on (nearly) the same point
    const groups: (typeof dots)[] = [];
    for (const d of dots) {
      const g = groups.find((gr) => Math.hypot(gr[0].p.x - d.p.x, gr[0].p.y - d.p.y) < DOT * 1.6);
      if (g) g.push(d); else groups.push([d]);
    }
    for (const g of groups) {
      if (g.length < 2) continue;
      const c = { x: g.reduce((a, d) => a + d.p.x, 0) / g.length, y: g.reduce((a, d) => a + d.p.y, 0) / g.length };
      const rr = g.length === 2 ? DOT * 1.35 : DOT * 1.65;
      g.forEach((d, i) => {
        const a = (g.length === 2 ? Math.PI : -Math.PI / 2) + (i * 2 * Math.PI) / g.length;
        d.p = { x: c.x + rr * Math.cos(a), y: c.y + rr * Math.sin(a) };
      });
    }
    // three or more lines crowding one another (a line sharing a stretch arrives offset onto
    // another's dot): lay the dots out as a regular shape, a triangle for three, each line
    // taking the corner nearest where it arrives
    if (dots.length >= 3) {
      let tight = Infinity;
      for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) tight = Math.min(tight, Math.hypot(dots[i].p.x - dots[j].p.x, dots[i].p.y - dots[j].p.y));
      if (tight < DOT * 2.3) {
        const n = dots.length;
        const c = { x: dots.reduce((a, d) => a + d.p.x, 0) / n, y: dots.reduce((a, d) => a + d.p.y, 0) / n };
        const side = DOT * 2 + 1.6;
        const r = side / (2 * Math.sin(Math.PI / n));
        const perms = (a: number[]): number[][] => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((q) => [x, ...q])));
        const orders = perms(dots.map((_, i) => i));
        let best = { cost: Infinity, rot: 0, order: orders[0] };
        for (let deg = 0; deg < 360; deg += 7.5) {
          const rot = (deg * Math.PI) / 180;
          const corner = (k: number) => ({ x: c.x + r * Math.cos(rot + (k * 2 * Math.PI) / n), y: c.y + r * Math.sin(rot + (k * 2 * Math.PI) / n) });
          for (const order of orders) {
            let cost = 0;
            order.forEach((di, k) => { const q = corner(k); cost += (q.x - dots[di].p.x) ** 2 + (q.y - dots[di].p.y) ** 2; });
            if (cost < best.cost) best = { cost, rot, order };
          }
        }
        best.order.forEach((di, k) => {
          dots[di].p = { x: c.x + r * Math.cos(best.rot + (k * 2 * Math.PI) / n), y: c.y + r * Math.sin(best.rot + (k * 2 * Math.PI) / n) };
        });
      }
    }
    const pts = dots.map((d) => d.p);
    const hull = convexHull(pts);
    const d = hull.length === 1
      ? `M${hull[0].x} ${hull[0].y}h0.01`
      : `M${hull.map((q) => `${q.x} ${q.y}`).join('L')}${hull.length > 2 ? 'Z' : ''}`;
    const R = DOT + HUB_PAD;
    return (
      <>
        <path d={d} className="hub-out" strokeWidth={2 * R + 2 * HUB_OUT} />
        <path d={d} className="hub-in" strokeWidth={2 * R} />
        {hull.length > 1 && (
          <path d={`M${hull.map((q) => `${q.x} ${q.y}`).join('L')}${hull.length > 2 ? 'Z' : ''}`} className="hub-walk" />
        )}
        {dots.map(({ l, p }) => (
          <circle key={l} cx={p.x} cy={p.y} r={DOT} className={faded(l) ? 'hub-dot future' : 'hub-dot'} style={{ fill: lineColor(l) }} />
        ))}
      </>
    );
  };

  const pin = (id: string, label: 'A' | 'B') => {
    const p = frame.pos(id);
    const k = 1 / Math.max(0.5, labelScale);
    return (
      <g key={label} transform={`translate(${p.x} ${p.y}) scale(${k})`}>
        <g className="pin">
          <path d="M0 0C-11-14-13-18-13-26A13 13 0 1 1 13-26C13-18 11-14 0 0Z"
            fill={label === 'A' ? 'var(--pin-a)' : 'var(--pin-b)'} stroke="var(--paper-raised)" strokeWidth={2} />
          <text y={-21} fontSize={12}>{label}</text>
        </g>
      </g>
    );
  };

  // The layers a new zoom level for the names leaves alone are only rebuilt when what they show
  // changes: rebuilding the whole map took React ~100 ms on a phone each time a zoom settled.
  const artBody = useMemo(() => (
    <>
    <defs>
      {art.map((a) => a.f.closed ? (
        <clipPath key={a.i} id={`art-c${a.i}`}><path d={a.d} /></clipPath>
      ) : (
        <mask key={a.i} id={`art-c${a.i}`} maskUnits="userSpaceOnUse" x="-1e5" y="-1e5" width="2e5" height="2e5">
          <path d={a.d} className="art-mask" strokeWidth={a.f.major ? 13 : a.f.kind === 'coast' ? 4 : 6} />
        </mask>
      ))}
      {/* The schematic squeezes and stretches the coast: keep a strip of land along every line so no track or station is drawn at sea. */}
      <mask id="sand-land" maskUnits="userSpaceOnUse" x="-1e5" y="-1e5" width="2e5" height="2e5">
        <rect x="-1e5" y="-1e5" width="2e5" height="2e5" fill="#fff" />
        {art.filter((a) => a.f.kind === 'sea').map((a) => <path key={a.i} d={a.d} fill="#000" />)}
      </mask>
      <mask id="sea-land" maskUnits="userSpaceOnUse" x="-1e5" y="-1e5" width="2e5" height="2e5">
        <rect x="-1e5" y="-1e5" width="2e5" height="2e5" fill="#fff" />
        {frame.lines.flatMap((l) => l.pieces.filter((pc) => pc.d).map((pc, k) => (
          <path key={`${l.id}${k}`} d={pc.d} fill="none" stroke="#000" strokeWidth={SEA_CLEAR * (1 - t)} strokeLinecap="round" strokeLinejoin="round" />
        )))}
      </mask>
    </defs>
    {/* raised: forests and parks (posters; the app draws them in their own layer below) */}
    {poster && art.filter((a) => a.f.kind === 'green').map((a) => (
      <g key={a.i}>
        <path d={a.d} className="art-green-shadow" transform="translate(1.4 1.7)" />
        <path d={a.d} className="art-hi" transform="translate(-0.9 -1.1)" />
        <path d={a.d} className="art-green" />
      </g>
    ))}
    {/* sunken: sea and lakes */}
    {art.filter((a) => a.f.kind === 'sea' || a.f.kind === 'lake').map((a) => (
      <g key={a.i} mask={a.f.kind === 'sea' ? 'url(#sea-land)' : undefined}>
        <path d={a.d} className="art-hi" transform="translate(1 1.2)" />
        <g clipPath={`url(#art-c${a.i})`}>
          <path d={a.d} className="art-water-shadow" />
          <path d={a.d} className="art-water-mid" transform="translate(1.2 1.4)" />
          <path d={a.d} className="art-water" transform="translate(2.6 3)" />
        </g>
      </g>
    ))}
    {/* sand along the beaches: on the land side of the sea's edge only */}
    {sand.length > 0 && (
      <g mask="url(#sand-land)">
        {sand.map((d, k) => <path key={k} d={d} className="art-sand" strokeWidth={BEACH_W * (1 - t) + 2} />)}
      </g>
    )}
    {/* sunken channels: rivers */}
    {art.filter((a) => a.f.kind === 'river' || a.f.kind === 'coast').map((a) => {
      const w = a.f.major ? 13 : a.f.kind === 'coast' ? 4 : 6;
      return (
        <g key={a.i}>
          <path d={a.d} className="art-river art-hi-stroke" strokeWidth={w + 2.4} transform="translate(0.9 1.1)" />
          <g mask={`url(#art-c${a.i})`}>
            <path d={a.d} className="art-river art-water-shadow-stroke" strokeWidth={w} />
            <path d={a.d} className="art-river art-water-stroke" strokeWidth={w} transform={`translate(${w * 0.13} ${w * 0.16})`} />
          </g>
        </g>
      );
    })}
    </>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [art, sand, frame, poster, t]);
  const linesLayer = useMemo(() => (
  <g className={dimAll ? 'lines dim' : 'lines'}>
    {frame.lines.flatMap((l) => l.pieces.filter((pc) => pc.status !== 'open').map((pc, k) => (
      <path key={`${l.id}f${k}`} className={`ln ln-${pc.status}`} d={pc.d} stroke={lineColor(l.id)} />
    )))}
    {frame.lines.flatMap((l) => l.pieces.filter((pc) => pc.status === 'open').map((pc, k) => (
      <path key={`${l.id}o${k}`} className="ln" d={pc.d} stroke={lineColor(l.id)} />
    )))}
    {/* suburban railway (MRTS): hollow, two parallel rails */}
    {frame.lines.filter((l) => city.lines.find((x) => x.id === l.id)?.style === 'rail').flatMap((l) => {
      const fill = dark ? undefined : city.lines.find((x) => x.id === l.id)?.railFill;
      return l.pieces.map((pc, k) => (
        <path key={`${l.id}r${k}`} className={`ln-rail-gap ln-${pc.status}`} d={pc.d} style={fill ? { stroke: fill } : undefined} />
      ));
    })}
  </g>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [frame, dimAll, lineColor, city, dark]);
  const marksLayer = useMemo(() => (!outline && <g className="marks">
    {[...frame.marks.entries()].map(([id, mk]) => {
      const pts = mk.map((m) => m.p);
      const st = city.stations[id];
      const info = prep.stations[id];
      const open = info.status === 'open';
      // with future lines hidden, stops trains still pass without calling at are hidden too
      if (!open && !showFuture) return null;
      const hub = shownLines(id).length > 1;
      const closed = service.closures[id];
      const dim = dimAll && !routeStations.has(id);
      let x1 = pts[0].x, y1 = pts[0].y, x2 = x1, y2 = y1;
      if (pts.length > 1) { // capsule spanning parallel lines
        let best = 0;
        for (const a of pts) for (const b of pts) {
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d > best) { best = d; x1 = a.x; y1 = a.y; x2 = b.x; y2 = b.y; }
        }
      }
      const cls = `st${dim ? ' dim' : ''}${open ? '' : ' future'}`;
      return (
        <g key={id} className={cls}>
          {!poster ? (hub ? hubMarkApp(id, mk) : open ? (
            <circle cx={x1} cy={y1} r={R_STOP} className="stop" style={{ fill: lineColor(shownLines(id)[0] ?? st.lines[0]) }} strokeWidth={STOP_RING * 2} paintOrder="stroke" />
          ) : (
            <circle cx={x1} cy={y1} r={R_STOP - 0.9} className="stop future-dot" style={{ fill: lineColor(shownLines(id)[0] ?? st.lines[0]) }} strokeWidth={STOP_RING * 2} paintOrder="stroke" />
          )) : hub ? hubMark(id) : stationTick(id, { x: x1, y: y1 })}
          {closed && (
            <g className="closed-x">
              <line x1={x1 - 7} y1={y1 - 7} x2={x1 + 7} y2={y1 + 7} />
              <line x1={x1 - 7} y1={y1 + 7} x2={x1 + 7} y2={y1 - 7} />
            </g>
          )}
        </g>
      );
    })}
  </g>),
  // (a poster's station ticks point to their names)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [prep, frame, t, dark, lang, showFuture, poster, outline, dimAll, service, routeStations, hubGeo, lineColor, poster ? labels : null]);

  return (
    <>
    <div ref={wrapRef} className={`mapwrap${t > 0.5 ? ' geo' : ''}${hide2d ? ' under3d' : ''}`}>
      <div ref={tilesRef} className="tiles" style={{ opacity: tilesReady ? t : 0, visibility: t > 0 ? 'visible' : 'hidden' }} />
      <svg>
        <g ref={gRef}>
          {/* Parks and city forests: outlined and filled, in both views (over the street map too). */}
          {!poster && !outline && (
            <g className={`parks${dimAll ? ' dim' : ''}`}>
              {art.filter((a) => a.f.kind === 'green').map((a) => <path key={a.i} d={a.d} />)}
            </g>
          )}
          {(!tilesReady || t < 1) && (
            <g className={`art${poster ? ' relief' : ''}${dimAll ? ' dim' : ''}`} style={{ opacity: tilesReady ? 1 - t : 1 }}>
              {artBody}
              {riverName && (
                <>
                  <path id="art-river-name" d={riverName.d} fill="none" stroke="none" />
                  <text className="art-name water" fontSize={riverName.size} dy={riverName.size * 0.35}>
                    <textPath href="#art-river-name" startOffset="50%" textAnchor="middle">{riverName.text}</textPath>
                  </text>
                </>
              )}
            </g>
          )}

          {t >= 0.5 && roadD && <path d={roadD} className={`roads${dimAll ? ' dim' : ''}`} />}
          {t >= 0.5 && roads.named.map((r, i) => (
            <g key={`rn${i}`} className="road-name">
              <path id={`road-${i}`} d={r.label} fill="none" stroke="none" />
              <text><textPath href={`#road-${i}`} startOffset="50%" textAnchor="middle">{loc(r.name, lang)}</textPath></text>
            </g>
          ))}

          {/* Landmarks: part of the map, one scale for all, beneath the lines (both views). */}
          <g className={`landmarks${dimAll ? ' dim' : ''}`}>
            {lmShown.filter(({ lm }) => lm.span).map(({ lm }) => {
              const a = lerp(lm.span!.s[0], lm.span!.g[0], t), b = lerp(lm.span!.s[1], lm.span!.g[1], t);
              return (
                <g key={`deck-${lm.icon}`} className="bridge-deck">
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="deck-shadow" />
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="deck" />
                </g>
              );
            })}
            {lmShown.map(({ lm, p }) => (
              <image key={lm.icon} className="landmark" href={sprites.get(lm.icon)} preserveAspectRatio="none"
                x={p.x - lm.w / 2} y={p.y - lm.h} width={lm.w} height={lm.h}>
                <title>{loc(lm.name, lang)}</title>
              </image>
            ))}
          </g>

          {linesLayer}

          {routePaths.map((p) => (
            <path key={p.key} className="route-glow" d={p.d} stroke={p.color}
              strokeDasharray={p.len} style={{ ['--pathlen' as string]: p.len, ['--from' as string]: p.from, animationDelay: `${p.delay}s` }} />
          ))}

          {liveTrains.length > 0 && <LiveTrainMarks placed={liveTrains} color={lineColor} k={1.4} />}
          {poster ? PICTO_DEFS : PICTO_DEFS_APP}
          {busPaths.length > 0 && (
            <g className={`buslinks${dimAll ? ' dim' : ''}`}>
              {busPaths.map(({ b, d }, i) => <path key={i} d={d} className={`buslink ${b.kind}`} strokeWidth={2.6} strokeDasharray="0.01 5.2" />)}
            </g>
          )}


          {!outline && poster && <g className="walks">{walksBetween()}</g>}
          {marksLayer}

          {!noNames && !outline && (
            <g className={`places${dimAll ? ' dim' : ''}`}>
              {prep.places.filter((pp) => !pp.at).map(({ place: pl }) => {
                const q = placePos.get(pl.id)!;
                const sz = (14 * labelK) / labelScale;
                return <use key={pl.id} href={`#pg-${pl.kind}`} x={q.x - sz / 2} y={q.y - sz / 2} width={sz} height={sz}><title>{loc(pl.name, lang)}</title></use>;
              })}
            </g>
          )}

          <g className="labels" ref={labelsG}>
            {labels.map((lb) => {
              if (lb.id.startsWith('rd|')) {
                const line = city.lines.find((l) => l.id === lb.id.split('|')[1])!;
                const r = lb.rect, cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2, h = r.y1 - r.y0, w = r.x1 - r.x0;
                const open = prep.lines.find((pl) => pl.id === line.id)!.pieces.some((pc) => pc.status === 'open');
                return (
                  <g key={lb.id} className={`roundel${open ? '' : ' future'}${dimAll ? ' dim' : ''}`}>
                    <rect x={r.x0} y={r.y0} width={w} height={h} rx={h / 2} fill={lineColor(line.id)} />
                    <text x={cx} y={cy + h * 0.24} fontSize={h * 0.62}>{line.short}</text>
                  </g>
                );
              }
              if (lb.id.startsWith('opens|')) {
                const [, lineId, k] = lb.id.split('|');
                const pc = frame.lines.find((l) => l.id === lineId)!.pieces[Number(k)];
                return (
                  <text key={lb.id} className={`opens-tag${dimAll ? ' dim' : ''}`} x={lb.x} y={lb.y} textAnchor={lb.anchor}
                    style={{ fontSize: `calc(${lb.size}px * var(--k, 1))` }} fill={lineColor(lineId)}>{formatOpens(pc.opens!, lang)}</text>
                );
              }
              if (lb.id.startsWith('bus|')) {
                const bp = busPaths[Number(lb.id.split('|')[1])];
                return (
                  <React.Fragment key={lb.id}>
                    <text className={`busroute${dimAll ? ' dim' : ''}`} x={lb.x} y={lb.y} textAnchor={lb.anchor}
                      style={{ fontSize: `calc(${lb.size}px * var(--k, 1))` }}>{bp.b.routes.join(' · ')}</text>
                    <use href="#pg-bus" x={lb.iconX} y={lb.y - lb.iconSize! * 0.8} width={lb.iconSize! * 0.94} height={lb.iconSize! * 0.94} />
                  </React.Fragment>
                );
              }
              if (lb.id.startsWith('pl|')) {
                const pl = prep.places.find((x) => `pl|${x.place.id}` === lb.id)!.place;
                return (
                  <text key={lb.id} className={`st-label place${dimAll ? ' dim' : ''}`} x={lb.x} y={lb.y} textAnchor={lb.anchor}
                    style={{ fontSize: `calc(${lb.size}px * var(--k, 1))` }}>
                    {loc(pl.name, lang)}
                    {lb.y2 !== undefined && subLang && (
                      <tspan className="st-sub" x={lb.x} y={lb.y2} style={{ fontSize: `calc(${lb.subSize}px * var(--k, 1))` }}>{loc(pl.name, subLang)}</tspan>
                    )}
                  </text>
                );
              }
              const st = city.stations[lb.id];
              const info = prep.stations[lb.id];
              const hub = shownLines(lb.id).length > 1;
              const dim = dimAll && !routeStations.has(lb.id);
              const icons = lb.iconX !== undefined ? pictosFor(st, info.status === 'open', pictos, nearKinds.get(st.id)) : [];
              return (
                <React.Fragment key={lb.id}>
                  {lb.leader && <line className={`st-leader${dim ? ' dim' : ''}`} x1={lb.leader.x1} y1={lb.leader.y1} x2={lb.leader.x2} y2={lb.leader.y2} />}
                  <text
                    className={`st-label${hub ? ' hub' : ''}${info.status !== 'open' ? ' future' : ''}${dim ? ' dim' : ''}${lb.id === fromId || lb.id === toId ? ' sel' : dimAll ? ' onroute' : ''}`}
                    x={lb.x} y={lb.y} textAnchor={lb.anchor} style={{ fontSize: `calc(${lb.size}px * var(--k, 1))` }}>
                    {lb.wrap ? lb.wrap.lines.map((ln, i) => <tspan key={i} x={lb.x} y={lb.y + i * lb.wrap!.lh}>{ln}</tspan>) : loc(st.name, lang)}
                    {lb.y2 !== undefined && subLang && (lb.wrap?.subLines
                      ? lb.wrap.subLines.map((ln, i) => <tspan key={`s${i}`} className="st-sub" x={lb.x} y={lb.y2! + i * lb.wrap!.slh} style={{ fontSize: `calc(${lb.subSize}px * var(--k, 1))` }}>{ln}</tspan>)
                      : <tspan className="st-sub" x={lb.x} y={lb.y2} style={{ fontSize: `calc(${lb.subSize}px * var(--k, 1))` }}>{loc(st.name, subLang)}</tspan>
                    )}
                  </text>
                  {icons.map((ic, i) => (
                    <use key={ic} href={`#pg-${ic}`} className={dim ? 'picto dim' : 'picto'}
                      x={lb.iconX! + i * lb.iconSize! * 1.08} y={lb.y - lb.iconSize! * 0.8} width={lb.iconSize! * 0.94} height={lb.iconSize! * 0.94} />
                  ))}
                </React.Fragment>
              );
            })}
          </g>

          {fromId && pin(fromId, 'A')}
          {toId && pin(toId, 'B')}
        </g>
      </svg>
    </div>
    {view3d && (
      <Fail3D onError={fail3d}><Suspense fallback={null}>
        <Metro3DView city={city} lang={lang} dark={dark} showFuture={showFuture} start={view3d}
          onReady={() => setHide2d(true)} onFail={fail3d}
          closeZoom={Math.log2((2.4 * prep.geoXform.scale) / 512)}
          segOpen={(l, a, b) => !!prep.stations[a]?.openLines.includes(l) && !!prep.stations[b]?.openLines.includes(l)}
          closing={!threeD} onClosed={closed3d} onStation={(id) => onLongPressStation?.(id)} />
      </Suspense></Fail3D>
    )}
    </>
  );
};
