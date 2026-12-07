import type { City, GeoFeature, LineDef, SegmentDef, Status } from './types';
import { layoutSchematic, type P } from './layout';
import { type ArtFeature, type PlacedLandmark, keepOffWater, makeWarp, nudgeSprite, ontoLand, warpFeatures } from './art';
import { spriteSize } from '../art/sprites';
import { PLACES } from '../cities/places';
import { completeName } from './allnames';
import type { MapPlace } from './types';

/** A railway station or bus stand: drawn on its own, or as a pictogram on a metro station's name. */
export interface PlacedPlace { place: MapPlace; s: P; g: P; at?: string }
/** Within this walk of a metro station a place belongs to that station. */
const PLACE_ATTACH_M = 620;  // New Delhi, KSR–Majestic, KR Puram … are interchanges on foot
/** A place named like a metro station joins it from further away (Aluva railway, 780 m): one name, not two. */
const PLACE_SAME_NAME_M = 1500;
const bareName = (s: string | undefined) => (s ?? '').toLowerCase().replace(/\b(junction|jn|railway|station|rly|metro|terminal|terminus)\b/g, '').replace(/[^a-z]/g, '');

/** Map units per sprite pixel: one scale for every landmark, like the best metro maps. */
export const SPRITE_PX = 0.8;

/**
 * Turns pure city data into render-ready geometry for both views:
 * the schematic (generated from the layout spec) and the geographic
 * (real lat/lon, projected into the same frame so the two can morph).
 */

export interface EdgeState { status: Status; opens?: string }

/** Local calendar date as YYYY-MM-DD. */
export const todayISO = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const FULL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A known exact opening date that has arrived. Partial dates ("2027-Q1") never auto-open. */
export const hasOpened = (opens: string | undefined, today = todayISO()): boolean =>
  !!opens && FULL_DATE.test(opens) && today >= opens;

/** Status of edge i (stations[i] → stations[i+1]); later sections win. */
export const edgeStatus = (line: LineDef, i: number, today = todayISO()): EdgeState => {
  let st: EdgeState = { status: line.status ?? 'open', opens: line.opens };
  for (const s of line.sections ?? []) {
    const a = line.stations.indexOf(s.from);
    const b = line.stations.indexOf(s.to);
    if (a < 0 || b < 0) continue;
    if (i >= Math.min(a, b) && i < Math.max(a, b)) st = { status: s.status, opens: s.opens };
  }
  if (st.status !== 'open' && hasOpened(st.opens, today)) st = { status: 'open' };
  return st;
};

/** Whether trains stop at the station (stations can open later than their line). */
export const isServed = (city: City, id: string, today = todayISO()): boolean => {
  const o = city.stations[id]?.opens;
  return !o || hasOpened(o, today);
};

/** Whether a line's trains stop at the station: the station is served and that line's platforms are open. */
export const servesLine = (city: City, id: string, line: string, today = todayISO()): boolean => {
  if (!isServed(city, id, today)) return false;
  const o = city.stations[id]?.lineOpens?.[line];
  return !o || hasOpened(o, today);
};

const RANK: Record<Status, number> = { open: 0, construction: 1, planned: 2 };

/** Vertex of a line polyline: schematic position, geographic position, optional station. */
export interface Vert { s: P; g: P; station?: string }

export interface Piece {
  status: Status;
  opens?: string;
  verts: Vert[];
  /** Signed parallel offset (in line-gap units) per edge between verts. */
  off: number[];
  /** The same, counting only open lines (for the map with future lines hidden). */
  offOpen?: number[];
}

export interface PreparedLine {
  id: string;
  pieces: Piece[];
}

export interface StationInfo {
  status: Status;
  opens?: string;
  /** Lines with at least one open edge at this station. */
  openLines: string[];
}

export interface Box { minX: number; minY: number; maxX: number; maxY: number }

/** Map-space ↔ Mercator: P = c_S + (m − c_G) · scale. */
export interface GeoXform { scale: number; cxS: number; cyS: number; cxG: number; cyG: number }

export interface Prepared {
  city: City;
  schem: Record<string, P>;
  geo: Record<string, P>;
  lines: PreparedLine[];
  stations: Record<string, StationInfo>;
  features: { kind: GeoFeature['kind']; pts: P[] }[];
  /** Geography in both views (warped into the schematic). */
  art: ArtFeature[];
  landmarks: PlacedLandmark[];
  places: PlacedPlace[];
  /** Any real-world point in both views: the schematic via the same warp as the art. */
  place: (lat: number, lon: number) => { s: P; g: P };
  boxSchem: Box;
  boxGeo: Box;
  geoXform: GeoXform;
  warnings: string[];
}

const boxOf = (pts: P[]): Box => {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of pts) {
    if (p.x < b.minX) b.minX = p.x;
    if (p.y < b.minY) b.minY = p.y;
    if (p.x > b.maxX) b.maxX = p.x;
    if (p.y > b.maxY) b.maxY = p.y;
  }
  return b;
};

/** The real track from station a to b (projected, ends excluded), where the city has one. */
const trackBetween = (city: City, a: string, b: string, project: (lat: number, lon: number) => P): P[] | undefined => {
  const fwd = a < b;
  const t = city.tracks?.[fwd ? `${a}|${b}` : `${b}|${a}`];
  if (!t?.length) return undefined;
  const pts: P[] = [];
  for (let k = 0; k + 1 < t.length; k += 2) pts.push(project(t[k], t[k + 1]));
  return fwd ? pts : pts.reverse();
};

/** Inner vertices pairing two paths with the same ends: each vertex of either, with the point at the same share of the other's length. */
const pairPaths = (sp: P[], gp: P[]): { s: P; g: P }[] => {
  const cum = (p: P[]) => { const c = [0]; for (let k = 1; k < p.length; k++) c.push(c[k - 1] + Math.hypot(p[k].x - p[k - 1].x, p[k].y - p[k - 1].y)); return c; };
  const cs = cum(sp), cg = cum(gp);
  const at = (p: P[], c: number[], u: number): P => {
    const d = u * c[c.length - 1];
    let k = 1;
    while (k < c.length - 1 && c[k] < d) k++;
    const w = (d - c[k - 1]) / Math.max(1e-9, c[k] - c[k - 1]);
    return { x: p[k - 1].x + (p[k].x - p[k - 1].x) * w, y: p[k - 1].y + (p[k].y - p[k - 1].y) * w };
  };
  const us = [...cs.slice(1, -1).map((d) => d / (cs[cs.length - 1] || 1)), ...cg.slice(1, -1).map((d) => d / (cg[cg.length - 1] || 1))].sort((x, y) => x - y);
  return us.map((u) => ({ s: at(sp, cs, u), g: at(gp, cg, u) }));
};

export const prepareCity = (city: City): Prepared => {
  const { pos: schem, bends, warnings, linePos } = layoutSchematic(city);
  const ids = Object.keys(city.stations);

  // ---- geographic projection into the schematic frame ----
  // Web Mercator (normalised world units 0..1), so the geographic view lines
  // up exactly with standard map tiles under it.
  const withGeo = ids.filter((id) => city.stations[id].geo);
  const raw = (lat: number, lon: number): P => mercator(lat, lon);
  const rawPts = withGeo.map((id) => raw(...city.stations[id].geo!));
  const gb = boxOf(rawPts);
  let sb = boxOf(ids.map((id) => schem[id]).filter(Boolean));
  if (!Number.isFinite(sb.minX)) {
    // No schematic yet: frame geography in a 1200-unit-wide canvas.
    const h = ((gb.maxY - gb.minY) / (gb.maxX - gb.minX || 1)) * 1200;
    sb = { minX: 0, minY: 0, maxX: 1200, maxY: h };
  }
  const scale = Math.min((sb.maxX - sb.minX) / (gb.maxX - gb.minX || 1), (sb.maxY - sb.minY) / (gb.maxY - gb.minY || 1));
  const cxS = (sb.minX + sb.maxX) / 2, cyS = (sb.minY + sb.maxY) / 2;
  const cxG = (gb.minX + gb.maxX) / 2, cyG = (gb.minY + gb.maxY) / 2;
  const project = (lat: number, lon: number): P => {
    const r = raw(lat, lon);
    return { x: cxS + (r.x - cxG) * scale, y: cyS + (r.y - cyG) * scale };
  };
  const geo: Record<string, P> = {};
  for (const id of ids) {
    const st = city.stations[id];
    if (st.geo) geo[id] = project(st.geo[0], st.geo[1]);
    else {
      warnings.push(`station ${id} has no geo position`);
      geo[id] = schem[id] ?? { x: cxS, y: cyS };
    }
  }
  // Stations no layout run reached (planned lines left unpinned): carried into the schematic by
  // the same warp that fits the city's geography to it, so they sit in proportion with the rest.
  {
    const known = withGeo.filter((id) => schem[id]);
    const unplaced = ids.filter((id) => !schem[id]);
    if (unplaced.length && known.length >= 3) {
      const w = makeWarp(known.map((id) => ({ s: schem[id], g: geo[id] })));
      for (const id of unplaced) schem[id] = w(geo[id]);
    } else for (const id of unplaced) schem[id] = geo[id];
  }

  // ---- shared-edge parallel offsets ----
  const edgeLines = new Map<string, string[]>();
  const edgeOpen = new Map<string, string[]>();
  for (const line of city.lines) {
    for (let i = 0; i < line.stations.length - 1; i++) {
      const [a, b] = [line.stations[i], line.stations[i + 1]].sort();
      const key = `${a}|${b}`;
      if (!edgeLines.has(key)) edgeLines.set(key, []);
      edgeLines.get(key)!.push(line.id);
      if (edgeStatus(line, i).status === 'open') {
        if (!edgeOpen.has(key)) edgeOpen.set(key, []);
        edgeOpen.get(key)!.push(line.id);
      }
    }
  }
  const offsetOf = (lineId: string, from: string, to: string, open = false): number => {
    const [a, b] = [from, to].sort();
    const list = (open ? edgeOpen : edgeLines).get(`${a}|${b}`) ?? [];
    if (list.length < 2 || !list.includes(lineId)) return 0;
    const o = list.indexOf(lineId) - (list.length - 1) / 2;
    return from === a ? o : -o;
  };

  // ---- line pieces (consecutive edges sharing a status) ----
  const lines: PreparedLine[] = city.lines.map((line) => {
    const pieces: Piece[] = [];
    // where the line stops apart from the others at a shared station (LayoutSpec.lineNodes)
    const sp = (id: string) => linePos[`${line.id}|${id}`] ?? schem[id];
    let cur: Piece | null = null;
    for (let i = 0; i < line.stations.length - 1; i++) {
      const a = line.stations[i];
      const b = line.stations[i + 1];
      const st = edgeStatus(line, i);
      if (!cur || cur.status !== st.status || cur.opens !== st.opens) {
        cur = { status: st.status, opens: st.opens, verts: [{ s: sp(a), g: geo[a], station: a }], off: [], offOpen: [] };
        pieces.push(cur);
      }
      const o = offsetOf(line.id, a, b);
      const oo = offsetOf(line.id, a, b, true);
      const mids = bends[`${line.id}|${i}`] ?? [];
      const track = trackBetween(city, a, b, project);
      if (track) {
        // Real track: both paths are walked at the same pace (by share of their length), each
        // vertex of either one paired with the point the other has reached.
        for (const v of pairPaths([sp(a), ...mids, sp(b)], [geo[a], ...track, geo[b]])) {
          cur.verts.push(v);
          cur.off.push(o); cur.offOpen!.push(oo);
        }
        cur.verts.push({ s: sp(b), g: geo[b], station: b });
        cur.off.push(o); cur.offOpen!.push(oo);
        continue;
      }
      // Bend vertices: geographic position interpolated along the a→b chord.
      const sa = sp(a), sbp = sp(b);
      const segLen = Math.hypot(sbp.x - sa.x, sbp.y - sa.y) || 1;
      let acc = 0;
      let prev = sa;
      for (const m of mids) {
        acc += Math.hypot(m.x - prev.x, m.y - prev.y);
        prev = m;
        const u = Math.min(1, acc / (segLen + 1e-9));
        cur.verts.push({ s: m, g: { x: geo[a].x + (geo[b].x - geo[a].x) * u, y: geo[a].y + (geo[b].y - geo[a].y) * u } });
        cur.off.push(o); cur.offOpen!.push(oo);
      }
      cur.verts.push({ s: sp(b), g: geo[b], station: b });
      cur.off.push(o); cur.offOpen!.push(oo);
    }
    return { id: line.id, pieces };
  });

  // ---- station status: best status of any adjacent edge ----
  const stations: Record<string, StationInfo> = {};
  for (const id of ids) stations[id] = { status: 'planned', openLines: [] };
  for (const line of city.lines) {
    for (let i = 0; i < line.stations.length - 1; i++) {
      const st = edgeStatus(line, i);
      for (const id of [line.stations[i], line.stations[i + 1]]) {
        const info = stations[id];
        if (RANK[st.status] < RANK[info.status] ||
            (st.status === info.status && st.opens && (!info.opens || st.opens < info.opens))) {
          info.status = st.status;
          info.opens = st.status === 'open' ? undefined : st.opens;
        }
        if (st.status === 'open' && !info.openLines.includes(line.id)) info.openLines.push(line.id);
      }
    }
  }
  // Stations on a running line that trains still pass without stopping.
  for (const id of ids) {
    const info = stations[id];
    if (info.status === 'open' && !isServed(city, id)) {
      info.status = 'construction';
      info.opens = city.stations[id].opens;
      info.openLines = [];
    }
  }

  const geoXform: GeoXform = { scale, cxS, cyS, cxG, cyG };
  const features = (city.geoFeatures ?? []).map((f) => ({ kind: f.kind, name: f.name, pts: f.pts.map(([la, lo]) => project(la, lo)) }));
  const warp = makeWarp(withGeo.map((id) => ({ s: schem[id], g: geo[id] })));
  const gbx = boxOf(withGeo.map((id) => geo[id]));
  const shrink = (b: Box, k: number): Box => {
    const dx = (b.maxX - b.minX) * k, dy = (b.maxY - b.minY) * k;
    return { minX: b.minX + dx, maxX: b.maxX - dx, minY: b.minY + dy, maxY: b.maxY - dy };
  };
  const art = warpFeatures(features, warp, shrink(gbx, 0.2));
  keepOffWater(art, ids.map((id) => schem[id]).filter(Boolean), 34);

  // Landmarks stand at their real place (warped into the schematic), nudged a
  // little off the lines when there is room nearby.
  const segs = (view: 's' | 'g') => lines.flatMap((l) => l.pieces.flatMap((pc) =>
    pc.verts.slice(1).map((v, i): [P, P] => [pc.verts[i][view], v[view]])));
  const segS = segs('s'), segG = segs('g');
  const takenS: { x0: number; y0: number; x1: number; y1: number }[] = [];
  const takenG: typeof takenS = [];
  const landmarks: PlacedLandmark[] = (city.landmarks ?? []).map((lm) => {
    const g = project(lm.geo[0], lm.geo[1]);
    let best = '', bd = Infinity;
    for (const id of withGeo) {
      const d = Math.hypot(geo[id].x - g.x, geo[id].y - g.y) * (stations[id].status === 'open' ? 1 : 3);
      if (d < bd) { bd = d; best = id; }
    }
    const sz = spriteSize(lm.icon);
    const w = (sz.w + 2) * SPRITE_PX, h = (sz.h + 2) * SPRITE_PX;
    if (lm.span) {
      // a bridge stands on its deck, across the water between its two banks
      const ga = project(lm.span[0][0], lm.span[0][1]), gb = project(lm.span[1][0], lm.span[1][1]);
      const sa = warp(ga), sb = warp(gb);
      const mid = (a: P, b: P) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + h * 0.18 });
      const m0 = mid(sa, sb), gg = mid(ga, gb);
      // keep the whole bridge (deck and towers) clear of the metro lines
      const s = nudgeSprite(m0, w, h, segS, takenS, 7, Math.max(w, h) * 1.4);
      const dx = s.x - m0.x, dy = s.y - m0.y;
      sa.x += dx; sa.y += dy; sb.x += dx; sb.y += dy;
      takenS.push({ x0: s.x - w / 2, y0: s.y - h, x1: s.x + w / 2, y1: s.y });
      takenG.push({ x0: gg.x - w / 2, y0: gg.y - h, x1: gg.x + w / 2, y1: gg.y });
      return { icon: lm.icon, name: lm.name, station: lm.station ?? best, s, g: gg, w, h, span: { s: [sa, sb], g: [ga, gb] } };
    }
    const maxR = Math.max(w, h) * 1.4;
    // landmarks stand on land: before and after stepping off the lines
    const s = ontoLand(nudgeSprite(ontoLand(warp(g), art, h), w, h, segS, takenS, 7, maxR), art, h, w);
    const gg = nudgeSprite(g, w, h, segG, takenG, 5, maxR);
    takenS.push({ x0: s.x - w / 2, y0: s.y - h, x1: s.x + w / 2, y1: s.y });
    takenG.push({ x0: gg.x - w / 2, y0: gg.y - h, x1: gg.x + w / 2, y1: gg.y });
    return { icon: lm.icon, name: lm.name, station: lm.station ?? best, s, g: gg, w, h };
  });

  const places: PlacedPlace[] = (PLACES[city.id] ?? []).map((pl) => {
    completeName(pl.name);
    let at: string | undefined, best = PLACE_ATTACH_M;
    for (const id of withGeo) {
      const d = haversineKm(city.stations[id].geo!, pl.geo) * 1000;
      if (d < best) { best = d; at = id; }
    }
    if (!at) {
      const name = bareName(pl.name.en);
      for (const id of withGeo) {
        if (!name || bareName(city.stations[id].name.en) !== name) continue;
        const d = haversineKm(city.stations[id].geo!, pl.geo) * 1000;
        if (d < PLACE_SAME_NAME_M) { at = id; break; }
      }
    }
    const g = project(pl.geo[0], pl.geo[1]);
    return { place: pl, s: warp(g), g, at };
  });

  return {
    city,
    schem,
    geo,
    lines,
    stations,
    features,
    art,
    landmarks,
    place: (lat: number, lon: number) => { const g = project(lat, lon); return { s: warp(g), g }; },
    places,
    boxSchem: boxOf(Object.values(schem)),
    boxGeo: boxOf(Object.values(geo)),
    geoXform,
    warnings,
  };
};

/** Web Mercator, normalised to world units in [0, 1]. */
export const mercator = (lat: number, lon: number): P => {
  const phi = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return { x: (lon + 180) / 360, y: (1 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / Math.PI) / 2 };
};

/** Map-space point (geographic view) → [lon, lat]. */
export const unproject = (x: GeoXform, p: P): [number, number] => {
  const mx = (p.x - x.cxS) / x.scale + x.cxG;
  const my = (p.y - x.cyS) / x.scale + x.cyG;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI;
  return [mx * 360 - 180, lat];
};

// ---------- data-authoring helpers ----------

const haversineKm = (a: [number, number], b: [number, number]) => {
  const R = 6371;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLon = ((b[1] - a[1]) * Math.PI) / 180;
  const la = (a[0] * Math.PI) / 180;
  const lb = (b[0] * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/**
 * Segments estimated from station coordinates for lines without published
 * inter-station data: track length ≈ 1.12 × straight-line distance,
 * ~35 km/h average including dwell, minimum 1 minute.
 */
/**
 * Scale the station-to-station distances between `from` and `to` along `line` so they
 * add up to the operator's official route length (straight lines between station pins
 * run short where the route curves and long where the pins zigzag). Times scale too.
 */
export const officialKm = (segments: SegmentDef[], line: string[], from: string, to: string, km: number): SegmentDef[] => {
  const i = line.indexOf(from), j = line.indexOf(to);
  if (i < 0 || j < 0) throw new Error(`officialKm: ${from}–${to} not on the line`);
  const keys = new Set<string>();
  for (let k = Math.min(i, j); k < Math.max(i, j); k++) keys.add([line[k], line[k + 1]].sort().join('|'));
  const inRange = (sg: SegmentDef) => keys.has([sg.from, sg.to].sort().join('|'));
  const sum = segments.filter(inRange).reduce((t, sg) => t + sg.distance, 0);
  if (!sum) return segments;
  const f = km / sum;
  return segments.map((sg) => (inRange(sg) ? { ...sg, distance: Math.round(sg.distance * f * 1000) / 1000, time: Math.max(1, Math.round(sg.time * f)) } : sg));
};

export const geoSegments = (
  city: Pick<City, 'stations'>,
  lines: string[][],
  known: SegmentDef[] = [],
): SegmentDef[] => {
  const have = new Set(known.flatMap((s) => [`${s.from}|${s.to}`, `${s.to}|${s.from}`]));
  const out: SegmentDef[] = [...known];
  for (const ids of lines) {
    for (let i = 0; i < ids.length - 1; i++) {
      const a = ids[i], b = ids[i + 1];
      if (have.has(`${a}|${b}`)) continue;
      have.add(`${a}|${b}`); have.add(`${b}|${a}`);
      const ga = city.stations[a]?.geo, gb = city.stations[b]?.geo;
      const km = ga && gb ? haversineKm(ga, gb) * 1.12 : 1.2;
      out.push({ from: a, to: b, distance: Math.round(km * 100) / 100, time: Math.max(1, Math.round((km / 35) * 60 + 0.4)) });
    }
  }
  return out;
};
