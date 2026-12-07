import type { LabelDir } from './types';
import type { P } from './layout';
import { type Rect, rectsOverlap, segHitsRect, textInkEm, textWidth100 } from './geometry';

/**
 * Greedy label placement. Items are placed in priority order; each tries the
 * eight positions around its anchor (preferred sides first) and takes the
 * cheapest one that overlaps no placed label or station mark. Crossing a line
 * costs extra; labels that cannot be placed cleanly are dropped (unless `must`).
 */

export interface LabelItem {
  id: string;
  anchor: P;
  text: string;
  /** Font size in screen px. */
  px: number;
  weight: number;
  /** Lower = placed first. */
  prio: number;
  /** Clearance from the anchor (mark radius), map units. */
  clear: number;
  prefer: LabelDir[];
  /** Neighbour along the line; matching its side is slightly preferred. */
  prev?: string;
  /** Second-language line under the name (smaller, softer). */
  sub?: string;
  /** Size of the second line relative to the name (default 0.78). */
  subK?: number;
  /** Pictograms after the name (ids drawn by the renderer), each one em wide. */
  icons?: string[];
  /** A picture instead of text: fixed screen-pixel box. */
  box?: { w: number; h: number };
  /** Never cross a line (pictures). */
  strict?: boolean;
  /** Optional item (route numbers): left out rather than laid over a landmark picture. */
  yields?: boolean;
  /** Placed on its first preferred side whatever it covers (a side chosen by hand in the builder). */
  fixed?: boolean;
  /**
   * Never left out (posters name every station): if no clean spot exists, the name steps further
   * out, then sets a little smaller, then may cross a line, and at worst takes the least-bad spot.
   */
  must?: boolean;
}

export interface PlacedLabel {
  id: string;
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  size: number;
  dir: LabelDir;
  /** Baseline and size of the second-language line, if any. */
  y2?: number;
  subSize?: number;
  /** Footprint in map units (tap target, picture frame). */
  rect: Rect;
  /** Where the pictogram run starts, and its em size. */
  iconX?: number;
  iconSize?: number;
  /** A long name set on two lines (posters, crowded spots): the lines, and their line heights. */
  wrap?: { lines: string[]; subLines?: string[]; lh: number; slh: number };
  /** No clean spot existed: this name lies on another (posters shrink their names until none does). */
  forced?: boolean;
  /** A thin line from the station to a name set further out (posters, crowded spots). */
  leader?: { x1: number; y1: number; x2: number; y2: number };
}

export interface Obstacles {
  segments: [P, P][];
  /** Half the stroke width of lines, map units. */
  lineHalf: number;
  marks: { p: P; r: number; id: string }[];
  /** Areas labels may cover at a cost (map art). */
  soft?: Rect[];
}

const ALL: LabelDir[] = ['e', 'w', 'n', 's', 'ne', 'nw', 'se', 'sw'];

const rectFor = (a: P, dir: LabelDir, w: number, h: number, g: number): Rect => {
  const d = g * 0.72;
  switch (dir) {
    case 'e': return { x0: a.x + g, y0: a.y - h / 2, x1: a.x + g + w, y1: a.y + h / 2 };
    case 'w': return { x0: a.x - g - w, y0: a.y - h / 2, x1: a.x - g, y1: a.y + h / 2 };
    case 'n': return { x0: a.x - w / 2, y0: a.y - g - h, x1: a.x + w / 2, y1: a.y - g };
    case 's': return { x0: a.x - w / 2, y0: a.y + g, x1: a.x + w / 2, y1: a.y + g + h };
    case 'ne': return { x0: a.x + d, y0: a.y - d - h, x1: a.x + d + w, y1: a.y - d };
    case 'nw': return { x0: a.x - d - w, y0: a.y - d - h, x1: a.x - d, y1: a.y - d };
    case 'se': return { x0: a.x + d, y0: a.y + d, x1: a.x + d + w, y1: a.y + d + h };
    case 'sw': return { x0: a.x - d - w, y0: a.y + d, x1: a.x - d, y1: a.y + d + h };
  }
};

/** Preferred sides for a station given the local direction of its line. */
export const sidesFor = (dir: P | null, hint?: LabelDir): LabelDir[] => {
  let base: LabelDir[];
  if (!dir) base = ['e', 'w', 'n', 's', 'ne', 'se', 'nw', 'sw'];
  else {
    const ax = Math.abs(dir.x), ay = Math.abs(dir.y);
    if (ax > ay * 2) base = ['n', 's', 'ne', 'se', 'nw', 'sw', 'e', 'w'];
    else if (ay > ax * 2) base = ['e', 'w', 'ne', 'se', 'nw', 'sw', 'n', 's'];
    else if (dir.x * dir.y > 0) base = ['ne', 'sw', 'e', 'w', 'n', 's', 'se', 'nw'];
    else base = ['nw', 'se', 'e', 'w', 'n', 's', 'ne', 'sw'];
  }
  return hint ? [hint, ...base.filter((d) => d !== hint)] : base;
};

/**
 * Boxes bucketed on a coarse grid: `near` visits each box whose cells meet a query rect once.
 * Only narrows down what gets tested exactly, so the placement is the same as testing them all.
 */
class Buckets<T> {
  private cells = new Map<number, number[]>();
  readonly items: T[] = [];
  private seen: number[] = [];
  private q = 0;
  constructor(private cell: number) {}
  private span(r: Rect) {
    const c = this.cell;
    return [Math.floor(r.x0 / c), Math.floor(r.x1 / c), Math.floor(r.y0 / c), Math.floor(r.y1 / c)];
  }
  add(item: T, r: Rect) {
    const i = this.items.length;
    this.items.push(item); this.seen.push(0);
    const [x0, x1, y0, y1] = this.span(r);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
      const k = (gx + 1e5) * 2e5 + (gy + 1e5);
      const cell = this.cells.get(k);
      if (cell) cell.push(i); else this.cells.set(k, [i]);
    }
  }
  /** Calls `fn` for each box that may meet `r`; stops early when it returns true (and returns true). */
  near(r: Rect, fn: (item: T) => boolean | void): boolean {
    const q = ++this.q;
    const [x0, x1, y0, y1] = this.span(r);
    for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
      const cell = this.cells.get((gx + 1e5) * 2e5 + (gy + 1e5));
      if (!cell) continue;
      for (const i of cell) {
        if (this.seen[i] === q) continue;
        this.seen[i] = q;
        if (fn(this.items[i])) return true;
      }
    }
    return false;
  }
}

export const placeLabels = (items: LabelItem[], obs: Obstacles, scale: number): PlacedLabel[] => {
  const placed: { rect: Rect; dir: LabelDir; id: string }[] = [];
  /** Leader lines already drawn: names keep off them. */
  const leaders: [P, P][] = [];
  const byId = new Map<string, LabelDir>();
  const out: PlacedLabel[] = [];
  const sorted = [...items].sort((a, b) => a.prio - b.prio);

  // Coarse spatial buckets for lines, station marks and names already placed.
  const CELL = 120;
  const segGrid = new Buckets<[P, P]>(CELL);
  const segSeen = new Set<[P, P]>();
  for (const s of obs.segments) {
    if (segSeen.has(s)) continue;
    segSeen.add(s);
    segGrid.add(s, { x0: Math.min(s[0].x, s[1].x), y0: Math.min(s[0].y, s[1].y), x1: Math.max(s[0].x, s[1].x), y1: Math.max(s[0].y, s[1].y) });
  }
  /** How many lines cross `r`. */
  const lineHits = (r: Rect) => {
    let n = 0;
    segGrid.near(r, (s) => { if (segHitsRect(s[0], s[1], r)) n++; });
    return n;
  };
  const markGrid = new Buckets<{ id: string; r: Rect }>(CELL);
  for (const m of obs.marks) {
    const r = { x0: m.p.x - m.r, y0: m.p.y - m.r, x1: m.p.x + m.r, y1: m.p.y + m.r };
    markGrid.add({ id: m.id, r }, r);
  }
  const placedGrid = new Buckets<Rect>(CELL);

  for (const it of sorted) {
    let size = it.px / scale;
    let subSize = size * (it.subK ?? 0.78);
    let textW = it.box ? it.box.w / scale : Math.max((textWidth100(it.text, it.weight) / 100) * size,
      it.sub ? (textWidth100(it.sub, 500) / 100) * subSize * 1.08 : 0);
    const nIcons = it.icons?.length ?? 0;
    let iconsW = nIcons ? size * 0.3 + nIcons * size * 1.08 : 0;
    let w = textW + iconsW;
    let h1 = it.box ? it.box.h / scale : size * 1.1;
    /** Where the baseline sits in the name's first line, as a share of its height (0.78 of 1.1 em). */
    let base1 = 0.78;
    /** Letters overhanging the start and the end of the text (Nastaliq), in map units. */
    let overL = 0, overR = 0;
    if (!it.box && it.text) {
      // a script whose letters reach far beyond the 1.1 em line (Urdu's Nastaliq) gets a box as big as its ink
      const ink = textInkEm(it.text, it.weight);
      const em = (ink.asc + ink.desc) * 1.06;
      if (em > 1.45) {
        h1 = size * em; base1 = (ink.asc * 1.03) / em;
        overL = ink.left * size; overR = ink.right * size;
        textW += overL + overR; w = textW + iconsW;
      }
    }
    let h = it.sub ? h1 + subSize * 1.12 : h1;
    const g = it.clear + (it.box ? 2 / scale : size * 0.32);
    const pad = size * 0.12;
    const prevDir = it.prev ? byId.get(it.prev) : undefined;
    let best: { rect: Rect; dir: LabelDir; score: number } | null = null;

    const dirs = it.fixed ? [it.prefer[0]] : [...it.prefer, ...ALL.filter((d) => !it.prefer.includes(d))];
    const gaps = it.box ? [g, g + 12 / scale, g + 26 / scale, g + 40 / scale] : [g];
    // A name may step a little further out rather than cover a landmark picture.
    const clearGaps = it.box || !obs.soft?.length ? gaps : [g, g + size * 0.7, g + size * 1.4];
    // First pass keeps clear of landmark pictures; only if nothing fits may a name cover one.
    for (let pass = 0; pass < (it.yields ? 1 : 2) && !best; pass++) {
      const order = (pass === 0 ? clearGaps : gaps).flatMap((gap) => dirs.map((dir) => ({ dir, gap })));
      for (let k = 0; k < order.length; k++) {
      const { dir, gap } = order[k];
      const rect = rectFor(it.anchor, dir, w, h, gap);
      if (!it.fixed && placedGrid.near({ x0: rect.x0 - pad, y0: rect.y0 - pad, x1: rect.x1 + pad, y1: rect.y1 + pad }, (pr) => rectsOverlap(pr, rect, pad))) continue;
      if (!it.fixed && leaders.some(([u, v]) => segHitsRect(u, v, rect))) continue;
      if (!it.fixed && markGrid.near(rect, (m) => m.id !== it.id && rectsOverlap(rect, m.r))) continue;
      const inflated = { x0: rect.x0 - obs.lineHalf, y0: rect.y0 - obs.lineHalf, x1: rect.x1 + obs.lineHalf, y1: rect.y1 + obs.lineHalf };
      const hits = lineHits(inflated);
      if (hits > (it.strict ? 0 : 1) && !it.fixed) continue;
      let soft = 0;
      for (const r of obs.soft ?? []) if (rectsOverlap(r, rect, 0)) soft++;
      if (pass === 0 && soft > 0) continue;
      const score = k + hits * 12 + soft * 14 - (prevDir === dir ? 0.6 : 0);
      if (!best || score < best.score) best = { rect, dir, score };
      if (k === 0 && hits === 0) break;
      }
    }
    let dropSub = false;
    let leaderFar = false;
    let forced = false;
    let wrapped: PlacedLabel['wrap'];
    if (!best && it.must && !it.box) {
      // Every station is named, as on printed maps: further out, smaller, across a line or two
      // (names carry a halo), then without the second-language line; never on another name
      // unless nothing else exists.
      const base = { size, subSize, textW, iconsW, h1 };
      const enW = (textWidth100(it.text, it.weight) / 100) * base.size;
      const twoLines = (t: string, wt: number): string[] | null => {
        const words = t.split(' ');
        if (words.length < 2) return null;
        let best: string[] | null = null, bw = Infinity;
        for (let i = 1; i < words.length; i++) {
          const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
          const m = Math.max(textWidth100(a, wt), textWidth100(b, wt));
          if (m < bw) { bw = m; best = [a, b]; }
        }
        return best;
      };
      // (route numbers stay on one line: their bus mark follows the text)
      const enLines = it.icons?.includes('bus') ? null : twoLines(it.text, it.weight);
      const subLines = it.sub ? twoLines(it.sub, 500) ?? [it.sub] : undefined;
      const tries: { k: number; sub: boolean; far: boolean; cross?: boolean; wrap?: boolean }[] = [
        // a long name first tries two lines (Moscow: Новые / Черёмушки), at full size, then a little smaller
        ...(enLines ? [1, 0.88].map((k) => ({ k, sub: !!it.sub, far: false, wrap: true })) : []),
        ...[1, 0.88, 0.76, 0.66].map((k) => ({ k, sub: !!it.sub, far: false })), ...(it.sub ? [0.76, 0.66].map((k) => ({ k, sub: false, far: false })) : []),
        // (a name always sits beside its own stop: no leader lines — the poster's layout makes the room)
        // then across a line (the halo keeps it readable), near or on a leader, but never on a name
        ...[0.76, 0.66].map((k) => ({ k, sub: !!it.sub, far: false, cross: true })), ...(it.sub ? [{ k: 0.66, sub: false, far: false, cross: true }] : []),
      ];
      let worst: { rect: Rect; dir: LabelDir; score: number; k: number; sub: boolean; far?: boolean; wrap?: boolean } | null = null;
      for (const tr of tries) {
        const { k } = tr;
        const sz = base.size * k;
        const wrapW = tr.wrap && enLines ? Math.max(...enLines.map((ln) => textWidth100(ln, it.weight) / 100 * base.size),
          ...(tr.sub && subLines ? subLines.map((ln) => textWidth100(ln, 500) / 100 * base.subSize * 1.08) : [0])) : 0;
        const w2 = ((tr.wrap ? wrapW : tr.sub ? base.textW : enW) + base.iconsW) * k;
        const h2 = tr.wrap
          ? base.h1 * k * 2 + (tr.sub && subLines ? base.subSize * k * 1.12 * subLines.length : 0)
          : tr.sub ? base.h1 * k + base.subSize * k * 1.12 : base.h1 * k;
        const g2 = it.clear + sz * 0.32;
        // a name stays next to its station: a stray name is as confusing as a missing one
        const gaps2 = tr.far ? [g2 + sz * 2.2, g2 + sz * 3.2, g2 + sz * 4.4, g2 + sz * 5.8, g2 + sz * 7.5, g2 + sz * 9.5] : [g2, g2 + sz * 0.7, g2 + sz * 1.4];
        let found: { rect: Rect; dir: LabelDir; score: number } | null = null;
        // on a leader, a name may also slide along its side, so crowded places have more spots
        const slides: [number, number][] = tr.far ? [[0, 0], [w2 * 0.5, 0], [-w2 * 0.5, 0], [0, h2], [0, -h2]] : [[0, 0]];
        for (let gi = 0; gi < gaps2.length; gi++) for (let di = 0; di < dirs.length; di++) for (const [sx, sy] of slides) {
          const gap = gaps2[gi], dir = dirs[di];
          const r0 = rectFor(it.anchor, dir, w2, h2, gap);
          const rect = { x0: r0.x0 + sx, y0: r0.y0 + sy, x1: r0.x1 + sx, y1: r0.y1 + sy };
          const over = placed.filter((p) => rectsOverlap(p.rect, rect, sz * 0.06)).length;
          const onMark = obs.marks.filter((m) => m.id !== it.id && rectsOverlap(rect, { x0: m.p.x - m.r, y0: m.p.y - m.r, x1: m.p.x + m.r, y1: m.p.y + m.r })).length;
          const inflated = { x0: rect.x0 - obs.lineHalf, y0: rect.y0 - obs.lineHalf, x1: rect.x1 + obs.lineHalf, y1: rect.y1 + obs.lineHalf };
          const hits = lineHits(inflated);
          const score = gi * 3 + di * 0.3 + hits * 6 + over * 400 + onMark * 150;
          // a leader line may not cut through another name either
          if (tr.far) {
            const nx = Math.max(rect.x0, Math.min(it.anchor.x, rect.x1)), ny = Math.max(rect.y0, Math.min(it.anchor.y, rect.y1));
            if (placed.some((p) => segHitsRect(it.anchor, { x: nx, y: ny }, p.rect))) continue;
          }
          if (leaders.some(([u, v]) => segHitsRect(u, v, rect))) continue;
          let softHit = 0;
          for (const sr of obs.soft ?? []) if (rectsOverlap(sr, rect, 0)) softHit++;
          // nothing under a name: no line, no other name, no station, no picture (Moscow map)
          if (!over && !onMark && softHit <= (tr.cross ? 1 : 0) && hits <= (tr.cross ? 3 : 0) && (!found || score < found.score)) found = { rect, dir, score };
          const sc = score + (1 - k) * 30 + (tr.sub ? 0 : 25) + (tr.far ? 40 : 0);
          if (!worst || sc < worst.score) worst = { rect, dir, score: sc, k, sub: tr.sub, far: tr.far, wrap: tr.wrap };
        }
        if (found) { worst = { rect: found.rect, dir: found.dir, score: found.score, k, sub: tr.sub, far: tr.far, wrap: tr.wrap }; break; }
      }
      const pick = worst as { rect: Rect; dir: LabelDir; score: number; k: number; sub: boolean; far?: boolean; wrap?: boolean } | null;
      if (pick) {
        leaderFar = !!pick.far;
        forced = placed.some((p) => rectsOverlap(p.rect, pick.rect, 0));
        if (pick.far) leaders.push([it.anchor, { x: Math.max(pick.rect.x0, Math.min(it.anchor.x, pick.rect.x1)), y: Math.max(pick.rect.y0, Math.min(it.anchor.y, pick.rect.y1)) }]);
        best = { rect: pick.rect, dir: pick.dir, score: pick.score };
        dropSub = !pick.sub && !!it.sub;
        size = base.size * pick.k; subSize = base.subSize * pick.k; iconsW = base.iconsW * pick.k;
        textW = (dropSub ? enW : base.textW) * pick.k;
        w = textW + iconsW; h1 = base.h1 * pick.k; h = dropSub ? h1 : it.sub ? h1 + subSize * 1.12 : h1;
        if (pick.wrap && enLines) {
          wrapped = { lines: enLines, subLines: dropSub ? undefined : subLines, lh: h1, slh: subSize * 1.12 };
          textW = pick.rect.x1 - pick.rect.x0 - iconsW;
          h = pick.rect.y1 - pick.rect.y0;
        }
      }
    }
    if (!best) continue;
    placed.push({ rect: best.rect, dir: best.dir, id: it.id });
    placedGrid.add(best.rect, best.rect);
    byId.set(it.id, best.dir);
    const r = best.rect;
    const anchor = best.dir === 'n' || best.dir === 's' ? 'middle' : r.x0 >= it.anchor.x ? 'start' : 'end';
    out.push({
      id: it.id,
      x: anchor === 'start' ? r.x0 + overL : anchor === 'end' ? r.x1 - iconsW - overR : (r.x0 + r.x1 - iconsW + overL - overR) / 2,
      ...(nIcons ? { iconX: (anchor === 'start' ? r.x0 + textW : r.x1 - iconsW) + size * 0.3, iconSize: size } : {}),
      y: r.y0 + h1 * base1,
      anchor,
      size,
      dir: best.dir,
      ...(it.sub && !dropSub ? { y2: r.y0 + h1 * (wrapped ? 2 : 1) + subSize * 0.9, subSize } : {}),
      ...(wrapped ? { wrap: wrapped } : {}),
      rect: r,
      ...(forced ? { forced } : {}),
      ...(leaderFar ? (() => {
        // from the edge of the station mark to the nearest point of the name's box
        const nx = Math.max(r.x0, Math.min(it.anchor.x, r.x1)), ny = Math.max(r.y0, Math.min(it.anchor.y, r.y1));
        const d = Math.hypot(nx - it.anchor.x, ny - it.anchor.y) || 1;
        return { leader: { x1: it.anchor.x + ((nx - it.anchor.x) / d) * it.clear, y1: it.anchor.y + ((ny - it.anchor.y) / d) * it.clear, x2: nx, y2: ny } };
      })() : {}),
    });
  }
  return out;
};
