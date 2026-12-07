import React from 'react';

/**
 * Station scheme, metro-app style: the station as one bar with its platforms
 * as lanes, and every entrance as a badge on its side of the street, joined to
 * the bar by a short stub. A-entrances sit on one side, B on the other (CMRL's
 * numbering); where OpenStreetMap has the entrances' real positions they decide
 * the order and the side. Badges are spread so they never overlap.
 */

export interface SchemeEntrance { id: string; access: string[]; geo?: [number, number] }
export interface SchemePlatform { no: string; towards: string; color: string }

const W = 340, BOX_X0 = 14, BOX_X1 = 326, BADGE_W = 34, BADGE_H = 22, GAP = 8;

/** Access glyphs on a 12-unit grid (no emoji): step-free, lift, escalator. */
const Glyph: React.FC<{ kind: string; x: number; y: number }> = ({ kind, x, y }) => {
  if (kind === 'wheelchair') return (
    <g transform={`translate(${x} ${y})`} className="g-wc">
      <circle cx="6" cy="6" r="6" />
      <circle cx="6.6" cy="2.9" r="0.95" className="g-ink" />
      <path d="M6.2 4.4v2.6h2.4l1 2.2M6.2 5.6H4.6m3.6 1.4a2.6 2.6 0 1 1-3.4-2.4" className="g-stroke" />
    </g>
  );
  if (kind === 'lift') return (
    <g transform={`translate(${x} ${y})`} className="g-plain">
      <rect x="0.6" y="0.6" width="10.8" height="10.8" rx="2.4" />
      <path d="M3.6 5 5 3.4 6.4 5M5.6 7l1.4 1.6L8.4 7" className="g-stroke2" />
    </g>
  );
  if (kind === 'escalator') return (
    <g transform={`translate(${x} ${y})`} className="g-plain">
      <rect x="0.6" y="0.6" width="10.8" height="10.8" rx="2.4" />
      <path d="M2.6 8.6h2l3.4-4.6h1.4" className="g-stroke2" />
    </g>
  );
  return null;
};

const shortTowards = (s: string) => s
  .replace(/Puratchi Thalaivar Dr\.?\s?M\.?\s?G\.?\s?Ramachandran Central/i, 'Central')
  .replace(/\b(Metro( Station)?|Station)\b/gi, '').replace(/Chennai (International )?Airport/i, 'Airport')
  .replace(/St\.\s?Thomas/i, 'St. Thomas').replace(/\s+&\s+/g, ' & ').replace(/\s{2,}/g, ' ').trim();

/** Spread badges along a side so none overlap, keeping each as near its wish as possible. */
const spread = (wish: number[]): number[] => {
  const n = wish.length;
  if (!n) return [];
  const lo = BOX_X0 + BADGE_W / 2, hi = BOX_X1 - BADGE_W / 2, step = BADGE_W + GAP;
  const order = wish.map((w, i) => [w, i] as const).sort((a, b) => a[0] - b[0]);
  const x = order.map(([w]) => Math.min(hi, Math.max(lo, w)));
  for (let k = 1; k < n; k++) x[k] = Math.max(x[k], x[k - 1] + step);
  if (x[n - 1] > hi) { x[n - 1] = hi; for (let k = n - 2; k >= 0; k--) x[k] = Math.min(x[k], x[k + 1] - step); }
  const out = new Array<number>(n);
  order.forEach(([, i], k) => { out[i] = x[k]; });
  return out;
};

export const StationScheme: React.FC<{
  entrances: SchemeEntrance[];
  platforms: SchemePlatform[];
  /** OSM platform / hall outline, to orient the scheme along the station. */
  axisPts?: [number, number][];
  selected?: string | null;
  onSelect?: (id: string) => void;
}> = ({ entrances, platforms, axisPts, selected, onSelect }) => {
  // --- where each entrance goes: side (top/bottom) and position along the station
  const placed = entrances.filter((e) => e.geo);
  let pos: Record<string, { top: boolean; t: number }> = {};
  const pts = [...(axisPts ?? []), ...placed.map((e) => e.geo!)];
  if (placed.length >= 2 && pts.length >= 3) {
    const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length, lon0 = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    const kx = Math.cos((lat0 * Math.PI) / 180);
    const xy = (p: [number, number]) => [(p[1] - lon0) * kx, p[0] - lat0];
    const P = (axisPts && axisPts.length >= 3 ? axisPts : pts).map(xy);
    let sxx = 0, syy = 0, sxy = 0;
    for (const [x, y] of P) { sxx += x * x; syy += y * y; sxy += x * y; }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    const ax = [Math.cos(ang), Math.sin(ang)], nx = [-ax[1], ax[0]];
    const tt = P.map(([x, y]) => x * ax[0] + y * ax[1]);
    const [t0, t1] = [Math.min(...tt), Math.max(...tt)];
    const raw = placed.map((e) => { const [x, y] = xy(e.geo!); return { id: e.id, t: (x * ax[0] + y * ax[1] - t0) / Math.max(t1 - t0, 1e-9), s: x * nx[0] + y * nx[1] }; });
    // A on the bottom and A1 to the left, as on the lettered fallback
    const aBottom = raw.filter((r) => r.id.startsWith('A')).reduce((s, r) => s + Math.sign(r.s), 0);
    const flipS = aBottom > 0 ? -1 : 1;
    const a1 = raw.find((r) => r.id === 'A1') ?? raw[0];
    const flipT = a1.t > 0.5;
    for (const r of raw) pos[r.id] = { top: r.s * flipS > 0, t: Math.min(1, Math.max(0, flipT ? 1 - r.t : r.t)) };
  }
  // entrances without a position: by letter and number
  const bySide = (top: boolean) => entrances.filter((e) => !pos[e.id] && (/^B/.test(e.id) ? top : !top));
  for (const top of [true, false]) {
    const rest = bySide(top);
    rest.forEach((e, i) => { pos[e.id] = { top, t: (i + 0.5) / rest.length }; });
  }
  if (!entrances.length) pos = {};

  // --- geometry
  const lanes = Math.max(platforms.length, 1);
  const laneH = 21;
  const boxH = lanes * laneH + 8;
  const topRow = entrances.some((e) => pos[e.id]?.top);
  const y0 = topRow ? 54 : 12;
  const y1 = y0 + boxH;
  const H = y1 + (entrances.some((e) => pos[e.id] && !pos[e.id].top) ? 54 : 12);
  const xs = (top: boolean) => {
    const ids = entrances.filter((e) => pos[e.id] && pos[e.id].top === top).map((e) => e.id);
    const x = spread(ids.map((id) => BOX_X0 + 20 + pos[id].t * (BOX_X1 - BOX_X0 - 40)));
    return Object.fromEntries(ids.map((id, i) => [id, x[i]]));
  };
  const X = { ...xs(true), ...xs(false) };

  return (
    <svg className="scheme" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Station scheme">
      <rect x={BOX_X0} y={y0} width={BOX_X1 - BOX_X0} height={boxH} rx={11} className="sc-box" />
      {platforms.map((p, i) => {
        const y = y0 + 4 + i * laneH;
        return (
          <g key={p.no + i}>
            <rect x={BOX_X0 + 5} y={y + 2} width={BOX_X1 - BOX_X0 - 10} height={laneH - 4} rx={7} style={{ fill: p.color }} className="sc-lane" />
            <text x={BOX_X0 + 13} y={y + laneH / 2 + 4} className="sc-pf">{p.no}</text>
            <text x={BOX_X0 + 13 + 8 + p.no.length * 7} y={y + laneH / 2 + 4} className="sc-to">→ {shortTowards(p.towards)}</text>
          </g>
        );
      })}
      {entrances.filter((e) => pos[e.id]).map((e) => {
        const { top } = pos[e.id];
        const x = X[e.id];
        // badge out at the street; access glyphs on the stub between it and the station
        const by = top ? y0 - 50 : y1 + 28;
        const stub = top ? [by + BADGE_H, y0] : [y1, by];
        const glyphs = ['wheelchair', 'lift', 'escalator'].filter((k) => e.access.includes(k));
        const gy = top ? y0 - 20 : y1 + 7;
        return (
          <g key={e.id} className={`sc-ent${selected === e.id ? ' on' : ''}`} onClick={() => onSelect?.(e.id)}>
            <line x1={x} x2={x} y1={stub[0]} y2={stub[1]} className="sc-stub" />
            <rect x={x - BADGE_W / 2} y={by} width={BADGE_W} height={BADGE_H} rx={7} className="sc-badge" />
            <text x={x} y={by + 15.5} textAnchor="middle" className="sc-id">{e.id}</text>
            {glyphs.map((k, i) => <Glyph key={k} kind={k} x={x - (glyphs.length * 14 - 2) / 2 + i * 14} y={gy} />)}
          </g>
        );
      })}
    </svg>
  );
};
