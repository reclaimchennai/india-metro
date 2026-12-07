import type { City, Lang, LineDef, StationDef } from '../core/types';
import { type GeoXform, prepareCity } from '../core/network';
import { PRESETS, type StyleSpec } from './styles';
import { frameAt } from './engine/frame';

export { geoToMap, mapToGeo, frameAt } from './engine/frame';

/**
 * A map being built: the network in the app's own City schema (so the layout
 * engine, router and renderer all work on it unchanged), plus everything that
 * is about drawing it rather than running it.
 */
export interface BuilderDoc {
  v: 1;
  id: string;
  title: string;
  /** City this map started from, if any (one of the app's 19). */
  base?: string;
  city: City;
  /** Fixed geographic frame: map units ↔ Web Mercator. Never changes, so editing never moves the view. */
  frame: GeoXform;
  style: StyleSpec;
  langs: { primary: Lang; secondary: Lang | null };
  /** 'live': the diagram is regenerated from geography after each edit; 'edited': hand-made, left alone. */
  schematic: 'live' | 'edited';
  /** Stations placed on the diagram by hand: kept where they are when the diagram is generated again. */
  held?: string[];
  /** Names written by the transliterator rather than a person, per station/line id. */
  auto?: Record<string, Lang[]>;
  createdAt: number;
  updatedAt: number;
}

export const GRID = 24;
export const uid = (p = '') => p + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);

const now = () => Date.now();

export const docFromCity = (src: City): BuilderDoc => {
  const city = structuredClone(src);
  const frame = prepareCity(city).geoXform;
  const second = (city.languages ?? []).find((l) => l !== 'en') ?? null;
  return {
    v: 1, id: uid('m'), title: `${city.name.en} Metro`, base: src.id, city, frame,
    style: { ...PRESETS[0].style, angles: city.layout?.angles ?? 'oct' },
    langs: { primary: 'en', secondary: second }, schematic: 'edited',
    createdAt: now(), updatedAt: now(),
  };
};

export const emptyDoc = (name: string, lat: number, lon: number, languages: Lang[] = []): BuilderDoc => {
  const city: City = {
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-city',
    name: { en: name }, agency: 'Metro', mapW: 1600, mapH: 1200,
    lines: [], stations: {}, segments: [], transfers: [],
    fares: { mode: 'distance', slabs: [{ upTo: 2, fare: 10 }, { upTo: 5, fare: 20 }, { upTo: 12, fare: 30 }, { upTo: 21, fare: 40 }, { upTo: 999, fare: 50 }], cardDiscount: 0.1 },
    layout: { grid: GRID, nodes: {}, runs: {}, angles: 'oct' },
    languages, asOf: new Date().toISOString().slice(0, 10), sources: ['Drawn in the India Metro builder'],
  };
  return {
    v: 1, id: uid('m'), title: `${name} Metro`, city, frame: frameAt(lat, lon),
    style: PRESETS[0].style, langs: { primary: 'en', secondary: languages[0] ?? null }, schematic: 'live',
    createdAt: now(), updatedAt: now(),
  };
};

/** New line with the next free colour. */
export const newLine = (doc: BuilderDoc, color: string): LineDef => {
  const n = doc.city.lines.length + 1;
  return {
    id: uid('l'), short: String(n), color, colorDark: color,
    name: { en: `Line ${n}` }, stations: [], headway: { peak: 6, offPeak: 10 }, service: { first: '05:30', last: '23:00' },
  };
};

export const newStation = (lat: number, lon: number, name: string): StationDef => ({
  id: uid('s'), name: { en: name }, geo: [lat, lon], lines: [],
});

/** Keep every station's `lines` list in step with the lines that call there. */
export const syncStationLines = (city: City) => {
  const on: Record<string, string[]> = {};
  for (const l of city.lines) for (const s of l.stations) (on[s] ??= []).includes(l.id) || on[s].push(l.id);
  for (const st of Object.values(city.stations)) st.lines = on[st.id] ?? [];
};
