import { useSyncExternalStore } from 'react';
import { produce, type Draft } from 'immer';
import type { BuilderDoc } from './doc';
import { syncStationLines } from './doc';
import { ensurePins } from './actions';

/**
 * Builder state. The document is immutable (immer), so every edit is one new
 * snapshot that shares unchanged parts with the last: undo is a stack of
 * snapshots, and a drag is one undo step however many frames it took.
 */
export type Tool = 'select' | 'station' | 'line' | 'connect' | 'pan';
export type View = 'geo' | 'schem';
export type Selection =
  | { kind: 'none' }
  | { kind: 'station'; id: string }
  | { kind: 'line'; id: string }
  | { kind: 'run'; line: string; a: string; b: string };

export interface UI {
  tool: Tool;
  view: View;
  /** Line that new stations are appended to (draw tool). */
  drawing: string | null;
  selection: Selection;
  layers: Record<string, boolean>;
  layerOpacity: number;
  /** What lies under the real map: the street map or satellite imagery. */
  basemap: 'streets' | 'satellite';
  grid: boolean;
  panel: 'inspect' | 'style' | 'layers' | 'stats' | 'lint' | 'file' | null;
  toast: string | null;
  generating: number | null;
}

interface State { doc: BuilderDoc | null; ui: UI; past: BuilderDoc[]; future: BuilderDoc[]; label: string }

const BASEMAP_KEY = 'builder.basemap';
const savedBasemap = (): UI['basemap'] => {
  try { return localStorage.getItem(BASEMAP_KEY) === 'satellite' ? 'satellite' : 'streets'; } catch { return 'streets'; }
};
export const rememberBasemap = (b: UI['basemap']) => { try { localStorage.setItem(BASEMAP_KEY, b); } catch { /* storage unavailable */ } };

const initialUI: UI = {
  tool: 'select', view: 'geo', drawing: null, selection: { kind: 'none' }, layers: {}, layerOpacity: 0.7, basemap: savedBasemap(), grid: true,
  panel: null, toast: null, generating: null,
};

let state: State = { doc: null, ui: initialUI, past: [], future: [], label: '' };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

export const getState = () => state;
/** Listen to every change without re-rendering (background work such as the design check). */
export const subscribeStore = subscribe;
export function useBuilder<T>(sel: (s: State) => T): T {
  return useSyncExternalStore(subscribe, () => sel(state), () => sel(state));
}

const MAX_UNDO = 200;
let dragBase: BuilderDoc | null = null;

const apply = (recipe: (d: Draft<BuilderDoc>) => void): BuilderDoc | null => {
  if (!state.doc) return null;
  return produce(state.doc, (d) => { recipe(d); syncStationLines(d.city as never); ensurePins(d); d.updatedAt = Date.now(); });
};

/**
 * One undoable edit. Edits with the same `coalesce` key in quick succession
 * (typing a name) make a single undo step.
 */
let lastKey = '', lastAt = 0;
export const edit = (label: string, recipe: (d: Draft<BuilderDoc>) => void, coalesce?: string) => {
  const next = apply(recipe);
  if (!next || next === state.doc) return;
  const merge = !!coalesce && coalesce === lastKey && Date.now() - lastAt < 2500 && state.past.length > 0;
  lastKey = coalesce ?? ''; lastAt = Date.now();
  state = merge
    ? { ...state, doc: next, future: [], label }
    : { ...state, doc: next, past: [...state.past.slice(-MAX_UNDO), state.doc!], future: [], label };
  emit(); scheduleSave();
};

/** Live edits during a gesture: shown at once, recorded as one step on `commitGesture`. */
export const preview = (recipe: (d: Draft<BuilderDoc>) => void) => {
  if (!state.doc) return;
  if (!dragBase) dragBase = state.doc;
  const next = apply(recipe);
  if (!next) return;
  state = { ...state, doc: next };
  emit();
};
export const commitGesture = (label: string) => {
  if (!dragBase || !state.doc) { dragBase = null; return; }
  if (dragBase !== state.doc) state = { ...state, past: [...state.past.slice(-MAX_UNDO), dragBase], future: [], label };
  dragBase = null;
  emit(); scheduleSave();
};
export const inGesture = () => dragBase !== null;

/**
 * Something computed from the document (the live diagram) replaces part of
 * it without becoming an undo step of its own: undo goes back past it.
 */
export const replaceDerived = (recipe: (d: Draft<BuilderDoc>) => void) => {
  if (!state.doc || dragBase) return;
  const next = produce(state.doc, recipe);
  if (next === state.doc) return;
  state = { ...state, doc: next };
  emit(); scheduleSave();
};

export const cancelGesture = () => {
  if (dragBase) { state = { ...state, doc: dragBase }; dragBase = null; emit(); }
};

export const undo = () => {
  const prev = state.past[state.past.length - 1];
  if (!prev || !state.doc) return;
  state = { ...state, doc: prev, past: state.past.slice(0, -1), future: [state.doc, ...state.future], ui: { ...state.ui, selection: keepSelection(prev) } };
  emit(); scheduleSave();
};
export const redo = () => {
  const next = state.future[0];
  if (!next || !state.doc) return;
  state = { ...state, doc: next, past: [...state.past, state.doc], future: state.future.slice(1), ui: { ...state.ui, selection: keepSelection(next) } };
  emit(); scheduleSave();
};
const keepSelection = (doc: BuilderDoc): Selection => {
  const s = state.ui.selection;
  if (s.kind === 'station' && !doc.city.stations[s.id]) return { kind: 'none' };
  if ((s.kind === 'line' && !doc.city.lines.some((l) => l.id === s.id)) || (s.kind === 'run' && !doc.city.lines.some((l) => l.id === s.line))) return { kind: 'none' };
  return s;
};

export const setUI = (patch: Partial<UI> | ((u: UI) => Partial<UI>)) => {
  const p = typeof patch === 'function' ? patch(state.ui) : patch;
  state = { ...state, ui: { ...state.ui, ...p } };
  emit();
};
export const select = (selection: Selection) => setUI({ selection });

let toastTimer = 0;
export const toast = (msg: string) => {
  setUI({ toast: msg });
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => setUI({ toast: null }), 2200);
};

export const openDoc = (doc: BuilderDoc, ui: Partial<UI> = {}) => {
  state = { doc, ui: { ...initialUI, layers: state.ui.layers, layerOpacity: state.ui.layerOpacity, basemap: state.ui.basemap, ...ui }, past: [], future: [], label: '' };
  emit(); scheduleSave();
};
export const closeDoc = () => { state = { ...state, doc: null, past: [], future: [] }; emit(); };

// ---------- saved maps (this browser) ----------

const INDEX = 'builder.maps';
export interface SavedMeta { id: string; title: string; base?: string; updatedAt: number; stations: number; lines: number }
export const savedMaps = (): SavedMeta[] => {
  try { return JSON.parse(localStorage.getItem(INDEX) ?? '[]'); } catch { return []; }
};
export const loadSaved = (id: string): BuilderDoc | null => {
  try { const s = localStorage.getItem(`builder.map.${id}`); return s ? JSON.parse(s) : null; } catch { return null; }
};
export const deleteSaved = (id: string) => {
  try { localStorage.removeItem(`builder.map.${id}`); localStorage.setItem(INDEX, JSON.stringify(savedMaps().filter((m) => m.id !== id))); } catch { /* storage unavailable */ }
};
let saveTimer = 0;
const scheduleSave = () => {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    const d = state.doc;
    if (!d) return;
    try {
      localStorage.setItem(`builder.map.${d.id}`, JSON.stringify(d));
      const meta: SavedMeta = { id: d.id, title: d.title, base: d.base, updatedAt: d.updatedAt, stations: Object.keys(d.city.stations).length, lines: d.city.lines.length };
      localStorage.setItem(INDEX, JSON.stringify([meta, ...savedMaps().filter((m) => m.id !== d.id)].slice(0, 40)));
    } catch { toast('Could not save in this browser — export the map to keep it'); }
  }, 500);
};
