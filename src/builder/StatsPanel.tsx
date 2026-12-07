import React, { useEffect, useMemo, useState } from 'react';
import { useDoc } from './docctx';
import { loc } from '../core/i18n';
import { useBuilder, select } from './store';
import { haversineM } from './engine/frame';
import { coverage, dataCity } from './data/chennai';
import { Group, Row, Segmented } from './ui';

/** The network in numbers: length, spacing, journey times, trains needed, people served. */
const SPEED_KMH = 34;   // average including stops (typical Indian metro)
const DWELL_MIN = 0;

export const StatsPanel: React.FC = () => {
  const doc = useDoc();
  const lang = doc.langs.primary;
  const city = doc.city;
  const lines = useMemo(() => city.lines.map((l) => {
    let m = 0;
    const gaps: number[] = [];
    for (let i = 0; i < l.stations.length - 1; i++) {
      const a = city.stations[l.stations[i]]?.geo, b = city.stations[l.stations[i + 1]]?.geo;
      if (a && b) { const d = haversineM(a, b) * 1.12; m += d; gaps.push(d); }
    }
    const minutes = (m / 1000 / SPEED_KMH) * 60 + DWELL_MIN * l.stations.length;
    const trains = Math.ceil((2 * minutes + 10) / Math.max(1, l.headway.peak));
    return { l, km: m / 1000, gaps, minutes, trains };
  }), [city]);
  const edges = useMemo(() => {
    const seen = new Set<string>();
    let m = 0;
    for (const l of city.lines) for (let i = 0; i < l.stations.length - 1; i++) {
      const k = [l.stations[i], l.stations[i + 1]].sort().join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      const a = city.stations[l.stations[i]]?.geo, b = city.stations[l.stations[i + 1]]?.geo;
      if (a && b) m += haversineM(a, b) * 1.12;
    }
    return m / 1000;
  }, [city]);
  const allGaps = lines.flatMap((x) => x.gaps);
  const avg = allGaps.length ? allGaps.reduce((a, b) => a + b, 0) / allGaps.length : 0;
  const hubs = Object.values(city.stations).filter((s) => s.lines.length > 1).length;
  const data = dataCity(doc);
  const [radius, setRadius] = useState<'500' | '800' | '1000'>('800');
  const [cov, setCov] = useState<Awaited<ReturnType<typeof coverage>>>(null);
  useEffect(() => {
    if (!data) return;
    let alive = true;
    const pts = Object.values(city.stations).filter((s) => s.geo && s.lines.length).map((s) => s.geo!);
    if (!pts.length) { setCov(null); return; }
    const id = window.setTimeout(() => coverage(pts, Number(radius)).then((c) => { if (alive) setCov(c); }), 250);
    return () => { alive = false; clearTimeout(id); };
  }, [data, city.stations, radius]);
  return (
    <div className="insp">
      <div className="bignums">
        <div><b>{edges.toFixed(1)}</b><span>km of route</span></div>
        <div><b>{Object.keys(city.stations).length}</b><span>stations</span></div>
        <div><b>{hubs}</b><span>interchanges</span></div>
        <div><b>{avg ? (avg / 1000).toFixed(2) : '—'}</b><span>km between stations</span></div>
      </div>
      {data && (
        <Group title="People within walking distance" foot="Residents (GHSL 2025) living within the radius of any station, each counted once.">
          <Row label="Walk"><Segmented small value={radius} onChange={setRadius} options={[{ value: '500', label: '500 m' }, { value: '800', label: '800 m' }, { value: '1000', label: '1 km' }]} /></Row>
          {cov ? (
            <div className="stats3">
              <div><b>{(cov.residents / 1e6).toFixed(2)}M</b><span>residents</span></div>
              <div><b>{Math.round(cov.share * 100)}%</b><span>of the metro area</span></div>
              <div><b>{Math.round(cov.areaKm2)}</b><span>km² served</span></div>
            </div>
          ) : <div className="row"><span className="row-label muted">Counting…</span></div>}
        </Group>
      )}
      <Group title="Lines" foot={`Journey times at ${SPEED_KMH} km/h average including stops; track 12% longer than straight lines. Trains: enough for the peak frequency, both ways.`}>
        {lines.map(({ l, km, minutes, trains }) => (
          <button key={l.id} type="button" className="row tap linestat" onClick={() => select({ kind: 'line', id: l.id })}>
            <i className="badge-l" style={{ background: l.color }}>{l.short}</i>
            <span className="row-label">{loc(l.name, lang)}<small>{l.stations.length} stations · {km.toFixed(1)} km</small></span>
            <span className="row-ctl num"><b>{Math.round(minutes)} min</b><small>{trains} trains</small></span>
          </button>
        ))}
      </Group>
    </div>
  );
};
