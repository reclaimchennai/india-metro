import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { City, Lang, Route, SpecialDay } from './core/types';
import { CITIES } from './cities';
import { ensureFont, fontStack, formatDateTime, langMenu, LANG_META, loc, t } from './core/i18n';
import { setMeasureFont } from './core/geometry';
import { findRoutes } from './core/routing';
import { prepareCity, todayISO } from './core/network';
import { clearTextCache } from './core/geometry';
import { hasDisruptions, removeAlert, useService } from './core/service';
import { type OfficialNotice, officialState, useOfficialFeed } from './core/official';

/** /?ridefake=20: a made-up phone rides the plan 20 times faster than life, to try the ride-along screen at a desk. Read here, before the address is tidied. */
const RIDE_FAKE = typeof location === 'undefined' ? 0 : Math.max(0, Number(new URLSearchParams(location.search).get('ridefake')) || 0);

// The ride-along screen and its sensor code load only when a rider opens it.
const RideAlong = React.lazy(() => import('./components/RideAlong').then((m) => ({ default: m.RideAlong })));

/** The notice's headline, in the app's language when the operator posted it in that language too. */
const noticeTitle = (n: OfficialNotice, lang: string) => {
  const own = lang === 'ta' ? n.text_ta : lang === 'kn' ? n.text_kn : lang === 'hi' ? n.text_hi
    : lang === 'te' ? n.text_te : lang === 'mr' ? n.text_mr : undefined;
  if (!own) return n.title;
  const s = own.replace(/\s+/g, ' ').trim();
  return s.length > 140 ? `${s.slice(0, 137).trimEnd()}…` : s;
};
import { useLiveTrains } from './components/LiveTrains';
import { MapView, type MapViewMode } from './components/MapView';
import { TripSheet } from './components/TripSheet';
import { StationSearch } from './components/StationSearch';
import { ServicePanel } from './components/ServicePanel';
import { CityPicker } from './components/CityPicker';
import { MenuButton, SettingsMenu } from './components/SettingsMenu';
import { StationPopover } from './components/StationPopover';
import { StationSheet } from './components/StationSheet';
import { InstallPrompt } from './components/InstallPrompt';
import { FuturePanel } from './components/FuturePanel';
import { ORIGIN, linkFor, parseLink } from './core/links';
import { Icon } from './components/Icon';
import { NoticeStack } from './components/NoticeStack';
import { APP_INITIAL, IN_APP, appShare, exposeCommands, reportState } from './core/appbridge';
import { CITIES_3D } from './geo3d/data';
import { SUBURBAN } from './core/build';

/** The address the app was opened at (/<city>?from=…&to=…). */
const OPENED = parseLink();
const OPENED_CITY = CITIES.some((c) => c.id === OPENED.city) ? OPENED.city : undefined;
/** City and language the Android app's welcome screen or settings chose. */
const APP_CITY = CITIES.some((c) => c.id === APP_INITIAL.city) ? APP_INITIAL.city : undefined;
const APP_LANG = APP_INITIAL.lang && APP_INITIAL.lang in LANG_META ? APP_INITIAL.lang as Lang : undefined;

const persisted = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v !== null ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const persist = (key: string, v: unknown) => {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ }
};

export const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>(() => (OPENED.lang && OPENED.lang in LANG_META ? OPENED.lang as Lang : APP_LANG ?? persisted('metro2.lang', 'en')));
  const [dark, setDark] = useState<boolean>(() =>
    APP_INITIAL.dark ?? persisted('metro2.dark', window.matchMedia('(prefers-color-scheme: dark)').matches),
  );
  const [cityId, setCityId] = useState<string>(() => OPENED_CITY ?? APP_CITY ?? persisted('metro2.city', 'chennai'));
  /** A route from the opening link, applied once its city has loaded. */
  const pendingRoute = useRef(OPENED_CITY && (OPENED.from || OPENED.to) ? { city: OPENED_CITY, from: OPENED.from, to: OPENED.to } : null);
  const [toast, setToast] = useState<string | null>(null);
  const [view, setView] = useState<MapViewMode>(() => APP_INITIAL.view ?? persisted('metro2.view', 'schematic'));
  /** Experimental 3D map: geographic view only, never remembered. */
  const [show3d, setShow3d] = useState(false);
  const [showFuture, setShowFuture] = useState<boolean>(() => APP_INITIAL.future ?? persisted('metro2.future', true));
  const [city, setCity] = useState<City | null>(null);
  const [sel, setSel] = useState<{ from: string | null; to: string | null }>({ from: null, to: null });
  const fromId = sel.from;
  const toId = sel.to;
  const [activeRoute, setActiveRoute] = useState(0);
  const [searchTarget, setSearchTarget] = useState<'from' | 'to' | null>(null);
  const [showService, setShowService] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showCities, setShowCities] = useState(false);
  const [showTimeline, setShowTimeline] = useState(false);
  const [popover, setPopover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  /** The ride-along screen is open, for this route (kept as it was when the ride began: the plan is worked out afresh every minute). */
  const [riding, setRiding] = useState<Route | null>(null);
  const openSheet = useCallback((id: string) => { setPopover(null); setSheet(id); }, []);
  const [fontsReady, setFontsReady] = useState(0);
  const [showLangs, setShowLangs] = useState(false);
  /** Bumped by the Android app to play the zoom-in after its welcome screen. */
  const [intro, setIntro] = useState(0);

  const userService = useService(cityId);
  const feed = useOfficialFeed(cityId);
  // Web notifications of the operator's service notices, while the app is open (the Android app has real push).
  const [notify, setNotify] = useState<boolean>(() => persisted('metro2.notify', false) && typeof Notification !== 'undefined' && Notification.permission === 'granted');
  const [notifyBlocked, setNotifyBlocked] = useState(false);
  const chooseNotify = async (on: boolean) => {
    if (!on) { setNotify(false); persist('metro2.notify', false); return; }
    if (typeof Notification === 'undefined') { setNotifyBlocked(true); return; }
    const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    setNotifyBlocked(perm !== 'granted');
    if (perm === 'granted') { setNotify(true); persist('metro2.notify', true); }
  };
  useEffect(() => {
    if (!notify || !feed || IN_APP) return;
    const key = `metro2.notified.${cityId}`;
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(key) ?? '[]'); } catch { /* none yet */ }
    const ids = feed.notices.filter((n) => n.kind !== 'info').map((n) => String(n.id));
    const first = !localStorage.getItem(key);
    const fresh = feed.notices.filter((n) => n.kind !== 'info' && !seen.includes(String(n.id)));
    try { localStorage.setItem(key, JSON.stringify(ids.slice(0, 200))); } catch { /* storage full */ }
    if (first) return;                         // the notices already up when notifications were turned on are not news
    for (const n of fresh.slice(0, 3)) {
      const title = `${n.operator ?? feed.operator}`, body = n.title;
      navigator.serviceWorker?.getRegistration().then((r) => { if (r) return r.showNotification(title, { body, tag: `${cityId}-${n.id}`, data: { url: location.href } }); new Notification(title, { body }); })
        .catch(() => { try { new Notification(title, { body }); } catch { /* not allowed */ } });
    }
  }, [notify, feed, cityId]);
  const liveFeed = useLiveTrains(city);
  // Re-evaluate notice windows every minute so closures lift on time.
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60000));
  useEffect(() => { const t = window.setInterval(() => setMinute(Math.floor(Date.now() / 60000)), 30000); return () => window.clearInterval(t); }, []);
  // operator notices put away with ×; a closure stays until it ends
  const [dismissed, setDismissed] = useState<string[]>(() => persisted('metro2.notices.dismissed', [] as string[]));
  const dismissNotice = (k: string) => setDismissed((d) => { const next = [...d.slice(-50), k]; persist('metro2.notices.dismissed', next); return next; });
  const official = useMemo(() => (city ? officialState(city, feed) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [city, feed, minute]);
  // lines with special timings today (festival service): one card per distinct note
  const specials = useMemo(() => {
    if (!city) return [];
    const today = todayISO();
    const seen = new Map<string, SpecialDay>();
    for (const l of city.lines) { const sp = l.specialDays?.[today]; if (sp && !seen.has(sp.note.en)) seen.set(sp.note.en, sp); }
    return [...seen.values()].map((sp, i) => ({ key: `${city.id}:sp:${today}:${i}`, sp })).filter((x) => !dismissed.includes(x.key));
  }, [city, minute, dismissed]);
  const shownNotices = (official?.notices ?? []).filter((n) => !dismissed.includes(`${city?.id}:${n.id}`)).length + specials.length;
  // Operator closures underneath, the user's own edits on top.
  const service = useMemo(() => ({
    ...userService,
    closures: { ...(official?.closures ?? {}), ...userService.closures },
  }), [userService, official]);

  useEffect(() => {
    persist('metro2.lang', lang);
    ensureFont(lang);
    document.documentElement.lang = lang;
    document.documentElement.style.setProperty('--font-display', fontStack(lang));
    setMeasureFont(fontStack(lang));
    // Re-measure labels once a newly requested script font arrives.
    document.fonts?.ready.then(() => { clearTextCache(); setFontsReady((n) => n + 1); });
  }, [lang]);
  // Close the language menu on any outside tap or Escape.
  useEffect(() => {
    if (!showLangs) return;
    const off = (e: Event) => { if (!(e.target as Element).closest?.('.langmenu-wrap')) setShowLangs(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowLangs(false); };
    document.addEventListener('pointerdown', off);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off); document.removeEventListener('keydown', esc); };
  }, [showLangs]);
  useEffect(() => {
    persist('metro2.dark', dark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);
  useEffect(() => { persist('metro2.city', cityId); }, [cityId]);
  useEffect(() => { persist('metro2.view', view); if (view !== 'geo') setShow3d(false); }, [view]);
  useEffect(() => { setShow3d(false); }, [cityId]);
  useEffect(() => { persist('metro2.future', showFuture); }, [showFuture]);

  // Label widths are measured with the web font; re-measure once it arrives.
  useEffect(() => {
    document.fonts?.ready.then(() => { clearTextCache(); setFontsReady((n) => n + 1); });
    // a script's font is fetched only when its first name is drawn (after `ready`): measure again then
    const on = () => { clearTextCache(); setFontsReady((n) => n + 1); };
    document.fonts?.addEventListener?.('loadingdone', on);
    return () => document.fonts?.removeEventListener?.('loadingdone', on);
  }, []);

  // Load city data (lazy, code-split).
  useEffect(() => {
    let live = true;
    const meta = CITIES.find((c) => c.id === cityId) ?? CITIES[0];
    setCity(null);
    meta.load().then((data) => {
      if (live) setCity(data);
    }).catch(() => {
      if (live && meta.id !== 'chennai') setCityId('chennai');
    });
    return () => { live = false; };
  }, [cityId]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const prep = useMemo(() => (city ? prepareCity(city) : null), [city, fontsReady]);

  useEffect(() => { setSel({ from: null, to: null }); setActiveRoute(0); setPopover(null); }, [cityId]);

  useEffect(() => {
    const p = pendingRoute.current;
    if (!city || !p || p.city !== city.id) return;
    pendingRoute.current = null;
    const ok = (id?: string) => (id && city.stations[id] ? id : null);
    setSel({ from: ok(p.from), to: ok(p.to) });
  }, [city]);

  // Keep the address bar a shareable link to what's on screen.
  useEffect(() => {
    if (!city || city.id !== cityId || pendingRoute.current) return;
    const url = linkFor(cityId, fromId, toId, lang);
    if (url !== location.pathname + location.search) history.replaceState(null, '', url);
  }, [city, cityId, fromId, toId, lang]);

  useEffect(() => {
    if (!toast) return;
    const t2 = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(t2);
  }, [toast]);

  const shareRoute = async () => {
    if (!city || !fromId || !toId) return;
    const url = ORIGIN + linkFor(city.id, fromId, toId, lang);
    const title = `${loc(city.stations[fromId].name, lang)} – ${loc(city.stations[toId].name, lang)}`;
    const r = routes[activeRoute];
    const text = r ? `${title} · ${r.totalTime} ${t('min', lang)} · ${loc(city.name, lang)} Metro` : title;
    if (appShare(title, text, url)) return;
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); return; } catch { /* cancelled or unsupported: copy instead */ }
    }
    try { await navigator.clipboard.writeText(url); setToast(t('link_copied', lang)); } catch { setToast(url); }
  };

  // Drop selections that point at newly closed stations.
  useEffect(() => {
    setSel((s) => {
      const from = s.from && service.closures[s.from] ? null : s.from;
      const to = s.to && service.closures[s.to] ? null : s.to;
      return from === s.from && to === s.to ? s : { from, to };
    });
  }, [service]);

  const routes: Route[] = useMemo(() => {
    if (!city || !fromId || !toId) return [];
    return findRoutes(city, service, fromId, toId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, service, fromId, toId, minute]);

  useEffect(() => { setActiveRoute(0); }, [fromId, toId]);

  // Tap flow: first tap is From, second is To, a third starts a new trip.
  // Stations you can't board (closed, not yet open) show their status card instead.
  const onTapStation = useCallback((id: string, x: number, y: number) => {
    if (!prep || prep.stations[id].status !== 'open' || service.closures[id]) {
      setPopover((p) => (p?.id === id ? null : { id, x, y }));
      return;
    }
    setPopover(null);
    // First tap: From. Second: To. Any later tap moves the destination there,
    // extending (or shortening) the trip; tapping From again starts over.
    setSel((s) => {
      if (!s.from) return { from: id, to: s.to === id ? null : s.to };
      if (s.from === id) return { from: null, to: null };
      return s.to === id ? s : { ...s, to: id };
    });
  }, [prep, service]);
  const closePopover = useCallback(() => setPopover(null), []);

  const pick = (which: 'from' | 'to', id: string) => {
    setSel((s) => {
      const other = which === 'from' ? s.to : s.from;
      if (other === id) return which === 'from' ? { from: id, to: null } : { from: null, to: id };
      return { ...s, [which]: id };
    });
    setPopover(null);
  };

  const swap = () => setSel((s) => ({ from: s.to, to: s.from }));

  // Android app: commands from its native menu, and what the map shows, for that menu.
  const openRef = useRef({ showLangs, searchTarget, sheet, popover, showService, showTimeline, showCities, sel, show3d, riding });
  openRef.current = { showLangs, searchTarget, sheet, popover, showService, showTimeline, showCities, sel, show3d, riding };
  useEffect(() => {
    if (!IN_APP) return;
    exposeCommands({
      setCity: (id) => { if (CITIES.some((c) => c.id === id)) setCityId(id); },
      setLang: (l) => { if (l in LANG_META) setLang(l as Lang); },
      setDark,
      setView,
      setFuture: setShowFuture,
      openService: () => { setPopover(null); setShowService(true); },
      openTimeline: () => { setPopover(null); setShowTimeline(true); },
      set3d: (on) => { if (on) setView('geo'); setShow3d(on); },
      intro: () => setIntro((n) => n + 1),
      back: () => {
        const o = openRef.current;
        if (o.riding) setRiding(null);
        else if (o.showLangs) setShowLangs(false);
        else if (o.searchTarget) setSearchTarget(null);
        else if (o.sheet) setSheet(null);
        else if (o.popover) setPopover(null);
        else if (o.showService) setShowService(false);
        else if (o.showTimeline) setShowTimeline(false);
        else if (o.showCities) setShowCities(false);
        else if (o.show3d) setShow3d(false);
        else if (o.sel.from || o.sel.to) setSel({ from: null, to: null });
        else return false;
        return true;
      },
    });
  }, []);
  const ready = !!(city && prep && city.id === cityId);
  const appHasFuture = !!prep && Object.values(prep.stations).some((s) => s.status !== 'open');
  const appDisrupted = hasDisruptions(userService) || Object.keys(official?.closures ?? {}).length > 0;
  useEffect(() => {
    if (!IN_APP) return;
    reportState({ ready, city: cityId, lang, dark, view, future: showFuture, hasFuture: appHasFuture, disrupted: appDisrupted, route: !!(fromId || toId), has3d: CITIES_3D.includes(cityId), threeD: show3d,
      panel: showService ? 'service' : showTimeline ? 'timeline' : null });
  }, [ready, cityId, lang, dark, view, showFuture, appHasFuture, appDisrupted, fromId, toId, show3d, showService, showTimeline]);

  if (!city || !prep) {
    return (
      <div className="app">
        <div className="splash">
          <div className="roundel" />
          <div className="word">{SUBURBAN ? 'India Suburban Rail' : t('app_title', lang)}</div>
        </div>
      </div>
    );
  }

  const menu = langMenu(city.languages);
  const usable = (id: string) => prep.stations[id].status === 'open' && !service.closures[id];
  const hint = !fromId ? t('choose_from', lang) : !toId ? t('choose_to', lang) : null;
  const noRoute = fromId && toId && routes.length === 0;
  const disrupted = hasDisruptions(userService) || Object.keys(official?.closures ?? {}).length > 0;
  const hasFuture = Object.values(prep.stations).some((s) => s.status !== 'open');

  return (
    <div className={`app${IN_APP ? ' inapp' : ''}`}>
      <MapView
        prep={prep}
        service={service}
        lang={lang}
        subLang={lang === 'en' ? null : 'en'}
        topExtra={(service.alerts.length > 0 || shownNotices > 0) ? 72 : 0}
        dark={dark}
        live={liveFeed?.trains}
        view={view}
        showFuture={showFuture}
        fromId={fromId}
        toId={toId}
        route={routes[activeRoute] ?? null}
        onLongPressStation={openSheet} onTapStation={onTapStation}
        onTapEmpty={closePopover}
        onGesture={closePopover}
        intro={intro}
        threeD={show3d}
        on3dFail={() => setShow3d(false)}
      />

      {/* one glass button opens the menu, as in the Android app (which draws its own native one) */}
      {!IN_APP && <MenuButton lang={lang} dot={disrupted} onClick={() => setShowMenu(true)} />}
      {showMenu && !IN_APP && (
        <SettingsMenu city={city} lang={lang} langs={menu} dark={dark} view={view} hasFuture={hasFuture} showFuture={showFuture}
          disrupted={disrupted} has3d={!SUBURBAN && CITIES_3D.includes(city.id)} show3d={show3d}
          onClose={() => setShowMenu(false)} onDark={setDark} onLang={setLang} onFuture={setShowFuture}
          onView={(v) => { setView(v); if (v === 'schematic') setShow3d(false); }}
          on3d={(v) => { if (v) setView('geo'); setShow3d(v); }}
          notify={notify} notifyBlocked={notifyBlocked} onNotify={chooseNotify}
          onCity={(id) => { setShowMenu(false); setCityId(id); }}
          onTimeline={() => { setShowMenu(false); setShowTimeline(true); }}
          onService={() => { setShowMenu(false); setShowService(true); }} />
      )}

      {view === 'geo' && !show3d && <div className="attrib">{t('geo_hint', lang)} · © OpenStreetMap contributors</div>}

      {(service.alerts.length > 0 || shownNotices > 0) && (
        <NoticeStack items={[
          ...specials.map(({ key, sp }) => ({
            key,
            node: (
              <div className="alertcard info official">
                <span className="op">{city!.agency}</span>
                <span style={{ flex: 1 }}>{loc(sp.note, lang)}</span>
                <button className="x" onClick={() => dismissNotice(key)} aria-label="Dismiss"><Icon name="x" /></button>
              </div>
            ),
          })),
          ...(official?.notices ?? []).filter((n) => !dismissed.includes(`${city.id}:${n.id}`)).map((n) => ({
            key: `o${n.id}`,
            node: (
              <a className={`alertcard ${n.kind === 'closure' || (n.kind === 'disruption' && n.affects !== 'tickets') ? 'critical' : 'info'} official`}
                href={n.url} target="_blank" rel="noreferrer">
                <span className="op">{n.operator ?? feed?.operator}</span>
                <span style={{ flex: 1 }}>
                  <b>{noticeTitle(n, lang)}</b>
                  {n.kind === 'reopen' && !n.affects && <span className="sub">{t('reopened', lang)}</span>}
                  {n.kind === 'closure' && (
                    <span className="sub">
                      {n.stations?.length} {t('stations_count', lang)} · {t(n.mode === 'entry' ? 'entry_mode' : 'skip_mode', lang)}
                      {n.until && <> · {t('until', lang)} {formatDateTime(n.until, lang)}</>}
                    </span>
                  )}
                  {n.affects && (
                    <span className="sub">
                      {(n.lines ?? []).map((id) => city.lines.find((l) => l.id === id)).filter(Boolean).map((l) => loc(l!.name, lang)).join(', ')}
                      {(n.lines ?? []).length > 0 && ' · '}
                      {n.kind === 'notice' && n.from
                        ? <>{t('notice_from', lang)} {formatDateTime(n.from, lang, true)}</>
                        : formatDateTime(n.seenAt ?? n.from ?? n.date, lang)}
                    </span>
                  )}
                </span>
                <span className="x"><Icon name="arrow-up-right" /></span>
                {n.kind !== 'closure' && (
                  <button className="x" aria-label="Dismiss"
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); dismissNotice(`${city.id}:${n.id}`); }}>
                    <Icon name="x" />
                  </button>
                )}
              </a>
            ),
          })),
          ...service.alerts.map((a) => ({
            key: a.id,
            node: (
              <div className={`alertcard ${a.severity}`}>
                <span style={{ flex: 1 }}>{a.text}</span>
                <button className="x" onClick={() => removeAlert(city.id, a.id)} aria-label="Dismiss"><Icon name="x" /></button>
              </div>
            ),
          })),
        ]} />
      )}

      {hint && !popover && !searchTarget && !showService && !showCities && !showTimeline && <div className="hint">{hint}</div>}
      {toast && <div className="hint toast">{toast}</div>}
      {!IN_APP && !SUBURBAN && <InstallPrompt lang={lang} ready={routes.length > 0} />}
      {noRoute && <div className="hint" style={{ background: 'var(--danger)' }}>{t('no_route', lang)}</div>}

      {routes.length === 0 && (
        <div className="odbar" style={hint && !popover ? { bottom: 'calc(env(safe-area-inset-bottom, 0px) + 76px)' } : undefined}>
          <button className="odchip" onClick={() => setSearchTarget('from')}>
            <span className="mark a">A</span>
            <span className="txt">
              <div className="lab">{t('from', lang)}</div>
              <div className={`val${fromId ? '' : ' empty'}`}>
                {fromId ? loc(city.stations[fromId].name, lang) : t('search_station', lang)}
              </div>
            </span>
          </button>
          <button className="odchip" onClick={() => setSearchTarget('to')}>
            <span className="mark b">B</span>
            <span className="txt">
              <div className="lab">{t('to', lang)}</div>
              <div className={`val${toId ? '' : ' empty'}`}>
                {toId ? loc(city.stations[toId].name, lang) : t('search_station', lang)}
              </div>
            </span>
          </button>
        </div>
      )}

      {routes.length > 0 && (
        <>
          <TripSheet city={city} service={service} lang={lang} dark={dark} routes={routes}
            active={activeRoute} onSelectRoute={setActiveRoute} onInfo={setSheet} onRide={() => setRiding(routes[activeRoute] ?? null)}
            actions={<>
              <button className="pillbtn" onClick={shareRoute}>
                <Icon name="share" className="pillicon" />
                {t('share', lang)}
              </button>
              <button className="pillbtn" onClick={swap}><Icon name="arrow-down-up" className="pillicon" /> {t('swap', lang)}</button>
              <button className="pillbtn" onClick={() => setSel({ from: null, to: null })}><Icon name="x" className="pillicon" /> {t('clear', lang)}</button>
            </>} />
        </>
      )}

      {riding && (
        <Suspense fallback={null}>
          <RideAlong city={city} lang={lang} dark={dark} route={riding} fake={RIDE_FAKE} onClose={() => setRiding(null)} />
        </Suspense>
      )}

      {popover && (
        <StationPopover prep={prep} service={service} id={popover.id} x={popover.x} y={popover.y}
          lang={lang} dark={dark} onFrom={(id) => pick('from', id)} onTo={(id) => pick('to', id)}
          onInfo={(id) => { setPopover(null); setSheet(id); }} />
      )}

      {sheet && city.stations[sheet] && (
        <StationSheet city={city} id={sheet} lang={lang} dark={dark} onClose={() => setSheet(null)}
          onFrom={(id) => { setSheet(null); pick('from', id); }} onTo={(id) => { setSheet(null); pick('to', id); }} />
      )}

      {searchTarget && (
        <StationSearch
          city={city}
          service={service}
          lang={lang}
          dark={dark}
          isUsable={usable}
          title={searchTarget === 'from' ? t('from', lang) : t('to', lang)}
          onClose={() => setSearchTarget(null)}
          onPick={(id) => { pick(searchTarget, id); setSearchTarget(null); }}
        />
      )}
      {showService && (
        <ServicePanel city={city} service={userService} official={official} operator={feed?.operator} lang={lang} dark={dark} onClose={() => setShowService(false)} />
      )}
      {showTimeline && (
        <FuturePanel prep={prep} lang={lang} dark={dark} onClose={() => setShowTimeline(false)}
          onPickStation={(id) => { setShowTimeline(false); setShowFuture(true); setPopover({ id, x: window.innerWidth / 2, y: window.innerHeight / 2 }); }} />
      )}
      {showCities && (
        <CityPicker lang={lang} currentId={cityId} onClose={() => setShowCities(false)}
          onPick={(id) => { setCityId(id); setShowCities(false); }} />
      )}
    </div>
  );
};
