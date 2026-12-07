import React from 'react';
import type { P } from '../core/layout';
import type { StyleSpec } from './styles';

/**
 * Station and interchange marks for every style. All sizes are map units;
 * the canvas scales them with the map, like every printed diagram.
 */

export const convexHull = (pts: P[]): P[] => {
  const ps = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (ps.length < 3) return ps;
  const cross = (o: P, a: P, b: P) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: P[] = [], hi: P[] = [];
  for (const p of ps) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...ps].reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
};

export interface Mark { p: P; line: string; color: string; dir: P | null; future: boolean }

/** Spread dots that sit on the same point so every line stays visible. */
const spread = (marks: Mark[], r: number): Mark[] => {
  const out = marks.map((m) => ({ ...m, p: { ...m.p } }));
  const groups: Mark[][] = [];
  for (const m of out) {
    const g = groups.find((gr) => Math.hypot(gr[0].p.x - m.p.x, gr[0].p.y - m.p.y) < r * 1.6);
    if (g) g.push(m); else groups.push([m]);
  }
  for (const g of groups) {
    if (g.length < 2) continue;
    const c = { x: g.reduce((a, m) => a + m.p.x, 0) / g.length, y: g.reduce((a, m) => a + m.p.y, 0) / g.length };
    const rr = g.length === 2 ? r * 1.35 : r * 1.65;
    g.forEach((m, i) => {
      const a = (g.length === 2 ? Math.PI : -Math.PI / 2) + (i * 2 * Math.PI) / g.length;
      m.p = { x: c.x + rr * Math.cos(a), y: c.y + rr * Math.sin(a) };
    });
  }
  return out;
};

const hullPath = (pts: P[]) => {
  const h = convexHull(pts);
  return h.length === 1 ? `M${h[0].x} ${h[0].y}h0.01` : `M${h.map((q) => `${q.x} ${q.y}`).join('L')}${h.length > 2 ? 'Z' : ''}`;
};

/** An interchange: several lines meeting at one station. */
export const Interchange: React.FC<{ marks: Mark[]; style: StyleSpec; dim: boolean }> = ({ marks, style, dim }) => {
  const s = style;
  const W = s.lineWidth;
  const allFuture = marks.every((m) => m.future);
  if (s.interchange === 'capsule') {
    const DOT = W * 0.63, PAD = W * 0.46, OUT = W * 0.24;
    const ms = spread(marks, DOT);
    const d = hullPath(ms.map((m) => m.p));
    return (
      <g opacity={dim ? 0.15 : 1}>
        <path d={d} fill={s.ink} stroke={s.ink} strokeWidth={2 * (DOT + PAD + OUT)} strokeLinejoin="round" strokeLinecap="round" opacity={allFuture ? 0.35 : 1} />
        <path d={d} fill={s.background} stroke={s.background} strokeWidth={2 * (DOT + PAD)} strokeLinejoin="round" strokeLinecap="round" />
        {ms.length > 1 && <path d={d} fill="none" stroke="#a3a5aa" strokeWidth={W * 0.2} strokeDasharray={`${W * 0.26} ${W * 0.32}`} strokeLinecap="round" />}
        {ms.map((m, i) => <circle key={i} cx={m.p.x} cy={m.p.y} r={DOT} fill={m.color} opacity={m.future ? 0.38 : 1} />)}
      </g>
    );
  }
  if (s.interchange === 'linked-rings') {
    // London: a white ring with a black outline on each line, joined by a black-edged white bar
    const R = W * 0.95, SW = W * 0.34;
    const hull = convexHull(marks.map((m) => m.p));
    const d = hull.length > 1 ? `M${hull.map((q) => `${q.x} ${q.y}`).join('L')}${hull.length > 2 ? 'Z' : ''}` : '';
    return (
      <g opacity={dim ? 0.15 : allFuture ? 0.45 : 1}>
        {d && <path d={d} fill="none" stroke={s.ink} strokeWidth={R * 1.1 + SW * 2} strokeLinejoin="round" strokeLinecap="round" />}
        {d && <path d={d} fill="none" stroke={s.background} strokeWidth={R * 1.1} strokeLinejoin="round" strokeLinecap="round" />}
        {marks.map((m, i) => <circle key={i} cx={m.p.x} cy={m.p.y} r={R} fill={s.background} stroke={s.ink} strokeWidth={SW} />)}
      </g>
    );
  }
  if (s.interchange === 'dots') {
    // Vignelli: black dots joined by a black line
    const R = W * 0.55;
    const hull = convexHull(marks.map((m) => m.p));
    const d = hull.length > 1 ? `M${hull.map((q) => `${q.x} ${q.y}`).join('L')}${hull.length > 2 ? 'Z' : ''}` : '';
    return (
      <g opacity={dim ? 0.15 : allFuture ? 0.45 : 1}>
        {d && <path d={d} fill="none" stroke={s.ink} strokeWidth={R * 0.9} strokeLinejoin="round" />}
        {marks.map((m, i) => <circle key={i} cx={m.p.x} cy={m.p.y} r={R} fill={s.ink} stroke={s.background} strokeWidth={W * 0.12} />)}
      </g>
    );
  }
  // one large ring around everything (Paris)
  const c = { x: marks.reduce((a, m) => a + m.p.x, 0) / marks.length, y: marks.reduce((a, m) => a + m.p.y, 0) / marks.length };
  const spreadR = Math.max(0, ...marks.map((m) => Math.hypot(m.p.x - c.x, m.p.y - c.y)));
  return (
    <circle cx={c.x} cy={c.y} r={W * 0.9 + spreadR} fill={s.background} stroke={s.ink} strokeWidth={W * 0.3} opacity={dim ? 0.15 : allFuture ? 0.45 : 1} />
  );
};

/** A station on one line. `side` = unit normal toward the label, for ticks. */
export const Stop: React.FC<{ mark: Mark; style: StyleSpec; side: P | null; code?: string; dim: boolean }> = ({ mark, style, side, code, dim }) => {
  const s = style, W = s.lineWidth, { p } = mark;
  const op = dim ? 0.15 : mark.future ? 0.45 : 1;
  switch (s.station) {
    case 'tick': {
      const n = side ?? (mark.dir ? { x: -mark.dir.y, y: mark.dir.x } : { x: 0, y: -1 });
      const L = W * 0.5 + s.stationSize;
      return <line x1={p.x} y1={p.y} x2={p.x + n.x * L} y2={p.y + n.y * L} stroke={mark.color} strokeWidth={W * 0.62} opacity={op} />;
    }
    case 'dot':
      return <circle cx={p.x} cy={p.y} r={s.stationSize} fill={s.ink} stroke={s.background} strokeWidth={W * 0.12} opacity={op} />;
    case 'ring':
      return <circle cx={p.x} cy={p.y} r={s.stationSize} fill={s.station === 'ring' && s.stationOutline ? '#ffffff' : s.background} stroke={s.stationOutline ?? mark.color} strokeWidth={s.stationOutline ? W * 0.22 : W * 0.32} opacity={op} />;
    case 'numring': {
      // Tokyo: a ring in the line colour round a white disc, letter over number
      const R = s.stationSize;
      const [letter, num] = code ? [code.replace(/\d+$/, ''), code.match(/\d+$/)?.[0] ?? ''] : ['', ''];
      return (
        <g opacity={op}>
          <circle cx={p.x} cy={p.y} r={R} fill="#ffffff" stroke={mark.color} strokeWidth={R * 0.45} />
          {code && <text x={p.x} y={p.y - R * 0.06} fontSize={R * 0.62} fontWeight={800} textAnchor="middle" fill="#232021" style={{ fontFamily: s.font }}>{letter}</text>}
          {code && <text x={p.x} y={p.y + R * 0.58} fontSize={R * 0.62} fontWeight={800} textAnchor="middle" fill="#232021" style={{ fontFamily: s.font }}>{num}</text>}
        </g>
      );
    }
    case 'code': {
      const h = s.stationSize * 2.2, w = h * 1.55;
      return (
        <g opacity={op}>
          <rect x={p.x - w / 2} y={p.y - h / 2} width={w} height={h} rx={h * 0.28} fill={s.background} stroke={mark.color} strokeWidth={W * 0.28} />
          {code && <text x={p.x} y={p.y + h * 0.17} fontSize={h * 0.48} fontWeight={800} textAnchor="middle" fill={s.ink} style={{ fontFamily: s.font }}>{code}</text>}
        </g>
      );
    }
    default:
      return <circle cx={p.x} cy={p.y} r={s.stationSize} fill={s.background} opacity={op} />;
  }
};

/** Line number badge beyond a terminus. */
export const Badge: React.FC<{ at: P; color: string; text: string; style: StyleSpec; future: boolean; size: number }> = ({ at, color, text, style, future, size }) => {
  if (style.terminusBadge === 'none') return null;
  const h = size, w = Math.max(h, h * 0.62 * text.length + h * 0.4);
  return (
    <g opacity={future ? 0.45 : 1}>
      <rect x={at.x - w / 2} y={at.y - h / 2} width={w} height={h} rx={style.terminusBadge === 'roundel' ? h / 2 : h * 0.18} fill={color} />
      <text x={at.x} y={at.y + h * 0.24} fontSize={h * 0.62} fontWeight={800} textAnchor="middle" fill="#fff" style={{ fontFamily: style.font }}>{text}</text>
    </g>
  );
};
