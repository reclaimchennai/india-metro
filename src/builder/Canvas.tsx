import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LabelDir } from '../core/types';
import type { P } from '../core/layout';
import { lerp, offsetPolyline, pathD, setMeasureFont, clearTextCache, type Rect } from '../core/geometry';
import { placeLabels, sidesFor, type LabelItem, type PlacedLabel } from '../core/labels';
import { makeWarp, warpFeatures } from '../core/art';
import { LANG_META, ensureFont, loc } from '../core/i18n';
import { SPRITE_PX } from '../core/network';
import { spritePix, spriteSize } from '../art/sprites';
import { toDataURL } from '../art/pixel';
import type { GeoBasemap } from '../components/GeoBasemap';
import { buildScene, type Scene } from './engine/scene';
import { topoKey, tweenScene } from './engine/tween';
import { geoToMap, mapToGeo } from './engine/frame';
import { GRID } from './doc';
import { camera, canvasApi, emitCamera, setDropped, useCameraTick } from './camera';
import { syncLayers } from './data/layers';
import { dataCity } from './data/chennai';
import { commitGesture, edit, getState, preview, select, setUI, toast, useBuilder, cancelGesture } from './store';
import * as A from './actions';
import { Badge, Interchange, Stop, type Mark } from './render';
import { presetById, ensurePresetFont, type StyleSpec } from './styles';
import { Layers } from './Layers';
import { coach } from './Tour';

/**
 * The builder's map. Pan and zoom rewrite one transform (no React work), the
 * network is SVG in map units, the street map underneath is MapLibre driven
 * by the same camera. Every edit goes through the store as an undoable step;
 * a drag is one step however many frames it took.
 */

const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
/** iOS-like settle: fast start, long soft landing. */
const easeOut = (u: number) => 1 - Math.pow(1 - u, 4);
const MORPH_MS = 650;
const DIRS: LabelDir[] = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
const dirOf = (v: P): LabelDir => DIRS[Math.round(((Math.atan2(v.y, v.x) + 2 * Math.PI) % (2 * Math.PI)) / (Math.PI / 4)) % 8];
const DIRV: Record<LabelDir, P> = { e: { x: 1, y: 0 }, w: { x: -1, y: 0 }, n: { x: 0, y: -1 }, s: { x: 0, y: 1 }, ne: { x: 0.7, y: -0.7 }, nw: { x: -0.7, y: -0.7 }, se: { x: 0.7, y: 0.7 }, sw: { x: -0.7, y: 0.7 } };

/** Outer radius of a station mark in map units (labels keep clear of it). */
const markR = (s: StyleSpec, hub: boolean) => hub
  ? (s.interchange === 'capsule' ? s.lineWidth * 1.33 + 1.5 : s.lineWidth * 1.1 + 1.5)
  : s.station === 'tick' ? s.lineWidth * 0.5 + s.stationSize : s.station === 'code' ? s.stationSize * 1.7 : s.station === 'numring' ? s.stationSize * 1.25 : Math.max(s.stationSize + 1, s.lineWidth * 0.5);

export const labelFont = (s: StyleSpec, lang: string) => {
  const script = LANG_META[lang as keyof typeof LANG_META]?.font;
  return `${s.font.replace(/,\s*(system-ui|sans-serif|Helvetica|Arial)[^,]*/g, '')}${script ? `, '${script}'` : ''}, system-ui, sans-serif`;
};

type Hit =
  | { kind: 'station'; id: string }
  | { kind: 'label'; id: string }
  | { kind: 'line'; line: string; edge: number; at: P; u: number }
  | { kind: 'none' };

/** How close (screen pixels) a dragged station must come to another to snap onto it. */
const SNAP_PX = 14;

type DragInfo = { id: string; target: string | null; hub: boolean };

type Mode =
  | { kind: 'idle' }
  | { kind: 'press'; hit: Hit; downMap: P; downScreen: P; at: number }
  | { kind: 'pan' }
  | { kind: 'pinch' }
  | { kind: 'drag'; id: string; orig: P; downMap: P; target: string | null; hub: boolean }
  | { kind: 'label'; id: string };

export interface CanvasMenu { x: number; y: number; hit: Hit; map: P }

export const Canvas: React.FC<{ onMenu: (m: CanvasMenu | null) => void }> = ({ onMenu }) => {
  const doc = useBuilder((s) => s.doc)!;
  const ui = useBuilder((s) => s.ui);
  const style = doc.style;
  const lang = doc.langs.primary;
  const sub = style.secondary ? doc.langs.secondary : null;
  const wrapRef = useRef<HTMLDivElement>(null);
  const tilesRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const camG = useRef<SVGGElement>(null);
  const basemap = useRef<GeoBasemap | null>(null);
  const [tilesReady, setTilesReady] = useState(false);
  const frameRef = useRef(doc.frame);
  frameRef.current = doc.frame;

  // ---------- scene: edits show at once, layout changes glide ----------
  const scene = useMemo(() => buildScene(doc), [doc]);
  const [shown, setShown] = useState<Scene>(scene);
  const [settled, setSettled] = useState<Scene>(scene);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const tweenRaf = useRef(0);
  const dragging = useRef(false);
  useLayoutEffect(() => {
    cancelAnimationFrame(tweenRaf.current);
    const from = shownRef.current;
    const same = () => {
      for (const id of Object.keys(scene.schem)) {
        const a = from.schem[id], b = scene.schem[id], c = from.geo[id], d = scene.geo[id];
        if (!a || !c || Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(c.x - d.x) + Math.abs(c.y - d.y) > 1e-6) return false;
      }
      return true;
    };
    if (dragging.current || from === scene || topoKey(from) !== topoKey(scene) || same()) {
      setShown(scene);
      if (!dragging.current) setSettled(scene);
      return;
    }
    const t0 = performance.now(), ms = 460;
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / ms);
      setShown(u < 1 ? tweenScene(from, scene, easeOut(u)) : scene);
      if (u < 1) tweenRaf.current = requestAnimationFrame(step);
      else setSettled(scene);
    };
    tweenRaf.current = requestAnimationFrame(step);
  }, [scene]);
  useEffect(() => () => cancelAnimationFrame(tweenRaf.current), []);

  // ---------- view morph (0 = diagram, 1 = real map) ----------
  const [t, setT] = useState(ui.view === 'geo' ? 1 : 0);
  const tRef = useRef(t);
  tRef.current = t;
  const anim = useRef(0);

  // ---------- camera ----------
  const fitS = useRef(1);
  const [labelScale, setLabelScale] = useState(1);
  const apply = () => {
    const { x, y, s } = camera.cam;
    camG.current?.setAttribute('transform', `translate(${x} ${y}) scale(${s})`);
    if (tRef.current > 0) basemap.current?.sync(camera.cam, frameRef.current);
    emitCamera();
  };
  const settleZoom = () => {
    const level = Math.max(-2, Math.min(7, Math.round(Math.log2(camera.cam.s / fitS.current))));
    const ls = Math.round(fitS.current * 2 ** level * 1e5) / 1e5;
    setLabelScale((o) => (o === ls ? o : ls));
  };
  const boxAt = (tt: number, sc = shownRef.current) => {
    const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const id of Object.keys(sc.geo)) {
      const p = lerp(sc.schem[id], sc.geo[id], tt);
      b.minX = Math.min(b.minX, p.x); b.minY = Math.min(b.minY, p.y);
      b.maxX = Math.max(b.maxX, p.x); b.maxY = Math.max(b.maxY, p.y);
    }
    if (!Number.isFinite(b.minX)) return { minX: -250, minY: -250, maxX: 250, maxY: 250 };
    // a single station: show about 5 km round it
    if (b.maxX - b.minX < 60 && b.maxY - b.minY < 60) { const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2; return { minX: cx - 120, minY: cy - 120, maxX: cx + 120, maxY: cy + 120 }; }
    return b;
  };
  /** Insets for floating UI: measured from the page, like the app. */
  const insets = () => {
    const el = wrapRef.current!;
    const wr = el.getBoundingClientRect();
    const W = wr.width, H = wr.height;
    const rects = (sel: string) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    let top = 64, right = 16, bottom = 24, left = 16;
    for (const r of rects('[data-inset="top"]')) if (r.bottom - wr.top < H / 2) top = Math.max(top, r.bottom - wr.top + 12);
    for (const r of rects('[data-inset="left"]')) if (r.right - wr.left < W / 2) left = Math.max(left, r.right - wr.left + 12);
    for (const r of rects('[data-inset="right"]')) if (r.left - wr.left > W / 2) right = Math.max(right, wr.right - r.left + 12);
    for (const r of rects('[data-inset="bottom"]')) if (r.top - wr.top > H / 2) bottom = Math.max(bottom, wr.bottom - r.top + 12);
    return { top, right, bottom, left };
  };
  const camFor = (box: { minX: number; minY: number; maxX: number; maxY: number }) => {
    const el = wrapRef.current;
    if (!el || !el.clientWidth) return null;
    const ins = insets();
    // room on screen for the outermost names (they hang off the stations)
    const padX = 90, padY = 46;
    const w = el.clientWidth - ins.left - ins.right, h = el.clientHeight - ins.top - ins.bottom;
    const s = Math.max(1e-4, Math.min((w - padX * 2) / (box.maxX - box.minX || 1), (h - padY * 2) / (box.maxY - box.minY || 1)));
    return { s, x: ins.left + w / 2 - ((box.minX + box.maxX) / 2) * s, y: ins.top + h / 2 - ((box.minY + box.maxY) / 2) * s };
  };
  const animateCam = (target: { x: number; y: number; s: number } | null, tTarget: number | null, ms: number) => {
    cancelAnimationFrame(anim.current);
    const c0 = { ...camera.cam }, m0 = tRef.current, t0 = performance.now();
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / ms), e = easeInOut(u);
      if (tTarget !== null) { const v = m0 + (tTarget - m0) * e; tRef.current = u < 1 ? v : tTarget; setT(tRef.current); }
      if (target) {
        // zoom in log space so the motion feels even
        const s = Math.exp(Math.log(c0.s) + (Math.log(target.s) - Math.log(c0.s)) * e);
        const k = (s - c0.s) / ((target.s - c0.s) || 1);
        camera.cam = { s, x: c0.x + (target.x - c0.x) * (target.s === c0.s ? e : k), y: c0.y + (target.y - c0.y) * (target.s === c0.s ? e : k) };
      }
      apply();
      if (u < 1) anim.current = requestAnimationFrame(step);
      else settleZoom();
    };
    anim.current = requestAnimationFrame(step);
  };
  const fit = (animate = true) => {
    const c = camFor(boxAt(tRef.current));
    if (!c) return;
    fitS.current = c.s;
    if (animate) animateCam(c, null, 420);
    else { camera.cam = c; apply(); settleZoom(); }
  };

  // first frame for this map
  useLayoutEffect(() => {
    fit(false);
    const el = wrapRef.current!;
    let w = el.clientWidth, h = el.clientHeight;
    const ro = new ResizeObserver(() => {
      basemap.current?.resize();
      // keep the centre where it was
      const c = camera.cam;
      c.x += (el.clientWidth - w) / 2; c.y += (el.clientHeight - h) / 2;
      w = el.clientWidth; h = el.clientHeight;
      apply();
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id]);

  // view switch: morph and reframe together
  useEffect(() => {
    const target = ui.view === 'geo' ? 1 : 0;
    if (target === tRef.current) return;
    // keep what is in the middle of the screen in the middle of the screen
    const el = wrapRef.current!;
    const sc = shownRef.current;
    const mid = { x: (el.clientWidth / 2 - camera.cam.x) / camera.cam.s, y: (el.clientHeight / 2 - camera.cam.y) / camera.cam.s };
    const whole = boxAt(tRef.current);
    const zoomedIn = camFor(whole) && camera.cam.s > (camFor(whole)!.s * 1.6);
    let c = camFor(boxAt(target));
    if (zoomedIn && c) {
      // nearest station to the middle anchors the view across the morph
      let best: string | null = null, bd = Infinity;
      for (const id of Object.keys(sc.geo)) { const p = lerp(sc.schem[id], sc.geo[id], tRef.current); const d = Math.hypot(p.x - mid.x, p.y - mid.y); if (d < bd) { bd = d; best = id; } }
      if (best) {
        const p1 = lerp(sc.schem[best], sc.geo[best], target);
        const k = camFor(boxAt(target))!.s / camFor(whole)!.s;
        const s = camera.cam.s * k;
        const p0 = lerp(sc.schem[best], sc.geo[best], tRef.current);
        const sx = p0.x * camera.cam.s + camera.cam.x, sy = p0.y * camera.cam.s + camera.cam.y;
        c = { s, x: sx - p1.x * s, y: sy - p1.y * s };
      }
    }
    if (c && !zoomedIn) fitS.current = c.s;
    else if (c) fitS.current = camFor(boxAt(target))?.s ?? fitS.current;
    animateCam(c, target, MORPH_MS);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.view]);

  // street map: created the first time the real map is shown
  useEffect(() => {
    if (t === 0 || basemap.current || !tilesRef.current) return;
    let alive = true;
    import('../components/GeoBasemap').then(async ({ GeoBasemap: GB }) => {
      if (!alive || !tilesRef.current) return;
      const b = new GB(tilesRef.current, style.dark, lang);
      basemap.current = b;
      await b.init();
      if (!alive) return;
      if (!b.failed) setTilesReady(true);
      b.sync(camera.cam, frameRef.current);
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t > 0]);
  useEffect(() => { basemap.current?.setTheme(style.dark, lang); }, [style.dark, lang]);
  useEffect(() => { if (tilesReady) basemap.current?.setSatellite(ui.basemap === 'satellite'); }, [tilesReady, ui.basemap]);
  // planning layers (Chennai) on the street map
  const hasData = useMemo(() => dataCity(doc) !== null, [doc.city.stations, doc.frame]);
  useEffect(() => {
    if (!tilesReady || !hasData) return;
    syncLayers(basemap.current, ui.layers, ui.layerOpacity, style.dark);
  }, [tilesReady, hasData, ui.layers, ui.layerOpacity, style.dark]);
  useEffect(() => () => { basemap.current?.destroy(); basemap.current = null; }, []);

  // fonts: the preset's face and the scripts in use; labels re-measure when they arrive
  const [fontTick, setFontTick] = useState(0);
  useEffect(() => {
    ensurePresetFont(presetById(style.preset));
    ensureFont(lang);
    if (sub) ensureFont(sub);
    const on = () => { clearTextCache(); setFontTick((n) => n + 1); };
    document.fonts?.addEventListener?.('loadingdone', on);
    return () => document.fonts?.removeEventListener?.('loadingdone', on);
  }, [style.preset, style.font, lang, sub]);

  // ---------- geometry at the current blend ----------
  const lineById = useMemo(() => new Map(doc.city.lines.map((l) => [l.id, l])), [doc.city.lines]);
  const geom = useMemo(() => {
    const pos = (id: string) => lerp(shown.schem[id], shown.geo[id], t);
    const r = style.cornerRadius * (1 - t);
    const marks = new Map<string, Mark[]>();
    const segments: [P, P][] = [];
    const hits: { line: string; a: P; b: P; edge: number }[] = [];
    const lines = shown.lines.map((sl) => {
      const pieces = sl.pieces.map((pc) => {
        const pts = pc.verts.map((v) => lerp(v.s, v.g, t));
        const { out, at } = offsetPolyline(pts, pc.off, style.lineGap);
        const isStation = new Set<number>();
        const future = pc.status !== 'open';
        pc.verts.forEach((v, i) => {
          if (!v.station) return;
          isStation.add(at[i]);
          const next = i < pc.verts.length - 1 ? at[i + 1] : out.length;
          const pts2 = out.slice(at[i], Math.max(at[i] + 1, next));
          const p = pts2.length > 1 ? lerp(pts2[0], pts2[pts2.length - 1], 0.5) : pts2[0];
          const a = out[Math.max(0, at[i] - 1)], b = out[Math.min(out.length - 1, at[i] + 1)];
          const dl = Math.hypot(b.x - a.x, b.y - a.y);
          const list = marks.get(v.station) ?? [];
          if (!list.some((m) => m.line === sl.id)) list.push({ p, line: sl.id, color: sl.color, dir: dl > 1e-6 ? { x: (b.x - a.x) / dl, y: (b.y - a.y) / dl } : null, future });
          marks.set(v.station, list);
        });
        for (let k = 0; k < pc.verts.length - 1; k++) {
          for (let j = at[k]; j < at[k + 1]; j++) {
            segments.push([out[j], out[j + 1]]);
            hits.push({ line: sl.id, a: out[j], b: out[j + 1], edge: pc.seg[k] });
          }
        }
        return { status: pc.status, future, d: pathD(out, (i) => (isStation.has(i) ? 0 : r)), pts: out };
      });
      return { id: sl.id, color: sl.color, pieces };
    });
    for (const id of Object.keys(shown.geo)) {
      if (marks.has(id)) continue;
      const st = doc.city.stations[id];
      const l = st?.lines[0] ? lineById.get(st.lines[0]) : undefined;
      marks.set(id, [{ p: pos(id), line: l?.id ?? '', color: l?.color ?? style.ink, dir: null, future: false }]);
    }
    return { pos, lines, marks, segments, hits };
  }, [shown, t, style.cornerRadius, style.lineGap, doc.city.stations, lineById, style.ink]);
  const geomRef = useRef(geom);
  geomRef.current = geom;

  // ---------- geography: water, parks, landmarks (warped into the diagram) ----------
  const art = useMemo(() => {
    const feats = doc.city.geoFeatures ?? [];
    if (!feats.length) return [];
    const f = doc.frame;
    const features = feats.map((g) => ({ kind: g.kind, name: g.name, pts: g.pts.map(([la, lo]) => geoToMap(f, la, lo)) }));
    const ids = Object.keys(settled.geo).filter((id) => doc.city.stations[id]?.geo);
    const warp = ids.length > 2 ? makeWarp(ids.map((id) => ({ s: settled.schem[id], g: settled.geo[id] }))) : (p: P) => p;
    const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const id of ids) { const p = settled.geo[id]; b.minX = Math.min(b.minX, p.x); b.maxX = Math.max(b.maxX, p.x); b.minY = Math.min(b.minY, p.y); b.maxY = Math.max(b.maxY, p.y); }
    const dx = (b.maxX - b.minX) * 0.2, dy = (b.maxY - b.minY) * 0.2;
    return warpFeatures(features, warp, { minX: b.minX + dx, maxX: b.maxX - dx, minY: b.minY + dy, maxY: b.maxY - dy });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, doc.city.geoFeatures, doc.frame]);
  const artPaths = useMemo(() => art.map((a, i) => {
    const pts = a.s.map((p, k) => lerp(p, a.g[k], t));
    return { a, i, d: pathD(pts, () => 0) + (a.closed ? 'Z' : '') };
  }), [art, t]);
  const sprites = useMemo(() => {
    const m = new Map<string, string>();
    if (!style.landmarks) return m;
    for (const lm of doc.city.landmarks ?? []) {
      if (m.has(lm.icon)) continue;
      const px = spritePix(lm.icon, style.dark);
      if (px) m.set(lm.icon, toDataURL(px));
    }
    return m;
  }, [doc.city.landmarks, style.dark, style.landmarks]);
  const landmarks = useMemo(() => {
    if (!style.landmarks) return [];
    const ids = Object.keys(settled.geo).filter((id) => doc.city.stations[id]?.geo);
    const warp = ids.length > 2 ? makeWarp(ids.map((id) => ({ s: settled.schem[id], g: settled.geo[id] }))) : (p: P) => p;
    return (doc.city.landmarks ?? []).filter((lm) => sprites.has(lm.icon)).map((lm) => {
      const g = geoToMap(doc.frame, lm.geo[0], lm.geo[1]);
      const sz = spriteSize(lm.icon);
      return { lm, s: warp(g), g, w: (sz.w + 2) * SPRITE_PX, h: (sz.h + 2) * SPRITE_PX };
    });
  }, [settled, doc.city.landmarks, doc.frame, sprites, style.landmarks]);

  // ---------- names ----------
  // names are laid out only for a settled scene that is also the current one
  const canPlace = shown === settled && settled === scene && (t === 0 || t === 1);
  const placedRef = useRef<{ labels: PlacedLabel[]; pos: Record<string, P>; t: number }>({ labels: [], pos: {}, t });
  const designItems = useRef<{ items: LabelItem[]; obs: Parameters<typeof placeLabels>[1] } | null>(null);
  const fresh = useMemo(() => {
    if (!canPlace) return null;
    const stack = labelFont(style, lang);
    setMeasureFont(stack);
    const items: LabelItem[] = [];
    const termini = new Set(doc.city.lines.flatMap((l) => [l.stations[0], l.stations[l.stations.length - 1]]));
    const prevOf = new Map<string, string>();
    for (const l of doc.city.lines) l.stations.forEach((id, i) => { if (i > 0 && !prevOf.has(id)) prevOf.set(id, l.stations[i - 1]); });
    const upper = (s: string) => (style.labelCase === 'upper' ? s.toLocaleUpperCase() : s);
    for (const [id, mk] of geom.marks) {
      const st = doc.city.stations[id];
      if (!st) continue;
      const hub = new Set(mk.map((m) => m.line)).size > 1;
      const open = !mk.every((m) => m.future);
      const hint = t === 0 ? st.label : st.geoLabel;
      const dir = mk[0].dir;
      items.push({
        id, anchor: geom.pos(id), text: upper(loc(st.name, lang)),
        px: hub ? style.labelSize + 1 : style.labelSize, weight: hub ? style.hubWeight : style.fontWeight,
        prio: hint ? 0 : (hub ? 1 : termini.has(id) ? 2 : 4) + (open ? 0 : 2),
        clear: markR(style, hub) + 0.5,
        prefer: sidesFor(dir, hint), prev: prevOf.get(id),
        sub: sub && sub !== lang ? loc(st.name, sub) : undefined,
        fixed: !!hint,
      });
    }
    if (style.terminusBadge !== 'none') {
      const seen = new Set<string>();
      for (const l of doc.city.lines) {
        const short = l.short ?? '';
        if (!short || l.stations.length < 2) continue;
        for (const end of [0, 1]) {
          const ids = end ? [...l.stations].reverse() : l.stations;
          const term = ids[0];
          const key = `${short}|${term}`;
          if (seen.has(key) || !geom.marks.has(term) || !geom.marks.has(ids[1] ?? term)) continue;
          seen.add(key);
          const a = geom.pos(ids[1] ?? term), b = geom.pos(term);
          const k = DIRS.indexOf(dirOf({ x: b.x - a.x, y: b.y - a.y }));
          const d = 15 + Math.max(0, short.length - 1) * 6;
          items.push({
            id: `rd|${l.id}|${end}`, anchor: b, text: '', px: 12, weight: 400, prio: 12.5,
            clear: markR(style, true), prefer: [DIRS[k], DIRS[(k + 1) % 8], DIRS[(k + 7) % 8]], box: { w: d, h: 15 }, strict: true,
          });
        }
      }
    }
    const markObs = [...geom.marks.entries()].map(([id, mk]) => ({ id, p: mk[0].p, r: markR(style, mk.length > 1) }));
    const soft: Rect[] = landmarks.map((x) => { const p = lerp(x.s, x.g, t); return { x0: p.x - x.w / 2, y0: p.y - x.h, x1: p.x + x.w / 2, y1: p.y }; });
    const obs = { segments: geom.segments, lineHalf: style.lineWidth / 2, marks: markObs, soft };
    designItems.current = t === 0 ? { items, obs } : designItems.current;
    const labels = placeLabels(items, obs, labelScale);
    const pos: Record<string, P> = {};
    for (const id of geom.marks.keys()) pos[id] = geom.pos(id);
    return { labels, pos, t };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canPlace, geom, labelScale, doc.city.stations, doc.city.lines, lang, sub, style, landmarks, fontTick]);
  if (fresh) placedRef.current = fresh;
  // the design check asks whether every name fits at print size (labels at their nominal size)
  useEffect(() => {
    if (!fresh || !designItems.current) return;
    const id = window.setTimeout(() => {
      const di = designItems.current;
      if (!di) return;
      const placedAt1 = placeLabels(di.items, di.obs, 1);
      const have = new Set(placedAt1.map((l) => l.id));
      setDropped(di.items.filter((it) => !it.id.includes('|') && !have.has(it.id)).map((it) => it.id));
    }, 700);
    return () => clearTimeout(id);
  }, [fresh]);
  const placed = placedRef.current;
  const labelById = useMemo(() => new Map(placed.labels.map((l) => [l.id, l])), [placed]);
  const labelsRef = useRef(placed.labels);
  labelsRef.current = placed.labels;

  // ---------- hit testing ----------
  const hitTest = (m: P, s: number): Hit => {
    const g = geomRef.current;
    let best: string | null = null, bd = Infinity;
    for (const id of g.marks.keys()) {
      const p = g.pos(id);
      const d = Math.hypot(p.x - m.x, p.y - m.y);
      if (d < bd) { bd = d; best = id; }
    }
    const st = getState().doc!.style;
    if (best && bd * s <= Math.max(16, st.lineWidth * s * 1.1)) return { kind: 'station', id: best };
    if (tRef.current === 0 || tRef.current === 1) {
      const pad = 3 / s;
      const lb = labelsRef.current.find((l) => !l.id.includes('|') && m.x >= l.rect.x0 - pad && m.x <= l.rect.x1 + pad && m.y >= l.rect.y0 - pad && m.y <= l.rect.y1 + pad);
      if (lb) return { kind: 'label', id: lb.id };
    }
    let bh: (typeof g.hits)[number] | null = null, bu = 0, bq = m, bdl = Infinity;
    for (const h of g.hits) {
      const dx = h.b.x - h.a.x, dy = h.b.y - h.a.y, L2 = dx * dx + dy * dy;
      const u = L2 ? Math.max(0, Math.min(1, ((m.x - h.a.x) * dx + (m.y - h.a.y) * dy) / L2)) : 0;
      const q = { x: h.a.x + dx * u, y: h.a.y + dy * u };
      const d = Math.hypot(q.x - m.x, q.y - m.y);
      if (d < bdl) { bdl = d; bh = h; bu = u; bq = q; }
    }
    if (bh && bdl * s <= st.lineWidth * s * 0.5 + 9) return { kind: 'line', line: bh.line, edge: bh.edge, at: bq, u: bu };
    return { kind: 'none' };
  };

  // ---------- tools ----------
  const toMap = (clientX: number, clientY: number): P => {
    const r = wrapRef.current!.getBoundingClientRect();
    return { x: (clientX - r.left - camera.cam.x) / camera.cam.s, y: (clientY - r.top - camera.cam.y) / camera.cam.s };
  };
  const nameAt = (clientX: number, clientY: number) => {
    const d = getState().doc!;
    const n = Object.keys(d.city.stations).length + 1;
    if (tRef.current === 1 && basemap.current) {
      const r = wrapRef.current!.getBoundingClientRect();
      const used = new Set(Object.values(d.city.stations).map((s) => (s.name.en ?? '').toLowerCase()));
      const nm = basemap.current.placesNear(clientX - r.left, clientY - r.top).find((x) => !used.has(x.toLowerCase()));
      if (nm) return nm;
    }
    return `Station ${n}`;
  };
  /** Real position (map units of the real-map view) for a point tapped in the current view. */
  const geoPointFor = (m: P): P => (tRef.current >= 0.5 ? m : A.geoFor(sceneRef.current, m));
  const half = GRID / 2;
  const snapHalf = (p: P): P => ({ x: Math.round(p.x / half) * half, y: Math.round(p.y / half) * half });

  /** Best place to add a station to a line: the end it extends, or the gap it fills. */
  const bestInsert = (lineId: string, p: P) => {
    const d = getState().doc!;
    const l = d.city.lines.find((x) => x.id === lineId);
    if (!l || !l.stations.length) return { index: 0, atStart: false };
    const g = geomRef.current;
    const P_ = (id: string) => g.pos(id);
    const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
    const ids = l.stations;
    if (!ids.every((id) => g.marks.has(id))) return { index: ids.length, atStart: false };
    let best = { cost: dist(P_(ids[ids.length - 1]), p), index: ids.length, atStart: false };
    const c0 = dist(P_(ids[0]), p);
    if (c0 < best.cost) best = { cost: c0, index: 0, atStart: true };
    for (let i = 0; i < ids.length - 1; i++) {
      const c = dist(P_(ids[i]), p) + dist(p, P_(ids[i + 1])) - dist(P_(ids[i]), P_(ids[i + 1]));
      if (c < best.cost * 0.6) best = { cost: c, index: i + 1, atStart: false };
    }
    return best;
  };

  const addStationToDrawing = (stationId: string | null, m: P, clientX: number, clientY: number) => {
    const s0 = getState();
    let lineId = s0.ui.drawing && s0.doc!.city.lines.some((l) => l.id === s0.ui.drawing) ? s0.ui.drawing : null;
    const ins = lineId ? bestInsert(lineId, stationId ? geomRef.current.pos(stationId) : m) : { index: 0, atStart: false };
    if (stationId && lineId) {
      const l = s0.doc!.city.lines.find((x) => x.id === lineId)!;
      const ends = [l.stations[0], l.stations[l.stations.length - 1]];
      if (l.stations.includes(stationId) && !(l.stations.length > 2 && ends.includes(stationId) && !l.loop)) { toast('Already on this line'); return; }
    }
    const name = stationId ? '' : nameAt(clientX, clientY);
    const inDiagram = tRef.current < 0.5;
    const hubBefore = stationId ? s0.doc!.city.stations[stationId]?.lines.length ?? 0 : null;
    edit(stationId ? 'Add station to line' : 'Add station', (d) => {
      if (!lineId) { lineId = A.addLine(d); }
      let id = stationId;
      if (!id) {
        const st = A.createStation(d, geoPointFor(m), name, sceneRef.current);
        id = st.id;
        if (inDiagram) A.moveSchem(d, id, snapHalf(m));
      }
      const l = d.city.lines.find((x) => x.id === lineId)!;
      const ends = [l.stations[0], l.stations[l.stations.length - 1]];
      if (l.stations.length > 2 && ends.includes(id) && !l.loop) { l.loop = true; l.stations.push(l.stations[0]); return; }
      l.stations.splice(ins.index, 0, id);
      // drawn through another line's station: an interchange, with its changes
      if (stationId) A.linkTransfers(d, id);
    });
    if (stationId && hubBefore !== null && getState().doc!.city.stations[stationId]?.lines.length > hubBefore && hubBefore > 0) {
      toast(`Interchange at ${loc(getState().doc!.city.stations[stationId].name, getState().doc!.langs.primary)} — ${A.CHANGE_MIN} min to change`);
    }
    if (lineId && getState().ui.drawing !== lineId) setUI({ drawing: lineId, selection: { kind: 'line', id: lineId } });
  };

  const insertOnLine = (hit: Extract<Hit, { kind: 'line' }>, clientX: number, clientY: number) => {
    const d0 = getState().doc!;
    const l = d0.city.lines.find((x) => x.id === hit.line)!;
    const a = l.stations[hit.edge], b = l.stations[hit.edge + 1];
    const sc = sceneRef.current;
    const inDiagram = tRef.current < 0.5;
    // on the diagram the new stop sits between its neighbours in real life too
    const ga = sc.geo[a], gb = sc.geo[b];
    const sa = sc.schem[a], sb = sc.schem[b];
    let u = 0.5;
    if (inDiagram) { const L2 = (sb.x - sa.x) ** 2 + (sb.y - sa.y) ** 2; u = L2 ? Math.max(0.1, Math.min(0.9, ((hit.at.x - sa.x) * (sb.x - sa.x) + (hit.at.y - sa.y) * (sb.y - sa.y)) / L2)) : 0.5; }
    const g = inDiagram ? { x: ga.x + (gb.x - ga.x) * u, y: ga.y + (gb.y - ga.y) * u } : hit.at;
    const name = nameAt(clientX, clientY);
    let newId = '';
    edit('Insert station', (d) => {
      const st = A.createStation(d, g, name, sceneRef.current);
      newId = st.id;
      if (d.city.layout) delete d.city.layout.nodes[st.id]; // the layout spaces it along the run
      A.insertOnEdge(d, hit.line, hit.edge, st.id);
    });
    select({ kind: 'station', id: newId });
  };

  // ---------- gestures ----------
  const modeRef = useRef<Mode>({ kind: 'idle' });
  const [hover, setHover] = useState<{ p: P; hit: Hit } | null>(null);
  const [dragInfo, setDragInfo] = useState<DragInfo | null>(null);
  const spaceDown = useRef(false);
  useEffect(() => {
    const kd = (e: KeyboardEvent) => { if (e.code === 'Space' && !(e.target as HTMLElement)?.closest?.('input,textarea,[contenteditable]')) { spaceDown.current = true; wrapRef.current?.classList.add('grab'); } };
    const ku = (e: KeyboardEvent) => { if (e.code === 'Space') { spaceDown.current = false; wrapRef.current?.classList.remove('grab'); } };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  }, []);

  useEffect(() => {
    const el = wrapRef.current!;
    const pointers = new Map<number, { x: number; y: number }>();
    let lastMid = { x: 0, y: 0 }, lastDist = 0;
    let vx = 0, vy = 0, lastT = 0;
    let pressTimer = 0;
    let joinTimer = 0, joinCand: string | null = null;
    let lastTap = { t: 0, x: 0, y: 0 };
    let wheelTimer = 0;
    const zoomAt = (px: number, py: number, k0: number) => {
      const c = camera.cam;
      const k = Math.min(fitS.current * 96, Math.max(fitS.current / 12, c.s * k0)) / c.s;
      c.x = px - (px - c.x) * k; c.y = py - (py - c.y) * k; c.s *= k;
    };
    const momentum = () => {
      const step = () => {
        vx *= 0.94; vy *= 0.94;
        if (Math.abs(vx) < 0.03 && Math.abs(vy) < 0.03) { settleZoom(); return; }
        camera.cam.x += vx * 16; camera.cam.y += vy * 16;
        apply();
        anim.current = requestAnimationFrame(step);
      };
      anim.current = requestAnimationFrame(step);
    };
    const local = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

    const endDrag = (md: Mode, commit: boolean) => {
      clearTimeout(joinTimer); joinCand = null;
      if (md.kind === 'drag') {
        if (commit && md.target) {
          const target = md.target, id = md.id;
          const d = getState().doc!;
          const nm = loc(d.city.stations[target]?.name, d.langs.primary);
          preview((dd) => A.mergeStations(dd, target, id));
          commitGesture(md.hub ? 'Make interchange' : 'Merge stations');
          select({ kind: 'station', id: target });
          toast(md.hub ? `Joined at ${nm} — interchange, ${A.CHANGE_MIN} min to change` : `Joined at ${nm} — now an interchange`);
        } else if (commit) commitGesture('Move station');
        else cancelGesture();
        setDragInfo(null);
      } else if (md.kind === 'label') {
        if (commit) commitGesture('Move name'); else cancelGesture();
      }
      dragging.current = false;
      setSettled(sceneRef.current);
    };

    const dragTo = (md2: Extract<Mode, { kind: 'drag' }>, e: PointerEvent) => {
      const c = camera.cam;
      const m = toMap(e.clientX, e.clientY);
      let p = { x: md2.orig.x + m.x - md2.downMap.x, y: md2.orig.y + m.y - md2.downMap.y };
      const inDiagram = tRef.current < 0.5;
      if (inDiagram && !e.altKey) p = snapHalf(p);
      // over a station of another line: it snaps on and will be an interchange when dropped;
      // over one on the same line: hold for a moment to join them (like making a folder on iOS)
      const g = geomRef.current;
      const city = getState().doc!.city;
      let cand: string | null = null, bd = Infinity;
      for (const id of g.marks.keys()) {
        if (id === md2.id) continue;
        const q = g.pos(id);
        const d = Math.hypot(q.x - m.x, q.y - m.y) * c.s;
        if (d < SNAP_PX && d < bd) { bd = d; cand = id; }
      }
      if (cand !== joinCand) {
        joinCand = cand;
        clearTimeout(joinTimer);
        if (md2.target) { md2.target = null; md2.hub = false; setDragInfo({ id: md2.id, target: null, hub: false }); }
        if (cand && A.makesInterchange(city, cand, md2.id)) {
          md2.target = cand; md2.hub = true;
          navigator.vibrate?.(10);
          setDragInfo({ id: md2.id, target: cand, hub: true });
        } else if (cand) {
          const drag = md2;
          joinTimer = window.setTimeout(() => {
            if (modeRef.current !== drag || joinCand !== cand) return;
            drag.target = cand;
            navigator.vibrate?.(10);
            setDragInfo({ id: drag.id, target: cand, hub: false });
          }, 420);
        }
      }
      // snapped: the station sits on the one it will join
      if (md2.hub && md2.target && g.marks.has(md2.target)) p = g.pos(md2.target);
      const id = md2.id;
      preview((d) => (inDiagram ? A.moveSchem(d, id, p) : A.moveGeo(d, id, p)));
    };

    const onDown = (e: PointerEvent) => {
      if ((e.target as Element).closest('[data-handle]')) return;
      if (e.button === 2) return;
      onMenu(null);
      cancelAnimationFrame(anim.current);
      try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        clearTimeout(pressTimer);
        if (modeRef.current.kind === 'drag' || modeRef.current.kind === 'label') endDrag(modeRef.current, false);
        const [a, b] = [...pointers.values()];
        lastMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        lastDist = Math.hypot(a.x - b.x, a.y - b.y);
        modeRef.current = { kind: 'pinch' };
        return;
      }
      if (pointers.size > 2) return;
      vx = vy = 0; lastT = performance.now(); lastMid = { x: e.clientX, y: e.clientY };
      const m = toMap(e.clientX, e.clientY);
      const tool = spaceDown.current || e.button === 1 ? 'pan' : getState().ui.tool;
      const hit: Hit = tool === 'pan' ? { kind: 'none' } : hitTest(m, camera.cam.s);
      if (tool === 'pan') { modeRef.current = { kind: 'pan' }; el.classList.add('grabbing'); return; }
      modeRef.current = { kind: 'press', hit, downMap: m, downScreen: { x: e.clientX, y: e.clientY }, at: performance.now() };
      if (e.pointerType !== 'mouse') {
        pressTimer = window.setTimeout(() => {
          const md = modeRef.current;
          if (md.kind !== 'press') return;
          modeRef.current = { kind: 'idle' };
          navigator.vibrate?.(8);
          onMenu({ x: md.downScreen.x, y: md.downScreen.y, hit: md.hit, map: md.downMap });
        }, 480);
      }
    };

    const onMove = (e: PointerEvent) => {
      const md = modeRef.current;
      if (!pointers.has(e.pointerId)) {
        // hover (mouse): what a click would do
        if (e.pointerType === 'mouse' && md.kind === 'idle') {
          const m = toMap(e.clientX, e.clientY);
          const tool = getState().ui.tool;
          const hit = tool === 'pan' || spaceDown.current ? { kind: 'none' as const } : hitTest(m, camera.cam.s);
          setHover({ p: m, hit });
          el.dataset.hover = hit.kind;
        }
        return;
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const c = camera.cam;
      if (md.kind === 'pinch' && pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const r = el.getBoundingClientRect();
        zoomAt(mid.x - r.left, mid.y - r.top, dist / (lastDist || dist));
        c.x += mid.x - lastMid.x; c.y += mid.y - lastMid.y;
        lastMid = mid; lastDist = dist;
        apply();
        return;
      }
      if (md.kind === 'press') {
        const moved = Math.hypot(e.clientX - md.downScreen.x, e.clientY - md.downScreen.y);
        if (moved < (e.pointerType === 'mouse' ? 4 : 8)) return;
        clearTimeout(pressTimer);
        const tool = getState().ui.tool;
        if (md.hit.kind === 'station' && tool !== 'pan') {
          const g = geomRef.current;
          dragging.current = true;
          modeRef.current = { kind: 'drag', id: md.hit.id, orig: g.pos(md.hit.id), downMap: md.downMap, target: null, hub: false };
          select({ kind: 'station', id: md.hit.id });
          setDragInfo({ id: md.hit.id, target: null, hub: false });
          setHover(null);
          coach('join');
        } else if (md.hit.kind === 'label' && tool === 'select') {
          dragging.current = true;
          modeRef.current = { kind: 'label', id: md.hit.id };
          select({ kind: 'station', id: md.hit.id });
          coach('label');
        } else {
          modeRef.current = { kind: 'pan' };
          el.classList.add('grabbing');
        }
      }
      const md2 = modeRef.current;
      if (md2.kind === 'pan') {
        const now = performance.now();
        const dx = e.clientX - lastMid.x, dy = e.clientY - lastMid.y;
        c.x += dx; c.y += dy;
        const dt = Math.max(1, now - lastT);
        vx = vx * 0.3 + (dx / dt) * 0.7; vy = vy * 0.3 + (dy / dt) * 0.7; lastT = now;
        lastMid = { x: e.clientX, y: e.clientY };
        apply();
      } else if (md2.kind === 'drag') {
        dragTo(md2, e);
      } else if (md2.kind === 'label') {
        const m = toMap(e.clientX, e.clientY);
        const g = geomRef.current;
        const sp = g.pos(md2.id);
        const dir = dirOf({ x: m.x - sp.x, y: m.y - sp.y });
        const id = md2.id, diag = tRef.current < 0.5;
        const st = getState().doc!.city.stations[id];
        if ((diag ? st.label : st.geoLabel) !== dir) preview((d) => { const s2 = d.city.stations[id]; if (diag) s2.label = dir; else s2.geoLabel = dir; });
        // names re-place right away so the drag shows where it will sit
        setSettled(sceneRef.current);
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      clearTimeout(pressTimer);
      el.classList.remove('grabbing');
      const md = modeRef.current;
      if (md.kind === 'pinch') {
        if (pointers.size === 1) { const [a] = [...pointers.values()]; lastMid = { ...a }; modeRef.current = { kind: 'pan' }; return; }
        modeRef.current = { kind: 'idle' }; settleZoom(); return;
      }
      if (pointers.size > 0) return;
      modeRef.current = { kind: 'idle' };
      if (md.kind === 'drag') dragTo(md, e);
      if (md.kind === 'drag' || md.kind === 'label') { endDrag(md, true); return; }
      if (md.kind === 'pan') {
        if (Math.hypot(vx, vy) > 0.25 && performance.now() - lastT < 80) momentum(); else settleZoom();
        return;
      }
      if (md.kind !== 'press') return;
      // a tap
      const now = performance.now();
      const dbl = now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 24;
      lastTap = { t: now, x: e.clientX, y: e.clientY };
      const tool = getState().ui.tool;
      const { hit } = md;
      if (dbl && hit.kind === 'none' && tool === 'select') {
        const p = local(e);
        const c0 = { ...camera.cam };
        zoomAt(p.x, p.y, 2);
        const target = { ...camera.cam };
        camera.cam = c0;
        animateCam(target, null, 320);
        return;
      }
      if (tool === 'line') {
        if (hit.kind === 'station') addStationToDrawing(hit.id, md.downMap, e.clientX, e.clientY);
        else addStationToDrawing(null, md.downMap, e.clientX, e.clientY);
        return;
      }
      if (tool === 'station') {
        if (hit.kind === 'station') select({ kind: 'station', id: hit.id });
        else if (hit.kind === 'line') insertOnLine(hit, e.clientX, e.clientY);
        else {
          const name = nameAt(e.clientX, e.clientY);
          const inDiagram = tRef.current < 0.5;
          let id = '';
          edit('Add station', (d) => {
            const st = A.createStation(d, geoPointFor(md.downMap), name, sceneRef.current);
            id = st.id;
            if (inDiagram) A.moveSchem(d, id, snapHalf(md.downMap));
          });
          select({ kind: 'station', id });
        }
        return;
      }
      // select
      if (hit.kind === 'station' || hit.kind === 'label') {
        select({ kind: 'station', id: hit.id });
        if (dbl) setUI({ panel: 'inspect' });
      } else if (hit.kind === 'line') {
        const d = getState().doc!;
        const l = d.city.lines.find((x) => x.id === hit.line)!;
        const cur = getState().ui.selection;
        if (tRef.current < 0.5 && cur.kind === 'line' && cur.id === hit.line) {
          // second tap on a selected line (diagram): the run between its key stations
          const nodes = d.city.layout?.nodes ?? {};
          let a = hit.edge, b = hit.edge + 1;
          while (a > 0 && !nodes[l.stations[a]]) a--;
          while (b < l.stations.length - 1 && !nodes[l.stations[b]]) b++;
          select({ kind: 'run', line: l.id, a: l.stations[a], b: l.stations[b] });
        } else select({ kind: 'line', id: hit.line });
      } else {
        select({ kind: 'none' });
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelAnimationFrame(anim.current);
      const p = local(e);
      // pinch on a trackpad (ctrl), or a mouse wheel: zoom; two-finger scroll: pan
      const mouseWheel = e.deltaMode !== 0 || (Math.abs(e.deltaY) >= 40 && Number.isInteger(e.deltaY) && e.deltaX === 0);
      if (e.ctrlKey || e.metaKey || mouseWheel) zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0018)));
      else { camera.cam.x -= e.deltaX; camera.cam.y -= e.deltaY; }
      apply();
      clearTimeout(wheelTimer);
      wheelTimer = window.setTimeout(settleZoom, 140);
    };
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      const m = toMap(e.clientX, e.clientY);
      onMenu({ x: e.clientX, y: e.clientY, hit: hitTest(m, camera.cam.s), map: m });
    };
    const onLeave = () => setHover(null);
    // Safari trackpad pinch
    let gs = 1;
    const onGestureStart = (e: Event) => { e.preventDefault(); gs = 1; };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const ge = e as unknown as { scale: number; clientX: number; clientY: number };
      const p = local(ge);
      zoomAt(p.x, p.y, ge.scale / gs); gs = ge.scale;
      apply();
    };
    const noDrag = (e: Event) => e.preventDefault();
    el.addEventListener('dragstart', noDrag);
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('contextmenu', onContext);
    el.addEventListener('gesturestart', onGestureStart);
    el.addEventListener('gesturechange', onGestureChange);
    return () => {
      el.removeEventListener('dragstart', noDrag);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('contextmenu', onContext);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      clearTimeout(wheelTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id]);

  // editor commands
  useEffect(() => {
    canvasApi.fit = (animate = true) => fit(animate);
    canvasApi.zoomBy = (k: number) => {
      const el = wrapRef.current!;
      const c0 = { ...camera.cam };
      const s = Math.min(fitS.current * 96, Math.max(fitS.current / 12, c0.s * k));
      const kk = s / c0.s;
      const px = el.clientWidth / 2, py = el.clientHeight / 2;
      animateCam({ s, x: px - (px - c0.x) * kk, y: py - (py - c0.y) * kk }, null, 260);
    };
    canvasApi.focus = (id: string) => {
      const g = geomRef.current;
      if (!g.marks.has(id)) return;
      const p = g.pos(id), el = wrapRef.current!;
      const s = Math.max(camera.cam.s, fitS.current * 2.5);
      const ins = insets();
      const cx = ins.left + (el.clientWidth - ins.left - ins.right) / 2, cy = ins.top + (el.clientHeight - ins.top - ins.bottom) / 2;
      animateCam({ s, x: cx - p.x * s, y: cy - p.y * s }, null, 380);
    };
    canvasApi.toMap = toMap;
    canvasApi.svg = () => svgRef.current;
  });

  // ---------- render ----------
  const sel = ui.selection;
  const selLine = sel.kind === 'line' ? sel.id : sel.kind === 'run' ? sel.line : null;
  const dimOthers = !!selLine && ui.tool !== 'line';
  const futureOpacity = style.future === 'dim' ? 0.35 : 1;
  const W = style.lineWidth;
  const showLabels = t === 0 || t === 1;
  const stack = labelFont(style, lang);
  const gridOn = ui.grid && t < 0.5;

  // ticks point toward the name
  const sideOf = (id: string, mk: Mark): P | null => {
    if (!mk.dir) return null;
    const n = { x: -mk.dir.y, y: mk.dir.x };
    const lb = labelById.get(id);
    if (!lb) return n;
    const v = DIRV[lb.dir];
    return n.x * v.x + n.y * v.y >= 0 ? n : { x: -n.x, y: -n.y };
  };
  const codeOf = (id: string, mk: Mark) => {
    if (!style.codes) return undefined;
    const l = lineById.get(mk.line);
    if (!l) return undefined;
    const i = l.stations.indexOf(id);
    return `${l.short ?? ''}${String(i + 1).padStart(2, '0')}`;
  };

  const labelOffset = (id: string): P => {
    const p0 = placed.pos[id];
    if (!p0 || placed.t !== t) return { x: 0, y: 0 };
    const p1 = geom.marks.has(id) ? geom.pos(id) : p0;
    return { x: p1.x - p0.x, y: p1.y - p0.y };
  };

  return (
    <div ref={wrapRef} className={`cv tool-${ui.tool}${t > 0.5 ? ' geo' : ''}`} style={{ background: style.background }}>
      <div ref={tilesRef} className="cv-tiles" style={{ opacity: tilesReady ? t : 0, visibility: t > 0 ? 'visible' : 'hidden' }} />
      {tilesReady && t > 0.5 && ui.basemap === 'satellite' && <div className="cv-attrib">Imagery © Esri, Maxar, Earthstar Geographics</div>}
      <svg ref={svgRef} className="cv-map" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="cv-grid" width={GRID} height={GRID} patternUnits="userSpaceOnUse">
            <circle cx={0} cy={0} r={1.1} fill={style.dark ? '#ffffff' : '#000000'} opacity={0.16} />
            <circle cx={GRID / 2} cy={GRID / 2} r={0.6} fill={style.dark ? '#ffffff' : '#000000'} opacity={0.09} />
          </pattern>
        </defs>
        <g ref={camG}>
          {gridOn && labelScale * GRID > 5 && <rect className="cv-grid" x={-2e4} y={-2e4} width={4e4} height={4e4} fill="url(#cv-grid)" opacity={1 - t * 2} />}

          {/* geography: flat water and parks (the street map takes over in the real view) */}
          {artPaths.length > 0 && (
            <g className="cv-art" style={{ opacity: tilesReady ? 1 - t : 1 }}>
              {style.park !== style.background && artPaths.filter(({ a }) => a.kind === 'green').map(({ i, d }) => <path key={i} d={d} fill={style.park} stroke={style.parkEdge} strokeWidth={0.8} />)}
              {style.water !== style.background && artPaths.filter(({ a }) => a.kind === 'sea' || a.kind === 'lake').map(({ i, d }) => <path key={i} d={d} fill={style.water} />)}
              {style.water !== style.background && artPaths.filter(({ a }) => a.kind === 'river' || a.kind === 'coast').map(({ a, i, d }) => (
                <path key={i} d={d} fill="none" stroke={style.water} strokeWidth={a.major ? 13 : a.kind === 'coast' ? 4 : 6} strokeLinecap="round" strokeLinejoin="round" />
              ))}
            </g>
          )}

          <Layers t={t} />

          {landmarks.length > 0 && (
            <g className="cv-landmarks" opacity={dimOthers ? 0.35 : 1}>
              {landmarks.map(({ lm, s, g, w, h }) => {
                const p = lerp(s, g, t);
                return <image key={lm.icon + lm.geo.join()} href={sprites.get(lm.icon)} x={p.x - w / 2} y={p.y - h} width={w} height={h} preserveAspectRatio="none" style={{ imageRendering: 'pixelated' }}><title>{loc(lm.name, lang)}</title></image>;
              })}
            </g>
          )}

          {/* lines */}
          <g className="cv-lines">
            {style.casing && geom.lines.flatMap((l) => l.pieces.map((pc, k) => (
              <path key={`${l.id}c${k}`} d={pc.d} fill="none" stroke={style.casing!} strokeWidth={W + 3} strokeLinejoin="round" strokeLinecap="round" />
            )))}
            {selLine && geom.lines.filter((l) => l.id === selLine).flatMap((l) => l.pieces.map((pc, k) => (
              <path key={`${l.id}s${k}`} d={pc.d} className="cv-sel-glow" strokeWidth={W + 9} />
            )))}
            {geom.lines.flatMap((l) => l.pieces.map((pc, k) => (
              <path key={`${l.id}p${k}`} d={pc.d} fill="none" stroke={l.color} strokeWidth={W} strokeLinejoin="round" strokeLinecap="round"
                strokeDasharray={pc.future && style.future === 'dashed' ? `${W * 1.4} ${W * 0.9}` : undefined}
                opacity={(pc.future ? futureOpacity : 1) * (dimOthers && l.id !== selLine ? 0.28 : 1)} />
            )))}
          </g>

          {/* stations */}
          <g className="cv-stations">
            {[...geom.marks.entries()].map(([id, mk]) => {
              const hub = new Set(mk.map((m) => m.line)).size > 1;
              const dim = dimOthers && !mk.some((m) => m.line === selLine);
              const side = hub || !mk[0].line ? null : sideOf(id, mk[0]);
              return <StationMark key={id} mk={mk} hub={hub} style={style} dim={dim} sx={side?.x ?? 0} sy={side?.y ?? 0} code={hub || !mk[0].line ? undefined : codeOf(id, mk[0])} />;
            })}
          </g>

          {/* names */}
          <g className={`cv-labels${showLabels ? '' : ' hidden'}`} style={{ fontFamily: stack }}>
            {placed.labels.map((lb) => {
              if (lb.id.startsWith('rd|')) {
                const line = lineById.get(lb.id.split('|')[1]);
                if (!line) return null;
                const r = lb.rect, o = labelOffset(line.stations[lb.id.endsWith('|0') ? 0 : line.stations.length - 1]);
                return <LineBadge key={lb.id} x={(r.x0 + r.x1) / 2 + o.x} y={(r.y0 + r.y1) / 2 + o.y} h={r.y1 - r.y0} color={line.color} text={line.short ?? ''} style={style} faded={dimOthers && line.id !== selLine} />;
              }
              const st = doc.city.stations[lb.id];
              if (!st) return null;
              const o = labelOffset(lb.id);
              const mk = geom.marks.get(lb.id);
              const hub = mk ? new Set(mk.map((m) => m.line)).size > 1 : false;
              const future = mk ? mk.every((m) => m.future) : false;
              const dim = dimOthers && !(mk ?? []).some((m) => m.line === selLine);
              const name = loc(st.name, lang);
              return (
                <Name key={lb.id} x={lb.x + o.x} y={lb.y + o.y} anchor={lb.anchor} size={lb.size} weight={hub ? style.hubWeight : style.fontWeight}
                  fill={style.labelColor} halo={style.halo} opacity={(future ? 0.6 : 1) * (dim ? 0.3 : 1)} rtl={!!LANG_META[lang]?.rtl}
                  text={style.labelCase === 'upper' ? name.toLocaleUpperCase() : name}
                  sub={lb.y2 !== undefined && sub ? loc(st.name, sub) : undefined} y2={lb.y2 !== undefined ? lb.y2 + o.y : 0} subSize={lb.subSize ?? 0} subWeight={Math.max(400, style.fontWeight - 100)} />
              );
            })}
          </g>
        </g>
      </svg>
      <Overlay geom={geom} hover={hover} drag={dragInfo} t={t} />
    </div>
  );
};

const sameMarks = (a: Mark[], b: Mark[]) => a.length === b.length && a.every((m, i) => {
  const n = b[i];
  return m.line === n.line && m.color === n.color && m.future === n.future && Math.abs(m.p.x - n.p.x) < 1e-6 && Math.abs(m.p.y - n.p.y) < 1e-6
    && (m.dir === n.dir || (!!m.dir && !!n.dir && Math.abs(m.dir.x - n.dir.x) < 1e-6 && Math.abs(m.dir.y - n.dir.y) < 1e-6));
});

/** One station's mark; redrawn only when its own geometry or the style changes (keeps drags cheap). */
const StationMark = React.memo<{ mk: Mark[]; hub: boolean; style: StyleSpec; dim: boolean; sx: number; sy: number; code?: string }>(({ mk, hub, style, dim, sx, sy, code }) => {
  if (!mk[0].line) return <circle cx={mk[0].p.x} cy={mk[0].p.y} r={style.lineWidth * 0.62} fill={style.background} stroke={style.ink} strokeWidth={style.lineWidth * 0.3} />;
  return hub ? <Interchange marks={mk} style={style} dim={dim} /> : <Stop mark={mk[0]} style={style} side={sx || sy ? { x: sx, y: sy } : null} code={code} dim={dim} />;
}, (a, b) => a.style === b.style && a.dim === b.dim && a.hub === b.hub && a.sx === b.sx && a.sy === b.sy && a.code === b.code && sameMarks(a.mk, b.mk));

/** A station name (and its second language). */
const Name = React.memo<{ x: number; y: number; anchor: string; size: number; weight: number; fill: string; halo: string; opacity: number; rtl: boolean; text: string; sub?: string; y2: number; subSize: number; subWeight: number }>(
  ({ x, y, anchor, size, weight, fill, halo, opacity, rtl, text, sub, y2, subSize, subWeight }) => (
    <text x={x} y={y} textAnchor={anchor as 'start'} fontSize={size} fontWeight={weight} fill={fill} stroke={halo} strokeWidth={size * 0.26} strokeLinejoin="round" paintOrder="stroke" opacity={opacity} direction={rtl ? 'rtl' : undefined}>
      {text}
      {sub && <tspan x={x} y={y2} fontSize={subSize} fontWeight={subWeight} opacity={0.72}>{sub}</tspan>}
    </text>
  ));

const LineBadge = React.memo<{ x: number; y: number; h: number; color: string; text: string; style: StyleSpec; faded: boolean }>(({ x, y, h, color, text, style, faded }) => (
  <g opacity={faded ? 0.3 : 1}><Badge at={{ x, y }} color={color} text={text} style={style} future={false} size={h} /></g>
));

/**
 * Things that keep their size on screen at any zoom: selection rings, the
 * drawing rubber band, drop targets, alignment guides, line-end handles.
 */
const Overlay: React.FC<{
  geom: { pos: (id: string) => P; marks: Map<string, Mark[]> };
  hover: { p: P; hit: Hit } | null;
  drag: DragInfo | null;
  t: number;
}> = ({ geom, hover, drag, t }) => {
  useCameraTick();
  const doc = useBuilder((s) => s.doc)!;
  const ui = useBuilder((s) => s.ui);
  const { x: cx, y: cy, s } = camera.cam;
  const scr = (p: P) => ({ x: p.x * s + cx, y: p.y * s + cy });
  const out: React.ReactNode[] = [];
  const sel = ui.selection;
  const has = (id: string) => geom.marks.has(id);
  if (sel.kind === 'station' && has(sel.id)) {
    const p = scr(geom.pos(sel.id));
    out.push(<circle key="sel" cx={p.x} cy={p.y} r={15} className="ov-sel" />);
  }
  if (hover && !drag && hover.hit.kind === 'station' && !(sel.kind === 'station' && sel.id === hover.hit.id) && has(hover.hit.id)) {
    const p = scr(geom.pos(hover.hit.id));
    out.push(<circle key="hov" cx={p.x} cy={p.y} r={13} className="ov-hover" />);
  }
  // insert preview (station tool over a line)
  if (hover && ui.tool === 'station' && hover.hit.kind === 'line') {
    const p = scr(hover.hit.at);
    out.push(<g key="ins"><circle cx={p.x} cy={p.y} r={7} className="ov-ghost" /><path d={`M${p.x - 3.5} ${p.y}h7M${p.x} ${p.y - 3.5}v7`} className="ov-plus" /></g>);
  }
  // drawing: rubber band from the end that would be extended
  if (ui.tool === 'line') {
    const l = doc.city.lines.find((x) => x.id === ui.drawing);
    if (l && l.stations.length) {
      const ends = [...new Set([l.stations[0], l.stations[l.stations.length - 1]])].filter(has);
      for (const id of ends) {
        const p = scr(geom.pos(id));
        out.push(<circle key={`end${id}`} cx={p.x} cy={p.y} r={11} className="ov-end" style={{ stroke: l.color }} />);
      }
      if (hover && ends.length) {
        const h = scr(hover.p);
        const near = ends.map((id) => scr(geom.pos(id))).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0];
        out.push(<line key="band" x1={near.x} y1={near.y} x2={h.x} y2={h.y} className="ov-band" style={{ stroke: l.color }} />);
        out.push(<circle key="bandp" cx={h.x} cy={h.y} r={6} className="ov-ghost" style={{ stroke: l.color }} />);
      }
    } else if (hover) {
      const h = scr(hover.p);
      out.push(<circle key="first" cx={h.x} cy={h.y} r={7} className="ov-ghost" />);
    }
  }
  // drop onto another station = join them; onto another line's station = an interchange
  if (drag?.target && has(drag.target)) {
    const p = scr(geom.pos(drag.target));
    const lines = drag.hub ? [...new Set([...(doc.city.stations[drag.target]?.lines ?? []), ...(doc.city.stations[drag.id]?.lines ?? [])])] : [];
    const colors = lines.map((id) => doc.city.lines.find((l) => l.id === id)?.color).filter(Boolean) as string[];
    out.push(
      <g key="tgt">
        <circle cx={p.x} cy={p.y} r={22} className="ov-target" />
        {/* one ring per line that will call there */}
        {colors.map((c, i) => <circle key={c + i} cx={p.x} cy={p.y} r={16 - i * 3.5} className="ov-hubring" style={{ stroke: c }} />)}
        <text x={p.x} y={p.y - 30} className="ov-tag">{drag.hub ? 'Interchange' : 'Join'}</text>
      </g>,
    );
  }
  // alignment guides while dragging on the diagram
  if (drag && t < 0.5 && has(drag.id)) {
    const p = geom.pos(drag.id);
    const nb = new Set<string>();
    for (const l of doc.city.lines) l.stations.forEach((id, i) => { if (id === drag.id) { if (l.stations[i - 1]) nb.add(l.stations[i - 1]); if (l.stations[i + 1]) nb.add(l.stations[i + 1]); } });
    const W = 4000;
    for (const id of nb) {
      if (!has(id)) continue;
      const q = geom.pos(id);
      const dx = q.x - p.x, dy = q.y - p.y;
      const a = scr(p);
      if (Math.abs(dy) < 0.5) out.push(<line key={`h${id}`} x1={a.x - W} y1={a.y} x2={a.x + W} y2={a.y} className="ov-guide" />);
      else if (Math.abs(dx) < 0.5) out.push(<line key={`v${id}`} x1={a.x} y1={a.y - W} x2={a.x} y2={a.y + W} className="ov-guide" />);
      else if (Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.5) {
        const sg = Math.sign(dx) * Math.sign(dy);
        out.push(<line key={`d${id}`} x1={a.x - W} y1={a.y - W * sg} x2={a.x + W} y2={a.y + W * sg} className="ov-guide" />);
      }
    }
  }
  return <svg className="cv-over">{out}</svg>;
};

export const viewName = (v: 'geo' | 'schem') => (v === 'geo' ? 'Real map' : 'Diagram');
export { mapToGeo };
