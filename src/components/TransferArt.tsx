import React from 'react';
import type { CarPosition, LevelMove } from '../core/types';

/**
 * Side view of a four-car CMRL train (Alstom Metropolis), front to the left,
 * the cars to board in green. "Middle" means the two centre cars.
 */
export const TrainOutline: React.FC<{ pos: CarPosition }> = ({ pos }) => {
  const on = pos === 'front' ? [0] : pos === 'rear' ? [3] : [1, 2];
  const W = 30, H = 15, G = 2;
  const car = (i: number) => {
    const x = i * (W + G);
    // cab cars: a raked windscreen on the outer end
    const d = i === 0
      ? `M${x + 7} 1 H${x + W - 1.5} Q${x + W} 1 ${x + W} 2.5 V${H - 1} H${x + 1.5} Q${x} ${H - 1} ${x} ${H - 2.5} V8 Q${x + 1} 2 ${x + 7} 1 Z`
      : i === 3
        ? `M${x} 2.5 Q${x} 1 ${x + 1.5} 1 H${x + W - 7} Q${x + W - 1} 2 ${x + W} 8 V${H - 2.5} Q${x + W} ${H - 1} ${x + W - 1.5} ${H - 1} H${x} Z`
        : `M${x} 2.5 Q${x} 1 ${x + 1.5} 1 H${x + W - 1.5} Q${x + W} 1 ${x + W} 2.5 V${H - 2.5} Q${x + W} ${H - 1} ${x + W - 1.5} ${H - 1} H${x + 1.5} Q${x} ${H - 1} ${x} ${H - 2.5} Z`;
    const doors = [0.2, 0.42, 0.64, 0.86].map((f) => x + f * W - 1.6);
    const lit = on.includes(i);
    return (
      <g key={i} className={lit ? 'car on' : 'car'}>
        <path d={d} className="body" />
        {i === 0 && <path d={`M${x + 1.4} 7.6 Q${x + 2.4} 3.2 ${x + 6.5} 2.6 V7.6 Z`} className="glass" />}
        {i === 3 && <path d={`M${x + W - 1.4} 7.6 Q${x + W - 2.4} 3.2 ${x + W - 6.5} 2.6 V7.6 Z`} className="glass" />}
        {doors.map((dx, k) => <rect key={k} x={dx} y={3.2} width={3.2} height={H - 5} rx={0.5} className="door" />)}
        <rect x={x + 1.5} y={10.8} width={W - 3} height={1.1} className="stripe" />
      </g>
    );
  };
  return (
    <svg className="train" viewBox={`-0.5 0 ${4 * W + 3 * G + 1} ${H + 1}`} width={84} height={12} aria-hidden>
      {[0, 1, 2, 3].map(car)}
    </svg>
  );
};

type Pt = [number, number];

/** Floors and the flights between them for one move, left to right (y grows down). */
const routeFor = (move: LevelMove): Pt[] =>
  move === 'up' ? [[4, 30], [17, 30], [39, 12], [52, 12]]
  : move === 'down' ? [[4, 12], [17, 12], [39, 30], [52, 30]]
  : move === 'walk' ? [[4, 30], [52, 30]]
  : [[3, 12], [10, 12], [20, 30], [36, 30], [46, 12], [53, 12]];

const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const pathD = (pts: Pt[]) => pts.map(([x, y], k) => `${k ? 'L' : 'M'}${x} ${y}`).join('');
const T = 3.6; // seconds per loop

/** Stairs: each sloped leg drawn as steps. */
const stairsD = (path: Pt[]) => path.slice(1).map(([x1, y1], k) => {
  const [x0, y0] = path[k];
  if (y0 === y1) return `M${x0} ${y0}H${x1}`;
  const n = 6, sx = (x1 - x0) / n, sy = (y1 - y0) / n;
  let d = `M${x0} ${y0}`;
  for (let j = 0; j < n; j++) d += sy < 0 ? `V${y0 + sy * (j + 1)}H${x0 + sx * (j + 1)}` : `H${x0 + sx * (j + 1)}V${y0 + sy * (j + 1)}`;
  return d;
}).join('');

/** The step-free route: level floors joined by a lift shaft halfway along each slope. */
const liftRoute = (path: Pt[]): Pt[] => {
  const out: Pt[] = [path[0]];
  for (let k = 1; k < path.length; k++) {
    const [px, py] = path[k - 1], [x, y] = path[k];
    if (py !== y) { const sx = (px + x) / 2; out.push([sx, py], [sx, y]); }
    out.push([x, y]);
  }
  return out;
};

/**
 * The traveller: a person in the colour of the line they are leaving, who turns to the
 * colour of the line they are changing to as they reach the other platform.
 */
const Rider: React.FC<{ route: Pt[]; from: string; to: string; chair?: boolean; still?: boolean }> = ({ route, from, to, chair, still }) => (
  <g>
    <animateMotion dur={`${T}s`} repeatCount="indefinite" calcMode="paced" path={pathD(route)} />
    <g color={from}>
      <animate attributeName="color" values={`${from};${from};${to};${to}`} keyTimes="0;0.78;0.88;1" dur={`${T}s`} repeatCount="indefinite" />
      {chair ? (
        <g className="rider chair">
          <circle cx={0.6} cy={-12.4} r={1.9} className="fill" />
          <path d="M0.4-9.6v4.4h4.2l1.6 3.4M0.4-7.8h-2.6" className="line" />
          <circle cx={-0.6} cy={-3.4} r={3.3} className="ring" />
        </g>
      ) : (
        <g className="rider">
          <circle cx={0} cy={-12.6} r={2} className="fill" />
          <path d="M0-9.8v5.2" className="line" />
          <path d="M0-8.6l-2.4 2.6M0-8.6l2.4 2.4" className="line thin" />
          <g>
            {!still && <animateTransform attributeName="transform" type="rotate" values="-14 0 -4.4;14 0 -4.4;-14 0 -4.4" dur="0.5s" repeatCount="indefinite" />}
            <path d="M0-4.6l-1.8 4.4" className="line" />
          </g>
          <g>
            {!still && <animateTransform attributeName="transform" type="rotate" values="14 0 -4.4;-14 0 -4.4;14 0 -4.4" dur="0.5s" repeatCount="indefinite" />}
            <path d="M0-4.6l1.8 4.4" className="line" />
          </g>
        </g>
      )}
    </g>
  </g>
);

const Panel: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <svg className="levelanim" viewBox="0 -4 56 40" width={84} height={60} role="img" aria-label={label}>
    <title>{label}</title>
    <rect x={0} y={-4} width={56} height={40} rx={9} className="panel" />
    {children}
  </svg>
);

/**
 * Three ways between levels, side by side, drawn like the app's icons (rounded strokes):
 * the stairs, the escalator, and the lift with a wheelchair user. On one level they all walk
 * or roll along. `from`/`to`: the colours of the lines left and joined.
 */
export const LevelAnim: React.FC<{ move: LevelMove; from: string; to: string }> = ({ move, from, to }) => {
  const path = routeFor(move);
  const lift = liftRoute(path);
  // where along the lift route (as a fraction of its length) each shaft is ridden, to move the car with the chair
  const total = lift.slice(1).reduce((a, p, k) => a + dist(lift[k], p), 0);
  let run = 0;
  const shafts: { x: number; y0: number; y1: number; t0: number; t1: number }[] = [];
  lift.slice(1).forEach((p, k) => {
    const a = lift[k], len = dist(a, p);
    if (a[0] === p[0]) shafts.push({ x: a[0], y0: a[1], y1: p[1], t0: run / total, t1: (run + len) / total });
    run += len;
  });
  const flights = path.slice(1).map((p, k) => [path[k], p] as [Pt, Pt]).filter(([a, b]) => a[1] !== b[1]);
  const street = move === 'down-up';
  return (
    <div className="levelanims">
      <Panel label="Stairs">
        {street && <path d="M2 33H54" className="street" />}
        <path d={stairsD(path)} className="floor" />
        <Rider route={path} from={from} to={to} />
      </Panel>
      {move !== 'walk' && (
        <Panel label="Escalator">
          {street && <path d="M2 33H54" className="street" />}
          {path.slice(1).map((p, k) => (path[k][1] === p[1] ? <path key={k} d={pathD([path[k], p])} className="floor" /> : null))}
          {flights.map(([a, b], k) => (
            <g key={k}>
              <path d={pathD([[a[0], a[1] + 2], [b[0], b[1] + 2]])} className="belt" />
              <path d={pathD([[a[0], a[1] + 2], [b[0], b[1] + 2]])} className="treads">
                <animate attributeName="stroke-dashoffset" values={a[1] > b[1] ? '0;-6' : '-6;0'} dur="0.6s" repeatCount="indefinite" />
              </path>
              <path d={pathD([[a[0] + 1, a[1] - 9], [b[0] - 1, b[1] - 9]])} className="handrail" />
            </g>
          ))}
          <Rider route={path} from={from} to={to} still />
        </Panel>
      )}
      <Panel label={move === 'walk' ? 'Step-free route' : 'Lift'}>
        {street && <path d="M2 33H54" className="street" />}
        {lift.slice(1).map((p, k) => (lift[k][1] === p[1] ? <path key={k} d={pathD([lift[k], p])} className="floor" /> : null))}
        {shafts.map((sh, k) => {
          const top = Math.min(sh.y0, sh.y1) - 15.5, bottom = Math.max(sh.y0, sh.y1) + 1.5;
          const t0 = Math.max(0.001, sh.t0), t1 = Math.min(0.999, sh.t1);
          return (
            <g key={k}>
              <rect x={sh.x - 7} y={top} width={14} height={bottom - top} rx={3} className="shaft" />
              <rect x={-6} y={-16} width={12} height={17} rx={2.5} className="car" transform={`translate(${sh.x} ${sh.y0})`}>
                <animateTransform attributeName="transform" type="translate" dur={`${T}s`} repeatCount="indefinite"
                  values={`${sh.x} ${sh.y0};${sh.x} ${sh.y0};${sh.x} ${sh.y1};${sh.x} ${sh.y1}`} keyTimes={`0;${t0};${t1};1`} />
              </rect>
            </g>
          );
        })}
        <Rider route={lift} from={from} to={to} chair />
      </Panel>
    </div>
  );
};
