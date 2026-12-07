import { useEffect, useSyncExternalStore } from 'react';
import { SUBURBAN } from './build';
import { edgeStatus, isServed, todayISO } from './network';
import type { City, Closure } from './types';

/**
 * Operator service notices (e.g. DMRC), scraped server-side into
 * /service/<city>.json by scripts/scrape_*.py. Closures from an active notice
 * are applied on top of the user's own service edits and expire on their own.
 */

export interface OfficialNotice {
  /** DMRC's website: a number; a post on X (CMRL, BMRCL, DMRC): the post id (a string). */
  id: number | string;
  title: string;
  date: string;
  url: string;
  text?: string;
  /**
   * closure: stations shut (DMRC). disruption: something is not working right now (CMRL).
   * reopen: the all-clear. notice: a planned change, e.g. revised timings. info: not shown.
   */
  kind?: 'closure' | 'reopen' | 'info' | 'disruption' | 'notice';
  /** What a CMRL notice is about. */
  affects?: 'trains' | 'tickets' | 'stations';
  /** Who posted it, when a city's feed merges several operators (Mumbai). */
  operator?: string;
  /** Line ids of the city the notice is about. */
  lines?: string[];
  between?: [string, string];
  /** The notice that ended this disruption. */
  endedBy?: number | string;
  /** The operator's own post in Tamil / Kannada / Hindi / Telugu / Marathi, when it posted one. */
  text_ta?: string;
  text_kn?: string;
  text_hi?: string;
  text_te?: string;
  text_mr?: string;
  lang?: string;
  mode?: 'entry' | 'skip';
  stations?: string[];
  noInterchange?: string[];
  from?: string | null;
  until?: string | null;
  revises?: number | string;
  /** When the scraper first saw this notice (or this wording of it). */
  seenAt?: string;
  /** The same event's notice in another of the city's feeds (its link), merged into this one. */
  also?: string[];
}

export interface OfficialFeed {
  operator: string;
  source: string;
  fetchedAt: string;
  notices: OfficialNotice[];
}

// The metro operators' notices: not on the suburban map. A city may have several feeds, merged into one:
// Delhi's website notices (scripts/scrape_dmrc.py) and its posts on X (twtrx pipeline.cmrl -> delhi-x.json);
// Chennai's and Bengaluru's posts on X.
export const FEEDS: Record<string, string[]> = SUBURBAN ? {} : {
  delhi: ['/service/delhi.json', '/service/delhi-x.json'],
  chennai: ['/service/chennai.json'],
  bengaluru: ['/service/bengaluru.json'],
  hyderabad: ['/service/hyderabad.json'],
  // Line 3 only (Mumbai Metro 3's posts on X).
  mumbai: ['/service/mumbai.json'],
};

const words = (n: OfficialNotice) => new Set(`${n.title} ${n.text ?? ''}`.toLowerCase().split(/[^a-z0-9]+/)
  .filter((w) => w.length >= 4 && !STOP.has(w)));
const STOP = new Set(['metro', 'delhi', 'station', 'stations', 'line', 'lines', 'service', 'services', 'will', 'remain', 'from', 'with', 'that', 'this', 'dmrc', 'have', 'been', 'today']);
const flat = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
const at = (n: OfficialNotice) => Date.parse(n.from ?? n.seenAt ?? n.date);

/**
 * The same event told twice, once by each of a city's feeds (DMRC's website and its posts on X): within a day and a half
 * of each other, and either mostly the same words or the post naming the stations the notice closes.
 * Mirrored in scripts/gtfs_rt.py.
 */
export const sameEvent = (a: OfficialNotice, b: OfficialNotice): boolean => {
  if (Math.abs(at(a) - at(b)) > 36 * 3600 * 1000) return false;
  if ((a.kind === 'reopen') !== (b.kind === 'reopen')) return false;
  const wa = words(a), wb = words(b);
  const common = [...wa].filter((w) => wb.has(w)).length;
  if (wa.size && wb.size && common / (wa.size + wb.size - common) >= 0.5) return true;
  const [web, post] = a.stations?.length ? [a, b] : [b, a];
  if (!web.stations?.length) return false;
  const txt = flat(`${post.title} ${post.text ?? ''}`);
  const named = web.stations.filter((s) => { const k = flat(s.replace(/\bmetro station\b/i, '')); return k.length > 3 && txt.includes(k); }).length;
  return named >= Math.min(2, web.stations.length);
};

/** Several feeds as one, newest first; an event both told keeps the fuller notice (the one naming stations, else the first seen) with the other's link. */
const merge = (feeds: OfficialFeed[]): OfficialFeed => {
  if (feeds.length === 1) return feeds[0];
  const all = feeds.flatMap((f, k) => f.notices.map((n) => ({ n, k })));
  const drop = new Set<OfficialNotice>();
  for (const x of all) for (const y of all) {
    if (x.k >= y.k || drop.has(x.n) || drop.has(y.n) || !sameEvent(x.n, y.n)) continue;
    const keepX = (x.n.stations?.length ?? 0) > (y.n.stations?.length ?? 0) || ((x.n.stations?.length ?? 0) === (y.n.stations?.length ?? 0) && at(x.n) <= at(y.n));
    const [keep, gone] = keepX ? [x.n, y.n] : [y.n, x.n];
    keep.also = [...(keep.also ?? []), gone.url];
    keep.lines = [...new Set([...(keep.lines ?? []), ...(gone.lines ?? [])])];
    drop.add(gone);
  }
  return {
    operator: feeds[0].operator,
    source: feeds[0].source,
    fetchedAt: feeds.map((f) => f.fetchedAt).sort().slice(-1)[0],
    // newest first, as each feed is
    notices: all.map((x) => x.n).filter((n) => !drop.has(n))
      .sort((a, b) => Date.parse(b.seenAt ?? b.date) - Date.parse(a.seenAt ?? a.date)),
  };
};

/** A disruption posted without an end is taken to be over this long after it was posted. */
const OPEN_DISRUPTION_MS = 3 * 3600 * 1000;
const DAY_MS = 24 * 3600 * 1000;

const REFRESH_MS = 5 * 60 * 1000;
const cache = new Map<string, OfficialFeed | null>();
const listeners = new Set<() => void>();
const KEY = (id: string) => `metro2.official.${id}`;

const load = async (cityId: string) => {
  const urls = FEEDS[cityId];
  if (!urls) return;
  try {
    // a feed that is missing or down is left out; all of them down counts as offline
    const got = await Promise.all(urls.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        return res.ok ? ((await res.json()) as OfficialFeed) : null;
      } catch { return null; }
    }));
    const feeds = got.filter((f): f is OfficialFeed => !!f && Array.isArray(f.notices));
    if (!feeds.length) throw new Error('no feed');
    const feed = merge(feeds);
    cache.set(cityId, feed);
    try { localStorage.setItem(KEY(cityId), JSON.stringify(feed)); } catch { /* storage full */ }
  } catch {
    // Offline: fall back to the last copy we saw.
    if (!cache.get(cityId)) {
      try {
        const raw = localStorage.getItem(KEY(cityId));
        if (raw) cache.set(cityId, JSON.parse(raw));
      } catch { /* ignore */ }
    }
  }
  listeners.forEach((fn) => fn());
};

export const useOfficialFeed = (cityId: string): OfficialFeed | null => {
  useEffect(() => {
    load(cityId);
    const t = window.setInterval(() => load(cityId), REFRESH_MS);
    const vis = () => { if (document.visibilityState === 'visible') load(cityId); };
    document.addEventListener('visibilitychange', vis);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, [cityId]);
  return useSyncExternalStore(
    (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    () => cache.get(cityId) ?? null,
  );
};

const norm = (s: string) =>
  s.toLowerCase().replace(/&/g, 'and').replace(/\bmetro( station)?\b/g, '').replace(/[^a-z0-9]+/g, '');

/**
 * Map published station names onto station ids via names, aliases and ids. Several stations can answer to one name
 * (the open Thirumangalam and a planned station whose name starts with it; Mumbai's Mahalaxmi on Line 3 and the
 * monorail station once called that): a station on the notice's lines comes first, then one trains stop at today
 * before one not open yet, then an official name before a former name or the id. The alerts feed picks the same way among
 * the stations of the GTFS (scripts/rt_index.ts, scripts/gtfs_rt.py Feed.station).
 */
export const stationIndex = (city: City, today = todayISO()) => {
  const idx = new Map<string, { id: string; rank: number; open: boolean; lines: string[] }[]>();
  // stations on a stretch that is open today
  const running = new Set<string>();
  for (const l of city.lines) {
    for (let i = 0; i + 1 < l.stations.length; i++) {
      if (edgeStatus(l, i, today).status === 'open') { running.add(l.stations[i]); running.add(l.stations[i + 1]); }
    }
  }
  for (const st of Object.values(city.stations)) {
    const open = running.has(st.id) && isServed(city, st.id, today);
    const forms: [string, number][] = [[st.name.en, 0], ...(st.alias ?? []).map((a): [string, number] => [a, 1]), [st.id.replace(/_/g, ' '), 2]];
    for (const [n, rank] of forms) {
      const k = norm(n), list = idx.get(k) ?? [];
      if (!idx.has(k)) idx.set(k, list);
      const had = list.find((c) => c.id === st.id);
      if (had) had.rank = Math.min(had.rank, rank); else list.push({ id: st.id, rank, open, lines: st.lines });
    }
  }
  return (name: string, lines?: string[]): string | undefined => {
    let c = idx.get(norm(name));
    if (!c?.length) return undefined;
    const prefer = (f: (x: (typeof c & object)[number]) => boolean) => { const y = c!.filter(f); if (y.length) c = y; };
    if (lines?.length) prefer((x) => x.lines.some((l) => lines.includes(l)));
    prefer((x) => x.open);
    const best = Math.min(...c.map((x) => x.rank));
    prefer((x) => x.rank === best);
    return c[0].id;
  };
};

export interface OfficialState {
  closures: Record<string, Closure>;
  /** Notices to surface as alerts: active closures and recent service notices. */
  notices: OfficialNotice[];
  /** Published names we could not match to a station. */
  unmatched: string[];
}

export const officialState = (city: City, feed: OfficialFeed | null, now = new Date()): OfficialState => {
  const out: OfficialState = { closures: {}, notices: [], unmatched: [] };
  if (!feed) return out;
  const find = stationIndex(city);
  const t = now.getTime();
  // how long a notice that closes nothing stays up, from when it was first seen: an all-clear
  // only needs to be read once that day; other operator news for a day
  const shownFor = (n: OfficialNotice) => (n.kind === 'reopen' ? 12 : 24) * 3600 * 1000;
  const since = (n: OfficialNotice) => Date.parse(n.seenAt ?? n.date);
  // Oldest first so later notices overwrite earlier ones.
  for (const n of [...feed.notices].reverse()) {
    const from = n.from ? Date.parse(n.from) : Date.parse(n.date);
    const until = n.until ? Date.parse(n.until) : Infinity;
    const active = n.kind === 'closure' && from <= t && t < until;
    if (active) {
      const noX = new Set((n.noInterchange ?? []).map((s) => find(s, n.lines) ?? s));
      for (const name of n.stations ?? []) {
        const id = find(name, n.lines);
        if (!id) { if (!out.unmatched.includes(name)) out.unmatched.push(name); continue; }
        out.closures[id] = {
          mode: noX.has(id) ? 'skip' : n.mode ?? 'skip',
          official: { source: n.operator ?? feed.operator, url: n.url, until: n.until ?? undefined },
        };
      }
    }
    let show = active;
    if (n.kind === 'disruption') {
      // up while it lasts; one posted without an end lapses after a few hours
      const end = n.until ? until : (n.endedBy ? from : from + OPEN_DISRUPTION_MS);
      show = from <= t && t < end;
    } else if (n.kind === 'notice') {
      // a planned change: from when it is posted until a day after it comes into effect
      const start = n.from ? Date.parse(n.from) : since(n);
      show = since(n) <= t && (t - since(n) < DAY_MS || t < start + DAY_MS);
    } else if (n.kind !== 'info' && n.kind !== 'closure') {
      show = show || (since(n) <= t && t - since(n) < shownFor(n));
    }
    if (show) out.notices.push(n);
  }
  // Show only the newest notice of a revision chain.
  const revised = new Set(out.notices.map((n) => n.revises).filter(Boolean));
  // newest first, but anything stopping trains above the rest
  const rank = (n: OfficialNotice) =>
    n.kind === 'closure' || (n.kind === 'disruption' && n.affects !== 'tickets') ? 0 : n.kind === 'disruption' ? 1 : 2;
  out.notices = out.notices.filter((n) => !revised.has(n.id)).reverse()
    .map((n, i) => [n, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([n]) => n);
  return out;
};
