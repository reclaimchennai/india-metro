import { current, isDraft, type Draft } from 'immer';
import type { City, StationDef } from '../core/types';
import type { P } from '../core/layout';
import { makeWarp } from '../core/art';
import { GRID, geoToMap, mapToGeo, newLine, newStation, uid, type BuilderDoc } from './doc';
import type { Scene } from './engine/scene';
import { PALETTES } from './styles';
import { fillNames } from './names';

/**
 * Edits, as recipes on an immer draft. The canvas, the inspector and the
 * keyboard all go through these, so every change behaves the same way and
 * undoes as one step.
 */
type D = Draft<BuilderDoc>;
const half = (v: number) => Math.round(v * 2) / 2;

/** Schematic position for a real-world point, bent the way the stations around it were. */
export const schemFor = (scene: Scene, geoPt: P): P => {
  const anchors = Object.keys(scene.schem).filter((id) => scene.geo[id]).map((id) => ({ s: scene.schem[id], g: scene.geo[id] }));
  return anchors.length ? makeWarp(anchors)(geoPt) : geoPt;
};
export const geoFor = (scene: Scene, schemPt: P): P => {
  const anchors = Object.keys(scene.schem).filter((id) => scene.geo[id]).map((id) => ({ s: scene.geo[id], g: scene.schem[id] }));
  return anchors.length ? makeWarp(anchors)(schemPt) : schemPt;
};

const pin = (d: D, id: string, p: P) => {
  d.city.layout ??= { grid: GRID, nodes: {}, runs: {} };
  const g = d.city.layout.grid;
  d.city.layout.nodes[id] = [half(p.x / g), half(p.y / g)];
};

/**
 * Line ends and interchanges must be key stations (the layout needs them on
 * the grid). Any that are not get a place bent the way their pinned
 * neighbours were. Runs inside every edit.
 */
export const ensurePins = (d: D) => {
  const city = d.city as City;
  city.layout ??= { grid: GRID, nodes: {}, runs: {} };
  const nodes = city.layout.nodes, g = city.layout.grid;
  for (const id of Object.keys(nodes)) if (!city.stations[id]) delete nodes[id];
  const need = new Set<string>();
  const count: Record<string, number> = {};
  for (const l of city.lines) {
    if (!l.stations.length) continue;
    need.add(l.stations[0]); need.add(l.stations[l.stations.length - 1]);
    for (const s of new Set(l.stations)) count[s] = (count[s] ?? 0) + 1;
  }
  for (const [s, n] of Object.entries(count)) if (n > 1) need.add(s);
  const missing = [...need].filter((id) => !nodes[id] && city.stations[id]);
  if (!missing.length) return;
  const geoOf = (id: string): P | null => { const ge = city.stations[id]?.geo; return ge ? geoToMap(d.frame as never, ge[0], ge[1]) : null; };
  const anchors = Object.keys(nodes).map((id) => ({ g: geoOf(id), s: { x: nodes[id][0] * g, y: nodes[id][1] * g } })).filter((a): a is { g: P; s: P } => !!a.g);
  const warp = anchors.length ? makeWarp(anchors) : (p: P) => p;
  for (const id of missing) {
    const ge = geoOf(id);
    pin(d, id, ge ? warp(ge) : { x: 0, y: 0 });
  }
};

export const nextColor = (doc: BuilderDoc) => {
  const used = new Set(doc.city.lines.map((l) => l.color.toLowerCase()));
  const pal = PALETTES[0].colors;
  return pal.find((c) => !used.has(c.toLowerCase())) ?? pal[doc.city.lines.length % pal.length];
};

/** Start a new line; returns its id. */
export const addLine = (d: D): string => {
  const l = newLine(d as BuilderDoc, nextColor(d as BuilderDoc));
  d.auto ??= {};
  d.auto[l.id] = fillNames(l.name, (d.city.languages ?? []) as never);
  d.city.lines.push(l as never);
  return l.id;
};

/** Create a station at a map point (geographic view). */
export const createStation = (d: D, geoMapPt: P, name: string, scene: Scene): StationDef => {
  const [lat, lon] = mapToGeo(d.frame as never, geoMapPt);
  const st = newStation(lat, lon, name);
  d.auto ??= {};
  d.auto[st.id] = fillNames(st.name, (d.city.languages ?? []) as never);
  d.city.stations[st.id] = st as never;
  if (d.schematic === 'edited') pin(d, st.id, schemFor(scene, geoMapPt));
  else pin(d, st.id, geoMapPt);
  return st;
};

/** Add a station to the end of a line (or the start, when `atStart`). */
export const appendToLine = (d: D, lineId: string, stationId: string, atStart = false) => {
  const l = d.city.lines.find((x) => x.id === lineId);
  if (!l) return;
  const ends = [l.stations[0], l.stations[l.stations.length - 1]];
  if (l.stations.length && ends.includes(stationId) && l.stations.length > 2 && stationId === (atStart ? ends[1] : ends[0])) {
    // tapping the other end closes a ring line
    l.loop = true;
    l.stations.push(stationId);
    return;
  }
  if (atStart) l.stations.unshift(stationId); else l.stations.push(stationId);
};

/** Insert a new station into a line between stations i and i+1. */
export const insertOnEdge = (d: D, lineId: string, i: number, stationId: string) => {
  const l = d.city.lines.find((x) => x.id === lineId);
  if (!l) return;
  l.stations.splice(i + 1, 0, stationId);
  // every other line on the same edge gets it too (a shared corridor stays shared)
  const a = l.stations[i], b = l.stations[i + 2];
  for (const o of d.city.lines) {
    if (o.id === lineId) continue;
    for (let k = 0; k < o.stations.length - 1; k++) {
      if ((o.stations[k] === a && o.stations[k + 1] === b) || (o.stations[k] === b && o.stations[k + 1] === a)) { o.stations.splice(k + 1, 0, stationId); break; }
    }
  }
};

/** Minutes to change lines at a new interchange, until someone measures the walk. */
export const CHANGE_MIN = 3;

/** Lines calling at a station, in the map's line order. */
const linesAt = (d: D, id: string) => d.city.lines.filter((l) => l.stations.includes(id)).map((l) => l.id);

/**
 * Every pair of lines at an interchange gets a change, both ways (the router
 * needs one to plan a trip across lines). Changes already there are kept.
 */
export const linkTransfers = (d: D, id: string) => {
  const on = linesAt(d, id);
  for (const from of on) for (const to of on) {
    if (from === to || d.city.transfers.some((t) => t.station === id && t.from === from && t.to === to)) continue;
    d.city.transfers.push({ station: id, from, to, time: CHANGE_MIN });
  }
};

/** Changes at a station between lines that no longer both call there go. */
const pruneTransfers = (d: D, id: string) => {
  const on = new Set(linesAt(d, id));
  d.city.transfers = d.city.transfers.filter((t) => t.station !== id || (on.has(t.from) && on.has(t.to)));
};

/**
 * Dropping station `b` on `a` makes an interchange (rather than a merge of two
 * stops on one line) when each is on a line the other is not.
 */
export const makesInterchange = (city: City, a: string, b: string) => {
  const la = city.stations[a]?.lines ?? [], lb = city.stations[b]?.lines ?? [];
  return la.length > 0 && lb.length > 0 && !la.some((l) => lb.includes(l));
};

/** Merge station `b` into `a`: every line through b now calls at a (an interchange), with a change between each pair of lines. */
export const mergeStations = (d: D, a: string, b: string) => {
  if (a === b || !d.city.stations[a] || !d.city.stations[b]) return;
  for (const l of d.city.lines) {
    l.stations = l.stations.map((s) => (s === b ? a : s));
    l.stations = l.stations.filter((s, i) => i === 0 || s !== l.stations[i - 1]);
  }
  const A = d.city.stations[a], B = d.city.stations[b];
  for (const [k, v] of Object.entries(B.name)) if (!(A.name as Record<string, string>)[k]) (A.name as Record<string, string>)[k] = v as string;
  // b's platform numbers now belong to a (one entry per line)
  const pf = d.city.platforms;
  if (pf?.[b]) { pf[a] = { ...pf[b], ...(pf[a] ?? {}) }; delete pf[b]; }
  delete d.city.stations[b];
  if (d.city.layout) delete d.city.layout.nodes[b];
  if (d.held) d.held = d.held.filter((h) => h !== b);
  if (d.auto) delete d.auto[b];
  d.city.transfers = d.city.transfers.filter((t) => t.station !== b);
  linkTransfers(d, a);
};

/**
 * Undo an interchange by hand: the first line keeps the station, every other
 * line gets its own stop of the same name a short walk away (and a grid step
 * along on the diagram). The changes between them go. Returns the new ids.
 */
export const splitStation = (d: D, id: string): string[] => {
  const st = d.city.stations[id];
  const on = linesAt(d, id);
  if (!st || on.length < 2) return [];
  const node = d.city.layout?.nodes[id];
  const out: string[] = [];
  on.slice(1).forEach((lineId, k) => {
    const nid = uid('s');
    const copy = structuredClone(isDraft(st) ? current(st) : st) as StationDef;
    copy.id = nid; copy.lines = [lineId];
    // 60 m further east per line: apart on the real map, yet obviously the same place
    if (st.geo) copy.geo = [st.geo[0], st.geo[1] + (60 * (k + 1)) / (111320 * Math.cos((st.geo[0] * Math.PI) / 180))];
    d.city.stations[nid] = copy as never;
    if (d.auto?.[id]) d.auto[nid] = [...d.auto[id]];
    const l = d.city.lines.find((x) => x.id === lineId)!;
    l.stations = l.stations.map((s) => (s === id ? nid : s));
    if (node) d.city.layout!.nodes[nid] = [node[0] + k + 1, node[1]];
    const pf = d.city.platforms?.[id];
    if (pf?.[lineId]) { (d.city.platforms![nid] ??= {})[lineId] = pf[lineId]; delete pf[lineId]; }
    out.push(nid);
  });
  pruneTransfers(d, id);
  return out;
};

export const deleteStation = (d: D, id: string) => {
  for (const l of d.city.lines) {
    const had = l.stations.includes(id);
    l.stations = l.stations.filter((s) => s !== id);
    if (had && l.loop && l.stations.length && l.stations[0] !== l.stations[l.stations.length - 1]) l.loop = false;
  }
  delete d.city.stations[id];
  if (d.city.layout) delete d.city.layout.nodes[id];
  d.city.transfers = d.city.transfers.filter((t) => t.station !== id);
};

export const deleteLine = (d: D, id: string) => {
  const l = d.city.lines.find((x) => x.id === id);
  if (!l) return;
  d.city.lines = d.city.lines.filter((x) => x.id !== id);
  d.city.transfers = d.city.transfers.filter((t) => t.from !== id && t.to !== id);
  for (const s of new Set(l.stations)) if (!d.city.lines.some((o) => o.stations.includes(s))) deleteStation(d, s);
};

/** Move a station's real position (map units of the geographic view). */
export const moveGeo = (d: D, id: string, p: P) => {
  const st = d.city.stations[id];
  if (!st) return;
  st.geo = mapToGeo(d.frame as never, p) as never;
  if (d.schematic === 'live') pin(d, id, p);
};

/** Move a station on the diagram: it becomes (or stays) a key station on the grid. */
export const moveSchem = (d: D, id: string, p: P) => {
  pin(d, id, p);
  d.schematic = 'edited';
  d.held ??= [];
  if (!d.held.includes(id)) d.held.push(id);
};

/** Let the layout place a station again (evenly along its run). */
export const unpin = (d: D, id: string) => {
  if (d.city.layout) delete d.city.layout.nodes[id];
  if (d.held) d.held = d.held.filter((h) => h !== id);
};

/** A name typed in one language; drafts in the others follow it. */
export const setName = (d: D, id: string, lang: string, value: string) => {
  const target = d.city.stations[id] ?? d.city.lines.find((l) => l.id === id);
  if (!target) return;
  const n = target.name as Record<string, string>;
  d.auto ??= {};
  const auto = (d.auto[id] ?? []).filter((l) => l !== lang);
  if (value) n[lang] = value; else if (lang !== 'en') delete n[lang];
  if (lang === 'en' || lang === 'hi') {
    for (const l of auto) delete n[l];
    d.auto[id] = fillNames(target.name as never, (d.city.languages ?? []) as never, []);
  } else d.auto[id] = auto;
};

/** One angle system for the whole map: the style and the layout agree. */
export const setAngles = (d: D, a: BuilderDoc['style']['angles']) => {
  d.style.angles = a;
  d.city.layout ??= { grid: GRID, nodes: {}, runs: {} };
  d.city.layout.angles = a;
};
