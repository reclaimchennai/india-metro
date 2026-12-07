import type { AngleSystem } from './engine/layout';

/**
 * Visual grammar of a map. A preset fills every field; users then change any
 * of them. Sizes are in map units at the schematic's design scale.
 */
export interface StyleSpec {
  preset: string;
  angles: AngleSystem;
  dark: boolean;
  background: string;
  water: string;
  park: string;
  parkEdge: string;
  landmarks: boolean;
  /** Line stroke width and centre-to-centre spacing in shared corridors. */
  lineWidth: number;
  lineGap: number;
  cornerRadius: number;
  /** Thin outline drawn under every line (null = none). */
  casing: string | null;
  station: 'metro' | 'tick' | 'dot' | 'ring' | 'code' | 'numring';
  /** Outline of ring stations when not the line colour (Hong Kong's navy). */
  stationOutline: string | null;
  stationSize: number;
  interchange: 'capsule' | 'linked-rings' | 'ring' | 'dots';
  ink: string;
  font: string;
  fontWeight: number;
  hubWeight: number;
  labelSize: number;
  labelCase: 'none' | 'upper';
  labelColor: string;
  halo: string;
  /** Second language printed under each name. */
  secondary: boolean;
  terminusBadge: 'roundel' | 'square' | 'none';
  future: 'dim' | 'dashed';
  /** Station numbering (line code + number) next to names. */
  codes: boolean;
}

const base: StyleSpec = {
  preset: 'metro', angles: 'oct', dark: false,
  background: '#ffffff', water: '#d3ebf8', park: '#dcedcb', parkEdge: '#a9cf8a', landmarks: true,
  lineWidth: 7, lineGap: 7.5, cornerRadius: 18, casing: null,
  station: 'metro', stationSize: 2.6, stationOutline: null, interchange: 'capsule', ink: '#17181a',
  font: "'Schibsted Grotesk', system-ui, sans-serif", fontWeight: 500, hubWeight: 600,
  labelSize: 11.5, labelCase: 'none', labelColor: '#17181a', halo: '#ffffff',
  secondary: true, terminusBadge: 'roundel', future: 'dim', codes: false,
};

export interface Preset { id: string; name: string; hint: string; style: StyleSpec; fontHref?: string }

const gf = (family: string, weights = '400;500;600;700') =>
  `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, '+')}:wght@${weights}&display=swap`;

export const PRESETS: Preset[] = [
  { id: 'metro', name: 'Metro app', hint: 'Moscow app: thick lines, white dots, capsule interchanges', style: base },
  {
    // TfL standards: line width = name x-height, lines touch, inner corner 3×, ticks 0.66 W, rings 3 W
    id: 'london', name: 'London (Beck)', hint: 'Ticks toward the name, linked rings, lines that touch, Johnston-like type', fontHref: gf('Cabin'),
    style: { ...base, preset: 'london', lineWidth: 5.8, lineGap: 5.8, cornerRadius: 23, station: 'tick', stationSize: 3.8, interchange: 'linked-rings',
      font: "'Cabin', system-ui, sans-serif", fontWeight: 500, hubWeight: 600, labelColor: '#0019a8', water: '#cceffc', park: '#ffffff', parkEdge: '#ffffff', terminusBadge: 'none' },
  },
  {
    id: 'vignelli', name: 'New York 1972 (Vignelli)', hint: 'Every stop a black dot, strict 45° and 90°, Helvetica-like type', fontHref: gf('Inter'),
    style: { ...base, preset: 'vignelli', background: '#f6f3ec', water: '#e9e3d4', park: '#e8e6d8', parkEdge: '#d6d2bf', lineWidth: 5, lineGap: 5.5, cornerRadius: 6,
      station: 'dot', stationSize: 2.4, interchange: 'dots', font: "'Inter', Helvetica, Arial, sans-serif", fontWeight: 500, hubWeight: 700,
      labelColor: '#111111', halo: '#f6f3ec', terminusBadge: 'roundel' },
  },
  {
    id: 'mta2025', name: 'New York 2025 (MTA)', hint: 'Bold straight lines, black dots, route bullets, plenty of white', fontHref: gf('Inter'),
    style: { ...base, preset: 'mta2025', water: '#d4e8f2', park: '#e3efd9', parkEdge: '#c9dfb8', lineWidth: 6.5, lineGap: 7, cornerRadius: 10,
      station: 'dot', stationSize: 2.8, interchange: 'dots', font: "'Inter', Helvetica, Arial, sans-serif", fontWeight: 500, hubWeight: 700, labelColor: '#111111', terminusBadge: 'roundel' },
  },
  {
    // IDFM 2026: white dots ringed in the line colour, black-outlined capsules, near-black names
    id: 'paris', name: 'Paris (IDFM 2026)', hint: 'Ringed stops, black-outlined capsules, line-number roundels, gentle corners', fontHref: gf('Fira Sans'),
    style: { ...base, preset: 'paris', lineWidth: 4.2, lineGap: 4.2, cornerRadius: 17, station: 'ring', stationSize: 2.7, interchange: 'capsule',
      font: "'Fira Sans', system-ui, sans-serif", fontWeight: 400, hubWeight: 700, labelColor: '#231f20', water: '#cceffc', park: '#ffffff', parkEdge: '#ffffff' },
  },
  {
    id: 'tokyo', name: 'Tokyo Metro', hint: 'Numbered rings at every station (letter + number), line symbol rings', fontHref: gf('Noto Sans', '400;500;700'),
    style: { ...base, preset: 'tokyo', lineWidth: 5, lineGap: 5.5, cornerRadius: 15, station: 'numring', stationSize: 4.6, interchange: 'capsule',
      font: "'Noto Sans', system-ui, sans-serif", fontWeight: 500, hubWeight: 700, codes: true, terminusBadge: 'roundel', labelColor: '#232021' },
  },
  {
    id: 'moscow2030', name: 'Moscow 2030 (Lebedev)', hint: 'Smooth curves, dark edition', fontHref: gf('Golos Text'),
    style: { ...base, preset: 'moscow2030', angles: 'curve', dark: true, background: '#0e0f12', water: '#16303f', park: '#16301c', parkEdge: '#2f6b3c',
      ink: '#ecebe6', labelColor: '#ecebe6', halo: '#0e0f12', font: "'Golos Text', system-ui, sans-serif", cornerRadius: 0 },
  },
  {
    // MTR: lines touch, corners ≈ 5 W, white stations with a navy outline, navy type
    id: 'hongkong', name: 'Hong Kong MTR', hint: 'Bold touching lines, big corners, white stations ringed in navy', fontHref: gf('PT Sans', '400;700'),
    style: { ...base, preset: 'hongkong', lineWidth: 8.3, lineGap: 8.3, cornerRadius: 41, station: 'ring', stationSize: 4.2, stationOutline: '#001f50', interchange: 'capsule',
      font: "'PT Sans', system-ui, sans-serif", fontWeight: 700, hubWeight: 700, ink: '#001f50', labelColor: '#001f50', water: '#bbe2f1', park: '#ffffff', parkEdge: '#ffffff' },
  },
  {
    id: 'singapore', name: 'Singapore MRT', hint: 'Station codes in line-coloured boxes, sweeping corners', fontHref: gf('Source Sans 3', '400;600;700'),
    style: { ...base, preset: 'singapore', lineWidth: 5, lineGap: 6, cornerRadius: 40, station: 'code', stationSize: 4.4, interchange: 'capsule',
      font: "'Source Sans 3', system-ui, sans-serif", fontWeight: 600, hubWeight: 700, codes: true, water: '#daeaf1', labelColor: '#2d2a26', park: '#ffffff', parkEdge: '#ffffff' },
  },
  {
    // BVG: 45° (not 90°), ticks, white black-outlined capsules, badges at the ends
    id: 'berlin', name: 'Berlin (BVG)', hint: 'Ticks, white capsules, U-Bahn badges at the ends, no geography', fontHref: gf('Hind', '400;500;600;700'),
    style: { ...base, preset: 'berlin', lineWidth: 4.6, lineGap: 5.2, cornerRadius: 17, station: 'tick', stationSize: 3.2, interchange: 'capsule',
      font: "'Hind', system-ui, sans-serif", fontWeight: 500, hubWeight: 700, terminusBadge: 'square', labelColor: '#1d1d1b', water: '#ffffff', park: '#ffffff', parkEdge: '#ffffff', landmarks: false },
  },
  {
    id: 'seoul', name: 'Seoul (2023)', hint: 'One circle per line at interchanges, station numbers, English under the local name', fontHref: gf('Noto Sans', '400;500;700'),
    style: { ...base, preset: 'seoul', lineWidth: 5.5, lineGap: 6, cornerRadius: 14, station: 'ring', stationSize: 2.6, interchange: 'dots',
      font: "'Noto Sans', system-ui, sans-serif", fontWeight: 600, hubWeight: 700, codes: false },
  },
  {
    // DMRC grammar, improved: Beck ticks and rings, strict 45°, Hindi at equal weight, line numbers at the ends
    id: 'dmrc', name: 'Delhi (DMRC, improved)', hint: 'Beck ticks and rings, strict 45°, Hindi beside English, numbered lines', fontHref: gf('Hind', '400;500;600;700'),
    style: { ...base, preset: 'dmrc', lineWidth: 5.6, lineGap: 6.2, cornerRadius: 18, station: 'tick', stationSize: 3.6, interchange: 'linked-rings',
      font: "'Hind', system-ui, sans-serif", fontWeight: 500, hubWeight: 600, secondary: true, terminusBadge: 'roundel' },
  },
  {
    id: 'hex', name: 'Hexalinear (60°)', hint: 'Every leg at a multiple of 60° — a calm, unusual grid',
    style: { ...base, preset: 'hex', angles: 'hex' },
  },
];

export const presetById = (id: string) => PRESETS.find((p) => p.id === id) ?? PRESETS[0];

const loadedFonts = new Set<string>();
export const ensurePresetFont = (p: Preset) => {
  if (!p.fontHref || loadedFonts.has(p.fontHref) || typeof document === 'undefined') return;
  loadedFonts.add(p.fontHref);
  const l = document.createElement('link');
  l.rel = 'stylesheet'; l.href = p.fontHref;
  document.head.appendChild(l);
};

/** Colour-blind-safe palettes for new lines (Okabe–Ito; Paul Tol bright & vibrant). */
export const PALETTES: { id: string; name: string; colors: string[] }[] = [
  { id: 'metro', name: 'Metro classics', colors: ['#d6262b', '#1a6dd1', '#2c9a47', '#e6b000', '#7a2fa6', '#e5679f', '#ef7a00', '#0f9fa8', '#8a8f96', '#b0137a', '#5f8f2f', '#c79a1e'] },
  { id: 'okabe', name: 'Okabe–Ito (colour-blind safe)', colors: ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#d55e00', '#cc79a7', '#000000'] },
  { id: 'tol-bright', name: 'Tol bright', colors: ['#4477aa', '#ee6677', '#228833', '#ccbb44', '#66ccee', '#aa3377', '#bbbbbb'] },
  { id: 'tol-vibrant', name: 'Tol vibrant', colors: ['#ee7733', '#0077bb', '#33bbee', '#ee3377', '#cc3311', '#009988', '#bbbbbb'] },
  { id: 'tol-muted', name: 'Tol muted', colors: ['#cc6677', '#332288', '#ddcc77', '#117733', '#88ccee', '#882255', '#44aa99', '#999933', '#aa4499'] },
];
