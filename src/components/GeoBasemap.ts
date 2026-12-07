import type { Map as MLMap } from 'maplibre-gl';
import type { GeoXform } from '../core/network';
import { unproject } from '../core/network';

/**
 * Street basemap under the geographic view, styled like the MTC v2 bus app
 * (mtc.reclaimchennai.city): OpenFreeMap Positron recoloured warm cream,
 * soft blue water, sage parks — plus a matching dark palette.
 *
 * MapLibre is loaded lazily on first use and never handles input: MapView
 * owns pan/zoom and calls `sync()` with its camera, so the SVG network and
 * the tiles always move together.
 */

export const STYLE = 'https://tiles.openfreemap.org/styles/positron';

export const LIGHT = { bg: '#f9f5ed', water: '#bfe3f2', green: '#e6ebda', road: '#ffffff', roadCase: '#e8e1d3', building: '#efe8da', text: '#6d6a63', halo: '#f9f5ed' };
export const DARK = { bg: '#101316', water: '#14303d', green: '#152019', road: '#262b31', roadCase: '#1b1f24', building: '#191d21', text: '#7f8791', halo: '#101316' };

/**
 * Satellite imagery for tracing alignments (the builder): Esri World Imagery, the sharpest free
 * imagery over Indian cities. Drawn above the street map's fills and roads, below place names
 * and the builder's own layers.
 */
export const SATELLITE = {
  tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
  attribution: 'Imagery © Esri, Maxar, Earthstar Geographics',
  maxzoom: 19,
};
const SAT_ID = 'satellite';

export interface Camera { x: number; y: number; s: number }

export class GeoBasemap {
  private map: MLMap | null = null;
  private ready = false;
  private pending: (() => void) | null = null;
  private dark: boolean;
  private lang: string;
  private satellite = false;
  failed = false;

  constructor(private el: HTMLDivElement, dark: boolean, lang: string) {
    this.dark = dark;
    this.lang = lang;
  }

  async init() {
    try {
      const [{ default: maplibregl }] = await Promise.all([
        import('maplibre-gl'),
        import('maplibre-gl/dist/maplibre-gl.css'),
      ]);
      this.map = new maplibregl.Map({
        container: this.el,
        style: STYLE,
        interactive: false,
        attributionControl: false,
        fadeDuration: 0,
        center: [0, 0],
        zoom: 1,
      });
      // 'load' can wait forever for tiles behind some proxies; 'style.load' is reliable (MTC v2 note).
      this.map.on('style.load', () => {
        this.ready = true;
        this.restyle();
        this.pending?.();
        this.flushReady();
      });
      this.map.on('error', () => { /* tile hiccups are non-fatal */ });
      // lets renderers (scripts/cdp_shot.mjs) wait until every visible tile has drawn
      this.map.on('idle', () => { const w = window as unknown as { __basemapIdle?: number }; w.__basemapIdle = (w.__basemapIdle ?? 0) + 1; });
      if (import.meta.env.DEV) (window as unknown as { __basemap: MLMap }).__basemap = this.map;
    } catch {
      this.failed = true; // no WebGL / offline: the vector water layer stays as the fallback
    }
  }

  setTheme(dark: boolean, lang: string) {
    if (dark === this.dark && lang === this.lang) return;
    this.dark = dark;
    this.lang = lang;
    if (this.ready) this.restyle();
  }

  /** Show satellite imagery instead of the street map (place names stay on top). */
  setSatellite(on: boolean) {
    if (on === this.satellite) return;
    this.satellite = on;
    if (this.ready) this.restyle();
  }

  private restyle() {
    const m = this.map!;
    restyleBasemap(m, this.dark && !this.satellite, this.lang);
    if (this.satellite) {
      if (!m.getSource(SAT_ID)) m.addSource(SAT_ID, { type: 'raster', tiles: SATELLITE.tiles, tileSize: 256, maxzoom: SATELLITE.maxzoom, attribution: SATELLITE.attribution });
      if (!m.getLayer(SAT_ID)) {
        // under the names and the builder's data layers, over everything else
        const before = m.getStyle().layers.find((l) => l.type === 'symbol' || l.id.startsWith('bld-'))?.id;
        // a little lighter and calmer than the raw photo, so the lines and names drawn over it read
        m.addLayer({ id: SAT_ID, type: 'raster', source: SAT_ID, paint: {
          'raster-fade-duration': 0, 'raster-brightness-min': 0.12, 'raster-saturation': -0.25, 'raster-contrast': -0.08,
        } }, before);
      }
      // names readable on imagery: white with a dark halo
      for (const l of m.getStyle().layers) {
        if (l.type !== 'symbol' || l.id.startsWith('bld-')) continue;
        try {
          m.setPaintProperty(l.id, 'text-color', '#ffffff');
          m.setPaintProperty(l.id, 'text-halo-color', 'rgba(0,0,0,0.75)');
          m.setPaintProperty(l.id, 'text-halo-width', 1.4);
          m.setPaintProperty(l.id, 'text-opacity', 0.9);
        } catch { /* no text */ }
      }
    } else if (m.getLayer(SAT_ID)) {
      m.removeLayer(SAT_ID);
    }
    // the map takes no input of its own, so nothing else asks it to draw the change
    m.triggerRepaint();
  }

  /** Follow MapView's camera. */
  sync(cam: Camera, xf: GeoXform) {
    const m = this.map;
    if (!m) return;
    const apply = () => {
      const w = this.el.clientWidth, h = this.el.clientHeight;
      // Map-space units per Mercator world unit = xf.scale; screen px per map unit = cam.s.
      const worldPx = cam.s * xf.scale;
      const zoom = Math.log2(worldPx / 512);
      const center = unproject(xf, { x: (w / 2 - cam.x) / cam.s, y: (h / 2 - cam.y) / cam.s });
      m.jumpTo({ center, zoom });
    };
    if (this.ready) apply();
    else this.pending = apply;
  }

  resize() { this.map?.resize(); }

  /** The MapLibre map once its style has loaded (the builder adds its own layers). */
  get ml(): MLMap | null { return this.ready ? this.map : null; }
  private readyCbs: (() => void)[] = [];
  whenReady(cb: () => void) { if (this.ready) cb(); else this.readyCbs.push(cb); }
  flushReady() { const cbs = this.readyCbs; this.readyCbs = []; cbs.forEach((c) => c()); }

  /** Neighbourhood, suburb and village names near a point on screen, nearest first. */
  placesNear(x: number, y: number, r = 140): string[] {
    const m = this.map;
    if (!m || !this.ready) return [];
    const found = new Map<string, number>();
    for (const f of m.queryRenderedFeatures([[x - r, y - r], [x + r, y + r]])) {
      if (f.sourceLayer !== 'place' || f.geometry.type !== 'Point') continue;
      const cls = String(f.properties.class ?? '');
      if (/country|state|province|continent/.test(cls)) continue;
      const name = (f.properties['name:en'] ?? f.properties['name:latin'] ?? f.properties.name) as string | undefined;
      if (!name) continue;
      const q = m.project(f.geometry.coordinates as [number, number]);
      const d = Math.hypot(q.x - x, q.y - y) * (cls === 'city' ? 3 : cls === 'town' ? 1.6 : 1);
      if (!found.has(name) || d < found.get(name)!) found.set(name, d);
    }
    return [...found.entries()].sort((a, b) => a[1] - b[1]).map(([n]) => n);
  }

  destroy() { this.map?.remove(); this.map = null; }
}

/** Recolour the OpenFreeMap style warm cream (or dark) and put place names in the reader's language. */
export function restyleBasemap(m: MLMap, dark: boolean, lang: string) {
  const c = dark ? DARK : LIGHT;
  for (const l of m.getStyle().layers) {
    const id = l.id;
    if (id.startsWith('bld-')) continue; // the builder's own data layers keep their colours
    try {
      if (l.type === 'background') m.setPaintProperty(id, 'background-color', c.bg);
      else if (l.type === 'fill' && /water|ocean|sea|lake|river/i.test(id)) m.setPaintProperty(id, 'fill-color', c.water);
      else if (l.type === 'line' && /water|river|stream|canal/i.test(id)) m.setPaintProperty(id, 'line-color', c.water);
      else if (l.type === 'fill' && /(wood|forest|park|grass|landcover|landuse_|cemetery|pitch|green)/i.test(id)) m.setPaintProperty(id, 'fill-color', c.green);
      else if (l.type === 'fill' && /building/i.test(id)) m.setPaintProperty(id, 'fill-color', c.building);
      // administrative boundaries stay quiet: they are not what this map is about
      else if (l.type === 'line' && /boundary|admin/i.test(id)) { m.setPaintProperty(id, 'line-color', c.text); m.setPaintProperty(id, 'line-opacity', dark ? 0.22 : 0.3); }
      else if (l.type === 'line' && /casing/i.test(id)) m.setPaintProperty(id, 'line-color', c.roadCase);
      else if (l.type === 'line' && /(road|highway|street|path|bridge|tunnel|motorway|trunk|primary|secondary|tertiary|minor)/i.test(id)) m.setPaintProperty(id, 'line-color', c.road);
      else if (l.type === 'line' && /(rail|transit)/i.test(id)) m.setLayoutProperty(id, 'visibility', 'none'); // our lines are the transit layer
      else if (l.type === 'symbol') {
        // road shields carry route numbers (ref), not names: hide them rather than show blanks
        if (/poi|transit|rail|station|aerodrome|housenumber|shield/i.test(id)) {
          m.setLayoutProperty(id, 'visibility', 'none');
        } else {
          m.setPaintProperty(id, 'text-color', c.text);
          m.setPaintProperty(id, 'text-halo-color', c.halo);
          m.setPaintProperty(id, 'text-opacity', 0.75);
          // Place names in the reader's language where OSM has them.
          m.setLayoutProperty(id, 'text-field',
            ['coalesce', ['get', `name:${lang}`], ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']]);
        }
      }
    } catch { /* layer lacks that property */ }
  }
}
