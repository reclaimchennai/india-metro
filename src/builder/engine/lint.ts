import type { P } from '../../core/layout';
import { loc } from '../../core/i18n';
import type { BuilderDoc } from '../doc';
import type { Scene } from './scene';
import { haversineM } from './frame';
import { contrast, deltaE, deltaECvd } from './color';
import { GRID } from '../doc';

/**
 * Design check: the rules good diagrams follow (Beck, Vignelli, Ovenden,
 * Roberts' usability studies, WCAG for colour) as checks with a reason and,
 * where there is an obvious remedy, a fix.
 */

export type Level = 'error' | 'warn' | 'tip';
export interface Issue {
  key: string;
  level: Level;
  rule: string;
  title: string;
  detail: string;
  station?: string;
  line?: string;
  fix?: { label: string; kind: FixKind; arg?: unknown };
}
export type FixKind = 'delete-line' | 'delete-station' | 'join' | 'darken' | 'recolor' | 'fill-names' | 'generate' | 'continue-line' | 'unhint';

const turnAt = (a: P, b: P, c: P) => {
  const v1 = { x: b.x - a.x, y: b.y - a.y }, v2 = { x: c.x - b.x, y: c.y - b.y };
  const l1 = Math.hypot(v1.x, v1.y), l2 = Math.hypot(v2.x, v2.y);
  if (l1 < 1e-6 || l2 < 1e-6) return 0;
  return (Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / (l1 * l2)))) * 180) / Math.PI;
};
const segCross = (p1: P, p2: P, p3: P, p4: P) => {
  const d = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3 = d(p1, p2, p3), d4 = d(p1, p2, p4);
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
};

export const lint = (doc: BuilderDoc, scene: Scene, dropped: string[]): Issue[] => {
  const out: Issue[] = [];
  const city = doc.city;
  const lang = doc.langs.primary;
  const nm = (id: string) => loc(city.stations[id]?.name, lang) || 'a station';
  const ln = (id: string) => loc(city.lines.find((l) => l.id === id)?.name, lang) || 'a line';
  const strict = doc.style.angles === 'oct' || doc.style.angles === 'rect' || doc.style.angles === 'hex';

  // ---- network ----
  for (const l of city.lines) {
    if (l.stations.length < 2) out.push({ key: `short|${l.id}`, level: 'error', rule: 'Every line needs track', title: `${ln(l.id)} has ${l.stations.length ? 'only one station' : 'no stations'}`, detail: 'Draw at least two stations, or delete the line.', line: l.id, fix: l.stations.length ? { label: 'Continue drawing', kind: 'continue-line', arg: l.id } : { label: 'Delete line', kind: 'delete-line', arg: l.id } });
    if (!l.short && doc.style.terminusBadge !== 'none') out.push({ key: `code|${l.id}`, level: 'tip', rule: 'Line badges', title: `${ln(l.id)} has no line code`, detail: 'A short code (1, A, R…) goes in the badge at each end of the line.', line: l.id });
  }
  for (const s of Object.values(city.stations)) {
    if (!s.lines.length) out.push({ key: `lone|${s.id}`, level: 'warn', rule: 'Stations belong to lines', title: `${nm(s.id)} is not on any line`, detail: 'Use Draw and tap it to add it to a line, or delete it.', station: s.id, fix: { label: 'Delete', kind: 'delete-station', arg: s.id } });
    const en = s.name.en ?? '';
    if (!en.trim() || /^Station \d+$/.test(en)) out.push({ key: `unnamed|${s.id}`, level: 'tip', rule: 'Names', title: 'A station without a real name', detail: `"${en || '(blank)'}" — every station needs the name riders will see on the platform.`, station: s.id });
    else if (en.length > 24) out.push({ key: `long|${s.id}`, level: 'tip', rule: 'Short names read faster', title: `Long name: ${en}`, detail: 'Names over about 24 characters crowd the diagram. Most metros print a shorter form.', station: s.id });
  }
  // same name twice
  const byName = new Map<string, string[]>();
  for (const s of Object.values(city.stations)) { const k = (s.name.en ?? '').trim().toLowerCase(); if (k) byName.set(k, [...(byName.get(k) ?? []), s.id]); }
  for (const [, ids] of byName) if (ids.length > 1) out.push({ key: `dup|${ids.join()}`, level: 'warn', rule: 'One name, one place', title: `Two stations called ${nm(ids[0])}`, detail: 'If they are the same place, join them into one interchange; if not, give one a different name.', station: ids[1], fix: { label: 'Join them', kind: 'join', arg: [ids[0], ids[1]] } });

  // close but not joined; long and short gaps
  const st = Object.values(city.stations).filter((s) => s.geo);
  for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) {
    const a = st[i], b = st[j];
    if (a.lines.some((l) => b.lines.includes(l))) continue;
    if (Math.abs(a.geo![0] - b.geo![0]) > 0.003 || Math.abs(a.geo![1] - b.geo![1]) > 0.003) continue;
    const m = haversineM(a.geo!, b.geo!);
    if (m < 220) out.push({ key: `near|${a.id}|${b.id}`, level: 'tip', rule: 'Interchanges', title: `${nm(a.id)} and ${nm(b.id)} are ${Math.round(m)} m apart`, detail: 'Stations this close on different lines are usually one interchange.', station: a.id, fix: { label: 'Join', kind: 'join', arg: [a.id, b.id] } });
  }
  for (const l of city.lines) for (let i = 0; i < l.stations.length - 1; i++) {
    const a = city.stations[l.stations[i]], b = city.stations[l.stations[i + 1]];
    if (!a?.geo || !b?.geo) continue;
    const m = haversineM(a.geo, b.geo);
    if (m > 3500) out.push({ key: `gap|${l.id}|${i}`, level: 'tip', rule: 'Station spacing', title: `${(m / 1000).toFixed(1)} km between ${nm(a.id)} and ${nm(b.id)}`, detail: 'Urban metros space stations about 0.8–1.5 km apart; a long gap may need an infill station.', station: b.id, line: l.id });
    else if (m < 350 && a.id !== b.id) out.push({ key: `close|${l.id}|${i}`, level: 'tip', rule: 'Station spacing', title: `${nm(a.id)} and ${nm(b.id)} are only ${Math.round(m)} m apart`, detail: 'Platforms this close slow every train for little gain in walking distance.', station: b.id, line: l.id });
  }

  // ---- diagram geometry ----
  const S = scene.schem;
  for (const l of city.lines) {
    const ids = l.stations.filter((id) => S[id]);
    for (let i = 0; i < ids.length - 1; i++) {
      const a = S[ids[i]], b = S[ids[i + 1]];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < 1) out.push({ key: `stack|${ids[i]}|${ids[i + 1]}`, level: 'error', rule: 'Every station visible', title: `${nm(ids[i])} sits on top of ${nm(ids[i + 1])} on the diagram`, detail: 'Move one of them, or generate the diagram again.', station: ids[i + 1], fix: { label: 'Generate', kind: 'generate' } });
      else if (d < GRID * 0.62) out.push({ key: `cramp|${l.id}|${i}`, level: 'warn', rule: 'Even spacing', title: `${nm(ids[i])} – ${nm(ids[i + 1])} is cramped on the diagram`, detail: 'Give the stretch more room: move a key station further out or raise the spacing when generating.', station: ids[i], line: l.id });
    }
    // turns at stations (in the diagram's own polyline, bends included)
    for (const pc of scene.lines.find((x) => x.id === l.id)?.pieces ?? []) {
      for (let k = 1; k < pc.verts.length - 1; k++) {
        const v = pc.verts[k];
        const t = turnAt(pc.verts[k - 1].s, v.s, pc.verts[k + 1].s);
        if (t > 136) out.push({ key: `hair|${l.id}|${v.station ?? k}`, level: 'error', rule: 'No hairpins', title: `${ln(l.id)} doubles back${v.station ? ` at ${nm(v.station)}` : ''}`, detail: 'A line that turns back on itself is hard to follow. Move the key stations so it turns gently.', station: v.station, line: l.id });
        else if (v.station && strict && t > 91) out.push({ key: `sharp|${l.id}|${v.station}`, level: 'warn', rule: 'Bends between stations', title: `Sharp turn at ${nm(v.station)}`, detail: 'Good diagrams turn lines between stations, never sharply at one. Move the station or its neighbour so the corner falls between them.', station: v.station, line: l.id });
      }
    }
  }
  // GEO-02 bend economy: 45° turns cost 1, 90° 2, 135° 3 (Nöllenburg–Wolff; MetroSets+)
  if (strict) {
    for (const sl of scene.lines) {
      const l = city.lines.find((x) => x.id === sl.id);
      if (!l || l.stations.length < 3) continue;
      let cost = 0, right = 0;
      for (const pc of sl.pieces) for (let k = 1; k < pc.verts.length - 1; k++) {
        const t = turnAt(pc.verts[k - 1].s, pc.verts[k].s, pc.verts[k + 1].s);
        if (t < 5) continue;
        cost += t > 112 ? 3 : t > 67 ? 2 : 1;
        if (t > 67 && t <= 112) right++;
      }
      const limit = Math.max(4, Math.ceil(0.25 * l.stations.length));
      if (cost > limit * 1.5 || right > 2) out.push({ key: `bends|${l.id}`, level: 'warn', rule: 'Bend economy', title: `${ln(l.id)} bends a lot`, detail: `Bend score ${cost} (45° counts 1, 90° 2), ${right} right-angle turn${right === 1 ? '' : 's'}. Straighter lines are easier to follow; move key stations so runs line up.`, line: l.id, fix: { label: 'Generate', kind: 'generate' } });
    }
  }
  // GEO-04 even spacing along each line, and no cramped gap (L* = median gap)
  {
    const gaps: number[] = [];
    const perLine = city.lines.map((l) => {
      const ids = l.stations.filter((id) => S[id]);
      const g: number[] = [];
      for (let i = 0; i < ids.length - 1; i++) g.push(Math.hypot(S[ids[i + 1]].x - S[ids[i]].x, S[ids[i + 1]].y - S[ids[i]].y));
      gaps.push(...g);
      return { l, g };
    });
    for (const { l, g } of perLine) {
      if (g.length < 4) continue;
      const mean = g.reduce((a, b) => a + b, 0) / g.length;
      const cv = Math.sqrt(g.reduce((a, b) => a + (b - mean) ** 2, 0) / g.length) / (mean || 1);
      if (cv > 0.6) out.push({ key: `cv|${l.id}`, level: 'tip', rule: 'Even spacing', title: `Stations on ${ln(l.id)} are unevenly spaced`, detail: `Gaps vary by ${Math.round(cv * 100)}% on the diagram. Beck and Lebedev space stations evenly; generate again or let the layout place stations between key ones.`, line: l.id });
    }
  }
  // GEO-05 angular resolution: lines leaving one station need clearly different directions
  if (strict) {
    const dirs = new Map<string, { a: number; line: string }[]>();
    for (const sl of scene.lines) for (const pc of sl.pieces) for (let k = 0; k < pc.verts.length; k++) {
      const v = pc.verts[k];
      if (!v.station) continue;
      for (const nb of [pc.verts[k - 1], pc.verts[k + 1]]) {
        if (!nb) continue;
        const a = Math.atan2(nb.s.y - v.s.y, nb.s.x - v.s.x);
        const list = dirs.get(v.station) ?? [];
        list.push({ a, line: sl.id });
        dirs.set(v.station, list);
      }
    }
    for (const [id, list] of dirs) {
      let worst = Math.PI;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        if (list[i].line === list[j].line) continue;
        let d = Math.abs(list[i].a - list[j].a) % (2 * Math.PI);
        if (d > Math.PI) d = 2 * Math.PI - d;
        if (d > 1e-3) worst = Math.min(worst, d);
      }
      const min = doc.style.angles === 'hex' ? Math.PI / 3 : Math.PI / 4;
      if (worst < min - 0.05) out.push({ key: `ang|${id}`, level: 'warn', rule: 'Angular resolution', title: `Lines leave ${nm(id)} at too narrow an angle`, detail: `${Math.round((worst * 180) / Math.PI)}° apart. Lines meeting at a station should leave in clearly different directions (at least ${doc.style.angles === 'hex' ? 60 : 45}°).`, station: id });
    }
  }
  // TOP-02 edge direction: each stretch points roughly where it points on the ground
  if (strict) {
    let off = 0, total = 0, firstBad: string | undefined;
    for (const l of city.lines) for (let i = 0; i < l.stations.length - 1; i++) {
      const a = l.stations[i], b = l.stations[i + 1];
      if (!S[a] || !S[b] || !scene.geo[a] || !scene.geo[b]) continue;
      const ds = Math.atan2(S[b].y - S[a].y, S[b].x - S[a].x), dg = Math.atan2(scene.geo[b].y - scene.geo[a].y, scene.geo[b].x - scene.geo[a].x);
      let d = Math.abs(ds - dg) % (2 * Math.PI);
      if (d > Math.PI) d = 2 * Math.PI - d;
      total++;
      if (d > (Math.PI / 4) * 2 + 0.2) { off++; firstBad ??= b; }
    }
    if (off) out.push({ key: 'dir', level: off > total * 0.05 ? 'warn' : 'tip', rule: 'Edge direction', title: `${off} stretch${off > 1 ? 'es point' : ' points'} the wrong way`, detail: 'On the diagram they head more than 90° away from their real direction, which breaks riders\' sense of north and south.', station: firstBad, fix: { label: 'Generate', kind: 'generate' } });
  }
  // TOP-03 false neighbours: close on the diagram, far apart in the city
  {
    const ids = Object.keys(S).filter((id) => scene.geo[id] && city.stations[id]?.lines.length);
    const realGaps: number[] = [], drawGaps: number[] = [];
    for (const l of city.lines) for (let i = 0; i < l.stations.length - 1; i++) {
      const a = l.stations[i], b = l.stations[i + 1];
      if (S[a] && S[b] && city.stations[a]?.geo && city.stations[b]?.geo) {
        realGaps.push(haversineM(city.stations[a].geo!, city.stations[b].geo!));
        drawGaps.push(Math.hypot(S[b].x - S[a].x, S[b].y - S[a].y));
      }
    }
    const med = (v: number[]) => { const x = [...v].sort((p, q) => p - q); return x[Math.floor(x.length / 2)] ?? 0; };
    const Lr = med(realGaps), Ld = med(drawGaps);
    let found = 0;
    if (Lr && Ld && ids.length < 900) {
      for (let i = 0; i < ids.length && found < 3; i++) for (let j = i + 1; j < ids.length && found < 3; j++) {
        const a = city.stations[ids[i]], b = city.stations[ids[j]];
        if (a.lines.some((l) => b.lines.includes(l))) continue;
        const dd = Math.hypot(S[ids[i]].x - S[ids[j]].x, S[ids[i]].y - S[ids[j]].y);
        if (dd > 1.2 * Ld) continue;
        const dr = haversineM(a.geo!, b.geo!);
        if (dr > 3 * Lr && dr > 2500) {
          found++;
          out.push({ key: `fn|${ids[i]}|${ids[j]}`, level: 'warn', rule: 'Mental map', title: `${nm(ids[i])} and ${nm(ids[j])} look like neighbours`, detail: `They sit side by side on the diagram but are ${(dr / 1000).toFixed(1)} km apart. Riders will expect a short walk.`, station: ids[i] });
        }
      }
    }
  }

  // crossings the city does not have
  type E = { l: string; a: string; b: string };
  const edges: E[] = [];
  for (const l of city.lines) for (let i = 0; i < l.stations.length - 1; i++) edges.push({ l: l.id, a: l.stations[i], b: l.stations[i + 1] });
  const G = scene.geo;
  let extra = 0, first: E | null = null;
  if (edges.length < 1500) {
    for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
      const e = edges[i], f = edges[j];
      if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
      if (!S[e.a] || !S[e.b] || !S[f.a] || !S[f.b]) continue;
      if (segCross(S[e.a], S[e.b], S[f.a], S[f.b]) && !segCross(G[e.a], G[e.b], G[f.a], G[f.b])) { extra++; first ??= e; }
    }
  }
  if (extra) out.push({ key: 'cross', level: 'warn', rule: 'Faithful topology', title: `${extra} crossing${extra > 1 ? 's' : ''} that the real network does not have`, detail: 'Lines cross on the diagram where they do not in the city — riders read crossings as places to change. Untangle them or generate again.', station: first?.a, fix: { label: 'Generate', kind: 'generate' } });

  if (dropped.length) out.push({ key: 'labels', level: dropped.length > 3 ? 'warn' : 'tip', rule: 'Every name readable', title: `${dropped.length} name${dropped.length > 1 ? 's do' : ' does'} not fit at print size`, detail: `${dropped.slice(0, 4).map(nm).join(', ')}${dropped.length > 4 ? '…' : ''} would overlap a line or another name. Spread the stations out, drag a name to another side, or pick a smaller name size in Style.`, station: dropped[0] });

  // ---- colour ----
  const bg = doc.style.background;
  for (const l of city.lines) {
    const c = contrast(l.color, bg);
    if (c < 3) out.push({ key: `contrast|${l.id}`, level: 'warn', rule: 'Colour contrast (WCAG 1.4.11)', title: `${ln(l.id)} is hard to see on the background`, detail: `Contrast ${c.toFixed(1)}:1 — lines need at least 3:1.`, line: l.id, fix: { label: 'Darken it', kind: 'darken', arg: l.id } });
  }
  // COL-01: only lines that meet or run near each other need to tell apart
  const near = (a: typeof city.lines[number], b: typeof city.lines[number]) => {
    if (a.stations.some((s2) => b.stations.includes(s2))) return true;
    for (const x of a.stations) for (const y of b.stations) {
      const p = scene.schem[x], q = scene.schem[y];
      if (p && q && Math.hypot(p.x - q.x, p.y - q.y) < GRID * 3) return true;
    }
    return false;
  };
  for (let i = 0; i < city.lines.length; i++) for (let j = i + 1; j < city.lines.length; j++) {
    const a = city.lines[i], b = city.lines[j];
    if (!near(a, b)) continue;
    const d = deltaE(a.color, b.color), dc = deltaECvd(a.color, b.color);
    if (d < 14) out.push({ key: `same|${a.id}|${b.id}`, level: 'warn', rule: 'Distinct colours', title: `${ln(a.id)} and ${ln(b.id)} look the same`, detail: 'Give every line its own colour so riders can follow it.', line: b.id, fix: { label: 'New colour', kind: 'recolor', arg: b.id } });
    else if (dc < 10 && !(a.short && b.short)) out.push({ key: `cvd|${a.id}|${b.id}`, level: 'tip', rule: 'Colour-blind riders', title: `${ln(a.id)} and ${ln(b.id)} look alike with red–green colour blindness`, detail: 'One rider in twelve men sees these as one colour. Line codes in the badges help; so does a colour-blind-safe palette.', line: b.id, fix: { label: 'New colour', kind: 'recolor', arg: b.id } });
  }

  // ---- languages ----
  const sec = doc.langs.secondary;
  if (sec && doc.style.secondary) {
    const missing = Object.values(city.stations).filter((s) => !(s.name as Record<string, string>)[sec]).length;
    if (missing) out.push({ key: 'lang2', level: 'tip', rule: 'Bilingual names', title: `${missing} station${missing > 1 ? 's' : ''} without a name in the second language`, detail: 'They print in one language only. The builder can draft the missing ones from English.', fix: { label: 'Draft them', kind: 'fill-names' } });
  }
  const order: Record<Level, number> = { error: 0, warn: 1, tip: 2 };
  return out.sort((a, b) => order[a.level] - order[b.level]);
};

export const score = (issues: Issue[]) => Math.max(0, 100 - issues.reduce((s, i) => s + (i.level === 'error' ? 9 : i.level === 'warn' ? 3 : 0.6), 0));
