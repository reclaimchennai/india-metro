import React, { useEffect, useState } from 'react';
import { useDoc } from '../docctx';
import { useBuilder } from '../store';
import { Group, Row, Segmented } from '../ui';
import { catchment, dataCity, type Catchment } from './chennai';
import { landuseClasses } from './layers';

const fmt = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));

/** Who and what is within walking distance of a station (Chennai data). */
export const StationCatchment: React.FC<{ id: string }> = ({ id }) => {
  const doc = useDoc();
  const st = doc.city.stations[id];
  const [r, setR] = useState<'500' | '1000'>('1000');
  const [c, setC] = useState<Catchment | null>(null);
  const [classes, setClasses] = useState<{ id: number; label: string; color: string }[]>([]);
  const city = dataCity(doc);
  const lat = st?.geo?.[0], lon = st?.geo?.[1];
  useEffect(() => {
    if (!city || lat === undefined || lon === undefined) return;
    let alive = true;
    catchment(lat, lon, Number(r)).then((v) => { if (alive) setC(v); });
    landuseClasses().then((cl) => { if (alive) setClasses(cl); });
    return () => { alive = false; };
  }, [city, lat, lon, r]);
  if (!city || !st?.geo) return null;
  const density = c ? c.residents / (c.areaM2 / 1e4) : 0;
  return (
    <Group title="Within walking distance" foot="Residents: GHSL 2025. Land use: CMDA Second Master Plan. Buses: MTC timetables.">
      <Row label="Radius"><Segmented small value={r} onChange={setR} options={[{ value: '500', label: '500 m' }, { value: '1000', label: '1 km' }]} /></Row>
      {!c ? <div className="row"><span className="row-label muted">Counting…</span></div> : (
        <>
          <div className="stats3">
            <div><b>{fmt(c.residents)}</b><span>residents</span></div>
            <div><b>{Math.round(density)}</b><span>people / ha</span></div>
            <div><b>{Math.round((c.builtM2 / Math.max(1, c.areaM2)) * 100)}%</b><span>built up</span></div>
          </div>
          {c.landuse.length > 0 && (
            <div className="lu">
              <div className="lu-bar">{c.landuse.map((l) => { const k = classes.find((x) => x.id === l.id); return <i key={l.id} style={{ flexGrow: l.share, background: k?.color ?? '#ccc' }} title={`${k?.label ?? l.id} ${Math.round(l.share * 100)}%`} />; })}</div>
              <div className="lu-legend">{c.landuse.slice(0, 4).map((l) => { const k = classes.find((x) => x.id === l.id); return <span key={l.id}><i style={{ background: k?.color }} />{k?.label ?? l.id} {Math.round(l.share * 100)}%</span>; })}</div>
            </div>
          )}
          <Row label="Busiest street nearby" sub="MTC bus trips a day">{fmt(c.busPeak)}</Row>
          <Row label="Bus stops" sub={c.stops.slice(0, 3).map((s) => s.name).join(', ') || 'None'}>{c.stops.length}</Row>
        </>
      )}
    </Group>
  );
};
