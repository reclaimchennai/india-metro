import React, { useEffect, useRef, useState } from 'react';
import type { City, Lang, Route } from '../core/types';
import { loc, t } from '../core/i18n';
import { textOn } from '../core/contrast';
import { MotionDetector } from '../core/motion';
import { RideTracker, planRide, type RideAlert, type RideLegPlan, type RideView } from '../core/ride';
import { buzz, canBuzz, keepAwake, startFake, startMotion, watchPosition, type SensorStatus, type Source } from '../core/sensors';
import { Icon } from './Icon';

/**
 * Riding along: the next stop in large type, and a buzz and a full-screen notice before the
 * rider's own, for riders who cannot hear the announcements or see the displays through a crowd.
 * The position comes from src/core/ride.ts (the plan, the phone's motion, GPS where there is sky,
 * and the rider's own tap). A trial: the motion thresholds are not yet tuned on recorded rides,
 * which is what "Record this ride" is for.
 */
interface Props {
  city: City;
  lang: Lang;
  dark: boolean;
  route: Route;
  /** Not 0: a made-up phone rides the plan this many times faster than life (/?ridefake=20), to try the screen at a desk. */
  fake?: number;
  onClose: () => void;
}

/** Letters in the longest word: a long one gets smaller type so that it is not broken across lines. */
const longest = (s: string) => Math.max(0, ...s.split(/[\s-]+/).map((w) => [...w].length));

const BUZZ: Record<RideAlert['kind'], number[]> = { soon: [300, 150, 300], now: [700, 200, 700, 200, 700], notyet: [120, 80, 120] };

interface Recording { t0: number; samples: number[]; marks: [number, string][]; changes: [number, string, string][] }

interface Live {
  tracker: RideTracker;
  detector: MotionDetector;
  source: Source;
  legs: RideLegPlan[];
  rec: Recording | null;
}

export const RideAlong: React.FC<Props> = ({ city, lang, dark, route, fake: FAKE = 0, onClose }) => {
  const [view, setView] = useState<RideView | null>(null);
  const [status, setStatus] = useState<SensorStatus>('on');
  const [alert, setAlert] = useState<RideAlert | null>(null);
  const [recording, setRecording] = useState(false);
  const [marks, setMarks] = useState(0);
  const live = useRef<Live | null>(null);
  const stops = useRef<(() => void)[]>([]);

  useEffect(() => () => { stops.current.forEach((f) => f()); live.current?.source.stop(); }, []);

  const name = (id: string | null) => (id ? loc(city.stations[id]?.name, lang) : '');
  const english = (id: string | null) => (id && lang !== 'en' ? city.stations[id]?.name.en ?? '' : '');
  const line = (id: string) => city.lines.find((l) => l.id === id);

  /** From the Start tap: an iPhone gives the motion sensor only when asked from one. */
  const start = async () => {
    const legs = planRide(city, route);
    const detector = new MotionDetector();
    const tracker = new RideTracker(legs, Date.now());
    const me: Live = { tracker, detector, legs, rec: null, source: { status: 'none', now: () => Date.now(), stop: () => {} } };
    live.current = me;
    const onSample = (s: { t: number; x: number; y: number; z: number }) => {
      const r = me.rec;
      if (r) r.samples.push(Math.round(s.t - r.t0), Math.round(s.x * 1000) / 1000, Math.round(s.y * 1000) / 1000, Math.round(s.z * 1000) / 1000);
      for (const step of detector.push(s)) {
        if (!step.change) continue;
        tracker.motion(step.change);
        r?.changes.push([Math.round(step.change.t - r.t0), step.change.from, step.change.to]);
      }
    };
    setView(tracker.view(Date.now()));
    me.source = FAKE ? await startFake(legs, FAKE, onSample) : await startMotion(onSample);
    setStatus(me.source.status);
    const tick = () => {
      const now = me.source.now();
      tracker.tick(now, me.source.status === 'on' ? detector.state : null);
      for (const a of tracker.takeAlerts()) { setAlert(a); buzz(BUZZ[a.kind]); }
      setView(tracker.view(now));
    };
    const id = window.setInterval(tick, FAKE ? 100 : 500);
    stops.current.push(() => window.clearInterval(id), keepAwake());
    if (!FAKE) stops.current.push(watchPosition((lat, lon, acc) => tracker.fix(me.source.now(), lat, lon, acc, me.source.status === 'on' ? detector.state : null)));
  };

  // a notice clears itself, except "get off here", which stays until the rider taps it or walks on
  useEffect(() => {
    if (!alert || alert.kind === 'now') return;
    const id = window.setTimeout(() => setAlert(null), alert.kind === 'soon' ? 12000 : 8000);
    return () => window.clearTimeout(id);
  }, [alert]);

  const say = (index: number, moving: boolean) => {
    const me = live.current;
    if (!me) return;
    me.tracker.setAt(me.source.now(), index, moving);
    setAlert(null);
    for (const a of me.tracker.takeAlerts()) { setAlert(a); buzz(BUZZ[a.kind]); }
    setView(me.tracker.view(me.source.now()));
  };

  const record = () => {
    const me = live.current;
    if (!me) return;
    me.rec = me.rec ? null : { t0: me.source.now(), samples: [], marks: [], changes: [] };
    setRecording(!!me.rec); setMarks(0);
  };
  const mark = (what: string) => {
    const me = live.current;
    if (!me?.rec) return;
    me.rec.marks.push([Math.round(me.source.now() - me.rec.t0), what]);
    setMarks(me.rec.marks.length);
  };
  const save = () => {
    const me = live.current;
    if (!me?.rec) return;
    const body = JSON.stringify({
      v: 1, city: city.id, started: new Date(me.rec.t0).toISOString(), device: navigator.userAgent,
      legs: me.legs.map((L) => ({ line: L.line, stops: L.stops, run: L.run })),
      // samples: milliseconds since the start, then x, y, z in m/s² (gravity included), four numbers a sample
      samples: me.rec.samples, marks: me.rec.marks, changes: me.rec.changes,
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    a.download = `ride-${city.id}-${new Date(me.rec.t0).toISOString().slice(0, 16).replace(/[:T]/g, '')}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };

  if (!view) {
    return (
      <div className="ride intro" role="dialog" aria-modal="true" aria-label={t('ride_along', lang)}>
        <button className="ride-x" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        <div className="ride-intro">
          <span className="ride-icon"><Icon name="accessibility" /></span>
          <h2>{t('ride_along', lang)} <span className="ride-trial">{t('ride_trial', lang)}</span></h2>
          <p>{t('ride_intro', lang)}</p>
          {!canBuzz && <p className="ride-note">{t('ride_no_buzz', lang)}</p>}
          <button className="ride-go" onClick={start}>{t('ride_start', lang)}</button>
        </div>
      </div>
    );
  }

  const me = live.current!;
  const L = me.legs[view.leg];
  const ld = line(view.line);
  const bg = ld ? (dark && ld.colorDark ? ld.colorDark : ld.color) : '#444';
  const fg = `#${textOn(bg).color}`;
  const lineName = ld ? loc(ld.name, lang) : view.line;
  const between = view.phase === 'run' || view.phase === 'held';
  const last = L.stops.length - 1;
  const changing = view.leg < me.legs.length - 1;

  // what the big type says
  const label = view.phase === 'done' ? t('ride_arrived', lang)
    : view.phase === 'wait' ? t('ride_board', lang)
    : view.phase === 'change' ? `${t('ride_walk_to', lang)} ${lineName}`
    : view.phase === 'dwell' ? t('ride_at', lang)
    : view.phase === 'held' ? t('ride_held', lang)
    : t('ride_next', lang);
  const big = view.phase === 'done' ? view.alight : between ? view.next : view.at;
  const mins = between && view.toNext !== null && view.toNext > 45 ? Math.round(view.toNext / 60) : 0;

  // the stops around the train: the one before, where it is, the next three, and the rider's own if it is further on.
  // Each is a button: tapping one tells the screen the train is standing there.
  const from = view.phase === 'done' ? last : view.index;
  const rows: number[] = [];
  for (let i = Math.max(0, from - 1); i <= Math.min(last, from + 3); i++) rows.push(i);
  const skipped = last - rows[rows.length - 1] - 1;
  if (rows[rows.length - 1] !== last) rows.push(last);

  const sure = view.confidence === 'high';
  const basis = status !== 'on' && view.source === 'clock' ? t('ride_no_sensor', lang)
    : view.source === 'sensor' ? t('ride_src_sensor', lang)
    : view.source === 'gps' ? t('ride_src_gps', lang)
    : view.source === 'rider' ? t('ride_src_rider', lang)
    : t('ride_src_clock', lang);

  return (
    <div className="ride" role="dialog" aria-modal="true" aria-label={t('ride_along', lang)}>
      <div className="ride-band" style={{ background: bg, color: fg }}>
        <span className="ride-line">{lineName} · {t('towards', lang)} {name(view.towards)}</span>
        <button className="ride-x" onClick={onClose} aria-label="Close" style={{ color: fg }}><Icon name="x" /></button>
      </div>

      <div className="ride-main" aria-live="polite">
        <div className="ride-label">{label}{mins > 0 && <span className="ride-eta"> · ~{mins} {t('min', lang)}</span>}</div>
        <div className={`ride-big${longest(name(big)) > 13 ? ' small' : longest(name(big)) > 9 ? ' mid' : ''}`}>{name(big)}</div>
        {english(big) && <div className="ride-en">{english(big)}</div>}
      </div>

      {view.phase !== 'done' && (
        <div className="ride-stops" style={{ '--rc': bg } as React.CSSProperties}>
          {rows.map((i, n) => (
            <React.Fragment key={i}>
              {n === rows.length - 1 && skipped > 0 && <div className="ride-gap">{skipped} {t(skipped === 1 ? 'stop' : 'stops', lang)}</div>}
              <button className={`ride-stop${i < from ? ' passed' : i === from ? (between ? ' left' : ' here') : ''}${i === last ? ' mine' : ''}`}
                disabled={view.phase === 'wait' || view.phase === 'change'} onClick={() => say(i, false)}>
                <span className="dot" />
                <span className="nm">{name(L.stops[i])}</span>
                {i === last && <span className="tag">{changing ? t('ride_change_here', lang) : t('ride_get_off', lang)}</span>}
              </button>
            </React.Fragment>
          ))}
        </div>
      )}

      <div className="ride-foot">
        <div className={`ride-basis${sure ? '' : ' unsure'}`}>
          {!sure && <Icon name="triangle-alert" />} {sure ? basis : view.source === 'clock' ? basis : t('ride_unsure', lang)}
        </div>
        {(view.phase === 'wait' || view.phase === 'change') && <button className="ride-btn" onClick={() => say(0, true)}>{t('ride_train_left', lang)}</button>}
        {view.phase !== 'done' && view.phase !== 'wait' && view.phase !== 'change' && <div className="ride-hint">{t('ride_tap_stop', lang)}</div>}
        <div className="ride-rec">
          <button className={`ride-recbtn${recording ? ' on' : ''}`} onClick={record}><span className="led" /> {t('ride_record', lang)}</button>
          {recording && (
            <div className="ride-marks">
              <button onClick={() => mark('station')}>{t('ride_mark_station', lang)}</button>
              <button onClick={() => mark('moving')}>{t('ride_mark_moving', lang)}</button>
              <button onClick={() => mark('hold')}>{t('ride_mark_hold', lang)}</button>
              <button className="save" onClick={save}><Icon name="download" /> {t('ride_save', lang)} ({marks})</button>
            </div>
          )}
        </div>
      </div>

      {alert && (
        <button className={`ride-alert ${alert.kind}`} onClick={() => setAlert(null)}>
          <span className="what">
            {alert.kind === 'notyet' ? t('ride_not_yet', lang)
              : alert.kind === 'soon' ? t(alert.change ? 'ride_change_next' : 'ride_get_off_next', lang)
              : t(alert.change ? 'ride_change_here' : 'ride_get_off', lang)}
          </span>
          {alert.kind !== 'notyet' && <span className={`where${longest(name(alert.station)) > 9 ? ' mid' : ''}`}>{name(alert.station)}</span>}
          {alert.kind !== 'notyet' && english(alert.station) && <span className="where-en">{english(alert.station)}</span>}
        </button>
      )}
    </div>
  );
};
