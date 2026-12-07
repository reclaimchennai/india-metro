import type { Map as MLMap } from 'maplibre-gl';
import type { GeoBasemap } from '../../components/GeoBasemap';
import type { IcoName } from '../icons';
import { DATA_BASE, loadGrid, loadManifest, type Manifest } from './chennai';

/**
 * Planning layers on the real map (MapLibre, under the network): Chennai's
 * population, built-up area, CMDA land use, buildings, bus density, bus
 * stops, suburban rail, wards and the metropolitan boundary.
 */

export interface LayerSpec { id: string; label: string; group: string; icon: IcoName; note: string; legend?: { colors: string[]; labels: [string, string] } }

const POP = ['#fff3b0', '#ffd166', '#fca552', '#f4743b', '#d94a3d', '#a72a43', '#6b1740'];
const BUILT = ['#f1ece2', '#ddd2bf', '#c3b39a', '#a69275', '#87725a', '#655542', '#43382c'];
const BUS = ['#cfe5f7', '#9cc9ee', '#69abe2', '#3d8bd2', '#2069b5', '#124c90', '#0a3366'];

export const CHENNAI_LAYERS: LayerSpec[] = [
  { id: 'pop', label: 'Population density', group: 'People', icon: 'users', note: 'Residents per hectare (GHSL 2025, 100 m)', legend: { colors: POP, labels: ['few', '1,000+ per ha'] } },
  { id: 'built', label: 'Built-up surface', group: 'People', icon: 'building', note: 'Share of each hectare covered by buildings (GHSL 2025)', legend: { colors: BUILT, labels: ['open', 'fully built'] } },
  { id: 'landuse', label: 'Land use — existing', group: 'Land', icon: 'map', note: 'CMDA Second Master Plan, existing land use' },
  { id: 'landuse-proposed', label: 'Land use — proposed', group: 'Land', icon: 'map', note: 'CMDA Second Master Plan, proposed land use' },
  { id: 'buildings', label: 'Buildings', group: 'Land', icon: 'building', note: '1.8 million footprints (Overture Maps); zoom in to see them' },
  { id: 'bus', label: 'Bus density', group: 'Transit', icon: 'bus', note: 'Scheduled MTC bus trips a day on each street', legend: { colors: BUS, labels: ['a few', '8,800 a day'] } },
  { id: 'busstops', label: 'Bus stops', group: 'Transit', icon: 'bus', note: '3,387 MTC stops, sized by the number of routes' },
  { id: 'rail', label: 'Suburban rail and MRTS', group: 'Transit', icon: 'train', note: 'Southern Railway suburban lines and stations' },
  { id: 'wards', label: 'Wards', group: 'Boundaries', icon: 'map', note: '369 wards of Chennai, Tambaram, Avadi and Kancheepuram' },
  { id: 'cma', label: 'Metropolitan area', group: 'Boundaries', icon: 'map', note: 'Chennai Metropolitan Area (2022)' },
];

const ramp = (v: number, stops: number[], colors: string[]) => {
  let k = 0;
  while (k < stops.length && v >= stops[k]) k++;
  return k === 0 ? null : colors[Math.min(colors.length - 1, k - 1)];
};
const rgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** A grid painted into an image the map stretches over its bounding box. */
const gridImage = async (name: 'pop' | 'built' | 'bus', m: Manifest): Promise<string | null> => {
  const g = await loadGrid(name);
  if (!g) return null;
  const { width: w, height: h } = m.grid;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const stops = name === 'pop' ? [5, 50, 100, 200, 350, 550, 800] : name === 'built' ? [300, 1500, 3000, 4500, 6000, 7500, 9000] : [40, 150, 400, 900, 1800, 3500, 6000];
  const colors = name === 'pop' ? POP : name === 'built' ? BUILT : BUS;
  const cache = colors.map(rgb);
  for (let i = 0; i < g.length; i++) {
    const col = ramp(g[i], stops, colors);
    if (!col) continue;
    const [r, gg, b] = cache[colors.indexOf(col)];
    img.data[i * 4] = r; img.data[i * 4 + 1] = gg; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 235;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL('image/png');
};

let protocolAdded = false;
const ensurePmtiles = async () => {
  if (protocolAdded) return;
  const [{ default: maplibregl }, { Protocol }] = await Promise.all([import('maplibre-gl'), import('pmtiles')]);
  const p = new Protocol();
  maplibregl.addProtocol('pmtiles', p.tile);
  protocolAdded = true;
};

const firstSymbol = (m: MLMap) => m.getStyle().layers.find((l) => l.type === 'symbol')?.id;
const added = new WeakMap<MLMap, Set<string>>();

const addLayer = async (m: MLMap, id: string, man: Manifest, dark: boolean) => {
  const base = `${location.origin}${DATA_BASE}/chennai`;
  const before = firstSymbol(m);
  const bb = man.grid.bbox;
  const coords: [[number, number], [number, number], [number, number], [number, number]] = [[bb[0], bb[3]], [bb[2], bb[3]], [bb[2], bb[1]], [bb[0], bb[1]]];
  switch (id) {
    case 'pop': case 'built': case 'bus': {
      const url = await gridImage(id, man);
      if (!url || m.getSource(`bld-${id}`)) return;
      m.addSource(`bld-${id}`, { type: 'image', url, coordinates: coords });
      m.addLayer({ id: `bld-${id}`, type: 'raster', source: `bld-${id}`, paint: { 'raster-opacity': 0.75, 'raster-resampling': id === 'bus' ? 'nearest' : 'linear', 'raster-fade-duration': 0 } }, before);
      return;
    }
    case 'landuse': case 'landuse-proposed': {
      await ensurePmtiles();
      const key = id === 'landuse' ? 'landuse_existing' : 'landuse_proposed';
      const t = man.tiles[key];
      if (m.getSource(`bld-${id}`)) return;
      m.addSource(`bld-${id}`, { type: 'vector', url: `pmtiles://${base}/${t.file}` });
      const match: unknown[] = ['match', ['get', t.attr ?? 'landuse']];
      for (const [k, v] of Object.entries(t.colors ?? {})) match.push(k, v);
      match.push(t.defaultColor ?? '#c9ced6');
      m.addLayer({ id: `bld-${id}`, type: 'fill', source: `bld-${id}`, 'source-layer': t.sourceLayer, paint: { 'fill-color': match as never, 'fill-opacity': 0.62, 'fill-outline-color': 'rgba(0,0,0,0.08)' } }, before);
      return;
    }
    case 'buildings': {
      await ensurePmtiles();
      const t = man.tiles.buildings;
      if (m.getSource('bld-buildings')) return;
      m.addSource('bld-buildings', { type: 'vector', url: `pmtiles://${base}/${t.file}` });
      m.addLayer({ id: 'bld-buildings', type: 'fill', source: 'bld-buildings', 'source-layer': t.sourceLayer, minzoom: 13, paint: { 'fill-color': dark ? '#3b4048' : '#cbbfae', 'fill-opacity': 0.8 } }, before);
      return;
    }
    case 'busstops': {
      if (m.getSource('bld-busstops')) return;
      m.addSource('bld-busstops', { type: 'geojson', data: `${base}/${man.vectors.bus_stops}` });
      m.addLayer({ id: 'bld-busstops', type: 'circle', source: 'bld-busstops', minzoom: 10.5,
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, ['interpolate', ['linear'], ['get', 'n'], 1, 1.4, 60, 3.6], 15, ['interpolate', ['linear'], ['get', 'n'], 1, 3, 60, 8]],
          'circle-color': '#1f8ad6', 'circle-stroke-color': dark ? '#101316' : '#ffffff', 'circle-stroke-width': 1, 'circle-opacity': 0.9 } });
      m.addLayer({ id: 'bld-busstops-name', type: 'symbol', source: 'bld-busstops', minzoom: 14.5,
        layout: { 'text-field': ['get', 'name'], 'text-size': 10.5, 'text-offset': [0, 1], 'text-anchor': 'top', 'text-optional': true },
        paint: { 'text-color': '#1f6fb0', 'text-halo-color': dark ? '#101316' : '#ffffff', 'text-halo-width': 1.4 } });
      return;
    }
    case 'rail': {
      if (m.getSource('bld-rail')) return;
      m.addSource('bld-rail', { type: 'geojson', data: `${base}/${man.vectors.rail}` });
      m.addLayer({ id: 'bld-rail', type: 'line', source: 'bld-rail', filter: ['==', ['get', 'kind'], 'line'], paint: { 'line-color': dark ? '#9aa0a8' : '#5b6068', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.6, 15, 4] } }, before);
      m.addLayer({ id: 'bld-rail-ties', type: 'line', source: 'bld-rail', filter: ['==', ['get', 'kind'], 'line'], paint: { 'line-color': dark ? '#101316' : '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 15, 1.6], 'line-dasharray': [2, 2] } }, before);
      m.addLayer({ id: 'bld-rail-st', type: 'circle', source: 'bld-rail', filter: ['==', ['get', 'kind'], 'station'], minzoom: 10,
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2, 15, 5], 'circle-color': dark ? '#101316' : '#ffffff', 'circle-stroke-color': dark ? '#9aa0a8' : '#5b6068', 'circle-stroke-width': 1.6 } });
      m.addLayer({ id: 'bld-rail-name', type: 'symbol', source: 'bld-rail', filter: ['==', ['get', 'kind'], 'station'], minzoom: 12.5,
        layout: { 'text-field': ['get', 'name'], 'text-size': 11, 'text-offset': [0, 1.1], 'text-anchor': 'top', 'text-optional': true },
        paint: { 'text-color': dark ? '#c3c7cd' : '#4a4f56', 'text-halo-color': dark ? '#101316' : '#ffffff', 'text-halo-width': 1.4 } });
      return;
    }
    case 'wards': {
      if (m.getSource('bld-wards')) return;
      m.addSource('bld-wards', { type: 'geojson', data: `${base}/${man.vectors.wards}` });
      m.addLayer({ id: 'bld-wards', type: 'line', source: 'bld-wards', paint: { 'line-color': '#8a6fb3', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 15, 1.4], 'line-opacity': 0.75 } }, before);
      m.addLayer({ id: 'bld-wards-name', type: 'symbol', source: 'bld-wards', minzoom: 12.5,
        layout: { 'text-field': ['to-string', ['get', 'ward']], 'text-size': 11, 'symbol-placement': 'point' },
        paint: { 'text-color': '#7a5fa3', 'text-halo-color': dark ? '#101316' : '#ffffff', 'text-halo-width': 1.4 } });
      return;
    }
    case 'cma': {
      if (m.getSource('bld-cma')) return;
      m.addSource('bld-cma', { type: 'geojson', data: `${base}/${man.vectors.cma}` });
      m.addLayer({ id: 'bld-cma', type: 'line', source: 'bld-cma', paint: { 'line-color': '#c2185b', 'line-width': 2, 'line-dasharray': [3, 2], 'line-opacity': 0.8 } }, before);
      return;
    }
  }
};

const LAYER_IDS: Record<string, string[]> = {
  pop: ['bld-pop'], built: ['bld-built'], bus: ['bld-bus'], landuse: ['bld-landuse'], 'landuse-proposed': ['bld-landuse-proposed'],
  buildings: ['bld-buildings'], busstops: ['bld-busstops', 'bld-busstops-name'], rail: ['bld-rail', 'bld-rail-ties', 'bld-rail-st', 'bld-rail-name'],
  wards: ['bld-wards', 'bld-wards-name'], cma: ['bld-cma'],
};

/** Make the map's data layers match the switches. */
export const syncLayers = async (bm: GeoBasemap | null, on: Record<string, boolean>, opacity: number, dark: boolean) => {
  const m = bm?.ml;
  if (!m) return;
  const man = await loadManifest();
  if (!man) return;
  let set = added.get(m);
  if (!set) { set = new Set(); added.set(m, set); }
  for (const spec of CHENNAI_LAYERS) {
    const want = !!on[spec.id];
    if (want && !set.has(spec.id)) { set.add(spec.id); await addLayer(m, spec.id, man, dark); }
    for (const lid of LAYER_IDS[spec.id]) {
      if (!m.getLayer(lid)) continue;
      m.setLayoutProperty(lid, 'visibility', want ? 'visible' : 'none');
      const l = m.getLayer(lid)!;
      if (l.type === 'raster') m.setPaintProperty(lid, 'raster-opacity', opacity);
      else if (l.type === 'fill') m.setPaintProperty(lid, 'fill-opacity', spec.id === 'buildings' ? Math.min(1, opacity + 0.1) : opacity * 0.85);
    }
  }
};

/** Land-use classes of the grid (for catchment bars). */
export const landuseClasses = async () => (await loadManifest())?.grids.landuse.classes ?? [];
