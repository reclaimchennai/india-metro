import { useEffect, useRef, useState } from 'react';
import type { Map as MLMap } from 'maplibre-gl';
import type { City, Lang } from '../core/types';
import { loc } from '../core/i18n';
import { STYLE, restyleBasemap, LIGHT, DARK } from '../components/GeoBasemap';
import { load3D, type City3D } from './data';
import { buildMesh, type Anchor, type Palette, type SegOpen } from './mesh';
import { Metro3DLayer } from './layer';
import './metro3d.css';

/**
 * Experimental 3D geographic view (lazy chunk). Its own MapLibre map, tilted,
 * with MapLibre's gestures (drag, pinch, two-finger rotate and tilt); the
 * metro is a custom WebGL layer and the names are DOM labels placed from the
 * same projection each frame.
 */

export interface Cam3D { center: [number, number]; zoom: number }

interface Props {
  city: City;
  lang: Lang;
  dark: boolean;
  showFuture: boolean;
  /** Date-aware: is this line open between these two stations today. */
  segOpen: SegOpen;
  start: Cam3D;
  /** The flat map is drawn for city scale: closing zooms out to at most this. */
  closeZoom: number;
  /** Set to begin the closing animation; onClosed fires with the final camera. */
  closing: boolean;
  onClosed: (cam: Cam3D) => void;
  onStation: (id: string) => void;
  /** The 3D map is drawn (the flat map underneath can stop drawing). */
  onReady?: () => void;
  /** WebGL is missing or was lost: the view cannot go on. */
  onFail?: () => void;
}

const PITCH = 58;

const palette = (dark: boolean): Palette => {
  const g = dark ? DARK.bg : LIGHT.bg;
  const n = parseInt(g.slice(1), 16);
  return {
    ground: [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255, dark ? 0.5 : 0.56],
    shadow: [0, 0, 0, dark ? 0.32 : 0.11],
    station: dark ? '#d9dde3' : '#ffffff',
    stationUnder: dark ? '#6b7683' : '#a9b4c2',
    pier: dark ? '#4b525b' : '#c9c3b8',
    pavilion: dark ? '#e9ecef' : '#2b2f36',
    passage: dark ? '#7d8691' : '#8f959d',
    faded: dark ? '#3a3f46' : '#d9d5cc',
  };
};

interface Label { a: Anchor; el: HTMLDivElement; w: number; h: number; shown: boolean }

export default function Metro3DView({ city, lang, dark, showFuture, segOpen, start, closeZoom, closing, onClosed, onStation, onReady, onFail }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const labelsEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const layerRef = useRef<Metro3DLayer | null>(null);
  const dataRef = useRef<City3D | null>(null);
  const labels = useRef<Label[]>([]);
  const placed = useRef<{ id: string; x: number; y: number }[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [bearing, setBearing] = useState(0);
  const props = useRef({ lang, dark, showFuture, onStation, onClosed, city, segOpen, onReady, onFail });
  props.current = { lang, dark, showFuture, onStation, onClosed, city, segOpen, onReady, onFail };

  /** Rise or sink the 3D heights alongside the camera move. */
  const growTo = (target: number, ms: number, done?: () => void) => {
    const layer = layerRef.current, map = mapRef.current;
    if (!layer || !map) { done?.(); return; }
    const from = layer.grow, t0 = performance.now();
    const step = () => {
      const u = Math.min(1, (performance.now() - t0) / ms);
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      layer.grow = from + (target - from) * e;
      map.triggerRepaint();
      if (u < 1) requestAnimationFrame(step); else done?.();
    };
    requestAnimationFrame(step);
  };

  const makeLabels = () => {
    const host = labelsEl.current, d = dataRef.current, layer = layerRef.current;
    if (!host || !d || !layer) return;
    host.textContent = '';
    const { city: c, lang: l } = props.current;
    const anchors = layer.mesh.anchors;
    const out: Label[] = [];
    for (const a of anchors) {
      const el = document.createElement('div');
      if (a.kind === 'station') {
        el.className = `l3 l3-st${a.major ? ' major' : ''}`;
        el.textContent = loc(c.stations[a.id]?.name, l) || a.id;
      } else {
        if (!a.ref) continue;
        el.className = 'l3 l3-en';
        el.textContent = a.ref;
      }
      host.appendChild(el);
      out.push({ a, el, w: 0, h: 0, shown: false });
    }
    for (const lb of out) { lb.w = lb.el.offsetWidth; lb.h = lb.el.offsetHeight; lb.el.style.visibility = 'hidden'; }
    // names first (interchanges and termini before the rest), then entrance refs
    out.sort((x, y) => (x.a.kind === y.a.kind ? (y.a.major ? 1 : 0) - (x.a.major ? 1 : 0) : x.a.kind === 'station' ? -1 : 1));
    labels.current = out;
    mapRef.current?.triggerRepaint();
  };

  const rebuild = () => {
    const d = dataRef.current, layer = layerRef.current;
    if (!d || !layer) return;
    const { dark: dk, showFuture: sf } = props.current;
    layer.setMesh(buildMesh(d, dk, palette(dk), sf, props.current.segOpen));
    makeLabels();
  };

  // mount: map, style, data, layer
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [{ default: maplibregl }, , data] = await Promise.all([
          import('maplibre-gl'),
          import('maplibre-gl/dist/maplibre-gl.css'),
          load3D(props.current.city.id),
        ]);
        if (!alive || !box.current) return;
        dataRef.current = data;
        const map = new maplibregl.Map({
          container: box.current,
          style: STYLE,
          center: start.center,
          zoom: start.zoom,
          pitch: 0,
          maxPitch: 72,
          attributionControl: false,
          fadeDuration: 0,
          pixelRatio: Math.min(devicePixelRatio || 1, 2),
          antialias: (devicePixelRatio || 1) < 2,
          dragRotate: true,
          pitchWithRotate: true,
          touchPitch: true,
        });
        mapRef.current = map;
        // probes (frame-time scripts) reach the map with localStorage['metro2.debug'] set
        let debug = import.meta.env.DEV;
        try { debug ||= !!localStorage.getItem('metro2.debug'); } catch { /* storage blocked */ }
        if (debug) (window as unknown as { __map3d: MLMap }).__map3d = map;
        map.on('error', () => { /* tile hiccups are non-fatal */ });
        // The GPU took the context back (memory pressure on phones): close the view rather than show nothing.
        map.on('webglcontextlost', () => { if (alive) { setState('failed'); props.current.onFail?.(); } });
        map.on('rotate', () => setBearing(map.getBearing()));
        map.on('style.load', () => {
          if (!alive) return;
          const { dark: dk, lang: l, showFuture: sf } = props.current;
          restyleBasemap(map, dk, l);
          const layer = new Metro3DLayer(buildMesh(data, dk, palette(dk), sf, props.current.segOpen), { onFrame: placeLabels });
          layerRef.current = layer;
          const firstSymbol = map.getStyle().layers.find((x) => x.type === 'symbol')?.id;
          map.addLayer(layer, firstSymbol);
          makeLabels();
          setState('ready');
          props.current.onReady?.();
          // 3D reads best a little closer than the whole-network view
          map.easeTo({ pitch: PITCH, bearing: -14, zoom: Math.max(map.getZoom(), 11.4), duration: 1100, easing: (u) => 1 - Math.pow(1 - u, 3) });
          growTo(1, 1100);
        });
        map.on('click', (e) => {
          // nearest placed station name or box within reach of the tap
          let best = '', bd = 34;
          for (const p of placed.current) { const dd = Math.hypot(p.x - e.point.x, p.y - e.point.y); if (dd < bd) { bd = dd; best = p.id; } }
          if (best) props.current.onStation(best);
        });
      } catch {
        if (alive) { setState('failed'); props.current.onFail?.(); }
      }
    })();
    return () => { alive = false; mapRef.current?.remove(); mapRef.current = null; layerRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // theme, language, future lines
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const map = mapRef.current;
    if (!map || !layerRef.current) return;
    restyleBasemap(map, dark, lang);
    rebuild();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dark, lang, showFuture]);

  // closing: flatten, then hand the camera back
  useEffect(() => {
    if (!closing) return;
    const map = mapRef.current;
    const done = () => {
      const c = map?.getCenter();
      props.current.onClosed({ center: c ? [c.lng, c.lat] : start.center, zoom: map?.getZoom() ?? start.zoom });
    };
    if (!map || !layerRef.current) { done(); return; }
    map.easeTo({ pitch: 0, bearing: 0, zoom: Math.min(map.getZoom(), closeZoom), duration: 560 });
    growTo(0, 560, done);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  /** Place names and entrance refs from this frame's projection; greedy, no overlaps. */
  function placeLabels(project: (x: number, y: number, z: number) => [number, number, number] | null, _level: number, zoom: number) {
    const host = labelsEl.current;
    if (!host) return;
    const W = host.clientWidth, H = host.clientHeight;
    const taken: [number, number, number, number][] = [];
    const hits: { id: string; x: number; y: number }[] = [];
    const grow = layerRef.current?.grow ?? 1;
    for (const lb of labels.current) {
      const a = lb.a;
      let show = false;
      const minZoom = a.kind === 'entrance' ? 15.3 : 10;
      if (zoom >= minZoom && grow > 0.15) {
        const q = project(a.x, a.y, a.z);
        if (q) {
          const [x, y] = q;
          if (a.kind === 'station') hits.push({ id: a.id, x, y: y + 8 });
          const gap = a.kind === 'entrance' ? 3 : 6;
          const x0 = x - lb.w / 2, y0 = y - lb.h - gap;
          if (x0 > -lb.w && y0 > -lb.h && x0 < W && y0 < H) {
            const r: [number, number, number, number] = [x0 - 2, y0 - 1, x0 + lb.w + 2, y0 + lb.h + 1];
            if (!taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1])) {
              taken.push(r);
              show = true;
              lb.el.style.transform = `translate3d(${x0.toFixed(1)}px, ${y0.toFixed(1)}px, 0)`;
              if (a.kind === 'station') hits.push({ id: a.id, x: x, y: y - lb.h / 2 - gap });
            }
          }
        }
      }
      if (show !== lb.shown) { lb.el.style.visibility = show ? 'visible' : 'hidden'; lb.shown = show; }
    }
    placed.current = hits;
  }

  const resetNorth = () => mapRef.current?.easeTo({ bearing: 0, pitch: PITCH, duration: 500 });

  return (
    <div className={`map3d${dark ? ' dark' : ''}`}>
      <div ref={box} className="map3d-gl" />
      <div ref={labelsEl} className="map3d-labels" aria-hidden />
      {state === 'loading' && <div className="map3d-msg">Loading 3D…</div>}
      {state === 'failed' && <div className="map3d-msg">3D view needs WebGL and a connection.</div>}
      <div className="map3d-legend" aria-label="Legend">
        <span className="beta">3D · Experimental</span>
        <span className="lg"><i className="sw el" />Elevated</span>
        <span className="lg"><i className="sw ug" />Underground</span>
        <span className="lg"><i className="sw en" />Entrance</span>
      </div>
      {Math.abs(bearing) > 2 && (
        <button className="map3d-north" onClick={resetNorth} aria-label="Face north" title="Face north">
          <svg viewBox="0 0 24 24" aria-hidden style={{ transform: `rotate(${-bearing}deg)` }}><path d="M12 3 7 14h10z" className="n" /><path d="M7 14h10l-5 7z" /></svg>
        </button>
      )}
      <div className="map3d-attrib">© OpenStreetMap contributors · OpenFreeMap</div>
    </div>
  );
}
