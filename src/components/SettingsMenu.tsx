import React, { useEffect, useRef, useState } from 'react';
import type { City, Lang } from '../core/types';
import { LANG_META, loc, t } from '../core/i18n';
import { tm } from '../core/i18n.menu';
import { spritePix } from '../art/sprites';
import { CITY_LANDMARK } from '../art/cityLandmark';
import { CITIES } from '../cities';

/**
 * The web app's menu: the Android app's Settings screen (metro-android ui/Menu.kt and ui/Common.kt), measure for
 * measure, in its words (src/core/i18n.menu.ts). Pages: Settings, City (a grid of landmarks), Language (a grid),
 * About, Feedback. Opened from the glass button on the map.
 */

type LangItem = { id: Lang; native: string; font?: string };
interface Props {
  city: City;
  lang: Lang;
  langs: { top: LangItem[]; rest: LangItem[] };
  dark: boolean;
  view: 'schematic' | 'geo';
  hasFuture: boolean;
  showFuture: boolean;
  disrupted: boolean;
  has3d: boolean;
  show3d: boolean;
  /** Web notifications of the city's service notices: on, and whether the browser has blocked them. */
  notify: boolean;
  notifyBlocked: boolean;
  onClose: () => void;
  onDark: (v: boolean) => void;
  onLang: (l: Lang) => void;
  onView: (v: 'schematic' | 'geo') => void;
  onFuture: (v: boolean) => void;
  on3d: (v: boolean) => void;
  onNotify: (v: boolean) => void;
  onCity: (id: string) => void;
  onTimeline: () => void;
  onService: () => void;
}

type Page = 'main' | 'city' | 'language' | 'about' | 'feedback';

/** A landmark pixel sprite fitted into a square box, standing on its foot (Android's CitySprite): grey unless chosen. */
export const CitySprite: React.FC<{ cityId: string; selected: boolean; night: boolean; box: number }> = ({ cityId, selected, night, box }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const id = CITY_LANDMARK[cityId];
  const pix = id ? spritePix(id, night, !selected) : null;
  useEffect(() => {
    const c = ref.current;
    if (!c || !pix) return;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    for (let y = 0; y < pix.h; y++) for (let x = 0; x < pix.w; x++) {
      const v = pix.get(x, y);
      if (v) { g.fillStyle = v; g.fillRect(x, y, 1, 1); }
    }
  }, [pix]);
  if (!pix) return <span className="csprite" style={{ width: box, height: box }} />;
  const k = Math.min(box / pix.w, box / pix.h);
  return (
    <span className="csprite" style={{ width: box, height: box, opacity: selected ? 1 : night ? 0.9 : 0.85 }}>
      <canvas ref={ref} width={pix.w} height={pix.h} style={{ width: pix.w * k, height: pix.h * k }} aria-hidden />
    </span>
  );
};

const Chevron = () => <svg className="mchev" viewBox="0 0 16 16" aria-hidden><path d="M5.6 3.2 10.9 8l-5.3 4.8" /></svg>;
const Divider = () => <div className="mdiv" />;

/** Material 3 switch in the app's ink and paper, as on Android. */
const Switch: React.FC<{ on: boolean }> = ({ on }) => <span className={`m3sw${on ? ' on' : ''}`} aria-hidden><i /></span>;

const Row1: React.FC<{ title: string; value?: string; dot?: boolean; onClick: () => void }> = ({ title, value, dot, onClick }) => (
  <button className="mrow" onClick={onClick}>
    <span className="mlabel">{title}</span>
    {dot && <span className="mdot" />}
    {value && <span className="mvalue">{value}</span>}
    <Chevron />
  </button>
);

const RowSwitch: React.FC<{ title: string; sub?: string; on: boolean; enabled?: boolean; onChange: (v: boolean) => void }> = ({ title, sub, on, enabled = true, onChange }) => (
  <button className={`mrow sw${enabled ? '' : ' disabled'}`} role="switch" aria-checked={on} disabled={!enabled} onClick={() => onChange(!on)}>
    <span className="mcol"><span className="mlabel">{title}</span>{sub && <span className="msmall">{sub}</span>}</span>
    <Switch on={on} />
  </button>
);

/** The light/dark switch (Android's ThemeToggle): amber track with a sun by day, indigo with a moon by night. */
const ThemeToggle: React.FC<{ dark: boolean; lang: Lang; onToggle: (v: boolean) => void }> = ({ dark, lang, onToggle }) => (
  <button className={`themetg${dark ? ' dark' : ''}`} role="switch" aria-checked={dark} aria-label={dark ? tm('light_mode', lang) : tm('dark_mode', lang)} onClick={() => onToggle(!dark)}>
    <span className="icons"><img src="/img/toggle_sun.png" alt="" /><img src="/img/toggle_moon.png" alt="" /></span>
    <span className="thumb" />
  </button>
);

const Feedback: React.FC<{ city: City; lang: Lang }> = ({ city, lang }) => {
  const kinds = [['data', 'feedback_kind_data'], ['bug', 'feedback_kind_bug'], ['idea', 'feedback_kind_idea']] as const;
  const [kind, setKind] = useState(0);
  const [text, setText] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  const send = async () => {
    if (!text.trim()) return;
    setState('sending');
    try {
      const r = await fetch('/api/feedback', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: kinds[kind][0], text: text.trim(), contact: contact.trim(), city: city.name.en, lang, app: `web ${__APP_BUILD__}`, device: navigator.userAgent.slice(0, 160) }),
      });
      setState(r.ok ? 'sent' : 'failed');
    } catch { setState('failed'); }
  };
  if (state === 'sent') {
    return (
      <div className="mfeed">
        <span className="mtitle">{tm('feedback_sent', lang)}</span>
        <p className="mbody">{tm('feedback_sent_sub', lang)}</p>
        <button className="mprimary" onClick={() => { setText(''); setState('idle'); }}>{tm('feedback_another', lang)}</button>
      </div>
    );
  }
  return (
    <div className="mfeed">
      <p className="mbody soft">{tm('feedback_intro', lang)}</p>
      <div className="mkinds">
        {kinds.map(([, k], i) => <button key={k} className={i === kind ? 'on' : ''} onClick={() => setKind(i)}>{tm(k, lang)}</button>)}
      </div>
      <textarea value={text} onChange={(e) => { setText(e.target.value); if (state === 'failed') setState('idle'); }} placeholder={tm('feedback_hint', lang)} />
      <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder={tm('feedback_contact_hint', lang)} />
      {state === 'failed' && <p className="msmall danger">{tm('feedback_failed', lang)}</p>}
      <button className="mprimary" disabled={!text.trim() || state === 'sending'} onClick={send}>{tm('feedback_send', lang)}</button>
    </div>
  );
};

export const SettingsMenu: React.FC<Props> = (p) => {
  const { city, lang, dark } = p;
  const [page, setPage] = useState<Page>('main');
  const [closing, setClosing] = useState(false);
  const close = () => { setClosing(true); window.setTimeout(p.onClose, 180); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') (page === 'main' ? close() : setPage('main')); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const meta = CITIES.find((c) => c.id === city.id);
  const langs = [...p.langs.top, ...p.langs.rest];

  const sub = (title: string, body: React.ReactNode) => (
    <>
      <div className="mhead">
        <button className="mico" onClick={() => setPage('main')} aria-label={tm('back', lang)}>
          <svg viewBox="0 0 22 22" aria-hidden><path d="M3.3 11h15.4M3.3 11l6.6-6.6M3.3 11l6.6 6.6" /></svg>
        </button>
        <span className="mhtitle">{title}</span>
      </div>
      <div className="mscroll sub">{body}</div>
    </>
  );

  return (
    <div className={`menu-scrim${closing ? ' out' : ''}`} onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="menu" role="dialog" aria-modal="true" aria-label={tm('settings', lang)}>
        {page === 'main' && (
          <>
            <div className="mhead">
              <button className="mico" onClick={close} aria-label={tm('close', lang)}>
                <svg viewBox="0 0 22 22" aria-hidden><path d="M4.4 4.4l13.2 13.2M17.6 4.4 4.4 17.6" /></svg>
              </button>
              <span className="mhtitle">{tm('settings', lang)}</span>
              <ThemeToggle dark={dark} lang={lang} onToggle={p.onDark} />
            </div>
            <div className="mscroll">
              <div className="mcard">
                <button className="mcityrow" onClick={() => setPage('city')}>
                  <CitySprite cityId={city.id} selected night={dark} box={56} />
                  <span className="mcol">
                    <span className="mcaps">{t('city', lang)}</span>
                    <span className="mtitle one">{loc(city.name, lang)}</span>
                    <span className="msmall one">{meta?.linesCount} {t('lines', lang)} · {meta?.stationsCount} {t('stations_count', lang)} · {city.agency}</span>
                  </span>
                  <Chevron />
                </button>
              </div>

              <div className="mcard">
                <Row1 title={tm('language', lang)} value={LANG_META[lang].native} onClick={() => setPage('language')} />
                <Divider />
                <div className="mviewblock">
                  <span className="mlabel">{tm('map_view', lang)}</span>
                  <div className="mseg" role="radiogroup">
                    <button role="radio" aria-checked={p.view === 'schematic'} className={p.view === 'schematic' ? 'on' : ''} onClick={() => p.onView('schematic')}>{t('schematic', lang)}</button>
                    <button role="radio" aria-checked={p.view === 'geo'} className={p.view === 'geo' ? 'on' : ''} onClick={() => p.onView('geo')}>{t('geographic', lang)}</button>
                  </div>
                </div>
                {p.hasFuture && (
                  <>
                    <Divider />
                    <RowSwitch title={t('future_lines', lang)} on={p.showFuture} onChange={p.onFuture} />
                    <Divider />
                    <Row1 title={t('timeline', lang)} onClick={p.onTimeline} />
                  </>
                )}
                <Divider />
                <Row1 title={tm('service_status', lang)} dot={p.disrupted} onClick={p.onService} />
              </div>

              <div className="mcard">
                <RowSwitch title={tm('notifications', lang)} sub={tm('notifications_sub', lang, loc(city.name, lang))} on={p.notify} onChange={p.onNotify} />
                {p.notifyBlocked && <p className="msmall danger pad">Notifications are blocked for this site. Allow them in your browser’s site settings.</p>}
              </div>

              <div className="mcard">
                <span className="mcaps pad">{tm('experimental', lang)}</span>
                <RowSwitch title={tm('three_d_map', lang)} sub={p.has3d ? tm('three_d_sub', lang) : tm('three_d_unavailable', lang)}
                  on={p.show3d} enabled={p.has3d} onChange={p.on3d} />
              </div>
              <div className="mgap" />
            </div>
            <div className="mfoot">
              <button className="mlink" onClick={() => setPage('about')}>{tm('about', lang)}</button>
              <span className="mlabel faint">·</span>
              <button className="mlink" onClick={() => setPage('feedback')}>{tm('feedback', lang)}</button>
              <span className="msmall faint mver">{__APP_BUILD__}</span>
            </div>
          </>
        )}
        {page === 'city' && sub(t('city', lang), (
          <div className="mgrid3">
            {CITIES.map((c) => {
              const on = c.id === city.id;
              return (
                <button key={c.id} className={`mtile${on ? ' on' : ''}`} aria-pressed={on} aria-label={loc(c.name, lang)}
                  onClick={() => { if (on) setPage('main'); else p.onCity(c.id); }}>
                  <CitySprite cityId={c.id} selected={on} night={dark} box={58} />
                  <span className="mtname">{on && <span className="okdot" />}<span>{loc(c.name, lang)}</span></span>
                  <span className="msmall faint one">{c.agency}</span>
                </button>
              );
            })}
          </div>
        ))}
        {page === 'language' && sub(tm('language', lang), (
          <div className="mgrid2">
            {langs.map((l) => (
              <button key={l.id} className={`mlang${l.id === lang ? ' on' : ''}`} lang={l.id} aria-pressed={l.id === lang}
                style={l.font ? { fontFamily: `'${l.font}', var(--font-display)` } : undefined}
                onClick={() => { p.onLang(l.id); window.setTimeout(() => setPage('main'), 220); }}>
                {l.native}
              </button>
            ))}
          </div>
        ))}
        {page === 'about' && sub(tm('about', lang), (
          <div className="mabout">
            <div className="mabout-h">
              <CitySprite cityId={city.id} selected night={dark} box={56} />
              <span className="mcol"><span className="mtitle">{t('app_title', lang)}</span><span className="msmall faint">{tm('about_version', lang, __APP_BUILD__)}</span></span>
            </div>
            <p className="mbody">{tm('about_body', lang)}</p>
            <div className="mcard pad">
              <span className="mcaps">{tm('about_data_h', lang)}</span>
              <p className="mbody">{tm('about_data', lang)}</p>
            </div>
            <p className="msmall soft">{tm('about_unofficial', lang)}</p>
          </div>
        ))}
        {page === 'feedback' && sub(tm('feedback', lang), <Feedback city={city} lang={lang} />)}
      </div>
    </div>
  );
};

/** The glass button that opens the menu: Apple's "liquid glass", a lens of the map under it. */
export const MenuButton: React.FC<{ lang: Lang; dot: boolean; onClick: () => void }> = ({ lang, dot, onClick }) => (
  <button className="glassbtn" onClick={onClick} aria-label={tm('menu', lang)} title={tm('menu', lang)}>
    <span className="burger" aria-hidden><i /><i /><i /></span>
    {dot && <span className="gdot" />}
  </button>
);
