import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { City, Lang, Route, ServiceState } from '../core/types';
import { loc, t } from '../core/i18n';
import { effectiveHeadway, pastLastTrain } from '../core/routing';
import { serviceHours } from '../core/timetable';
import { type LegTimes, type StopState, stopStates, tripTimes, underway } from '../core/schedule';
import { type CrowdLevel, type CrowdTable, crowdAt, loadCrowd } from '../core/crowd';

/** Seats likely: sitting (green); standing room or crowded: standing (orange); packed, the absolute peak: the great squeeze (red). */
const crowdKind = (l: CrowdLevel) => (l === 0 ? 'sit' : l === 3 ? 'squeeze' : 'stand');
import { LevelAnim, TrainOutline } from './TransferArt';
import { Icon } from './Icon';

interface Props {
  city: City;
  service: ServiceState;
  lang: Lang;
  dark: boolean;
  routes: Route[];
  active: number;
  onSelectRoute: (i: number) => void;
  /** Buttons that ride on top of the sheet (swap, clear). */
  actions?: React.ReactNode;
  /** Open a station's information sheet. */
  onInfo?: (id: string) => void;
  /** Open the ride-along screen for the route shown. */
  onRide?: () => void;
}

/** Minutes between the next two trains, rounded, when they run that often. */
const legEvery = (leg: { departures?: number[] }) => {
  const d = leg.departures;
  if (!d || d.length < 2) return null;
  const m = (d[1] - d[0]) / 60000;
  return m > 0 && m < 90 ? Math.round(m * 2) / 2 : null;
};

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** Live "train in m:ss" for the train this plan catches, and the two after it. */
const NextTrains: React.FC<{ times: number[]; exact: boolean; lang: Lang; color: string }> = ({ times, exact, lang, color }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  const ahead = times.filter((x) => x > now - 20000);
  if (!ahead.length) return null;
  const left = Math.max(0, Math.round((ahead[0] - now) / 1000));
  if (left >= 3 * 3600) {
    const tomorrow = new Date(ahead[0]).toDateString() !== new Date(now).toDateString();
    return (
      <div className="nexttrains">
        <span className="cd" style={{ borderColor: color }}>
          <span className="lbl">{t('next_train_leaves', lang)}</span>
          <b className="mono">{clock(ahead[0])}</b>
          {tomorrow && <span className="at">{t('tomorrow', lang)}</span>}
        </span>
      </div>
    );
  }
  const m = Math.floor(left / 60), sec = left % 60;
  const big = left >= 3600 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
  return (
    <div className="nexttrains" title={exact ? undefined : t('approx_times', lang)}>
      <span className="cd" style={{ borderColor: color }}>
        <span className="lbl">{left < 30 ? t('departing', lang) : t('train_in', lang)}</span>
        <b className="mono">{exact ? '' : '~'}{big}</b>
        <span className="at">{clock(ahead[0])}</span>
      </span>
      {ahead.length > 1 && (
        <span className="then">{t('then_at', lang)} {ahead.slice(1, 3).map((x) => `${exact ? '' : '~'}${clock(x)}`).join(' · ')}</span>
      )}
    </div>
  );
};

/**
 * The sheet folds down to a peek bar (time and fares) so the route can be seen on the map:
 * tap its top, or swipe it down; tap or swipe up to open it again. It follows the finger.
 */
const useFold = (resetKey: string) => {
  const sheet = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [folded, setFolded] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [travel, setTravel] = useState(0);
  const start = useRef<{ y: number; t: number } | null>(null);
  const swiped = useRef(false);
  useEffect(() => { setFolded(false); }, [resetKey]);
  // How far the sheet moves to leave only the head showing.
  useLayoutEffect(() => {
    const measure = () => {
      const s = sheet.current, h = head.current;
      if (s && h) setTravel(Math.max(0, s.offsetHeight - (h.offsetTop + h.offsetHeight) + 2));
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (sheet.current) ro.observe(sheet.current);
    return () => ro.disconnect();
  });
  const base = folded ? travel : 0;
  const y = drag === null ? base : Math.min(travel, Math.max(0, base + drag));
  const handlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.target as Element).closest('button, a')) return;
      start.current = { y: e.clientY, t: performance.now() };
      swiped.current = false;
      try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!start.current) return;
      const dy = e.clientY - start.current.y;
      if (drag !== null || Math.abs(dy) > 6) setDrag(dy);
    },
    onPointerUp: (e: React.PointerEvent) => {
      const s0 = start.current;
      start.current = null;
      if (!s0) return;
      const dy = e.clientY - s0.y, v = dy / Math.max(1, performance.now() - s0.t);
      setDrag(null);
      if (Math.abs(dy) <= 6) return;                                 // a tap: handled by its click
      swiped.current = true;
      if (dy > travel / 3 || v > 0.5) setFolded(true);               // down far or fast enough: fold
      else if (-dy > travel / 3 || v < -0.5) setFolded(false);       // up: open
    },
    // A tap toggles on its click, which still lands on the handle: toggling on pointer-up moved the
    // sheet first, and the tap's click then fell on whatever slid under the finger (Clear, a station).
    onClick: (e: React.MouseEvent) => {
      if ((e.target as Element).closest('button, a')) return;
      if (swiped.current) { swiped.current = false; return; }
      setFolded((f) => !f);
    },
    onPointerCancel: () => { start.current = null; setDrag(null); },
  };
  return { sheet, head, folded, y, dragging: drag !== null, handlers };
};

/** The clock, ticking every second (for the stop-by-stop progress). */
const useNow = () => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  return now;
};

export const TripSheet: React.FC<Props> = ({ city, service, lang, dark, routes, active, onSelectRoute, actions, onInfo, onRide }) => {
  const [openStops, setOpenStops] = useState<Record<number, boolean>>({});
  const route = routes[active];
  const tripKey = route ? `${route.legs.map((l) => (l.kind === 'ride' ? l.stations.join(',') : '')).join('|')}` : '';
  const fold = useFold(tripKey);
  const now = useNow();
  const [crowd, setCrowd] = useState<CrowdTable | null>(null);
  useEffect(() => { let on = true; loadCrowd(city.id).then((t) => { if (on) setCrowd(t); }); return () => { on = false; }; }, [city.id]);
  // Stop times of the trip. The app plans afresh every minute, and once the planned train has left it plans
  // the next one: the train already taken stays the one shown until it arrives.
  const fresh = useMemo(() => (route ? tripTimes(city, route) : []), [city, route]);
  const pinned = useRef<{ key: string; legs: LegTimes[] } | null>(null);
  if (!pinned.current || pinned.current.key !== tripKey || !underway(pinned.current.legs, now)) pinned.current = { key: tripKey, legs: fresh };
  const times = pinned.current.legs;
  const states = stopStates(times, now);
  const live = underway(times, now);
  if (!route) return null;
  const timesOf = (legIndex: number) => times.find((x) => x.leg === legIndex);
  // The folded sheet's line (and the head's): the stop the train runs to or stands at, with its time; before the
  // trip, the train to catch. As the bus card's next stop.
  const peek = () => {
    const lineColor = (id: string) => { const l = city.lines.find((x) => x.id === id); return l ? (dark && l.colorDark ? l.colorDark : l.color) : 'var(--ink)'; };
    for (const lt of times) {
      for (let k = 0; k < lt.stops.length; k++) {
        const st = states.get(`${lt.leg}:${k}`);
        if (!st || st === 'passed') continue;
        const s0 = lt.stops[k], m = Math.max(0, Math.round((s0.arr - now) / 60000));
        return (
          <div className="peeknext" style={{ ['--lc' as string]: lineColor(lt.line) } as React.CSSProperties}>
            <span className={`pdot st-${st}`} />
            {st === 'at'
              ? <span><b>{stName(s0.id)}</b> · {clock(s0.arr)}</span>
              : <span><b>{stName(s0.id)}</b> · {clock(s0.arr)} · {m < 1 ? '<1' : m} {t('min', lang)}</span>}
          </div>
        );
      }
    }
    const first = times[0]?.stops[0];
    if (!first || now > first.dep) return null;
    const m = Math.max(0, Math.round((first.dep - now) / 60000));
    return (
      <div className="peeknext" style={{ ['--lc' as string]: lineColor(times[0].line) } as React.CSSProperties}>
        <span className="pdot wait" />
        <span><b>{stName(first.id)}</b> · {clock(first.dep)} · {m < 1 ? '<1' : m} {t('min', lang)}</span>
      </div>
    );
  };
  const stateOf = (legIndex: number, k: number): StopState | undefined => states.get(`${legIndex}:${k}`);
  const etaLabel = (st: StopState | undefined, arr: number) => {
    if (st !== 'next' && st !== 'near') return null;
    const m = Math.max(0, Math.round((arr - now) / 60000));
    return <span className="eta">{m < 1 ? '<1' : m} {t('min', lang)}</span>;
  };

  const color = (lineId: string) => {
    const l = city.lines.find((x) => x.id === lineId)!;
    return dark && l.colorDark ? l.colorDark : l.color;
  };
  const lineName = (lineId: string) => loc(city.lines.find((x) => x.id === lineId)!.name, lang);
  const stName = (id: string) => loc(city.stations[id]?.name, lang);
  const info = (id: string) => onInfo && (
    <button className="st-info" onClick={() => onInfo(id)} aria-label={t('station_info', lang)} title={t('station_info', lang)}><Icon name="info" /></button>
  );

  const late = pastLastTrain(city, route);
  const firstRide = route.legs.find((l) => l.kind === 'ride');
  const headway = firstRide && firstRide.kind === 'ride'
    ? effectiveHeadway(city.lines.find((l) => l.id === firstRide.lineId)!, service)
    : 0;

  const origin = firstRide?.kind === 'ride' ? firstRide.stations[0] : '';
  const lastRide = [...route.legs].reverse().find((l) => l.kind === 'ride');
  const dest = lastRide?.kind === 'ride' ? lastRide.stations[lastRide.stations.length - 1] : '';

  return (
    <div ref={fold.sheet} className={`sheet${fold.folded ? ' folded' : ''}${fold.dragging ? ' dragging' : ''}`}
      style={{ transform: `translateY(${fold.y}px)` }}>
      {actions && <div className="sheet-actions">{actions}</div>}
      <div ref={fold.head} className="sheet-handle" {...fold.handlers} role="button" aria-expanded={!fold.folded}
        aria-label={fold.folded ? 'Show route details' : 'Hide route details'}>
      <div className="grab" />
      <div className="trip-head">
        <div>
          <div className="big">
            {route.totalTime}
            <small>{t('min', lang)}</small>
          </div>
          <div className="meta">
            {route.stops} {t(route.stops === 1 ? 'stop' : 'stops', lang)} · {route.distance} {t('km', lang)}
            {route.waitTime > 0 && <> · {t('wait', lang)} ~{route.waitTime}{t('minutes_short', lang)}</>}
          </div>
          {peek()}
        </div>
        <div className="fares">
          <span className="farechip"><span className="lbl">{t('token', lang)}</span> ₹{route.fare}</span>
          <span className="farechip"><span className="lbl">{t('card', lang)}</span> ₹{route.cardFare}</span>
        </div>
      </div>
      </div>

      {routes.length > 1 && (
        <div className="routetabs">
          {routes.map((r, i) => (
            <button key={i} className={`routetab${i === active ? ' on' : ''}`} onClick={() => onSelectRoute(i)}>
              {i === 0 ? t('faster', lang) : t('alternative', lang)}
              <small>
                {r.totalTime} {t('min', lang)}
                {r.transfers.length > 0 && <> · {t('route_via', lang)} {r.transfers.map(stName).join(', ')}</>}
              </small>
            </button>
          ))}
        </div>
      )}

      {onRide && (
        <button className="ridebtn" onClick={onRide}>
          <Icon name="accessibility" /> <b>{t('ride_along', lang)}</b> <span className="ride-trial">{t('ride_trial', lang)}</span>
          <span className="go"><Icon name="arrow-right" /></span>
        </button>
      )}

      <div className={`legs${times.length ? ' timed' : ''}`}>
        {late && <div className="warnrow err"><Icon name="alarm-clock" /> {t('last_train_warning', lang)}</div>}
        {headway >= 15 && (
          <div className="warnrow">
            <Icon name="triangle-alert" /> {t('headway', lang)}: {t('every', lang)} {headway} {t('min', lang)}
          </div>
        )}

        {route.legs.map((leg, i) => {
          if (leg.kind === 'ride') {
            const c = color(leg.lineId);
            const from = leg.stations[0];
            const inter = leg.stations.slice(1, -1);
            const lt = timesOf(i);
            const lastK = leg.stations.length - 1;
            // under way, the leg the train is on opens by itself so the lit stop can be seen
            const liveHere = live && inter.some((_, k) => { const st = stateOf(i, k + 1); return st === 'at' || st === 'next' || st === 'near'; });
            const open = openStops[i] ?? liveHere;
            const lineDef = city.lines.find((l) => l.id === leg.lineId)!;
            const stFirst = stateOf(i, 0), stLast = stateOf(i, lastK);
            // how full the train usually is on each hop, when it runs it (from the operator's ridership, where we have it)
            const hopCrowd: (CrowdLevel | undefined)[] = crowd && lt ? leg.stations.slice(1).map((b, k) => crowdAt(crowd, leg.lineId, leg.stations[k], b, lt.stops[k].dep)) : [];
            const known = hopCrowd.filter((x): x is CrowdLevel => x !== undefined);
            const worst = known.length ? (Math.max(...known) as CrowdLevel) : undefined;
            return (
              <div key={i} className="leg">
                <div className="rail">
                  <span className={`knot${stFirst ? ` st-${stFirst}` : ''}`} style={{ borderColor: c, background: c, ['--kc' as string]: c } as React.CSSProperties} />
                  <span className="bar" style={{ background: c }} />
                  {i === route.legs.length - 1 && <span className={`knot${stLast ? ` st-${stLast}` : ''}`} style={{ borderColor: c, background: c, ['--kc' as string]: c } as React.CSSProperties} />}
                </div>
                <div className="body">
                  <div className={`stname${stFirst ? ` st-${stFirst}` : ''}`}>
                    {lt && <span className="t">{clock(lt.stops[0].dep)}</span>}
                    {stName(from)}{info(from)}
                  </div>
                  <span className="linetag" style={{ background: c }}>
                    {lineName(leg.lineId)} · {t('towards', lang)} {stName(leg.towards)}
                  </span>
                  <div className="detail">
                    {leg.platform && <span>{t('platform', lang)} <b>{leg.platform}</b></span>}
                    {leg.platformNote && <span>{loc(leg.platformNote, lang)}</span>}
                    <span><b>{leg.time}</b> {t('min', lang)}</span>
                    <span>{t('every', lang)} {legEvery(leg) ?? effectiveHeadway(lineDef, service)} {t('min', lang)}</span>
                    {worst !== undefined && (
                      <span className={`crowd ${crowdKind(worst)}`} title={crowd?.source}>
                        {t(`crowd_${crowdKind(worst)}` as 'crowd_sit', lang)} <Icon name="users" />
                      </span>
                    )}
                  </div>
                  {leg.departures && leg.departures.length > 0 && !(lt && live && now >= lt.stops[0].dep) && <NextTrains times={leg.departures} exact={!!leg.exact} lang={lang} color={c} />}
                  {inter.length > 0 && (
                    <>
                      <button className="stopstoggle" onClick={() => setOpenStops((s) => ({ ...s, [i]: !s[i] }))}>
                        {!open && <span className="railgap" style={{ color: c }} aria-hidden />}
                        {leg.stations.length - 1} {t('stops', lang)}
                        <span className={`tri${open ? ' open' : ''}`}><Icon name="chevron-down" /></span>
                      </button>
                      {open && (
                        <div className="stops-list" style={{ color: c, ['--lc' as string]: c } as React.CSSProperties}>
                          {inter.map((id, k) => {
                            const st = stateOf(i, k + 1), tt = lt?.stops[k + 1];
                            return (
                              <div key={id} className={`istop${st ? ` st-${st}` : ''}`}>
                                {tt && <span className="t">{clock(tt.arr)}</span>}
                                <span className="nm">{stName(id)}</span>
                                {tt && etaLabel(st, tt.arr)}
                                {hopCrowd[k] === 3 && <span className="crowdtag squeeze">{t('crowd_squeeze', lang)}</span>}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                  {i === route.legs.length - 1 && (
                    <div className={`stname${stLast ? ` st-${stLast}` : ''}`} style={{ marginTop: 10 }}>
                      {lt && <span className="t">{clock(lt.stops[lastK].arr)}</span>}
                      {stName(dest)}{info(dest)}
                      {lt && etaLabel(stLast, lt.stops[lastK].arr)}
                    </div>
                  )}
                </div>
              </div>
            );
          }

          // transfer leg (the same train running on round a loop is no change: nothing to show)
          if (leg.through) return null;
          const prevT = timesOf(i - 1);
          const arrT = prevT?.stops[prevT.stops.length - 1];
          const stArr = prevT ? stateOf(i - 1, prevT.stops.length - 1) : undefined;
          return (
            <div key={i} className="leg transfer">
              <div className="rail">
                {/* the end of the segment just ridden, in its colour */}
                <span className={`knot${stArr ? ` st-${stArr}` : ''}`} style={{ borderColor: color(leg.fromLine), background: color(leg.fromLine), ['--kc' as string]: color(leg.fromLine) } as React.CSSProperties} />
                <span className="bar" />
              </div>
              <div className="body">
                <div className={`tlabel${stArr ? ` st-${stArr}` : ''}`}>
                  {arrT && <span className="t">{clock(arrT.arr)}</span>}
                  {t('transfer_at', lang)} {stName(leg.station)} <Icon name="arrow-right" /> {lineName(leg.toLine)}{info(leg.station)}
                </div>
                <div className="detail">
                  <span><b>{leg.time}</b> {t('min', lang)} {t('walk', lang)}</span>
                  {leg.spare !== undefined && (
                    <span className={leg.spare <= 1 || leg.spare > 120 ? 'spare tight' : 'spare'}>
                      {leg.spare > 120 ? t('connection_ended', lang) : leg.spare <= 1 ? t('tight_change', lang) : <><b>{leg.spare}</b> {t('min', lang)} {t('to_spare', lang)}</>}
                    </span>
                  )}
                  {leg.note && <span>{loc(leg.note, lang)}</span>}
                </div>
                {leg.move && <LevelAnim move={leg.move} from={color(leg.fromLine)} to={color(leg.toLine)} />}
                {leg.bestCar && (
                  <span className="wagon">
                    <TrainOutline pos={leg.bestCar} />
                    {t('board', lang)} {t(`car_${leg.bestCar}` as 'car_front', lang)} — {t('best_car_hint', lang)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
        <div className="detail" style={{ fontSize: 12, color: 'var(--ink-faint)', fontWeight: 600 }}>
          {origin && dest && (
            <>
              {(() => {
                const line = city.lines.find((l) => l.id === (firstRide as { lineId: string }).lineId);
                const h = line ? serviceHours(line) : undefined;
                return <>{t('first_train', lang)} {h?.first}{' · '}{t('last_train', lang)} {h?.last}</>;
              })()}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
