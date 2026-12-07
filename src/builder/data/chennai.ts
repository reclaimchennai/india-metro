import type { BuilderDoc } from '../doc';
import { mapToGeo } from '../engine/frame';

/**
 * Chennai planning data for the builder (scripts/builder_data_chennai.py):
 * ~100 m grids of residents, built-up surface, master-plan land use and MTC
 * bus movements over the metropolitan area, plus vector layers. Grids are
 * fetched once, inflated in the browser and read cell by cell for catchments.
 */

export const DATA_BASE = '/builder/data';

export interface GridInfo { file: string; encoding: 'uint16' | 'uint8'; unit?: string; label: string; total?: number; max?: number }
export interface Manifest {
  city: string;
  grid: { bbox: [number, number, number, number]; width: number; height: number; cellDeg: number };
  grids: Record<'pop' | 'built' | 'landuse' | 'bus', GridInfo & { classes?: { id: number; key: string; label: string; color: string }[] }>;
  tiles: Record<string, { file: string; sourceLayer: string; attr?: string; minzoom: number; maxzoom: number; bounds: number[]; label?: string; colors?: Record<string, string>; defaultColor?: string }>;
  vectors: Record<string, string>;
  sources: string[];
}

/** Which data set covers a map (only Chennai so far). */
export const dataCity = (doc: BuilderDoc): 'chennai' | null => {
  const pts = Object.values(doc.city.stations).map((s) => s.geo).filter((g): g is [number, number] => !!g);
  const c = pts.length ? [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length] : mapToGeo(doc.frame, { x: doc.frame.cxS, y: doc.frame.cyS });
  return c[0] > 12.7 && c[0] < 13.4 && c[1] > 79.95 && c[1] < 80.4 ? 'chennai' : null;
};

let manifest: Promise<Manifest | null> | null = null;
export const loadManifest = () => (manifest ??= fetch(`${DATA_BASE}/chennai/manifest.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));

const grids = new Map<string, Promise<Uint16Array | Uint8Array | null>>();
export const loadGrid = (name: 'pop' | 'built' | 'landuse' | 'bus') => {
  let p = grids.get(name);
  if (!p) {
    p = (async () => {
      const m = await loadManifest();
      if (!m) return null;
      const info = m.grids[name];
      const res = await fetch(`${DATA_BASE}/chennai/${info.file}`);
      if (!res.ok || !res.body) return null;
      // served as plain bytes (no Content-Encoding): inflate here; tolerate a server that already did
      const buf = new Uint8Array(await res.arrayBuffer());
      let raw: ArrayBuffer;
      if (buf[0] === 0x1f && buf[1] === 0x8b) raw = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      else raw = buf.buffer;
      return info.encoding === 'uint8' ? new Uint8Array(raw) : new Uint16Array(raw);
    })().catch(() => null);
    grids.set(name, p);
  }
  return p;
};

let stops: Promise<{ name: string; n: number; lat: number; lon: number }[]> | null = null;
export const loadStops = () => (stops ??= fetch(`${DATA_BASE}/chennai/bus_stops.geojson`).then((r) => r.json()).then((g: { features: { properties: { name: string; n: number }; geometry: { coordinates: [number, number] } }[] }) =>
  g.features.map((f) => ({ name: f.properties.name, n: f.properties.n, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }))).catch(() => []));

/** Cells whose centres lie within `r` metres of a point. */
export const cellsWithin = (m: Manifest, lat: number, lon: number, r: number, visit: (idx: number) => void) => {
  const { bbox, width, height, cellDeg } = m.grid;
  const dLat = r / 111320, dLon = r / (111320 * Math.cos((lat * Math.PI) / 180));
  const c0 = Math.max(0, Math.floor((lon - dLon - bbox[0]) / cellDeg)), c1 = Math.min(width - 1, Math.floor((lon + dLon - bbox[0]) / cellDeg));
  const r0 = Math.max(0, Math.floor((bbox[3] - (lat + dLat)) / cellDeg)), r1 = Math.min(height - 1, Math.floor((bbox[3] - (lat - dLat)) / cellDeg));
  const kx = 111320 * Math.cos((lat * Math.PI) / 180), ky = 111320;
  for (let row = r0; row <= r1; row++) {
    const clat = bbox[3] - (row + 0.5) * cellDeg;
    for (let col = c0; col <= c1; col++) {
      const clon = bbox[0] + (col + 0.5) * cellDeg;
      if (((clon - lon) * kx) ** 2 + ((clat - lat) * ky) ** 2 <= r * r) visit(row * width + col);
    }
  }
};

export interface Catchment {
  radius: number;
  residents: number;
  builtM2: number;
  areaM2: number;
  landuse: { id: number; share: number }[];
  busPeak: number;
  stops: { name: string; n: number; m: number }[];
}

const cellArea = (m: Manifest, lat: number) => (m.grid.cellDeg * 111320) * (m.grid.cellDeg * 111320 * Math.cos((lat * Math.PI) / 180));

export const catchment = async (lat: number, lon: number, radius: number): Promise<Catchment | null> => {
  const [m, pop, built, lu, bus, st] = await Promise.all([loadManifest(), loadGrid('pop'), loadGrid('built'), loadGrid('landuse'), loadGrid('bus'), loadStops()]);
  if (!m || !pop) return null;
  let residents = 0, builtM2 = 0, n = 0, busPeak = 0;
  const lc: Record<number, number> = {};
  cellsWithin(m, lat, lon, radius, (i) => {
    n++;
    residents += pop[i];
    if (built) builtM2 += built[i];
    if (lu && lu[i]) lc[lu[i]] = (lc[lu[i]] ?? 0) + 1;
    if (bus && bus[i] > busPeak) busPeak = bus[i];
  });
  const known = Object.values(lc).reduce((a, b) => a + b, 0);
  const kx = 111320 * Math.cos((lat * Math.PI) / 180);
  const near = st.map((s) => ({ name: s.name, n: s.n, m: Math.hypot((s.lon - lon) * kx, (s.lat - lat) * 111320) })).filter((s) => s.m <= radius).sort((a, b) => b.n - a.n);
  return {
    radius, residents, builtM2, areaM2: n * cellArea(m, lat),
    landuse: Object.entries(lc).map(([id, c]) => ({ id: Number(id), share: c / Math.max(1, known) })).sort((a, b) => b.share - a.share),
    busPeak, stops: near,
  };
};

/** People living within `radius` of any station (each resident counted once). */
export const coverage = async (pts: [number, number][], radius: number) => {
  const [m, pop] = await Promise.all([loadManifest(), loadGrid('pop')]);
  if (!m || !pop) return null;
  const seen = new Uint8Array(pop.length);
  let total = 0, cells = 0;
  for (const [lat, lon] of pts) cellsWithin(m, lat, lon, radius, (i) => { if (!seen[i]) { seen[i] = 1; total += pop[i]; cells++; } });
  let all = 0;
  for (let i = 0; i < pop.length; i++) all += pop[i];
  return { residents: total, share: total / Math.max(1, all), areaKm2: (cells * cellArea(m, pts[0]?.[0] ?? 13)) / 1e6, metro: all };
};
