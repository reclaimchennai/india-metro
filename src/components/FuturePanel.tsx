import React, { useMemo } from 'react';
import type { Lang } from '../core/types';
import { hasOpened, type Prepared } from '../core/network';
import { formatOpens, loc, t } from '../core/i18n';
import { Icon } from './Icon';

interface Props {
  prep: Prepared;
  lang: Lang;
  dark: boolean;
  onPickStation: (id: string) => void;
  onClose: () => void;
}

/** Sortable key: quarters → their last month, bare years → December. */
const sortKey = (opens?: string) => {
  if (!opens) return '9999';
  const q = /^(\d{4})-Q([1-4])$/.exec(opens);
  if (q) return `${q[1]}-${String(Number(q[2]) * 3).padStart(2, '0')}`;
  if (/^\d{4}$/.test(opens)) return `${opens}-12`;
  return opens;
};

/** Timeline of everything not yet in service, soonest first. */
export const FuturePanel: React.FC<Props> = ({ prep, lang, dark, onPickStation, onClose }) => {
  const { city } = prep;
  const items = useMemo(() => {
    const out: { key: string; lineId: string; from: string; to: string; count: number; opens?: string; kind: 'section' | 'stations' }[] = [];
    prep.lines.forEach((pl) => pl.pieces.forEach((pc, k) => {
      if (pc.status === 'open') return;
      const st = pc.verts.filter((v) => v.station).map((v) => v.station!);
      out.push({ key: `${pl.id}${k}`, lineId: pl.id, from: st[0], to: st[st.length - 1], count: st.length, opens: pc.opens, kind: 'section' });
    }));
    // Stations on running lines that trains still pass.
    for (const st of Object.values(city.stations)) {
      const info = prep.stations[st.id];
      if (!info) continue;
      if (st.opens && !hasOpened(st.opens) && info.status !== 'planned') {
        out.push({ key: `s-${st.id}`, lineId: st.lines[0], from: st.id, to: st.id, count: 1, opens: st.opens, kind: 'stations' });
      }
    }
    out.sort((a, b) => sortKey(a.opens).localeCompare(sortKey(b.opens)) || a.lineId.localeCompare(b.lineId));
    return out;
  }, [prep, city]);

  const color = (lineId: string) => {
    const l = city.lines.find((x) => x.id === lineId)!;
    return dark && l.colorDark ? l.colorDark : l.color;
  };
  const name = (id: string) => loc(city.stations[id].name, lang);

  let lastYear = '';
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal">
        <div className="mhead">
          {t('timeline', lang)}
          <button className="x" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="timeline">
          {items.length === 0 && <div className="tl-empty"><Icon name="check" /></div>}
          {items.map((it) => {
            const year = sortKey(it.opens).slice(0, 4);
            const head = year !== lastYear ? (lastYear = year, <div key={`y${year}`} className="tl-year">{year === '9999' ? t('planned', lang) : year}</div>) : null;
            const line = city.lines.find((l) => l.id === it.lineId)!;
            return (
              <React.Fragment key={it.key}>
                {head}
                <button className="tl-row" onClick={() => onPickStation(it.from)}>
                  <span className="tl-badge" style={{ background: color(it.lineId) }}>{line.short ?? ''}</span>
                  <span className="tl-body">
                    <span className="tl-route">
                      {it.kind === 'stations' ? name(it.from) : <>{name(it.from)} <Icon name="arrow-right" /> {name(it.to)}</>}
                    </span>
                    <span className="tl-meta">
                      {loc(line.name, lang)}
                      {it.kind === 'section' && <> · {it.count} {t('stations_short', lang)}</>}
                      {it.kind === 'stations' && <> · {t('not_yet_served', lang)}</>}
                    </span>
                  </span>
                  {it.opens && <span className="tl-date">{formatOpens(it.opens, lang)}</span>}
                </button>
              </React.Fragment>
            );
          })}
          {city.asOf && (
            <div className="tl-foot">
              {t('as_of', lang)} {formatOpens(city.asOf, lang)}
              {city.sources?.map((s) => <div key={s}>{s}</div>)}
            </div>
          )}
        </div>
      </div>
    </>
  );
};
