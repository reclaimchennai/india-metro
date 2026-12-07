import React, { useLayoutEffect, useRef, useState } from 'react';
import type { Lang, ServiceState } from '../core/types';
import type { Prepared } from '../core/network';
import { formatOpens, loc, t } from '../core/i18n';
import { Icon } from './Icon';

interface Props {
  prep: Prepared;
  service: ServiceState;
  id: string;
  /** Anchor in viewport coordinates. */
  x: number;
  y: number;
  lang: Lang;
  dark: boolean;
  onFrom: (id: string) => void;
  onTo: (id: string) => void;
  /** Open the station's information sheet. */
  onInfo?: (id: string) => void;
}

/** Callout anchored to a tapped station, metro-app style: name + From / To. */
export const StationPopover: React.FC<Props> = ({ prep, service, id, x, y, lang, dark, onFrom, onTo, onInfo }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; below: boolean; arrow: number } | null>(null);
  const { city } = prep;
  const st = city.stations[id];
  const info = prep.stations[id];
  const closed = service.closures[id];
  const usable = info.status === 'open' && !closed;
  const unserved = info.status !== 'open' && info.openLines.length === 0 &&
    st.lines.some((l) => prep.lines.find((pl) => pl.id === l)!.pieces.some((pc) => pc.status === 'open' && pc.verts.some((v) => v.station === id)));

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    const vw = window.innerWidth;
    const left = Math.min(vw - w - 10, Math.max(10, x - w / 2));
    const below = y - h - 22 < 70;
    setPos({ left, top: below ? y + 20 : y - h - 18, below, arrow: Math.min(w - 18, Math.max(18, x - left)) });
  }, [x, y, id, lang]);

  const color = (lineId: string) => {
    const l = city.lines.find((ln) => ln.id === lineId)!;
    return dark && l.colorDark ? l.colorDark : l.color;
  };

  return (
    <div ref={ref} className={`popover${pos?.below ? ' below' : ''}`}
      style={pos ? { left: pos.left, top: pos.top, ['--arrow' as string]: `${pos.arrow}px` } : { visibility: 'hidden' }}
      onPointerDown={(e) => e.stopPropagation()}>
      <div className="pop-head">
        <span className="pop-badges">
          {st.lines.map((l) => {
            const line = city.lines.find((ln) => ln.id === l)!;
            const open = info.openLines.includes(l);
            return (
              <i key={l} className={open ? '' : 'future'} style={{ background: color(l) }}>{line.short ?? ''}</i>
            );
          })}
        </span>
        <span className="pop-name">{loc(st.name, lang)}</span>
        {onInfo && <button className="pop-info" onClick={() => onInfo(id)} aria-label={t('station_info', lang)} title={t('station_info', lang)}><Icon name="info" /></button>}
      </div>
      {closed && (
        <div className="pop-status err">
          <Icon name="octagon-x" /> {t(closed.mode === 'entry' ? 'entry_mode' : 'station_closed_msg', lang)}
          {closed.mode === 'entry' && <> · {t('interchange_available', lang)}</>}
          {closed.official?.url && (
            <> · <a href={closed.official.url} target="_blank" rel="noreferrer">{closed.official.source} <Icon name="arrow-up-right" /></a></>
          )}
        </div>
      )}
      {!closed && info.status !== 'open' && (
        <div className="pop-status">
          {unserved ? t('not_yet_served', lang) : t(info.status === 'planned' ? 'planned' : 'under_construction', lang)}
          {info.opens && <> · {t('opens', lang)} <b>{formatOpens(info.opens, lang)}</b></>}
        </div>
      )}
      {usable && (
        <div className="pop-actions">
          <button className="pop-btn a" onClick={() => onFrom(id)}><span className="dotmark a">A</span>{t('from', lang)}</button>
          <button className="pop-btn b" onClick={() => onTo(id)}><span className="dotmark b">B</span>{t('to', lang)}</button>
        </div>
      )}
    </div>
  );
};
