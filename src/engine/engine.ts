/**
 * The Android app's offline engine (metro-android, androidx.javascriptengine): the website's own
 * route finder, fares and timetables, with the route card's words already in the user's language.
 * Built as one script by `npx vite build --config vite.engine.config.ts` (dist-engine/engine.js).
 *
 *   metroEngine.plan(city, from, to, lang) → JSON of { routes: Trip[] }
 */
import type { City, Lang, Route, ServiceState } from '../core/types';
import { CITIES } from '../cities';
import { findRoutes, effectiveHeadway, pastLastTrain } from '../core/routing';
import { loc, t } from '../core/i18n';
import { type CrowdLevel, type CrowdTable, crowdAt, loadCrowd } from '../core/crowd';
import { tripTimes } from '../core/schedule';

const NO_SERVICE: ServiceState = { closures: {}, headways: {}, alerts: [] };
const cities = new Map<string, City>();
const city = async (id: string) => {
  let c = cities.get(id);
  if (!c) {
    const meta = CITIES.find((m) => m.id === id);
    if (!meta) throw new Error(`no city ${id}`);
    c = await meta.load();
    cities.set(id, c);
  }
  return c;
};

const every = (deps?: number[]) => {
  if (!deps || deps.length < 2) return null;
  const m = (deps[1] - deps[0]) / 60000;
  return m > 0 && m < 90 ? Math.round(m * 2) / 2 : null;
};

const crowdKind = (l: CrowdLevel) => (l === 0 ? 'sit' : l === 3 ? 'squeeze' : 'stand');

const trip = (c: City, r: Route, i: number, lang: Lang, now: Date, crowd: CrowdTable | null) => {
  const times = tripTimes(c, r);
  const line = (id: string) => c.lines.find((l) => l.id === id)!;
  const name = (id: string) => loc(c.stations[id]?.name, lang);
  const firstRide = r.legs.find((l) => l.kind === 'ride');
  const headway = firstRide && firstRide.kind === 'ride' ? effectiveHeadway(line(firstRide.lineId), NO_SERVICE, now) : 0;
  const rides = r.legs.filter((l) => l.kind === 'ride');
  return {
    label: i === 0 ? t('faster', lang) : t('alternative', lang),
    via: r.transfers.length ? `${t('route_via', lang)} ${r.transfers.map(name).join(', ')}` : '',
    totalTime: r.totalTime, stops: r.stops, distance: r.distance, waitTime: r.waitTime, fare: r.fare, cardFare: r.cardFare,
    late: pastLastTrain(c, r, now),
    headway,
    firstTrain: firstRide && firstRide.kind === 'ride' ? line(firstRide.lineId).service.first : '',
    lastTrain: firstRide && firstRide.kind === 'ride' ? line(firstRide.lineId).service.last : '',
    legs: r.legs.map((leg, li) => {
      if (leg.kind === 'ride') {
        const l = line(leg.lineId);
        // how full the train usually is on the leg when it runs it (where the operator's ridership gives it)
        const lt = times.find((x) => x.leg === li);
        const hops = crowd && lt ? leg.stations.slice(1).map((b, k) => crowdAt(crowd, leg.lineId, leg.stations[k], b, lt.stops[k].dep)) : [];
        const known = hops.filter((x): x is CrowdLevel => x !== undefined);
        const worst = known.length ? (Math.max(...known) as CrowdLevel) : undefined;
        return {
          kind: 'ride', line: leg.lineId, color: l.color, colorDark: l.colorDark ?? l.color,
          lineName: loc(l.name, lang), towards: name(leg.towards),
          stations: leg.stations, names: leg.stations.map(name),
          platform: leg.platform ?? '', platformNote: leg.platformNote ? loc(leg.platformNote, lang) : '',
          time: leg.time, every: every(leg.departures) ?? effectiveHeadway(l, NO_SERVICE, now),
          departures: leg.departures ?? [], exact: !!leg.exact,
          last: leg === rides[rides.length - 1],
          crowd: worst === undefined ? null : crowdKind(worst),
          crowdLabel: worst === undefined ? '' : t(`crowd_${crowdKind(worst)}` as 'crowd_sit', lang),
          // every stop's [arrive, leave] in epoch ms by the timetable (src/core/schedule.ts): the card's times and progress
          times: lt ? lt.stops.map((st) => [st.arr, st.dep]) : [],
        };
      }
      return {
        kind: 'transfer', station: name(leg.station), through: !!leg.through,
        fromColor: line(leg.fromLine).color, toColor: line(leg.toLine).color, toLineName: loc(line(leg.toLine).name, lang),
        time: leg.time, spare: leg.spare ?? null, note: leg.note ? loc(leg.note, lang) : '',
        move: leg.move ?? null, bestCar: leg.bestCar ?? null,
        car: leg.bestCar ? `${t('board', lang)} ${t(`car_${leg.bestCar}` as 'car_front', lang)} — ${t('best_car_hint', lang)}` : '',
      };
    }),
  };
};

/** The card's fixed words in a language. */
const words = (lang: Lang) => Object.fromEntries(([
  'min', 'stops', 'stop', 'km', 'wait', 'token', 'card', 'towards', 'platform', 'every', 'transfer_at', 'walk', 'to_spare',
  'tight_change', 'connection_ended', 'train_in', 'departing', 'then_at', 'first_train', 'last_train', 'last_train_warning',
  'headway', 'minutes_short', 'next_train_leaves', 'tomorrow', 'share', 'swap', 'clear', 'from', 'to', 'search_station',
  'choose_from', 'choose_to', 'no_route', 'approx_times',
] as const).map((k) => [k, t(k as never, lang)]));

const engine = {
  async plan(cityId: string, from: string, to: string, lang: Lang) {
    const c = await city(cityId);
    const now = new Date();
    const routes = findRoutes(c, NO_SERVICE, from, to, now);
    const crowd = await loadCrowd(cityId);
    return JSON.stringify({ routes: routes.map((r, i) => trip(c, r, i, lang, now, crowd)), words: words(lang) });
  },
  async words(lang: Lang) { return JSON.stringify(words(lang)); },
  async cities() { return JSON.stringify(CITIES.map((m) => m.id)); },
};
(globalThis as unknown as { metroEngine: typeof engine }).metroEngine = engine;
