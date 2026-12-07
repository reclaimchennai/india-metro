import type { City, Status } from '../../core/types';
import type { P } from '../../core/layout';
import { edgeStatus, isServed, type Piece, type StationInfo } from '../../core/network';
import type { BuilderDoc } from '../doc';
import { geoToMap } from './frame';
import { layoutCity } from './layout';

/**
 * Everything the canvas draws, derived from the document: each station's real
 * and schematic position, each line split into pieces of one status with the
 * per-edge parallel offsets, and each station's status. Cheap (~1 ms for
 * Delhi), so it is rebuilt on every edit, even every frame of a drag.
 */
/** A piece of one status, plus the line edge (station index) each segment belongs to. */
export type ScenePiece = Piece & { seg: number[] };
export interface SceneLine { id: string; color: string; pieces: ScenePiece[] }
export interface Scene {
  geo: Record<string, P>;
  schem: Record<string, P>;
  lines: SceneLine[];
  stations: Record<string, StationInfo>;
  /** Unpinned schematic stations (placed by the layout, not by hand). */
  free: Set<string>;
  warnings: string[];
}

const RANK: Record<Status, number> = { open: 0, construction: 1, planned: 2 };

export const buildScene = (doc: BuilderDoc): Scene => {
  const city: City = doc.city;
  const ids = Object.keys(city.stations);
  const geo: Record<string, P> = {};
  for (const id of ids) {
    const g = city.stations[id].geo;
    geo[id] = g ? geoToMap(doc.frame, g[0], g[1]) : { x: 0, y: 0 };
  }
  const { pos: schem, bends, warnings } = layoutCity(city);
  const free = new Set<string>();
  for (const id of ids) {
    if (!city.layout?.nodes[id]) free.add(id);
    if (!schem[id]) schem[id] = geo[id];
  }

  // shared corridors: which lines run along each edge, for parallel offsets
  const edgeLines = new Map<string, string[]>();
  for (const line of city.lines) {
    for (let i = 0; i < line.stations.length - 1; i++) {
      const [a, b] = [line.stations[i], line.stations[i + 1]].sort();
      const k = `${a}|${b}`;
      if (!edgeLines.has(k)) edgeLines.set(k, []);
      const list = edgeLines.get(k)!;
      if (!list.includes(line.id)) list.push(line.id);
    }
  }
  const offsetOf = (lineId: string, from: string, to: string) => {
    const [a, b] = [from, to].sort();
    const list = edgeLines.get(`${a}|${b}`)!;
    if (list.length < 2) return 0;
    const o = list.indexOf(lineId) - (list.length - 1) / 2;
    return from === a ? o : -o;
  };

  const lines: SceneLine[] = city.lines.map((line) => {
    const pieces: ScenePiece[] = [];
    let cur: ScenePiece | null = null;
    for (let i = 0; i < line.stations.length - 1; i++) {
      const a = line.stations[i], b = line.stations[i + 1];
      if (!schem[a] || !schem[b]) continue;
      const st = edgeStatus(line, i);
      if (!cur || cur.status !== st.status || cur.opens !== st.opens) {
        cur = { status: st.status, opens: st.opens, verts: [{ s: schem[a], g: geo[a], station: a }], off: [], seg: [] };
        pieces.push(cur);
      }
      const o = offsetOf(line.id, a, b);
      const mids = bends[`${line.id}|${i}`] ?? [];
      const sa = schem[a], sb = schem[b];
      const segLen = Math.hypot(sb.x - sa.x, sb.y - sa.y) || 1;
      let acc = 0, prev = sa;
      for (const m of mids) {
        acc += Math.hypot(m.x - prev.x, m.y - prev.y); prev = m;
        const u = Math.min(1, acc / (segLen + 1e-9));
        cur.verts.push({ s: m, g: { x: geo[a].x + (geo[b].x - geo[a].x) * u, y: geo[a].y + (geo[b].y - geo[a].y) * u } });
        cur.off.push(o); cur.seg.push(i);
      }
      cur.verts.push({ s: sb, g: geo[b], station: b });
      cur.off.push(o); cur.seg.push(i);
    }
    return { id: line.id, color: line.color, pieces };
  });

  const stations: Record<string, StationInfo> = {};
  for (const id of ids) stations[id] = { status: 'planned', openLines: [] };
  for (const line of city.lines) {
    for (let i = 0; i < line.stations.length - 1; i++) {
      const st = edgeStatus(line, i);
      for (const id of [line.stations[i], line.stations[i + 1]]) {
        const info = stations[id];
        if (!info) continue;
        if (RANK[st.status] < RANK[info.status] || (st.status === info.status && st.opens && (!info.opens || st.opens < info.opens))) {
          info.status = st.status;
          info.opens = st.status === 'open' ? undefined : st.opens;
        }
        if (st.status === 'open' && !info.openLines.includes(line.id)) info.openLines.push(line.id);
      }
    }
  }
  for (const id of ids) {
    const info = stations[id];
    if (city.stations[id].lines.length === 0) info.status = 'open';           // a lone station being placed
    if (info.status === 'open' && !isServed(city, id) && city.stations[id].lines.length) {
      info.status = 'construction'; info.opens = city.stations[id].opens; info.openLines = [];
    }
  }
  return { geo, schem, lines, stations, free, warnings };
};
