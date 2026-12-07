import { useEffect, useState } from 'react';
import type { City } from '../core/types';
import type { Prepared } from '../core/network';
import type { P } from '../core/layout';

/**
 * Suburban trains running now, from the city's live feed (scripts/suburban_live.py, which reads
 * RailRadar's live map every minute). Each train is drawn on its line between the last station it
 * passed and the next one, as far along as its reported position, in both views.
 */

export interface LiveTrain {
  no: string;
  lat: number;
  lon: number;
  delay: number | null;
  /** Between stations (else standing at `last`). */
  moving: boolean;
  /** Reported by the train itself (else projected from the timetable). */
  live: boolean;
  last: string;
  next: string;
}
export interface LiveFeed { fetchedAt: string; trains: LiveTrain[] }

const REFRESH_MS = 60 * 1000;

export const useLiveTrains = (city: City | null): LiveFeed | null => {
  const [feed, setFeed] = useState<LiveFeed | null>(null);
  const url = city?.live?.feed;
  useEffect(() => {
    setFeed(null);
    if (!url) return;
    let gone = false;
    const load = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) return;
        const doc = await res.json() as { fetchedAt: string; trains: [string, number, number, number, number | null, number, number, string, string][] };
        // a feed more than 10 minutes old shows nothing: those trains have moved on
        if (Date.now() - Date.parse(doc.fetchedAt) > 10 * 60 * 1000) { if (!gone) setFeed(null); return; }
        if (!gone) setFeed({ fetchedAt: doc.fetchedAt, trains: doc.trains.map(([no, lat, lon, , delay, moving, live, last, next]) => ({ no, lat, lon, delay, moving: moving === 1, live: live === 1, last, next })) });
      } catch { /* offline: keep the last positions until they expire */ }
    };
    load();
    const t = window.setInterval(load, REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    return () => { gone = true; window.clearInterval(t); document.removeEventListener('visibilitychange', load); };
  }, [url]);
  return feed;
};

interface FrameLike {
  pos: (id: string) => P;
  lines: { id: string; pieces: { pts: P[]; stationAt: Map<string, number> }[] }[];
}

export interface PlacedTrain { train: LiveTrain; p: P; line: string; ahead: P }

/** Where each train is on the map now (the frame is the current morph of schematic and geography). */
export const placeTrains = (prep: Prepared, frame: FrameLike, trains: LiveTrain[]): PlacedTrain[] => {
  const codes = prep.city.live?.codes ?? {};
  const out: PlacedTrain[] = [];
  for (const tr of trains) {
    const a = codes[tr.last], b = codes[tr.next];
    if (!a || !prep.city.stations[a]) continue;
    // share of the way from a to b, from the reported position against the two stations' real places
    let u = 0;
    if (b && b !== a && tr.moving) {
      const q = prep.place(tr.lat, tr.lon).g, A = prep.geo[a], B = prep.geo[b];
      const dx = B.x - A.x, dy = B.y - A.y, L = dx * dx + dy * dy;
      u = L ? Math.min(0.95, Math.max(0.05, ((q.x - A.x) * dx + (q.y - A.y) * dy) / L)) : 0;
    }
    let placed: PlacedTrain | null = null;
    for (const l of frame.lines) {
      if (!prep.city.lines.find((x) => x.id === l.id)?.trips && prep.city.lines.find((x) => x.id === l.id)?.style !== 'rail') continue;
      for (const pc of l.pieces) {
        const ia = pc.stationAt.get(a), ib = b ? pc.stationAt.get(b) : undefined;
        if (ia === undefined || (b && ib === undefined)) continue;
        const run = ib === undefined ? [pc.pts[ia], pc.pts[Math.min(pc.pts.length - 1, ia + 1)]]
          : ia <= ib ? pc.pts.slice(ia, ib + 1) : pc.pts.slice(ib, ia + 1).reverse();
        const at = along(run, u);
        placed = { train: tr, p: at, line: l.id, ahead: along(run, Math.min(1, u + 0.08)) };
        break;
      }
      if (placed) break;
    }
    if (placed) out.push(placed);
  }
  return out;
};

const along = (pts: P[], u: number): P => {
  if (pts.length < 2) return pts[0];
  let total = 0;
  for (let k = 1; k < pts.length; k++) total += Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
  let d = u * total;
  for (let k = 1; k < pts.length; k++) {
    const s = Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y);
    if (d <= s || k === pts.length - 1) {
      const w = s ? Math.min(1, d / s) : 0;
      return { x: pts[k - 1].x + (pts[k].x - pts[k - 1].x) * w, y: pts[k - 1].y + (pts[k].y - pts[k - 1].y) * w };
    }
    d -= s;
  }
  return pts[pts.length - 1];
};

/** A train: a dark capsule along its line, rimmed in the line's colour, its nose forward; its delay beside it when late. */
export const LiveTrainMarks = ({ placed, color, k }: { placed: PlacedTrain[]; color: (line: string) => string; k: number }) => (
  <g className="live-trains">
    {placed.map(({ train, p, line, ahead }) => {
      const ang = (Math.atan2(ahead.y - p.y, ahead.x - p.x) * 180) / Math.PI;
      const late = train.delay !== null && train.delay >= 5;
      return (
        <g key={train.no} transform={`translate(${p.x} ${p.y}) scale(${k})`} className={train.live ? 'live-train' : 'live-train projected'}>
          <title>{`${train.no}${train.delay === null ? '' : train.delay <= 0 ? ' · on time' : ` · ${train.delay} min late`}${train.live ? '' : ' · estimated'}`}</title>
          <g transform={`rotate(${ang})`}>
            <rect x={-8} y={-4.5} width={16} height={9} rx={4.5} style={{ stroke: color(line) }} />
            {/* the front of the train */}
            <path d="M2.5 -2.2 L5.6 0 L2.5 2.2 Z" className="live-nose" />
          </g>
          {late && <text x={0} y={-8} className="live-delay">{`+${train.delay}`}</text>}
        </g>
      );
    })}
  </g>
);
