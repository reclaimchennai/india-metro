import React, { useEffect, useMemo, useState } from 'react';
import { SUBURBAN } from '../core/build';
import type { City, Lang } from '../core/types';
import { formatOpens, loc, t } from '../core/i18n';
import { Icon } from './Icon';
import { StationScheme, type SchemeEntrance, type SchemePlatform } from './StationScheme';

/**
 * Everything about one station, from public/stations/<city>.json
 * (scripts/station_details.py): the operator's own station page (CMRL: entrances and
 * where they lead, platforms, every lift and escalator, facilities, parking, nearest
 * help), Wikidata (opening date) and OpenStreetMap (the little station map).
 */

interface Entrance { id: string; to: string[]; access: string[] }
interface Detail {
  cmrl?: {
    url: string; code?: string; phone?: string;
    /** Who published it (CMRL when absent). */
    source?: string;
    entrances?: Entrance[];
    platforms?: { no: string; towards: string }[];
    lifts?: { kind: 'lift' | 'escalator'; no: string; floors: string; at: string }[];
    facilities?: { name: string; available: boolean; where?: string }[];
    lastMile?: Record<string, boolean>;
    parking?: string;
    emergency?: Record<string, { name: string; distance: string }[]>;
  };
  wikidata?: { qid: string; opened?: string; image?: string; osm?: string };
  osm?: {
    hall?: [number, number][];
    platforms?: { pts: [number, number][]; ref?: string }[];
    entrances?: { geo: [number, number]; ref?: string; name?: string; wheelchair?: string }[];
    lifts?: [number, number][];
  };
}

const cache = new Map<string, Promise<Record<string, Detail>>>();
const load = (city: string) => {
  if (!cache.has(city)) cache.set(city, (SUBURBAN ? Promise.resolve(new Response('{}')) : fetch(`/stations/${city}.json`)).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
  return cache.get(city)!;
};

const ACCESS: Record<string, string> = { wheelchair: 'Step-free', lift: 'Lift', escalator: 'Escalator', staircase: 'Stairs' };

export const StationSheet: React.FC<{
  city: City; id: string; lang: Lang; dark: boolean; onClose: () => void; onFrom: (id: string) => void; onTo: (id: string) => void;
}> = ({ city, id, lang, dark, onClose, onFrom, onTo }) => {
  const [all, setAll] = useState<Record<string, Detail> | null>(null);
  const [showLifts, setShowLifts] = useState(false);
  const [selEnt, setSelEnt] = useState<string | null>(null);
  useEffect(() => { let on = true; load(city.id).then((d) => on && setAll(d)); return () => { on = false; }; }, [city.id]);
  const st = city.stations[id];
  const det = all?.[id];
  const c = det?.cmrl;
  const color = (l: string) => { const x = city.lines.find((y) => y.id === l)!; return dark && x.colorDark ? x.colorDark : x.color; };
  const lifts = c?.lifts ?? [];
  const nLift = lifts.filter((l) => l.kind === 'lift').length, nEsc = lifts.length - nLift;
  const entranceIds = useMemo(() => new Set((c?.entrances ?? []).map((e) => e.id)), [c]);
  const facilities = (c?.facilities ?? []).filter((f) => f.available);
  // the scheme: the operator's entrances (placed by OSM where it knows them), else OSM's own
  const osmEnts = det?.osm?.entrances ?? [];
  const schemeEnts: SchemeEntrance[] = c?.entrances?.length
    ? c.entrances.map((e) => ({ id: e.id, access: e.access, geo: osmEnts.find((o) => o.ref === e.id)?.geo }))
    : osmEnts.map((o, i) => ({ id: o.ref ?? String(i + 1), access: o.wheelchair === 'yes' ? ['wheelchair'] : [], geo: o.geo }));
  const platColor = (no: string) => {
    const pf = city.platforms?.[id];
    const l = pf && Object.entries(pf).find(([, v]) => [v.up, v.down].some((x) => x?.split('/').includes(no)))?.[0];
    return color(l ?? st.lines[0]);
  };
  const schemePlats: SchemePlatform[] = (c?.platforms ?? []).map((p) => ({ no: p.no.split(' ')[0], towards: p.towards, color: platColor(p.no.split(' ')[0]) }));
  const axisPts = (det?.osm?.platforms?.flatMap((p) => p.pts) ?? det?.osm?.hall) as [number, number][] | undefined;
  const pickEnt = (eid: string) => {
    setSelEnt(eid);
    document.getElementById(`ent-${eid}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal stsheet">
        <div className="mhead">
          <span className="pop-badges">
            {st.lines.map((l) => <i key={l} style={{ background: color(l) }}>{city.lines.find((x) => x.id === l)?.short ?? ''}</i>)}
          </span>
          <span className="stname-h">{loc(st.name, lang)}{c?.code && <small> {c.code}</small>}</span>
          <button className="x" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="stbody">
          <div className="pop-actions">
            <button className="pop-btn a" onClick={() => onFrom(id)}><span className="dotmark a">A</span>{t('from', lang)}</button>
            <button className="pop-btn b" onClick={() => onTo(id)}><span className="dotmark b">B</span>{t('to', lang)}</button>
          </div>
          {!all && <p className="muted">…</p>}
          {all && !det && <p className="muted">{t('station_info', lang)}: —</p>}

          {(det?.wikidata?.opened || c?.phone) && (
            <div className="strow">
              {det?.wikidata?.opened && <span><Icon name="calendar" /> {t('opened_on', lang)} <b>{formatOpens(det.wikidata.opened, lang)}</b></span>}
              {c?.phone && <a href={`tel:${c.phone.replace(/\s/g, '')}`}><Icon name="phone" /> {c.phone}</a>}
            </div>
          )}

          {(schemeEnts.length > 0 || schemePlats.length > 0) && (
            <section>
              <h4>{t('station_map', lang)}</h4>
              <StationScheme entrances={schemeEnts} platforms={schemePlats} axisPts={axisPts} selected={selEnt} onSelect={pickEnt} />
            </section>
          )}

          {c?.entrances && c.entrances.length > 0 && (
            <section>
              <h4>{t('entrances_h', lang)}</h4>
              {c.entrances.map((e) => (
                <div key={e.id} id={`ent-${e.id}`} className={`entrow${selEnt === e.id ? ' on' : ''}`} onClick={() => setSelEnt(e.id)}>
                  <span className="entbadge">{e.id}</span>
                  <div>
                    <div className="entto">{e.to.join(' · ') || '—'}</div>
                    <div className="entacc">
                      {['wheelchair', 'lift', 'escalator', 'staircase'].filter((a) => e.access.includes(a)).map((a) => (
                        <span key={a} className={`acc${a === 'wheelchair' ? ' wc' : ''}`}>{a === 'wheelchair' && <Icon name="accessibility" />}{ACCESS[a]}</span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </section>
          )}


          {lifts.length > 0 && (
            <section>
              <h4>{t('lifts_h', lang)}</h4>
              <div className="strow">
                <span><Icon name="arrow-up-down" /> <b>{nLift}</b> {t('lifts_n', lang)} · <b>{nEsc}</b> {t('escalators_n', lang)}</span>
                <button className="linkbtn" onClick={() => setShowLifts((v) => !v)}>{t('show_all', lang)} <span className={`tri${showLifts ? ' open' : ''}`}><Icon name="chevron-down" /></span></button>
              </div>
              {showLifts && (
                <table className="lifts">
                  <tbody>
                    {lifts.map((l) => (
                      <tr key={l.kind + l.no + l.floors}><td>{l.kind === 'lift' ? 'Lift' : 'Escalator'} {l.no}</td><td>{l.floors}</td><td>{l.at}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {facilities.length > 0 && (
            <section>
              <h4>{t('facilities_h', lang)}</h4>
              <div className="chips">
                {facilities.map((f) => <span key={f.name} className="fchip" title={f.where}>{f.name.replace('Survilance', 'surveillance')}{f.where && <small>{f.where}</small>}</span>)}
              </div>
            </section>
          )}

          {(c?.parking || c?.lastMile) && (
            <section>
              <h4>{t('getting_here', lang)}</h4>
              {c.parking && <div className="strow"><span><Icon name="square-parking" /> {c.parking}</span></div>}
              {c.lastMile && (
                <div className="strow">
                  {Object.entries(c.lastMile).map(([k, v]) => <span key={k} className={v ? '' : 'muted'}><Icon name={k.startsWith('Bicycle') ? 'bike' : 'arrow-right'} /> {k}: {v ? 'Yes' : 'No'}</span>)}
                </div>
              )}
            </section>
          )}

          {c?.emergency && Object.keys(c.emergency).length > 0 && (
            <section>
              <h4>{t('emergency_h', lang)}</h4>
              {Object.entries(c.emergency).map(([k, items]) => items.map((x) => (
                <div key={k + x.name} className="strow"><span className="muted">{k.replace(/s$/, '')}</span> <span>{x.name} <b>{x.distance}</b></span></div>
              )))}
            </section>
          )}

          {det && (
            <p className="srcs">
              {t('sources_h', lang)}:{' '}
              {c && <a href={c.url} target="_blank" rel="noreferrer">{c.source ? c.source.replace(/ open data.*/, '') : 'CMRL'} <Icon name="arrow-up-right" /></a>}
              {det.wikidata && <> <a href={`https://www.wikidata.org/wiki/${det.wikidata.qid}`} target="_blank" rel="noreferrer">Wikidata <Icon name="arrow-up-right" /></a></>}
              {det.osm && <> <a href={`https://www.openstreetmap.org/#map=18/${st.geo?.[0]}/${st.geo?.[1]}`} target="_blank" rel="noreferrer">OpenStreetMap <Icon name="arrow-up-right" /></a></>}
            </p>
          )}
        </div>
      </div>
    </>
  );
};
