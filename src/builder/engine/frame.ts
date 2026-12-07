import type { P } from '../../core/layout';
import type { GeoXform } from '../../core/network';

/**
 * Map units ↔ latitude/longitude for a builder map (Web Mercator × scale,
 * the same frame the app uses). Kept free of other imports so the layout
 * worker stays small.
 */
export const merc = (lat: number, lon: number): P => {
  const phi = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return { x: (lon + 180) / 360, y: (1 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / Math.PI) / 2 };
};

export const geoToMap = (f: GeoXform, lat: number, lon: number): P => {
  const m = merc(lat, lon);
  return { x: f.cxS + (m.x - f.cxG) * f.scale, y: f.cyS + (m.y - f.cyG) * f.scale };
};

/** [lat, lon], rounded to 6 decimals (~0.1 m). */
export const mapToGeo = (f: GeoXform, p: P): [number, number] => {
  const mx = (p.x - f.cxS) / f.scale + f.cxG;
  const my = (p.y - f.cyS) / f.scale + f.cyG;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI;
  const lon = mx * 360 - 180;
  return [Math.round(lat * 1e6) / 1e6, Math.round(lon * 1e6) / 1e6];
};

/** A frame for a new map: about 30 m per map unit, centred on the city. */
export const frameAt = (lat: number, lon: number): GeoXform => {
  const m = merc(lat, lon);
  const metresPerWorld = 40075016 * Math.cos((lat * Math.PI) / 180);
  return { scale: metresPerWorld / 30, cxS: 0, cyS: 0, cxG: m.x, cyG: m.y };
};

/** Metres per map unit near a latitude. */
export const metresPerUnit = (f: GeoXform, lat: number) => (40075016 * Math.cos((lat * Math.PI) / 180)) / f.scale;

export const haversineM = (a: [number, number], b: [number, number]) => {
  const R = 6371008.8;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180, dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const la = (a[0] * Math.PI) / 180, lb = (b[0] * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
