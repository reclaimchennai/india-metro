import type { City3D, LngLat } from './data';

/**
 * Turns the 3D data into one interleaved vertex buffer, split into draw
 * ranges by pass. Everything is drawn in MapLibre's Mercator space, relative
 * to an origin near the network so float32 keeps centimetre precision.
 *
 * Sizes are given twice, in metres and in screen pixels; the shader takes the
 * larger, so the network stays readable zoomed out and true to scale close in.
 * Heights are in "levels" (1 = an elevated platform, -1 = an underground one),
 * scaled in the shader by the current level height.
 */

/** Floats per vertex: pos2 dir2 off4 z1 nrm3 col4 k1 (k: pixel sizes shrink when zoomed out). */
export const STRIDE = 17;

export interface Mesh {
  data: Float32Array;
  /** Below ground: tunnels, underground stations and their passages. */
  under: [number, number];
  /** The translucent ground. */
  ground: [number, number];
  /** Shadows of the viaducts on the street. */
  shadow: [number, number];
  /** Above ground: viaducts, at-grade track, stations, entrance pavilions. */
  over: [number, number];
  /** Viaduct piers, coarse to fine: draw the first piers[k] vertices for detail level k. */
  pierStart: number;
  piers: number[];
  origin: [number, number];
  /** Mercator units per metre at the origin. */
  m2: number;
  /** Label anchors: stations and entrances, in origin-relative Mercator + level. */
  anchors: Anchor[];
}

export interface Anchor {
  kind: 'station' | 'entrance';
  id: string;
  /** Entrance ref, e.g. "A1". */
  ref?: string;
  x: number;
  y: number;
  z: number;
  /** Interchange or terminus: placed before other names. */
  major?: boolean;
  stepFree?: boolean;
}

export interface Palette {
  ground: [number, number, number, number];
  shadow: [number, number, number, number];
  station: string;
  stationUnder: string;
  pier: string;
  pavilion: string;
  passage: string;
  /** Mix toward this colour for lines not yet open. */
  faded: string;
}

const LEVEL_M = 14; // metres per level, for the real-scale end of the zoom range
export { LEVEL_M };

const hex = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
};
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export const merc = (p: LngLat): [number, number] => [
  (p[0] + 180) / 360,
  (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (p[1] * Math.PI) / 360))) / 360,
];

class Buf {
  a = new Float32Array(1 << 16);
  n = 0; // floats
  /** 1 while adding things whose pixel size shrinks zoomed out (stations, entrances, piers). */
  k = 0;
  get verts() { return this.n / STRIDE; }
  v(x: number, y: number, dx: number, dy: number, am: number, apx: number, sm: number, spx: number, z: number, nx: number, ny: number, nz: number, c: [number, number, number], alpha = 1) {
    if (this.n + STRIDE > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    const a = this.a, i = this.n;
    a[i] = x; a[i + 1] = y; a[i + 2] = dx; a[i + 3] = dy;
    a[i + 4] = am; a[i + 5] = apx; a[i + 6] = sm; a[i + 7] = spx;
    a[i + 8] = z; a[i + 9] = nx; a[i + 10] = ny; a[i + 11] = nz;
    a[i + 12] = c[0]; a[i + 13] = c[1]; a[i + 14] = c[2]; a[i + 15] = alpha; a[i + 16] = this.k;
    this.n += STRIDE;
  }
}

type V2 = [number, number];
type Size = [number, number]; // [metres, px]

/**
 * A box around centre c, oriented along unit dir (Mercator, y down):
 * half length / half width as [metres, px], from z0 to z1 levels. No bottom face.
 */
function box(b: Buf, c: V2, d: V2, hl: Size, hw: Size, z0: number, z1: number, col: [number, number, number], top?: [number, number, number], alpha = 1) {
  const k0 = b.k; b.k = 1;
  const corner = (sa: number, ss: number, z: number, nx: number, ny: number, nz: number, cc: [number, number, number]) =>
    b.v(c[0], c[1], d[0], d[1], sa * hl[0], sa * hl[1], ss * hw[0], ss * hw[1], z, nx, ny, nz, cc, alpha);
  const quad = (p: [number, number, number][], n: [number, number, number], cc: [number, number, number]) => {
    for (const k of [0, 1, 2, 0, 2, 3]) corner(p[k][0], p[k][1], p[k][2], n[0], n[1], n[2], cc);
  };
  const t = top ?? col;
  quad([[-1, -1, z1], [1, -1, z1], [1, 1, z1], [-1, 1, z1]], [0, 0, 1], t);
  quad([[-1, 1, z0], [1, 1, z0], [1, 1, z1], [-1, 1, z1]], [0, 1, 0], col);
  quad([[-1, -1, z0], [1, -1, z0], [1, -1, z1], [-1, -1, z1]], [0, -1, 0], col);
  quad([[1, -1, z0], [1, 1, z0], [1, 1, z1], [1, -1, z1]], [1, 0, 0], col);
  quad([[-1, -1, z0], [-1, 1, z0], [-1, 1, z1], [-1, -1, z1]], [-1, 0, 0], col);
  b.k = k0;
}

/**
 * A strip along points p (Mercator) with per-vertex height z (levels): a top
 * face at z+top, and side walls down to bottom(z) when walls is set.
 */
function strip(b: Buf, p: V2[], z: number[], hw: Size, top: number, bottom: ((z: number) => number) | null, col: [number, number, number], alpha = 1, topCol?: [number, number, number]) {
  const n = p.length;
  if (n < 2) return;
  // miter directions and lengths
  const dirs: V2[] = [], k: number[] = [];
  const seg = (i: number): V2 => { const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; };
  for (let i = 0; i < n; i++) {
    const a = seg(Math.max(0, i - 1)), c = seg(Math.min(n - 2, i));
    let mx = a[0] + c[0], my = a[1] + c[1];
    const L = Math.hypot(mx, my);
    if (L < 1e-6) { mx = c[0]; my = c[1]; } else { mx /= L; my /= L; }
    dirs.push([mx, my]);
    const cos = mx * c[0] + my * c[1];
    k.push(Math.min(2.2, 1 / Math.max(0.45, cos)));
  }
  const tc = topCol ?? col;
  const vert = (i: number, s: number, zz: number, nx: number, ny: number, nz: number, cc: [number, number, number]) =>
    b.v(p[i][0], p[i][1], dirs[i][0], dirs[i][1], 0, 0, s * hw[0] * k[i], s * hw[1] * k[i], zz, nx, ny, nz, cc, alpha);
  for (let i = 0; i + 1 < n; i++) {
    const j = i + 1;
    // top
    vert(i, -1, z[i] + top, 0, 0, 1, tc); vert(j, -1, z[j] + top, 0, 0, 1, tc); vert(j, 1, z[j] + top, 0, 0, 1, tc);
    vert(i, -1, z[i] + top, 0, 0, 1, tc); vert(j, 1, z[j] + top, 0, 0, 1, tc); vert(i, 1, z[i] + top, 0, 0, 1, tc);
    if (!bottom) continue;
    for (const s of [-1, 1]) {
      const bi = bottom(z[i]), bj = bottom(z[j]);
      vert(i, s, bi, 0, s, 0, col); vert(j, s, bj, 0, s, 0, col); vert(j, s, z[j] + top, 0, s, 0, col);
      vert(i, s, bi, 0, s, 0, col); vert(j, s, z[j] + top, 0, s, 0, col); vert(i, s, z[i] + top, 0, s, 0, col);
    }
  }
}

const RAMP_M = 420; // tunnel portals and viaduct ramps blend over this distance
const TRACK_HW: Size = [5, 3.4];
const ST_HL: Size = [72, 11];
const ST_HW: Size = [12, 6.5];

/** Open today, from the app's date-aware statuses (the data file's status is as of its build). */
export type SegOpen = (line: string, a: string, b: string) => boolean;

export function buildMesh(d: City3D, dark: boolean, pal: Palette, showFuture: boolean, segOpen?: SegOpen): Mesh {
  const isOpen = (line: string, s: { a: string; b: string; status: string }) => (segOpen ? segOpen(line, s.a, s.b) : s.status === 'open');
  const lls = d.stations.map((s) => s.p);
  const lon0 = lls.reduce((a, p) => a + p[0], 0) / lls.length, lat0 = lls.reduce((a, p) => a + p[1], 0) / lls.length;
  const o = merc([lon0, lat0]);
  const m2 = 1 / (40075016.686 * Math.cos((lat0 * Math.PI) / 180));
  const KX = 111320 * Math.cos((lat0 * Math.PI) / 180), KY = 110540;
  const P = (p: LngLat): V2 => { const q = merc(p); return [q[0] - o[0], q[1] - o[1]]; };

  const under = new Buf(), over = new Buf(), shadow = new Buf(), ground = new Buf();
  const pierB: Buf[] = [new Buf(), new Buf(), new Buf(), new Buf()];
  const fadedC = hex(pal.faded);
  const pierC = hex(pal.pier), stC = hex(pal.station), stUC = hex(pal.stationUnder), pavC = hex(pal.pavilion), pasC = hex(pal.passage);

  for (const line of d.lines) {
    const base = hex(dark && line.colorDark ? line.colorDark : line.color);
    for (const s of line.segs) {
      const open = isOpen(line.id, s);
      if (!open && !showFuture) continue;
      const col = open ? base : mix(base, fadedC, 0.7);
      // lines not yet open: thin, no piers or shadows, so they never read as tunnels
      const hw: Size = open ? TRACK_HW : [TRACK_HW[0] * 0.5, TRACK_HW[1] * 0.5];
      // metres along, densified near level changes so ramps are smooth
      const pts: LngLat[] = [], lv: number[] = [];
      const changes: number[] = [];
      const cum = [0];
      for (let i = 1; i < s.pts.length; i++) cum.push(cum[i - 1] + Math.hypot((s.pts[i][0] - s.pts[i - 1][0]) * KX, (s.pts[i][1] - s.pts[i - 1][1]) * KY));
      for (let i = 1; i + 1 < s.pts.length; i++) if (s.lvl[i] !== s.lvl[i - 1]) changes.push(cum[i]);
      const nearChange = (a: number, b: number) => changes.some((c) => c > a - RAMP_M && c < b + RAMP_M);
      for (let i = 0; i + 1 < s.pts.length; i++) {
        const L = cum[i + 1] - cum[i];
        const steps = nearChange(cum[i], cum[i + 1]) ? Math.max(1, Math.ceil(L / 25)) : 1;
        for (let k = 0; k < steps; k++) {
          const u = k / steps;
          pts.push([s.pts[i][0] + (s.pts[i + 1][0] - s.pts[i][0]) * u, s.pts[i][1] + (s.pts[i + 1][1] - s.pts[i][1]) * u]);
          lv.push(cum[i] + L * u);
        }
      }
      pts.push(s.pts[s.pts.length - 1]); lv.push(cum[cum.length - 1]);
      // box-filtered level: the step function of edge levels averaged over RAMP_M
      const total = cum[cum.length - 1];
      const F = (x: number): number => { // integral of level from 0 to x, levels held beyond the ends
        if (x <= 0) return x * s.lvl[0];
        if (x >= total) return F2[F2.length - 1] + (x - total) * s.lvl[s.lvl.length - 2 >= 0 ? s.lvl.length - 2 : 0];
        let i = 0; while (i + 1 < cum.length && cum[i + 1] < x) i++;
        return F2[i] + (x - cum[i]) * s.lvl[i];
      };
      const F2 = [0];
      for (let i = 1; i < cum.length; i++) F2.push(F2[i - 1] + (cum[i] - cum[i - 1]) * s.lvl[i - 1]);
      const R = Math.min(RAMP_M, Math.max(total, 1));
      const z = lv.map((x) => (changes.length ? (F(x + R / 2) - F(x - R / 2)) / R : s.lvl[0]));
      const mp = pts.map(P);
      // split into runs by style
      const kind = (zz: number) => (zz < -0.12 ? 'u' : zz > 0.12 ? 'e' : 'g');
      const ek = mp.slice(1).map((_, i) => kind((z[i] + z[i + 1]) / 2));
      for (let i = 0; i < ek.length;) {
        let j = i;
        while (j + 1 < ek.length && ek[j + 1] === ek[i]) j++;
        const run = mp.slice(i, j + 2), rz = z.slice(i, j + 2);
        if (ek[i] === 'u') {
          strip(under, run, rz, hw, 0.08, (zz) => zz - 0.08, col);
          // the tunnel's trace on the street: a dashed line in the line colour, like a map's underground section
          if (open) {
            const along = lv.slice(i, j + 2);
            for (let d0 = along[0] + 12; d0 < along[along.length - 1]; d0 += 70) {
              const d1 = Math.min(d0 + 38, along[along.length - 1]);
              const at = (dd: number): V2 => {
                let q = 0; while (q + 2 < along.length && along[q + 1] < dd) q++;
                const u = (dd - along[q]) / (along[q + 1] - along[q] || 1);
                return [run[q][0] + (run[q + 1][0] - run[q][0]) * u, run[q][1] + (run[q + 1][1] - run[q][1]) * u];
              };
              strip(shadow, [at(d0), at((d0 + d1) / 2), at(d1)], [0, 0, 0], [1.6, 1.25], 0, null, col, 0.9);
            }
          }
        } else if (ek[i] === 'e') {
          strip(over, run, rz, hw, open ? 0.07 : 0.1, (zz) => (zz < 0.42 ? 0 : zz - 0.1), col); // not-yet-open lines ride just above any shared viaduct
          if (open) strip(shadow, run, run.map(() => 0), [hw[0] * 1.5, hw[1] * 1.6], 0, null, [0, 0, 0], pal.shadow[3]);
        } else {
          strip(over, run, rz.map((zz) => Math.max(zz, 0) + 0.015), hw, 0, null, col);
        }
        i = j + 1;
      }
      // piers every 40 m under the viaduct, coarse ones first
      if (open) {
        let next = 20, k = 0;
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = lv[i], b = lv[i + 1];
          while (next < b) {
            const u = (next - a) / (b - a || 1);
            const zz = z[i] + (z[i + 1] - z[i]) * u;
            if (zz > 0.45) {
              const c: V2 = [mp[i][0] + (mp[i + 1][0] - mp[i][0]) * u, mp[i][1] + (mp[i + 1][1] - mp[i][1]) * u];
              const dx = mp[i + 1][0] - mp[i][0], dy = mp[i + 1][1] - mp[i][1], L = Math.hypot(dx, dy) || 1;
              const rank = k % 8 === 0 ? 0 : k % 4 === 0 ? 1 : k % 2 === 0 ? 2 : 3;
              box(pierB[rank], c, [dx / L, dy / L], [1.4, 0.9], [2.4, 1.6], 0, zz - 0.1, pierC);
            }
            next += 40; k++;
          }
        }
      }
    }
  }

  // stations, entrances, passages
  const anchors: Anchor[] = [];
  const lineCount = new Map<string, number>();
  for (const l of d.lines) for (const s of l.segs) for (const id of [s.a, s.b]) lineCount.set(id, (lineCount.get(id) ?? 0) + 1);
  for (const st of d.stations) {
    const openish = d.lines.some((l) => l.segs.some((s) => (s.a === st.id || s.b === st.id) && (showFuture || isOpen(l.id, s))));
    if (!openish) continue;
    const c = P(st.p);
    const br = (st.bearing * Math.PI) / 180;
    const dir: V2 = [Math.cos(br), -Math.sin(br)];
    const und = st.lvl < 0;
    const zc0 = und ? -1.24 : st.lvl > 0 ? 0.62 : 0, zc1 = und ? -0.6 : st.lvl > 0 ? 1.22 : 0.34;
    box(und ? under : over, c, dir, ST_HL, ST_HW, zc0, zc1, und ? stUC : stC);
    const conc = und ? -0.62 : st.lvl > 0 ? 0.64 : 0.02;
    anchors.push({ kind: 'station', id: st.id, x: c[0], y: c[1], z: und ? 0.05 : zc1, major: st.lines.length > 1 || (lineCount.get(st.id) ?? 0) < 2 });
    for (const e of st.entrances) {
      const ep = P(e.p);
      // nearest point on the station box, in the box's metric frame
      const dxm = (e.p[0] - st.p[0]) * KX, dym = (e.p[1] - st.p[1]) * KY;
      const ux = Math.cos(br), uy = Math.sin(br);
      const along = Math.max(-ST_HL[0] * 0.9, Math.min(ST_HL[0] * 0.9, dxm * ux + dym * uy));
      const side = Math.max(-ST_HW[0], Math.min(ST_HW[0], -dxm * uy + dym * ux));
      const tx = st.p[0] + (along * ux - side * uy) / KX, ty = st.p[1] + (along * uy + side * ux) / KY;
      const tp = P([tx, ty]);
      const pb = und ? under : over; pb.k = 1;
      if (Math.hypot(dxm, dym) > 6) strip(pb, [ep, tp], [0, conc], [1.8, 1.1], 0.04, (zz) => zz - 0.04, pasC);
      pb.k = 0;
      const ed = Math.hypot(tp[0] - ep[0], tp[1] - ep[1]) || 1;
      box(over, ep, [(tp[0] - ep[0]) / ed, (tp[1] - ep[1]) / ed], [4, 2.6], [3, 2.1], 0, 0.2, pavC, mix(pavC, [1, 1, 1], dark ? 0.08 : 0.22));
      anchors.push({ kind: 'entrance', id: st.id, ref: e.ref, x: ep[0], y: ep[1], z: 0.2, stepFree: e.stepFree });
    }
  }

  // the ground: a translucent plane over everything below the street
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of lls) { const q = P(p); x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
  const pad = 60000 * m2;
  const gc = pal.ground;
  const gq: V2[] = [[x0 - pad, y0 - pad], [x1 + pad, y0 - pad], [x1 + pad, y1 + pad], [x0 - pad, y1 + pad]];
  for (const k of [0, 1, 2, 0, 2, 3]) ground.v(gq[k][0], gq[k][1], 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, [gc[0], gc[1], gc[2]], gc[3]);

  // concatenate
  const parts = [under, ground, shadow, over, ...pierB];
  const total = parts.reduce((a, b) => a + b.n, 0);
  const data = new Float32Array(total);
  let off = 0;
  const ranges: [number, number][] = [];
  for (const b of parts) { data.set(b.a.subarray(0, b.n), off); ranges.push([off / STRIDE, b.verts]); off += b.n; }
  const pierStart = ranges[4][0];
  const piers: number[] = [];
  let acc = 0;
  for (let r = 0; r < 4; r++) { acc += ranges[4 + r][1]; piers.push(acc); }
  return { data, under: ranges[0], ground: ranges[1], shadow: ranges[2], over: ranges[3], pierStart, piers, origin: o, m2, anchors };
}
