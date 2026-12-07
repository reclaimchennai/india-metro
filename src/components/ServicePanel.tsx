import React, { useState } from 'react';
import { NOTICE_POSTERS } from '../core/links';
import type { City, ClosureMode, Lang, ServiceState } from '../core/types';
import { loc, t } from '../core/i18n';
import { addAlert, removeAlert, resetService, setClosure, setHeadway, hasDisruptions } from '../core/service';
import { StationSearch } from './StationSearch';
import type { OfficialState } from '../core/official';
import { Icon } from './Icon';

interface Props {
  city: City;
  service: ServiceState;
  lang: Lang;
  dark: boolean;
  official?: OfficialState | null;
  operator?: string;
  onClose: () => void;
}

const HEADWAY_PRESETS = [10, 15, 24];

export const ServicePanel: React.FC<Props> = ({ city, service, lang, dark, official, operator, onClose }) => {
  const [picking, setPicking] = useState(false);
  const [mode, setMode] = useState<ClosureMode>('entry');
  const [alertText, setAlertText] = useState('');

  const color = (lineId: string) => {
    const l = city.lines.find((x) => x.id === lineId)!;
    return dark && l.colorDark ? l.colorDark : l.color;
  };

  if (picking) {
    return (
      <StationSearch
        city={city}
        service={service}
        lang={lang}
        dark={dark}
        allowClosed
        title={t('close_station', lang)}
        onClose={() => setPicking(false)}
        onPick={(id) => {
          if (service.closures[id]) setClosure(city.id, id, null);
          else setClosure(city.id, id, { mode });
          setPicking(false);
        }}
      />
    );
  }

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="modal">
        <div className="mhead">
          {t('manage_service', lang)}
          <button className="x" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div style={{ overflowY: 'auto', touchAction: 'pan-y' }}>
          {official && Object.keys(official.closures).length > 0 && (
            <div className="svc-section">
              <h4>{t('official_closures', lang)} · {operator}</h4>
              {official.notices.filter((n) => n.kind === 'closure').map((n) => (
                <React.Fragment key={n.id}>
                  <a className="official-src" href={n.url} target="_blank" rel="noreferrer">
                    {n.title} ({n.date}) <Icon name="arrow-up-right" />
                  </a>
                  {NOTICE_POSTERS[n.id] && (
                    <a className="official-src poster-link" href={NOTICE_POSTERS[n.id]} download>{t('closure_poster', lang)} <Icon name="download" /></a>
                  )}
                </React.Fragment>
              ))}
              <div className="closed-chips">
                {Object.entries(official.closures).map(([id, c]) => (
                  <span key={id} className={`chip ${c.mode}`}>{loc(city.stations[id]?.name, lang)}</span>
                ))}
              </div>
              <div className="mode" style={{ marginTop: 6 }}>
                {t('entry_mode', lang)} — {t('interchange_available', lang)}. <b className="chip skip"><Icon name="square" /></b> {t('skip_mode', lang)}
              </div>
              {official.unmatched.length > 0 && <div className="mode">? {official.unmatched.join(', ')}</div>}
            </div>
          )}

          {/* headways */}
          <div className="svc-section">
            <h4>{t('headway', lang)}</h4>
            {city.lines.map((line) => {
              const override = service.headways[line.id];
              return (
                <div key={line.id} className="svc-line">
                  <span className="swatch" style={{ background: color(line.id) }} />
                  <span className="lname">{loc(line.name, lang)}</span>
                  <div className="hwgroup">
                    <button
                      className={`hwbtn${override === undefined ? ' on' : ''}`}
                      onClick={() => setHeadway(city.id, line.id, null)}
                    >
                      {t('normal', lang)}
                    </button>
                    {HEADWAY_PRESETS.map((m) => (
                      <button
                        key={m}
                        className={`hwbtn hot${override === m ? ' on' : ''}`}
                        onClick={() => setHeadway(city.id, line.id, m)}
                      >
                        {m}′
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* closures */}
          <div className="svc-section">
            <h4>{t('close_station', lang)}</h4>
            <div className="seg2" style={{ marginBottom: 8 }}>
              <button className={mode === 'entry' ? 'on' : ''} onClick={() => setMode('entry')}>
                {t('entry_mode', lang)}
              </button>
              <button className={mode === 'skip' ? 'on' : ''} onClick={() => setMode('skip')}>
                {t('skip_mode', lang)}
              </button>
              <button className={mode === 'blocked' ? 'on' : ''} onClick={() => setMode('blocked')}>
                {t('blocked_mode', lang)}
              </button>
            </div>
            <div className="closed-list">
              {Object.entries(service.closures).map(([id, c]) => (
                <div key={id} className="closedrow2">
                  <span><Icon name="x" /></span>
                  <span>
                    {loc(city.stations[id]?.name, lang)}
                    <div className="mode">{t(c.mode === 'entry' ? 'entry_mode' : c.mode === 'skip' ? 'skip_mode' : 'blocked_mode', lang)}</div>
                  </span>
                  <button className="reopen" onClick={() => setClosure(city.id, id, null)}>
                    {t('reopen', lang)}
                  </button>
                </div>
              ))}
            </div>
            <button className="svcbtn" onClick={() => setPicking(true)}>
              + {t('close_station', lang)}
            </button>
          </div>

          {/* alerts */}
          <div className="svc-section">
            <h4>{t('alerts', lang)}</h4>
            <div className="closed-list">
              {service.alerts.map((a) => (
                <div key={a.id} className="closedrow2">
                  <span className={`sev ${a.severity}`}><Icon name={a.severity === 'critical' ? 'octagon-x' : a.severity === 'warning' ? 'triangle-alert' : 'info'} /></span>
                  <span style={{ flex: 1 }}>{a.text}</span>
                  <button className="reopen" style={{ color: 'var(--danger)' }} onClick={() => removeAlert(city.id, a.id)} aria-label="Dismiss">
                    <Icon name="x" />
                  </button>
                </div>
              ))}
            </div>
            <div className="alertadd">
              <input
                value={alertText}
                onChange={(e) => setAlertText(e.target.value)}
                placeholder={t('add_alert', lang) + '…'}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && alertText.trim()) {
                    addAlert(city.id, { severity: 'warning', text: alertText.trim() });
                    setAlertText('');
                  }
                }}
              />
              <button
                onClick={() => {
                  if (!alertText.trim()) return;
                  addAlert(city.id, { severity: 'warning', text: alertText.trim() });
                  setAlertText('');
                }}
              >
                +
              </button>
            </div>
          </div>

          {hasDisruptions(service) && (
            <div className="svc-section">
              <button className="svcbtn solid" onClick={() => resetService(city.id)}>
                {t('reset_all', lang)}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};
